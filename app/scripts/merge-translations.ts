/**
 * Fold Korean overlays (src/content/<exam>/i18n/ko/chunk-*.json) into the question files as `ko` fields.
 *
 *   node app/scripts/merge-translations.ts                 validate overlays, merge, write, run validate-content
 *   node app/scripts/merge-translations.ts --check         validate overlays and report ko coverage; writes nothing
 *   node app/scripts/merge-translations.ts --check --chunk 2   same, validating only i18n/ko/chunk-2.json
 *   node app/scripts/merge-translations.ts --exam ccao-f --check   any of the above for another exam (default ccar-f)
 *
 * Merging is idempotent and writes keys in a fixed order. Overlay review.status replaces the question's
 * status; overlay review.notes is appended as "ko-review: …" (any earlier ko-review note is replaced).
 * Optional overlay domainId / taskId replace the question's (reviewers correcting a domain mapping).
 * Nothing is written if any overlay is invalid.
 */
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import type { LocalizedText, Question } from '../src/data/types.ts'
import { examArg, loadExamDefinition, loadOverlays, loadQuestionFiles, rel, validateOverlays, type KoOverlayEntry } from './i18n/overlay.ts'

const KO_NOTE = 'ko-review: '
/** Matches a previously merged ko-review note (always last), with its separator. */
const KO_NOTE_RE = /(?:^| \| )ko-review: [\s\S]*$/

const { values } = parseArgs({
  options: { exam: { type: 'string' }, check: { type: 'boolean', default: false }, chunk: { type: 'string', multiple: true } },
})
const exam = examArg(values.exam)

const files = loadQuestionFiles(exam)
const byId = new Map<string, Question>()
for (const f of files) for (const q of f.questions) byId.set(q.id, q)

const { overlays, errors: loadErrors } = loadOverlays(values.chunk?.map((k) => `chunk-${k}.json`), exam)
const needsExam = overlays.some((o) => Object.values(o.data).some((e) => e && typeof e === 'object' && 'domainId' in e))
const errors = [...loadErrors, ...validateOverlays(overlays, byId, needsExam ? await loadExamDefinition(exam) : undefined)]
const entries = new Map<string, KoOverlayEntry>()
for (const o of overlays) for (const [id, e] of Object.entries(o.data)) entries.set(id, e)

if (errors.length) {
  console.error(`${errors.length} overlay error(s):`)
  for (const e of errors.slice(0, 200)) console.error(`  ✗ ${e}`)
  if (errors.length > 200) console.error(`  … and ${errors.length - 200} more`)
}
console.log(`overlays: ${overlays.map((o) => `${rel(o.path)} (${Object.keys(o.data).length})`).join(', ') || 'none'}`)

if (values.check) {
  report('in question files now', [...byId.values()])
  const merged = [...byId.values()].map((q) => (entries.has(q.id) ? apply(q, entries.get(q.id)!) : q))
  report('after merging these overlays', merged)
  process.exit(errors.length ? 1 : 0)
}
if (errors.length) {
  console.error('nothing written')
  process.exit(1)
}

let changed = 0
for (const f of files) {
  const next = f.questions.map((q) => canonical(entries.has(q.id) ? apply(q, entries.get(q.id)!) : q))
  const text = JSON.stringify(next, null, 2) + '\n'
  const before = JSON.stringify(f.questions, null, 2) + '\n'
  if (text !== before) {
    writeFileSync(f.path, text)
    changed++
  }
}
console.log(`merged ${entries.size} translation(s); ${changed} question file(s) changed`)
report('coverage', loadQuestionFiles(exam, true).flatMap((f) => f.questions))

const v = spawnSync(process.execPath, [join(import.meta.dirname, 'validate-content.ts')], { stdio: 'inherit' })
if (changed) console.log('question files changed: refresh the precounted bank stats with `UPDATE_BANK_STATS=1 pnpm test src/bank/stats.test.ts` (from app/)')
process.exit(v.status ?? 1)

// ── helpers ─────────────────────────────────────────────────────────────────

function ko(t: LocalizedText, value: string): LocalizedText {
  return { en: t.en, ko: value }
}

function apply(q: Question, e: KoOverlayEntry): Question {
  const base = (q.review.notes ?? '').replace(KO_NOTE_RE, '')
  const koNote = e.review.notes?.trim() ? `${KO_NOTE}${e.review.notes.trim()}` : ''
  const notes = base && koNote ? `${base} | ${koNote}` : base || koNote
  return {
    ...q,
    ...(e.domainId !== undefined ? { domainId: e.domainId } : {}),
    ...(e.taskId !== undefined ? { taskId: e.taskId } : {}),
    stem: ko(q.stem, e.stem),
    options: q.options.map((o) => ({ ...o, text: ko(o.text, e.options[o.id]!) })),
    explanation: ko(q.explanation, e.explanation),
    ...(q.optionRationales
      ? { optionRationales: Object.fromEntries(Object.entries(q.optionRationales).map(([id, t]) => [id, ko(t, e.optionRationales![id]!)])) }
      : {}),
    review: { status: e.review.status, ...(notes ? { notes } : {}) },
  }
}

/** Rebuild a question with the contract's key order so output is byte-stable. */
function canonical(q: Question): Question {
  const lt = (t: LocalizedText): LocalizedText => ({ en: t.en, ...(t.ko !== undefined ? { ko: t.ko } : {}) })
  return {
    id: q.id,
    examCode: q.examCode,
    domainId: q.domainId,
    ...(q.taskId !== undefined ? { taskId: q.taskId } : {}),
    ...(q.scenarioId !== undefined ? { scenarioId: q.scenarioId } : {}),
    type: q.type,
    selectCount: q.selectCount,
    stem: lt(q.stem),
    options: q.options.map((o) => ({ id: o.id, text: lt(o.text) })),
    correctOptionIds: q.correctOptionIds,
    explanation: lt(q.explanation),
    ...(q.optionRationales ? { optionRationales: Object.fromEntries(Object.entries(q.optionRationales).map(([k, t]) => [k, lt(t)])) } : {}),
    ...(q.refs ? { refs: q.refs.map((r) => ({ url: r.url, title: r.title })) } : {}),
    source: {
      name: q.source.name,
      url: q.source.url,
      license: q.source.license,
      author: q.source.author,
      ...(q.source.originalId !== undefined ? { originalId: q.source.originalId } : {}),
    },
    review: { status: q.review.status, ...(q.review.notes !== undefined ? { notes: q.review.notes } : {}) },
  }
}

function report(label: string, qs: Question[]): void {
  const has = (t?: LocalizedText) => !!t?.ko?.trim()
  const all = qs.length
  const pool = qs.filter((q) => q.review.status !== 'needs-fix').length
  const c = {
    stem: qs.filter((q) => has(q.stem)).length,
    options: qs.filter((q) => q.options.every((o) => has(o.text))).length,
    explanation: qs.filter((q) => has(q.explanation)).length,
    optionRationales: qs.filter((q) => q.optionRationales && Object.values(q.optionRationales).every(has)).length,
    complete: qs.filter((q) => has(q.stem) && has(q.explanation) && q.options.every((o) => has(o.text)) && Object.values(q.optionRationales ?? {}).every(has)).length,
  }
  const withRat = qs.filter((q) => q.optionRationales).length
  const status: Record<string, number> = {}
  for (const q of qs) status[q.review.status] = (status[q.review.status] ?? 0) + 1
  console.log(
    `ko coverage (${label}), ${all} questions, ${pool} not needs-fix:\n` +
      `  stem ${c.stem}/${all} · options ${c.options}/${all} · explanation ${c.explanation}/${all} · ` +
      `optionRationales ${c.optionRationales}/${withRat} · fully translated ${c.complete}/${all}\n` +
      `  status: ${Object.entries(status).map(([k, v]) => `${k} ${v}`).join(', ')}`,
  )
}
