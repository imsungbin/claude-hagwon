/**
 * Add the questions we write ourselves to `src/content/<exam>/questions.own.json`.
 *
 *   node scripts/add-own-questions.ts --exam ccar-f --dir <folder> [--task 1.1,4.6] [--prune] [--check]
 *
 * `<folder>` holds one `<task>.json` per task (or `<folder>/<exam>/<task>.json`): an array of questions without
 * ids, with Korean in the file and `refs` as fact ids. Shape and rules: scripts/lib/ownQuestions.ts and README.md.
 * Everything is validated first; nothing is written when anything fails (`--check` never writes). Ids are
 * `<exam>-own-NNNN` and stable: a question is recognised by its English stem, so re-running with the same
 * input changes nothing, and editing a stem makes a new question unless the old one is dropped with `--prune`
 * (which removes existing questions of the given tasks that the input no longer contains).
 *
 * These questions need no Korean overlay and are never rewritten by merge-translations.ts or the importers.
 * After writing, the precounted bank stats are refreshed and the content validator runs.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import type { Question } from '../src/data/types.ts'
import { examArg, examPaths, loadExamDefinition, loadQuestionFiles, OWN_SLUG } from './i18n/overlay.ts'
import { ledgerLoader, loadExtraTitles } from './lib/ledger.ts'
import { checkOwnFile, mergeOwn, normStem, type OwnCtx, type OwnDraft } from './lib/ownQuestions.ts'

const { values } = parseArgs({
  options: { exam: { type: 'string' }, dir: { type: 'string' }, task: { type: 'string' }, check: { type: 'boolean', default: false }, prune: { type: 'boolean', default: false } },
})
const exam = examArg(values.exam)
if (!values.dir) {
  console.error('usage: node scripts/add-own-questions.ts --exam <ccar-f|ccao-f> --dir <folder of <task>.json> [--task 1.1,4.6] [--prune] [--check]')
  process.exit(2)
}
let dir = resolve(values.dir)
if (existsSync(join(dir, exam))) dir = join(dir, exam)
const only = values.task ? new Set(values.task.split(',')) : undefined
const taskKey = (t: string) => t.split('.').map(Number)
const tasks = readdirSync(dir)
  .filter((f) => /^\d+\.\d+\.json$/.test(f))
  .map((f) => f.replace(/\.json$/, ''))
  .filter((t) => !only || only.has(t))
  .sort((a, b) => taskKey(a)[0]! - taskKey(b)[0]! || taskKey(a)[1]! - taskKey(b)[1]!)
if (!tasks.length) {
  console.error(`no <task>.json files in ${dir}`)
  process.exit(2)
}

const ownPath = join(examPaths(exam).bank, `questions.${OWN_SLUG}.json`)
const existing = existsSync(ownPath) ? (JSON.parse(readFileSync(ownPath, 'utf8')) as Question[]) : []
const bankStems = new Map<string, string>()
for (const f of loadQuestionFiles(exam)) for (const q of f.questions) bankStems.set(normStem(q.stem.en), q.id)
const ctx: OwnCtx = { exam, examDef: await loadExamDefinition(exam), ledger: ledgerLoader(exam), extraTitles: loadExtraTitles(), bankStems }

let errors = 0
const drafts: OwnDraft[] = []
const untitled = new Set<string>()
const stemsSeen = new Map<string, string>()
for (const task of tasks) {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(join(dir, `${task}.json`), 'utf8'))
  } catch (e) {
    console.error(`✗ ${task}: invalid JSON: ${(e as Error).message}`)
    errors++
    continue
  }
  const c = checkOwnFile(ctx, task, raw)
  for (const m of c.errors) console.error(`✗ ${m}`)
  for (const m of c.warnings) console.log(`! ${m}`)
  errors += c.errors.length
  for (const u of c.untitled) untitled.add(u)
  for (const d of c.drafts) {
    const n = normStem(d.stem.en)
    const other = stemsSeen.get(n)
    if (other) { console.error(`✗ ${task}: a stem repeats one in ${other}`); errors++ }
    else stemsSeen.set(n, task)
    drafts.push(d)
  }
}
if (untitled.size) {
  console.error(`${untitled.size} ref page(s) have no known title (add them to scripts/notes/ref-titles.json):`)
  for (const u of untitled) console.error(`  ${u}`)
  errors++
}
const r = mergeOwn(exam, existing, drafts, values.prune)
for (const m of r.errors) console.error(`✗ ${m}`)
errors += r.errors.length
console.log(
  `${drafts.length} question(s) in ${tasks.length} file(s): ${r.added.length} new, ${r.updated.length} changed, ${r.unchanged.length} unchanged` +
    (r.removed.length ? `, ${r.removed.length} removed` : ''),
)
if (r.orphans.length) console.log(`! ${r.orphans.length} existing question(s) of these tasks are not in the input and are kept (use --prune to drop them): ${r.orphans.join(', ')}`)
if (errors) {
  console.error(`${errors} problem(s); nothing written`)
  process.exit(1)
}
if (values.check) {
  console.log('checked; nothing written')
  process.exit(0)
}

const text = JSON.stringify(r.questions, null, 2) + '\n'
if (!existsSync(ownPath) || readFileSync(ownPath, 'utf8') !== text) {
  writeFileSync(ownPath, text)
  console.log(`wrote ${ownPath} (${r.questions.length} question(s))`)
  const s = spawnSync('pnpm', ['test', 'src/bank/stats.test.ts'], { cwd: join(import.meta.dirname, '..'), stdio: 'inherit', env: { ...process.env, UPDATE_BANK_STATS: '1' } })
  if (s.status !== 0) process.exit(s.status ?? 1)
} else console.log('nothing changed')
const v = spawnSync(process.execPath, [join(import.meta.dirname, 'validate-content.ts')], { stdio: 'inherit' })
process.exit(v.status ?? 1)
