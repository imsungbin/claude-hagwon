/**
 * Apply writers' batch files (one `<task>.json` per task, plus `none.json` for questions without a task) to the question bank.
 *
 *   node scripts/apply-explanations.ts --exam ccar-f --dir <folder> [--task 1.1,1.2] [--check] [--flags <file>]
 *   node scripts/apply-explanations.ts --exam ccar-f --resolutions <file.json> [--check] [--report <file>]
 *
 * `--resolutions` applies a resolver's decisions on flagged questions (scripts/lib/resolutions.ts): it may replace
 * existing English text and set needs-fix, never change a stem, option or key. Every English change is printed in full.
 *
 * Run from app/ with Node 26. `--dir` holds the batch files (or a folder named after the exam that holds them).
 * `--check` validates and writes nothing. Without it, the script validates every file first and writes only when all
 * pass, then: Korean text -> src/content/<exam>/i18n/ko/chunk-*.json; English rationales and `refs` ->
 * scripts/import-<exam>/data/review.json (and the bank, because the importer cannot be re-run here); then
 * scripts/merge-translations.ts so the bank files match. Idempotent. All `flag`s go to one report (default
 * <dir>/flags.json). Batch shape and checks: scripts/lib/explanations.ts.
 *
 * A fact's page title comes from the task's concept note (`refs`), else the ledger's `reading`, else
 * scripts/notes/ref-titles.json ({ "<url without .md>": "<title>" }). Titles are never invented: a ref with no
 * known title is reported, and blocks writing.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { applyPlan, checkBatch, urlKey, type Checked, type Ctx, type LedgerInfo, type State } from './lib/explanations.ts'
import type { PatchEntry } from './lib/review-patch.ts'
import { examArg, examPaths, loadOverlays, loadQuestionFiles, type KoOverlayEntry } from './i18n/overlay.ts'

const HERE = import.meta.dirname
const { values } = parseArgs({
  options: {
    exam: { type: 'string' },
    dir: { type: 'string' },
    task: { type: 'string' },
    check: { type: 'boolean', default: false },
    flags: { type: 'string' },
    resolutions: { type: 'string' },
    report: { type: 'string' },
  },
})
const exam = examArg(values.exam)
if (!values.dir === !values.resolutions) {
  console.error('give exactly one of --dir <folder with <task>.json files> and --resolutions <file.json>')
  process.exit(2)
}
let dir = resolve(values.dir ?? '.')
if (values.dir && existsSync(join(dir, exam))) dir = join(dir, exam)
const only = values.task ? new Set(values.task.split(',')) : undefined

const files = values.dir
  ? readdirSync(dir)
      .filter((f) => /^(?:\d+\.\d+|none)\.json$/.test(f))
      .map((f) => f.replace(/\.json$/, ''))
      .filter((t) => !only || only.has(t))
      .sort((a, b) => (a === 'none' ? 1 : b === 'none' ? -1 : Number(a.split('.')[0]) - Number(b.split('.')[0]) || Number(a.split('.')[1]) - Number(b.split('.')[1])))
  : []
if (values.dir && !files.length) {
  console.error(`no <task>.json files in ${dir}`)
  process.exit(2)
}

// ── load ─────────────────────────────────────────────────────────────────────
const qfiles = loadQuestionFiles(exam)
const questions = new Map(qfiles.flatMap((f) => f.questions).map((q) => [q.id, q]))
const overlays = loadOverlays(undefined, exam)
if (overlays.errors.length) {
  for (const e of overlays.errors) console.error(`✗ ${e}`)
  process.exit(1)
}
const overlay: Record<string, KoOverlayEntry> = {}
for (const o of overlays.overlays) Object.assign(overlay, o.data)
const reviewPath = join(HERE, `import-${exam}/data/review.json`)
const reviewOriginal = existsSync(reviewPath) ? readFileSync(reviewPath, 'utf8') : '{}\n'
const review = JSON.parse(reviewOriginal) as Record<string, PatchEntry>
const titlesPath = join(HERE, 'notes/ref-titles.json')
const extraTitles = new Map(Object.entries(existsSync(titlesPath) ? (JSON.parse(readFileSync(titlesPath, 'utf8')) as Record<string, string>) : {}).map(([u, t]) => [urlKey(u), t]))

const ledgerCache = new Map<string, LedgerInfo | undefined>()
function ledger(task: string): LedgerInfo | undefined {
  if (ledgerCache.has(task)) return ledgerCache.get(task)
  const f = join(HERE, 'notes/ledger', exam, `${task}.json`)
  let info: LedgerInfo | undefined
  if (existsSync(f)) {
    const d = JSON.parse(readFileSync(f, 'utf8')) as { facts?: { id: string; url?: string }[]; reading?: { url?: string; title?: string }[] }
    const titles = new Map<string, string>()
    const note = join(examPaths(exam).bank, 'notes', `${task}.ko.md`)
    if (existsSync(note)) {
      const fm = /^---\n([\s\S]*?)\n---/.exec(readFileSync(note, 'utf8'))?.[1] ?? ''
      for (const m of fm.matchAll(/-\s+url:\s*(\S+)\s*\n\s+title:\s*(.+)/g)) titles.set(urlKey(m[1]!), m[2]!.trim().replace(/^"(.*)"$/, '$1'))
    }
    for (const r of d.reading ?? []) if (r.url && r.title && !titles.has(urlKey(r.url))) titles.set(urlKey(r.url), r.title)
    info = { facts: new Map((d.facts ?? []).filter((x) => x.url).map((x) => [x.id, x.url!])), titles }
  }
  ledgerCache.set(task, info)
  return info
}
const ctx: Ctx = { exam, questions, ledger, extraTitles }

if (values.resolutions) await runResolutions()

// ── validate every file before writing anything ──────────────────────────────
const checked = new Map<string, Checked>()
let errors = 0
let warnings = 0
const untitled = new Set<string>()
for (const task of files) {
  let batch: unknown
  try {
    batch = JSON.parse(readFileSync(join(dir, `${task}.json`), 'utf8'))
  } catch (e) {
    console.error(`✗ ${task}: invalid JSON: ${(e as Error).message}`)
    errors++
    continue
  }
  const c = checkBatch(ctx, task, batch, review)
  checked.set(task, c)
  for (const e of c.errors) console.error(`✗ ${e}`)
  for (const w of c.warnings) console.warn(`! ${w}`)
  for (const q of c.plans) if (!overlay[q.id]) { console.error(`✗ ${task} ${q.id}: no Korean overlay entry; translate the question first`); errors++ }
  errors += c.errors.length
  warnings += c.warnings.length
  c.untitled.forEach((u) => untitled.add(u))
}
if (untitled.size) {
  console.error(`${untitled.size} ref page(s) have no known title (add them to scripts/notes/ref-titles.json):`)
  for (const u of untitled) console.error(`  ${u}`)
}
const enEdits = [...checked.values()].flatMap((c) => c.enEdits)
const flags = [...checked.entries()].flatMap(([task, c]) => c.plans.filter((p) => p.flag).map((p) => ({ exam, task, id: p.id, flag: p.flag! })))
console.log(`checked ${files.length} file(s): ${errors} error(s), ${warnings} warning(s), ${untitled.size} untitled ref page(s), ${flags.length} flag(s)`)
if (values.check) {
  for (const x of enEdits) console.log(`en.explanation ${x}`)
  for (const f of flags) console.log(`flag ${f.id}: ${f.flag}`)
  process.exit(errors || untitled.size ? 1 : 0)
}
if (errors || untitled.size) {
  console.error('nothing written')
  process.exit(1)
}

// ── apply ────────────────────────────────────────────────────────────────────
const state: State = { questions, overlay, review }
let totalChanged = 0
for (const [task, c] of checked) {
  let updated = 0
  let enAdded = 0
  let refsSet = 0
  for (const p of c.plans) {
    if (applyPlan(state, p)) updated++
    enAdded += Object.keys(p.enAdd).length
    if (p.refs.length) refsSet++
  }
  totalChanged += updated
  console.log(`${task}: ${c.plans.length} question(s), ${updated} changed, ${enAdded} English rationale(s) given, ${refsSet} with refs, ${c.plans.filter((p) => p.flag).length} flag(s)`)
}

writeAll()
const flagsPath = resolve(values.flags ?? join(dir, 'flags.json'))
writeFileSync(flagsPath, JSON.stringify(flags, null, 2) + '\n')
console.log(`flags: ${flags.length} -> ${flagsPath}`)
for (const x of enEdits) console.log(`en.explanation ${x}`)

const m = spawnSync(process.execPath, [join(HERE, 'merge-translations.ts'), '--exam', exam], { stdio: 'inherit' })
if (m.status !== 0) process.exit(m.status ?? 1)
console.log(totalChanged ? 'done; refresh the precounted bank stats if counts changed (UPDATE_BANK_STATS=1 pnpm test src/bank/stats.test.ts)' : 'nothing changed')

async function runResolutions(): Promise<never> {
  const { applyResolution, checkResolutions } = await import('./lib/resolutions.ts')
  const file = resolve(values.resolutions!)
  let data: unknown
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    console.error(`✗ ${file}: invalid JSON: ${(e as Error).message}`)
    process.exit(1)
  }
  const c = checkResolutions(ctx, data, review)
  for (const e of c.errors) console.error(`✗ ${e}`)
  for (const w of c.warnings) console.warn(`! ${w}`)
  for (const p of c.plans) if (!overlay[p.id]) { console.error(`✗ ${p.id}: no Korean overlay entry; translate the question first`); c.errors.push(p.id) }
  if (c.untitled.length) {
    console.error(`${new Set(c.untitled).size} ref page(s) have no known title (add them to scripts/notes/ref-titles.json):`)
    for (const u of new Set(c.untitled)) console.error(`  ${u}`)
  }
  console.log(`checked ${c.plans.length + c.errors.length} resolution(s): ${c.errors.length} error(s), ${c.warnings.length} warning(s), ${new Set(c.untitled).size} untitled ref page(s)`)
  // dry run in memory first: shows every English change, and proves the whole file applies before anything is written
  const state: State = { questions, overlay, review }
  if (c.errors.length || c.untitled.length) {
    console.error('nothing written')
    process.exit(1)
  }
  const english: string[] = []
  const statuses: string[] = []
  let changed = 0
  for (const p of c.plans) {
    const r = applyResolution(state, p)
    if (r.changed) changed++
    english.push(...r.english)
    if (p.needsFix) statuses.push(`${p.id} needs-fix: ${p.needsFix}`)
  }
  console.log(`${c.plans.length} question(s), ${changed} changed, ${english.length} English change(s), ${statuses.length} needs-fix`)
  for (const x of english) console.log(`\n${x}`)
  for (const x of statuses) console.log(`\n${x}`)
  const reportPath = resolve(values.report ?? join(file, '..', 'resolutions-report.json'))
  if (values.check) process.exit(0)

  writeAll()
  writeFileSync(reportPath, JSON.stringify({ english, statuses }, null, 2) + '\n')
  const m = spawnSync(process.execPath, [join(HERE, 'merge-translations.ts'), '--exam', exam], { stdio: 'inherit' })
  if (m.status !== 0) process.exit(m.status ?? 1)
  if (changed) {
    const t = spawnSync('pnpm', ['test', 'src/bank/stats.test.ts'], { cwd: resolve(HERE, '..'), stdio: 'inherit', env: { ...process.env, UPDATE_BANK_STATS: '1' } })
    if (t.status !== 0) process.exit(t.status ?? 1)
  }
  process.exit(0)
}

function writeAll(): void {
  const reviewText = JSON.stringify(review, null, 1) + '\n'
  if (reviewText !== reviewOriginal) writeFileSync(reviewPath, reviewText)
  for (const o of overlays.overlays) {
    const text = JSON.stringify(o.data, null, 2) + '\n'
    if (text !== readFileSync(o.path, 'utf8')) writeFileSync(o.path, text)
  }
  for (const f of qfiles) {
    const text = JSON.stringify(f.questions, null, 2) + '\n'
    if (text !== readFileSync(f.path, 'utf8')) writeFileSync(f.path, text)
  }
}
