/**
 * Split a question bank into translation work chunks.
 *
 *   node app/scripts/i18n-chunks.ts [--exam ccar-f] --chunks 4 --emit <k>     (k = 1..N; or --emit all)
 *   node app/scripts/i18n-chunks.ts --exam ccao-f --chunks 6 --emit all
 *
 * Takes every question of the exam (`--exam`, lower-case code, default ccar-f) whose review.status is not
 * "needs-fix", in a stable order (file slug, then id), splits it into N contiguous chunks of near-equal size, and
 * writes chunk k as an English-only work file to src/content/<exam>/i18n/work/chunk-<k>.json. The translator for
 * chunk k writes i18n/ko/chunk-<k>.json.
 *
 * Each work item carries the question's current domainId and taskId. With --notes (the default for every exam
 * except ccar-f, whose existing chunks predate it) it also carries review.notes as `notes`, so reviewers see how
 * the domain was mapped and can correct it with `domainId` / `taskId` in the overlay. --no-notes turns it off.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { DEFAULT_EXAM, examArg, examPaths, loadQuestionFiles, rel } from './i18n/overlay.ts'

const { values } = parseArgs({
  options: {
    exam: { type: 'string' },
    chunks: { type: 'string' },
    emit: { type: 'string' },
    notes: { type: 'boolean' },
    'no-notes': { type: 'boolean' },
  },
})
const exam = examArg(values.exam)
const { workDir, koDir } = examPaths(exam)
const withNotes = values['no-notes'] ? false : (values.notes ?? exam !== DEFAULT_EXAM)
const n = Number(values.chunks)
if (!Number.isInteger(n) || n < 1 || !values.emit) {
  console.error('usage: node app/scripts/i18n-chunks.ts [--exam <code>] --chunks <N> --emit <k|all> [--notes|--no-notes]')
  process.exit(2)
}
const targets = values.emit === 'all' ? Array.from({ length: n }, (_, i) => i + 1) : [Number(values.emit)]
if (targets.some((k) => !Number.isInteger(k) || k < 1 || k > n)) {
  console.error(`--emit must be between 1 and ${n}, or "all"`)
  process.exit(2)
}

const pool = loadQuestionFiles(exam)
  .flatMap((f) => [...f.questions].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)))
  .filter((q) => q.review.status !== 'needs-fix')

mkdirSync(workDir, { recursive: true })
for (const k of targets) {
  const start = Math.floor(((k - 1) * pool.length) / n)
  const end = Math.floor((k * pool.length) / n)
  const qs = pool.slice(start, end).map((q) => ({
    id: q.id,
    domainId: q.domainId,
    ...(q.taskId ? { taskId: q.taskId } : {}),
    ...(withNotes && q.review.notes ? { notes: q.review.notes } : {}),
    type: q.type,
    selectCount: q.selectCount,
    stem: q.stem.en,
    options: q.options.map((o) => ({ id: o.id, en: o.text.en })),
    correctOptionIds: q.correctOptionIds,
    explanation: q.explanation.en,
    ...(q.optionRationales ? { optionRationales: Object.fromEntries(Object.entries(q.optionRationales).map(([id, t]) => [id, t.en])) } : {}),
  }))
  const out = join(workDir, `chunk-${k}.json`)
  const work = {
    chunk: k,
    chunks: n,
    overlay: rel(join(koDir, `chunk-${k}.json`)),
    count: qs.length,
    firstId: qs[0]?.id,
    lastId: qs[qs.length - 1]?.id,
    questions: qs,
  }
  writeFileSync(out, JSON.stringify(work, null, 1) + '\n')
  console.log(`chunk ${k}/${n}: ${qs.length} questions (${work.firstId} … ${work.lastId}) → ${rel(out)}`)
}
