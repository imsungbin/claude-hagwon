/**
 * Write the committed (quote-free) ledgers and task list from the full local ones.
 *
 *   node app/scripts/notes/publish-ledger.ts            # write app/scripts/notes/{ledger/,tasks.json}
 *   node app/scripts/notes/publish-ledger.ts --check    # verify, write nothing
 *   node app/scripts/notes/publish-ledger.ts --self-test
 *   options: --full <dir>  (default research/: ledger/<exam>/<task>.json and tasks.full.json)
 *            --out <dir>   (default app/scripts/notes/: ledger/ and tasks.json)
 *
 * The full files hold verbatim source quotes and the exam guide's bullet points, so they stay in the
 * git-excluded research/ folder. The committed copies keep only what notes, the app and CI need:
 * per fact `id`, `claim`, `url`, `checked` and `point` (a reference id), plus `reading`; per task
 * `id`, `domainId`, `title`, `statement`. Output is deterministic (fixed key order, 2-space JSON).
 *
 * --check always asserts that no committed ledger has a `quote` (or other source-bearing key) and no
 * committed task has `points`. When the full files exist it also fails if the committed files differ
 * from what this script would write, so a stale copy is caught locally. CI has no research/, so it
 * runs only the assertion.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const HERE = import.meta.dirname
const REPO = resolve(HERE, '../../..')
export const DEFAULT_FULL = join(REPO, 'research')
export const DEFAULT_OUT = HERE

const FACT_KEYS = ['id', 'claim', 'url', 'checked', 'point'] as const
const TASK_KEYS = ['id', 'domainId', 'title', 'statement'] as const
const FORBIDDEN_LEDGER_KEYS = ['quote', 'gaps', 'bankConflicts', 'missing', 'notes']

type Json = Record<string, unknown>
/** relative path (forward slashes) -> file text */
export type Tree = Map<string, string>

const pick = (o: Json, keys: readonly string[]): Json => {
  const out: Json = {}
  for (const k of keys) if (o[k] !== undefined) out[k] = o[k]
  return out
}
const dump = (v: unknown): string => JSON.stringify(v, null, 2) + '\n'

export function publishLedger(full: Json): Json {
  const facts = (Array.isArray(full.facts) ? full.facts : []) as Json[]
  const out: Json = { examCode: full.examCode, taskId: full.taskId, facts: facts.map((f) => pick(f, FACT_KEYS)) }
  if (Array.isArray(full.reading)) out.reading = full.reading
  return out
}

export function publishTasks(full: Json): Json {
  const out: Json = {}
  if (full._note !== undefined) out._note = full._note
  for (const [exam, list] of Object.entries(full)) {
    if (exam === '_note' || !Array.isArray(list)) continue
    out[exam] = (list as Json[]).map((t) => pick(t, TASK_KEYS))
  }
  return out
}

/** What the committed files should be, given the full ones (keys as in --out layout). */
export function buildPublished(fullLedgers: Tree, fullTasks: string | undefined): Tree {
  const out: Tree = new Map()
  for (const [rel, text] of [...fullLedgers].sort(([a], [b]) => a.localeCompare(b))) out.set(rel, dump(publishLedger(JSON.parse(text) as Json)))
  if (fullTasks !== undefined) out.set('tasks.json', dump(publishTasks(JSON.parse(fullTasks) as Json)))
  return out
}

/** Problems that make a committed tree unfit to publish (source text present). */
export function assertClean(committed: Tree): string[] {
  const problems: string[] = []
  for (const [rel, text] of committed) {
    let data: Json
    try { data = JSON.parse(text) as Json } catch (e) { problems.push(`${rel}: invalid JSON (${(e as Error).message})`); continue }
    if (rel === 'tasks.json') {
      for (const [exam, list] of Object.entries(data)) {
        if (!Array.isArray(list)) continue
        for (const t of list as Json[]) {
          for (const k of Object.keys(t)) if (!(TASK_KEYS as readonly string[]).includes(k)) problems.push(`${rel}: ${exam} task ${String(t.id)} has key "${k}" (only ${TASK_KEYS.join(', ')} are committed)`)
        }
      }
      continue
    }
    for (const k of FORBIDDEN_LEDGER_KEYS) if (k in data) problems.push(`${rel}: has "${k}", which can hold source text`)
    for (const f of (Array.isArray(data.facts) ? data.facts : []) as Json[]) {
      for (const k of Object.keys(f)) if (!(FACT_KEYS as readonly string[]).includes(k)) problems.push(`${rel}: fact ${String(f.id)} has key "${k}" (only ${FACT_KEYS.join(', ')} are committed)`)
      if (f.point !== undefined && typeof f.point !== 'number') problems.push(`${rel}: fact ${String(f.id)} "point" must be a number (a reference id), not text`)
    }
  }
  return problems
}

/** Differences between what should be committed and what is. */
export function diffTrees(expected: Tree, actual: Tree): string[] {
  const out: string[] = []
  for (const [rel, text] of expected) {
    if (!actual.has(rel)) out.push(`${rel}: missing (run: node app/scripts/notes/publish-ledger.ts)`)
    else if (actual.get(rel) !== text) out.push(`${rel}: differs from the full copy (run: node app/scripts/notes/publish-ledger.ts)`)
  }
  for (const rel of actual.keys()) if (!expected.has(rel)) out.push(`${rel}: has no full copy in research/ (stale, or the full file is missing)`)
  return out
}

// ── disk ───────────────────────────────────────────────────────────────────
function readJsonTree(dir: string): Tree {
  const out: Tree = new Map()
  if (!existsSync(dir)) return out
  for (const p of (readdirSync(dir, { recursive: true }) as string[]).filter((x) => x.endsWith('.json')).sort()) out.set(p.split('\\').join('/'), readFileSync(join(dir, p), 'utf8'))
  return out
}
const withPrefix = (t: Tree, prefix: string): Tree => new Map([...t].map(([k, v]) => [prefix + k, v]))

export interface Paths { full: string; out: string }
export const fullExists = (p: Paths): boolean => existsSync(join(p.full, 'ledger'))

export function readFull(p: Paths): { ledgers: Tree; tasks: string | undefined } {
  const tasksFile = join(p.full, 'tasks.full.json')
  return { ledgers: withPrefix(readJsonTree(join(p.full, 'ledger')), 'ledger/'), tasks: existsSync(tasksFile) ? readFileSync(tasksFile, 'utf8') : undefined }
}
export function readCommitted(p: Paths): Tree {
  const out = withPrefix(readJsonTree(join(p.out, 'ledger')), 'ledger/')
  const tasks = join(p.out, 'tasks.json')
  if (existsSync(tasks)) out.set('tasks.json', readFileSync(tasks, 'utf8'))
  return out
}

/** Problems found by --check (empty when fine). */
export function checkCommitted(p: Paths): string[] {
  const committed = readCommitted(p)
  const problems = assertClean(committed)
  if (fullExists(p)) {
    const full = readFull(p)
    problems.push(...diffTrees(buildPublished(full.ledgers, full.tasks), committed))
  }
  return problems
}

// ── self-test ──────────────────────────────────────────────────────────────
function selfTest(): boolean {
  let ok = true
  const t = (name: string, pass: boolean) => { ok &&= pass; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`) }
  const fullLedger = {
    examCode: 'CCAR-F', taskId: '1.1',
    facts: [{ id: 'f1', claim: 'c', url: 'https://x.test/a', quote: 'verbatim source text here', checked: '2026-12-05', point: 0 }],
    reading: [{ url: 'https://x.test/a', title: 'A', why: 'w' }],
    gaps: ['g'], bankConflicts: ['b'], missing: ['m'], notes: 'n',
  }
  const fullTasks = { _note: 'n', 'CCAR-F': [{ id: '1.1', domainId: 'D1', title: 't', statement: 's', points: ['guide bullet'] }], 'CCAO-F': [{ id: '1.1', domainId: 'D1', title: 't', statement: 's' }] }
  const full: Tree = new Map([['ledger/ccar-f/1.1.json', JSON.stringify(fullLedger)]])
  const built = buildPublished(full, JSON.stringify(fullTasks))
  const text = [...built.values()].join('')
  t('published files carry no quote, gaps, notes or points', !/verbatim|"quote"|"gaps"|"notes"|"points"|guide bullet/.test(text))
  t('published ledger keeps id, claim, url, checked, point and reading', /"claim"/.test(built.get('ledger/ccar-f/1.1.json') ?? '') && /"point": 0/.test(text) && /"reading"/.test(text))
  t('tasks keep id, domainId, title, statement and _note', /"statement": "s"/.test(built.get('tasks.json') ?? '') && /"_note"/.test(built.get('tasks.json') ?? ''))
  t('output is deterministic', [...buildPublished(full, JSON.stringify(fullTasks))].join() === [...built].join())
  t('assertClean accepts published files', assertClean(built).length === 0)
  t('diffTrees accepts equal trees', diffTrees(built, new Map(built)).length === 0)
  const stale = new Map(built).set('ledger/ccar-f/1.1.json', '{}\n')
  t('diffTrees flags a stale committed file', diffTrees(built, stale).length === 1)
  const extra = new Map(built).set('ledger/ccar-f/9.9.json', '{}\n')
  t('diffTrees flags a committed file with no full copy', diffTrees(built, extra).length === 1)
  t('assertClean flags a quote', assertClean(new Map([['ledger/ccar-f/1.1.json', JSON.stringify(fullLedger)]])).some((m) => /quote/.test(m)))
  t('assertClean flags top-level notes/gaps', assertClean(new Map([['ledger/a/1.json', JSON.stringify({ facts: [], notes: 'x', gaps: [] })]])).length === 2)
  t('assertClean flags a textual point', assertClean(new Map([['ledger/a/1.json', JSON.stringify({ facts: [{ id: 'f1', point: 'text' }] })]])).length === 1)
  t('assertClean flags task points', assertClean(new Map([['tasks.json', JSON.stringify(fullTasks)]])).some((m) => /points/.test(m)))
  return ok
}

// ── main ───────────────────────────────────────────────────────────────────
function main(): void {
  const args = process.argv.slice(2)
  if (args.includes('--self-test')) process.exit(selfTest() ? 0 : 1)
  const opt = (name: string, dflt: string) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? resolve(args[i + 1]) : dflt }
  const paths: Paths = { full: opt('--full', DEFAULT_FULL), out: opt('--out', DEFAULT_OUT) }

  if (args.includes('--check')) {
    const problems = checkCommitted(paths)
    for (const p of problems) console.error(p)
    console.log(`publish-ledger --check: ${problems.length} problem(s)${fullExists(paths) ? '' : ' (no research/ledger here: only the no-quote, no-points assertion ran)'}`)
    process.exit(problems.length ? 1 : 0)
  }

  if (!fullExists(paths)) { console.error(`no full ledgers at ${join(paths.full, 'ledger')}; nothing to publish`); process.exit(1) }
  const full = readFull(paths)
  const built = buildPublished(full.ledgers, full.tasks)
  const committed = readCommitted(paths)
  let written = 0
  for (const [rel, text] of built) {
    if (committed.get(rel) === text) continue
    const file = join(paths.out, rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
    written++
  }
  let removed = 0
  for (const rel of committed.keys()) if (!built.has(rel) && rel.startsWith('ledger/')) { rmSync(join(paths.out, rel)); removed++ }
  console.log(`published ${built.size} file(s): ${written} written, ${removed} removed, ${built.size - written} unchanged`)
  if (full.tasks === undefined) console.log(`note: ${join(paths.full, 'tasks.full.json')} not found; tasks.json left as is`)
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) main()
