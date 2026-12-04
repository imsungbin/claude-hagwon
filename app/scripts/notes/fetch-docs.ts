/**
 * Download the official Anthropic docs into a local cache so research notes can cite them
 * and verify-ledger.ts can check quotes offline.
 *
 *   node app/scripts/notes/fetch-docs.ts [--dest <dir>] [--refresh]
 *
 * Sources: the three llms.txt indexes, the English help centre and academy (from their sitemaps), URLs cited in
 * the question bank, the exam guides, and extra-urls.txt (one official URL per line).
 *
 * Default cache: <repo root>/research/docs-cache/ (git-excluded). Never commit it.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { htmlTitle } from './html-title.ts'

const APP = resolve(import.meta.dirname, '../..')
const REPO = resolve(APP, '..')
const UA = 'Mozilla/5.0 (compatible; docs-cache/1.0)'
const CONCURRENCY = 4

const args = process.argv.slice(2)
const refresh = args.includes('--refresh')
const destArg = args.indexOf('--dest')
const DEST = resolve(destArg >= 0 ? args[destArg + 1] : join(REPO, 'research/docs-cache'))

export interface IndexEntry {
  url: string
  path: string // relative to the cache dir
  fetched: string // ISO time
  sha256: string
  source: string
  /** true when this URL is another form of an article stored under a different primary URL */
  alias?: boolean
  /** the page's own <title>, for HTML pages */
  title?: string
}

type Kind = 'md' | 'html' | 'pdf'
interface Job { url: string; source: string; kind: Kind; aliases: Set<string>; optional?: boolean }

const EXAM_GUIDES = [
  { url: 'https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946609/Claude_Certified_Associate_-_Foundations_Exam_Guide_Updated_Dec_7.pdf', name: 'ccao-f-exam-guide-2026-12-07' },
  { url: 'https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946250/Claude_Certified_Architect_-_Foundations_Exam_Guide.pdf', name: 'ccar-f-exam-guide' },
]

/** Hosts a URL may come from (question bank, extra-urls.txt). */
const ALLOWED_HOSTS = new Set([
  'platform.claude.com', 'docs.claude.com', 'code.claude.com', 'modelcontextprotocol.io', 'support.claude.com',
  'academy.claude.com', 'anthropic.com', 'www.anthropic.com', 'claude.com', 'www.claude.com', 'www-cdn.anthropic.com', 'cc.sj-cdn.net',
])
const DOC_HOSTS = new Set(['platform.claude.com', 'code.claude.com', 'modelcontextprotocol.io'])
const LOCALE = /^\/(de|es|fr|it|ja|ko|pt-BR|ru|zh-CN|zh-TW|id)(\/|$)/
/** Minimum gap between requests to a host (support.claude.com asks for a 1 s crawl delay). */
const HOST_GAP_MS: Record<string, number> = { 'support.claude.com': 1000, 'academy.claude.com': 200 }

const lastStart = new Map<string, Promise<void>>()
function throttle(host: string): Promise<void> {
  const gap = HOST_GAP_MS[host]
  if (!gap) return Promise.resolve()
  const prev = lastStart.get(host) ?? Promise.resolve()
  const next = prev.then(() => new Promise<void>((r) => setTimeout(r, gap)))
  lastStart.set(host, next)
  return prev
}

async function get(url: string, tries = 3): Promise<{ status: number; body: Buffer; finalUrl: string }> {
  let last: unknown
  for (let i = 0; i < tries; i++) {
    try {
      await throttle(new URL(url).host)
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, redirect: 'follow' })
      if ((res.status === 429 || res.status >= 500) && i < tries - 1) {
        await new Promise((r) => setTimeout(r, 2000 * (i + 1)))
        continue
      }
      return { status: res.status, body: Buffer.from(await res.arrayBuffer()), finalUrl: res.url }
    } catch (e) {
      last = e
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)))
    }
  }
  throw last
}

function clean(url: string): string {
  let u = url.replace(/#.*$/, '')
  for (;;) {
    const t = u.replace(/[.,;:'"\]]+$/, '')
    const unbalanced = t.endsWith(')') && (t.match(/\)/g)?.length ?? 0) > (t.match(/\(/g)?.length ?? 0)
    u = unbalanced ? t.slice(0, -1) : t
    if (u === t && !unbalanced) return u
  }
}

/** Help-centre article id, so every URL form of one article maps to one file. */
function articleId(url: string): string | undefined {
  const m = url.match(/^https:\/\/support\.claude\.com\/en\/articles\/(\d+)(?:[-/?#]|$)/)
  return m?.[1]
}

/** llms.txt → absolute page URLs, English only. */
function llmsLinks(text: string, host: string, keep: (u: URL) => boolean): string[] {
  const out = new Set<string>()
  for (const m of text.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) {
    const u = new URL(clean(m[1]))
    if (u.host === host && keep(u)) out.add(u.href)
  }
  return [...out]
}

function sitemapLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim().replace(/&amp;/g, '&'))
}

function bankUrls(): string[] {
  const root = join(APP, 'src/content')
  const urls = new Set<string>()
  for (const p of readdirSync(root, { recursive: true }) as string[]) {
    if (!/(^|[/\\])questions\.[^/\\]+\.json$/.test(p)) continue
    const text = readFileSync(join(root, p), 'utf8')
    for (const m of text.matchAll(/https?:\/\/[A-Za-z0-9._~:/?#@!$&'()*+,;=%-]+/g)) {
      let u: URL
      try { u = new URL(clean(m[0])) } catch { continue }
      if (ALLOWED_HOSTS.has(u.host) && u.host !== 'cc.sj-cdn.net') urls.add(u.href.replace(/\/$/, ''))
    }
  }
  return [...urls]
}

/** extra-urls.txt: one URL per line, `#` starts a comment. Returns accepted URLs and error messages. */
function extraUrls(): { urls: string[]; errors: string[] } {
  const file = join(import.meta.dirname, 'extra-urls.txt')
  const urls: string[] = []
  const errors: string[] = []
  if (!existsSync(file)) return { urls, errors }
  for (const [i, raw] of readFileSync(file, 'utf8').split('\n').entries()) {
    const line = raw.replace(/(^|\s)#.*$/, '').trim()
    if (!line) continue
    try {
      const u = new URL(line)
      if (u.protocol !== 'https:' || !ALLOWED_HOSTS.has(u.host)) throw new Error('host not allowed')
      urls.push(u.href)
    } catch (e) {
      errors.push(`extra-urls.txt:${i + 1}  rejected "${line}" (${(e as Error).message})`)
    }
  }
  return { urls, errors }
}

function kindOf(href: string): Kind {
  const u = new URL(href)
  if (u.pathname.toLowerCase().endsWith('.pdf')) return 'pdf'
  if (DOC_HOSTS.has(u.host) && u.pathname.includes('/docs/')) return 'md'
  return 'html'
}

/** Doc pages are cited without .md; the cache stores the .md form. docs.claude.com redirects to platform.claude.com. */
function docUrl(href: string): string {
  const u = new URL(href)
  if (u.host === 'docs.claude.com') u.host = 'platform.claude.com'
  if (DOC_HOSTS.has(u.host) && /\/docs\//.test(u.pathname) && !u.pathname.endsWith('.md')) u.pathname += '.md'
  return u.href
}

function localPath(url: string, kind: Kind): string {
  const u = new URL(url)
  let p = decodeURIComponent(u.pathname).replace(/\/+$/, '') || '/index'
  p = p.replace(/[^A-Za-z0-9._/-]/g, '_')
  if (kind === 'md') return join(u.host, p.endsWith('.md') ? p : `${p}.md`)
  return join(u.host, `${p.replace(/\.(html?|md|pdf)$/, '')}.txt`)
}

function htmlToText(html: string): string {
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…' }
  let t = html.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  t = t.replace(/<\/?(p|div|br|li|ul|ol|h[1-6]|tr|section|article|header|footer|table|blockquote|pre)\b[^>]*>/gi, '\n')
  t = t.replace(/<[^>]+>/g, '')
  t = t.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  t = t.replace(/&([a-z]+);/gi, (m, n) => entities[n.toLowerCase()] ?? m)
  return t.split('\n').map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim()).filter((l, i, a) => l || (a[i - 1] ?? '')).join('\n').trim() + '\n'
}

// ── index ───────────────────────────────────────────────────────────────────
mkdirSync(DEST, { recursive: true })
const indexPath = join(DEST, 'index.json')
const index = new Map<string, IndexEntry>()
if (existsSync(indexPath)) {
  for (const e of JSON.parse(readFileSync(indexPath, 'utf8')).pages as IndexEntry[]) index.set(e.url, e)
}
const failures: string[] = []
const skipped: string[] = []
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')

/** One file per help-centre article: merge entries (and files) that share an article id. */
function dedupeArticles() {
  const groups = new Map<string, IndexEntry[]>()
  for (const e of index.values()) {
    const id = articleId(e.url)
    if (id) groups.set(id, [...(groups.get(id) ?? []), e])
  }
  for (const [, g] of groups) {
    const canon = [...g].sort((a, b) => b.path.length - a.path.length)[0]
    for (const e of g) {
      if (e.path !== canon.path) {
        rmSync(join(DEST, e.path), { force: true })
        Object.assign(e, { path: canon.path, sha256: canon.sha256, fetched: canon.fetched, alias: true })
      }
    }
  }
}
dedupeArticles()

/** Path of the cached file for a job, if any (matching by article id for help-centre pages). */
function cachedPath(job: Job): string | undefined {
  const urls = [job.url, ...job.aliases]
  for (const u of urls) {
    const e = index.get(u)
    if (e && existsSync(join(DEST, e.path))) return e.path
  }
  const id = articleId(job.url)
  if (id) for (const e of index.values()) if (articleId(e.url) === id && existsSync(join(DEST, e.path))) return e.path
  return undefined
}

function record(job: Job, rel: string, content: Buffer | string, fetched = new Date().toISOString(), title?: string) {
  const hash = sha(content)
  const primary = index.get(job.url)
  index.set(job.url, { url: job.url, path: rel, fetched: primary?.fetched && !refresh ? primary.fetched : fetched, sha256: hash, source: primary?.source ?? job.source, ...(title ?? primary?.title ? { title: title ?? primary?.title } : {}) })
  for (const a of job.aliases) if (a !== job.url) index.set(a, { url: a, path: rel, fetched, sha256: hash, source: index.get(a)?.source ?? job.source, alias: true, ...(title ?? index.get(a)?.title ? { title: title ?? index.get(a)?.title } : {}) })
}

async function run(job: Job): Promise<string> {
  const have = cachedPath(job)
  if (!refresh && have) {
    const e = [...index.values()].find((x) => x.path === have)!
    record(job, have, '', e.fetched)
    for (const u of [job.url, ...job.aliases]) { const x = index.get(u)!; x.sha256 = e.sha256; x.fetched = e.fetched }
    return 'skip'
  }
  const rel = localPath(job.url, job.kind === 'pdf' ? 'html' : job.kind)
  try {
    const { status, body, finalUrl } = await get(job.url)
    if (job.optional && (status === 401 || status === 403 || /\/(login|sign-?in)\b/.test(new URL(finalUrl).pathname))) { skipped.push(job.url); return 'skipped' }
    if (status !== 200) throw new Error(`HTTP ${status}`)
    if (job.kind === 'md') { const t = body.toString('utf8'); writeOut(rel, t); record(job, rel, t) }
    else if (job.kind === 'html') { const html = body.toString('utf8'); const t = htmlToText(html); writeOut(rel, t); record(job, rel, t, undefined, htmlTitle(html)) }
    else {
      const pdfAbs = join(DEST, rel.replace(/\.pdf\.txt$|\.txt$/, '.pdf'))
      mkdirSync(dirname(pdfAbs), { recursive: true })
      writeFileSync(pdfAbs, body)
      execFileSync('python3', ['-I', join(import.meta.dirname, 'pdf-to-text.py'), pdfAbs, join(DEST, rel)], { stdio: 'pipe' })
      record(job, rel, readFileSync(join(DEST, rel), 'utf8'))
    }
    return 'ok'
  } catch (e) {
    if (job.optional) { skipped.push(`${job.url}  ${(e as Error).message}`); return 'skipped' }
    failures.push(`${job.url}  ${(e as Error).message}`)
    return 'fail'
  }
}

function writeOut(rel: string, content: string) {
  const abs = join(DEST, rel)
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(abs, content)
}

// ── jobs ────────────────────────────────────────────────────────────────────
const jobs = new Map<string, Job>()
function add(url: string, source: string, kind: Kind = kindOf(url), optional = false) {
  const id = articleId(url)
  const key = id ? `article:${id}` : url
  const have = jobs.get(key)
  if (!have) { jobs.set(key, { url, source, kind, aliases: new Set([url]), optional }); return }
  have.aliases.add(url)
  if (id && url.length > have.url.length) have.url = url // prefer the slug form as the primary URL
}

async function llms(url: string, host: string, source: string, keep: (u: URL) => boolean) {
  const { status, body } = await get(url)
  if (status !== 200) { failures.push(`${url}  HTTP ${status}`); return }
  for (const u of llmsLinks(body.toString('utf8'), host, keep)) add(u, source, 'md')
}

async function sitemap(url: string, source: string, keep: (u: URL) => boolean, optional: boolean, robots?: string) {
  const { status, body } = await get(url)
  if (status !== 200) { (optional ? skipped : failures).push(`${url}  HTTP ${status}`); return }
  const disallow = (robots ?? '').split('\n').map((l) => l.match(/^Disallow:\s*(\S+)/)?.[1]).filter((x): x is string => !!x && !x.includes('['))
  for (const loc of sitemapLocs(body.toString('utf8'))) {
    const u = new URL(loc)
    if (LOCALE.test(u.pathname) || !keep(u) || disallow.some((d) => u.pathname.startsWith(d))) continue
    add(u.href.replace(/\/$/, ''), source, 'html', optional)
  }
}

const OFFLINE_DOC = (u: URL) => u.pathname.startsWith('/docs/en/') && u.pathname.endsWith('.md')
await llms('https://platform.claude.com/llms.txt', 'platform.claude.com', 'platform-docs', OFFLINE_DOC)
await llms('https://code.claude.com/docs/llms.txt', 'code.claude.com', 'claude-code-docs', OFFLINE_DOC)
await llms('https://modelcontextprotocol.io/llms.txt', 'modelcontextprotocol.io', 'mcp-docs', (u) => u.pathname.endsWith('.md'))
await sitemap('https://support.claude.com/sitemap.xml', 'help-center', (u) => u.host === 'support.claude.com' && /^\/en\/(articles|collections)\//.test(u.pathname), false)
{
  const robots = await get('https://academy.claude.com/robots.txt').then((r) => (r.status === 200 ? r.body.toString('utf8') : '')).catch(() => '')
  await sitemap('https://academy.claude.com/sitemap.xml', 'academy', (u) => u.host === 'academy.claude.com' && u.pathname !== '/', true, robots)
}
for (const href of bankUrls()) {
  const u = new URL(href)
  if (u.host === 'docs.claude.com' || DOC_HOSTS.has(u.host)) add(docUrl(href), 'question-bank', 'md')
  else add(href, 'question-bank', 'html', u.host === 'academy.claude.com')
}
const extra = extraUrls()
failures.push(...extra.errors)
for (const href of extra.urls) {
  const url = docUrl(href)
  add(url, 'extra', kindOf(url))
}
for (const g of EXAM_GUIDES) add(g.url, 'exam-guide', 'pdf')

const queue = [...jobs.values()]
const counts: Record<string, number> = {}
let done = 0
await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const r = await run(job)
    counts[r] = (counts[r] ?? 0) + 1
    if (++done % 100 === 0) console.log(`${done}/${jobs.size}`)
  }
}))

const pages = [...index.values()].sort((a, b) => a.url.localeCompare(b.url))
writeFileSync(indexPath, JSON.stringify({ generated: new Date().toISOString(), pages }, null, 2) + '\n')

const bySource: Record<string, number> = {}
for (const p of pages) if (!p.alias) bySource[p.source] = (bySource[p.source] ?? 0) + 1
console.log(`jobs ${jobs.size}:`, counts, '\nfiles by source (aliases not counted):', bySource, `\nindexed URLs: ${pages.length}`, `\ncache: ${DEST}`)
if (skipped.length) console.log(`skipped quietly (login or not available, ${skipped.length}), first few:`, skipped.slice(0, 5))
if (failures.length) {
  console.error(`\n${failures.length} FAILED:`)
  for (const f of failures) console.error(`  ${f}`)
  process.exit(1)
}
