/**
 * Write app/scripts/notes/ref-titles.json: the real page title of every distinct URL cited in the ledgers
 * (research/ledger/<exam>/<task>.json), read from the docs cache. Titles are never typed by hand.
 *
 *   node app/scripts/notes/ref-titles.ts            # (re)write ref-titles.json, list pages with no title
 *   node app/scripts/notes/ref-titles.ts --check    # write nothing; exit 1 if a ledger URL has no title
 *
 * Markdown pages: front-matter `title:` or the first `# ` heading. HTML pages: the <title> saved in the cache index
 * (fetch-docs.ts stores it; a missing one is back-filled with one request for that page). Exam-guide PDFs: the cover
 * title as cached. A trailing site suffix (" | Claude Help Center", " - Claude Docs", ...) is removed.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { htmlTitle } from './html-title.ts'

const HERE = import.meta.dirname
const REPO = resolve(HERE, '../../..')
const CACHE = join(REPO, 'research/docs-cache')
const LEDGERS = join(REPO, 'research/ledger')
const OUT = join(HERE, 'ref-titles.json')
const check = process.argv.includes('--check')

interface Entry { url: string; path: string; title?: string; alias?: boolean }
const indexPath = join(CACHE, 'index.json')
const indexDoc = JSON.parse(readFileSync(indexPath, 'utf8')) as { pages: Entry[] }
const byUrl = new Map(indexDoc.pages.map((e) => [e.url, e]))
const articleId = (u: string) => u.match(/^https:\/\/support\.claude\.com\/en\/articles\/(\d+)(?:[-/?#]|$)/)?.[1]
const byArticle = new Map(indexDoc.pages.filter((e) => articleId(e.url)).map((e) => [articleId(e.url)!, e]))

const urlKey = (url: string) => url.trim().replace(/#.*$/, '').replace(/\/+$/, '').replace(/\.md$/, '')
const SUFFIX = /\s+(?:\||\\|-|–|—|·)\s+(?:Claude by Anthropic|Claude Help Center|Claude Docs|Claude Code Docs|Claude Platform Docs|Claude Code|Claude Academy|Claude API Docs|Anthropic|Claude|Model Context Protocol)\s*$/i
const stripSuffix = (t: string) => t.replace(SUFFIX, '').trim()

function lookup(url: string): Entry | undefined {
  const k = urlKey(url)
  const id = articleId(k)
  return byUrl.get(k) ?? byUrl.get(`${k}.md`) ?? byUrl.get(url) ?? (id ? byArticle.get(id) : undefined)
}

function titleFromFile(e: Entry): string | undefined {
  const text = readFileSync(join(CACHE, e.path), 'utf8')
  if (e.path.endsWith('.md')) {
    const fm = text.match(/^---\n([\s\S]*?)\n---/)?.[1]
    const t = fm?.match(/^title:\s*(.+)$/m)?.[1]?.trim().replace(/^(["'])(.*)\1$/, '$2')
    return t || text.match(/^#\s+(.+)$/m)?.[1]?.trim()
  }
  if (e.path.includes('cc.sj-cdn.net')) {
    // cover: "Claude Certification Program Exam guide" / "<credential name>" / "Exam Guide"
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
    return lines.length >= 3 ? `${lines[1]} ${lines[2]}`.normalize('NFKC') : undefined
  }
  return e.title
}

const urls = new Set<string>()
for (const exam of readdirSync(LEDGERS)) {
  for (const f of readdirSync(join(LEDGERS, exam)).filter((x) => x.endsWith('.json'))) {
    const d = JSON.parse(readFileSync(join(LEDGERS, exam, f), 'utf8')) as { facts?: { url?: string }[] }
    for (const fact of d.facts ?? []) if (fact.url) urls.add(urlKey(fact.url))
  }
}

const titles: Record<string, string> = {}
const missing: string[] = []
let backfilled = 0
for (const url of [...urls].sort()) {
  const e = lookup(url)
  let t = e ? titleFromFile(e) : undefined
  if (e && !t && !check && !e.path.endsWith('.md') && !e.path.includes('cc.sj-cdn.net')) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; docs-cache/1.0)' }, redirect: 'follow' })
      if (res.status === 200) {
        t = htmlTitle(await res.text())
        if (t) { for (const x of indexDoc.pages) if (x.path === e.path) x.title = t; backfilled++ }
      }
    } catch { /* leave missing */ }
  }
  t = t && stripSuffix(t)
  if (t) titles[url] = t
  else missing.push(url)
}

if (!check) {
  writeFileSync(OUT, JSON.stringify(titles, null, 2) + '\n')
  if (backfilled) writeFileSync(indexPath, JSON.stringify({ ...indexDoc, generated: new Date().toISOString() }, null, 2) + '\n')
}
console.log(`${urls.size} ledger URL(s): ${Object.keys(titles).length} titled${backfilled ? ` (${backfilled} titles back-filled into the cache index)` : ''}, ${missing.length} without a title`)
for (const m of missing) console.error(`  no title: ${m}`)
if (check && !existsSync(OUT)) { console.error('ref-titles.json missing'); process.exit(1) }
if (check) {
  const have = JSON.parse(readFileSync(OUT, 'utf8')) as Record<string, string>
  const lacking = [...urls].filter((u) => !have[u])
  for (const u of lacking) console.error(`  not in ref-titles.json: ${u}`)
  process.exit(lacking.length ? 1 : 0)
}
process.exit(0)
