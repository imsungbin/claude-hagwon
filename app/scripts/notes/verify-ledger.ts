/**
 * Verify fact ledgers: every quote must appear on the cached official page it cites.
 *
 *   node app/scripts/notes/verify-ledger.ts [--cache <dir>] [--self-test] [ledger.json ...]
 *
 * With no file arguments it checks research/ledger/<exam code lowercase>/<taskId>.json (local, git-excluded;
 * the committed copies under app/scripts/notes/ledger/ carry no quotes and cannot be verified).
 * Exits 1 on any failure.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const HERE = import.meta.dirname
const REPO = resolve(HERE, '../../..')
// The full ledgers (with verbatim quotes) are local only; the committed ones in scripts/notes/ledger/ have no quotes.
const LEDGER_DIR = join(REPO, 'research/ledger')

const MIN_QUOTE = 20
const MAX_QUOTE = 400

interface IndexEntry { url: string; path: string }
export interface Cache {
  dir: string
  /** url -> relative path */
  pages: Map<string, string>
  read: (relPath: string) => string | undefined
}
export interface Failure { file: string; fact: string; reason: string }

/** Whitespace, Markdown emphasis/code/link syntax, ligatures and smart punctuation made comparable. */
export function normalise(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // [text](url) -> text
    .replace(/\\([\\`*_{}[\]()#+\-.!|<>])/g, '$1') // markdown escapes
    .replace(/[‘’‚ʼ]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/…/g, '...')
    .replace(/[*_`]/g, '') // emphasis and code markers
    .replace(/\s+/g, ' ')
    .trim()
}

function urlKeys(url: string): string[] {
  const base = url.replace(/#.*$/, '').replace(/\/+$/, '')
  const keys = [base, `${base}.md`]
  if (base.startsWith('https://docs.claude.com/')) keys.push(base.replace('https://docs.claude.com/', 'https://platform.claude.com/'), `${base.replace('https://docs.claude.com/', 'https://platform.claude.com/')}.md`)
  return keys
}

/** Help-centre articles are cached once; any URL form with the same article id resolves to that file. */
function articleKey(url: string): string | undefined {
  const m = url.match(/^https:\/\/support\.claude\.com\/en\/articles\/(\d+)(?:[-/?#]|$)/)
  return m ? `article:${m[1]}` : undefined
}

export function checkFact(fact: unknown, cache: Cache): string | undefined {
  const f = fact as Record<string, unknown>
  for (const k of ['id', 'claim', 'url', 'quote', 'checked']) {
    if (typeof f[k] !== 'string' || !(f[k] as string).trim()) return `field "${k}" is missing or empty`
  }
  const quote = f.quote as string
  if (quote.trim().length < MIN_QUOTE) return `quote is ${quote.trim().length} characters, minimum is ${MIN_QUOTE}`
  if (quote.trim().length > MAX_QUOTE) return `quote is ${quote.trim().length} characters, maximum is ${MAX_QUOTE}`
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.checked as string)) return `"checked" must be YYYY-MM-DD, got "${f.checked}"`
  const art = articleKey(f.url as string)
  const rel = urlKeys(f.url as string).map((k) => cache.pages.get(k)).find(Boolean) ?? (art ? cache.pages.get(art) : undefined)
  if (!rel) return `URL is not in the cache index: ${f.url}`
  const page = cache.read(rel)
  if (page === undefined) return `cached file is missing: ${rel}`
  if (!normalise(page).includes(normalise(quote))) return `quote not found on ${rel}`
  return undefined
}

export function checkLedger(file: string, data: unknown, cache: Cache, expect?: { examCode: string; taskId: string }): Failure[] {
  const out: Failure[] = []
  const fail = (fact: string, reason: string) => out.push({ file, fact, reason })
  const d = data as Record<string, unknown>
  if (!d || typeof d !== 'object') { fail('-', 'ledger is not a JSON object'); return out }
  if (typeof d.examCode !== 'string' || !d.examCode) fail('-', '"examCode" is missing')
  if (typeof d.taskId !== 'string' || !d.taskId) fail('-', '"taskId" is missing')
  if (expect && d.examCode !== expect.examCode) fail('-', `examCode "${d.examCode}" does not match its directory (${expect.examCode})`)
  if (expect && d.taskId !== expect.taskId) fail('-', `taskId "${d.taskId}" does not match its file name (${expect.taskId})`)
  if (!Array.isArray(d.facts) || !d.facts.length) { fail('-', '"facts" must be a non-empty array'); return out }
  const seen = new Set<string>()
  for (const [i, fact] of (d.facts as Record<string, unknown>[]).entries()) {
    const id = typeof fact?.id === 'string' && fact.id ? fact.id : `#${i + 1}`
    if (typeof fact?.id === 'string') {
      if (seen.has(fact.id)) fail(id, 'duplicate fact id')
      seen.add(fact.id)
    }
    const reason = checkFact(fact, cache)
    if (reason) fail(id, reason)
  }
  return out
}

export function loadCache(dir: string): Cache {
  const indexPath = join(dir, 'index.json')
  if (!existsSync(indexPath)) throw new Error(`no cache index at ${indexPath}; run: node app/scripts/notes/fetch-docs.ts`)
  const pages = new Map<string, string>()
  for (const e of JSON.parse(readFileSync(indexPath, 'utf8')).pages as IndexEntry[]) {
    pages.set(e.url, e.path)
    const art = articleKey(e.url)
    if (art) pages.set(art, e.path)
  }
  return { dir, pages, read: (p) => (existsSync(join(dir, p)) ? readFileSync(join(dir, p), 'utf8') : undefined) }
}

function selfTest(): boolean {
  const page = 'Claude **Code** reads  your\ncodebase and edits files.\nIt’s an ﬁnal “agentic” tool.\nSee [the docs](https://x.test) for stop_reason.'
  const cache: Cache = {
    dir: '(memory)',
    pages: new Map([['https://example.test/docs/en/page.md', 'page.md'], ['https://support.claude.com/en/articles/42-some-title', 'page.md'], ['article:42', 'page.md']]),
    read: (p) => (p === 'page.md' ? page : undefined),
  }
  const mk = (over: Record<string, string>) => ({
    id: 'f1', claim: 'c', url: 'https://example.test/docs/en/page', quote: 'Claude Code reads your codebase and edits files.', checked: '2026-12-05', ...over,
  })
  const cases: [string, Record<string, string>, boolean][] = [
    ['exact match (URL without .md)', {}, true],
    ['whitespace, emphasis and nbsp differences', { quote: 'Claude   Code reads your codebase\nand edits files.' }, true],
    ['smart quotes, ligature, link and underscore', { quote: 'It\'s an final "agentic" tool. See the docs for stop_reason.' }, true],
    ['missing quote', { quote: 'Claude Code deletes your codebase immediately.' }, false],
    ['help-centre article, other URL form', { url: 'https://support.claude.com/en/articles/42' }, true],
    ['unknown URL', { url: 'https://example.test/docs/en/other' }, false],
    ['quote too short', { quote: 'Claude Code reads' }, false],
    ['quote too long', { quote: 'x'.repeat(401) }, false],
    ['empty claim', { claim: ' ' }, false],
  ]
  let ok = true
  for (const [name, over, expectPass] of cases) {
    const reason = checkFact(mk(over), cache)
    const pass = (reason === undefined) === expectPass
    if (!pass) ok = false
    console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${reason ? `  (${reason})` : ''}`)
  }
  const dup = checkLedger('dup.json', { examCode: 'X', taskId: '1.1', facts: [mk({}), mk({})] }, cache)
  const dupOk = dup.length === 1 && dup[0].reason === 'duplicate fact id'
  if (!dupOk) ok = false
  console.log(`${dupOk ? 'PASS' : 'FAIL'}  duplicate fact ids`)
  return ok
}

// ── main ────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2)
if (args.includes('--self-test')) process.exit(selfTest() ? 0 : 1)

const cacheArg = args.indexOf('--cache')
const cacheDir = resolve(cacheArg >= 0 ? args[cacheArg + 1] : join(REPO, 'research/docs-cache'))
const fileArgs = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--cache')

let files: string[]
if (fileArgs.length) files = fileArgs.map((f) => resolve(f))
else if (!existsSync(LEDGER_DIR)) {
  console.error(`no full ledgers at ${relative(process.cwd(), LEDGER_DIR)}. Quotes are not committed, so this check needs the local research/ledger/ folder; nothing was verified.`)
  process.exit(1)
} else files = (readdirSync(LEDGER_DIR, { recursive: true }) as string[]).filter((p) => p.endsWith('.json')).sort().map((p) => join(LEDGER_DIR, p))

const cache = loadCache(cacheDir)
const failures: Failure[] = []
let facts = 0
for (const file of files) {
  const rel = relative(process.cwd(), file)
  let data: { facts?: unknown[] }
  try { data = JSON.parse(readFileSync(file, 'utf8')) } catch (e) { failures.push({ file: rel, fact: '-', reason: `invalid JSON: ${(e as Error).message}` }); continue }
  const m = relative(LEDGER_DIR, file).match(/^([^/\\]+)[/\\]([^/\\]+)\.json$/)
  const expect = m ? { examCode: m[1].toUpperCase(), taskId: m[2] } : undefined
  facts += Array.isArray(data.facts) ? data.facts.length : 0
  failures.push(...checkLedger(rel, data, cache, expect))
}
for (const f of failures) console.error(`${f.file}  [${f.fact}]  ${f.reason}`)
console.log(`${files.length} ledger file(s), ${facts} fact(s), ${failures.length} failure(s)`)
process.exit(failures.length ? 1 : 0)
