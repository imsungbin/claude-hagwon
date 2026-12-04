/**
 * Validate every question bank file (src/content/** /questions.*.json) against the content
 * contract in src/data/types.ts and the exam definitions in src/data/exams/*.ts.
 *
 * Run from the repo root (Node 26 runs .ts directly):
 *   node app/scripts/validate-content.ts
 * Exits 1 with a readable list of errors if anything fails.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ExamDefinition } from '../src/data/types.ts'
import { isOfficialUrl } from '../src/lib/refs.ts'

const APP = resolve(import.meta.dirname, '..')
const CONTENT = join(APP, 'src/content')
const EXAMS = join(APP, 'src/data/exams')

const LICENSES = new Set(['MIT', 'CC-BY-4.0', 'original'])
const STATUSES = new Set(['imported', 'verified', 'needs-fix'])
const LOCALES = new Set(['en', 'ko'])
const QUESTION_KEYS = new Set([
  'id', 'examCode', 'domainId', 'taskId', 'scenarioId', 'type', 'selectCount', 'stem', 'options',
  'correctOptionIds', 'explanation', 'optionRationales', 'refs', 'source', 'review',
])
const REF_KEYS = new Set(['url', 'title'])
/** At most this many official pages per question (the UI shows them under the explanation). */
const MAX_REFS = 3
const SOURCE_KEYS = new Set(['name', 'url', 'license', 'author', 'originalId'])
const REVIEW_KEYS = new Set(['status', 'notes'])

const errors: string[] = []
const warnings: string[] = []

// ── Exam definitions ────────────────────────────────────────────────────────
const exams = new Map<string, ExamDefinition>()
for (const f of readdirSync(EXAMS).filter((x) => /\.ts$/.test(x) && !x.endsWith('.d.ts')).sort()) {
  try {
    const mod = (await import(pathToFileURL(join(EXAMS, f)).href)) as Record<string, unknown>
    for (const v of Object.values(mod)) {
      if (isExam(v)) exams.set(v.code, v)
    }
  } catch (e) {
    warnings.push(`could not load exam definition ${f}: ${(e as Error).message}`)
  }
}
if (!exams.size) errors.push(`no exam definitions found in ${relative(process.cwd(), EXAMS)}`)
for (const [code, exam] of exams) {
  const weights = exam.domains.reduce((sum, d) => sum + d.weight, 0)
  if (weights !== 100) errors.push(`exam ${code}: domain weights sum to ${weights}, not 100`)
  if (!Number.isInteger(exam.questionCount) || exam.questionCount < 1) errors.push(`exam ${code}: questionCount must be a positive integer`)
  // Optional: items that count toward the score; the rest are unscored (e.g. CCAO-F 60 of 70).
  if (exam.scoredCount !== undefined && (!Number.isInteger(exam.scoredCount) || exam.scoredCount < 1 || exam.scoredCount > exam.questionCount))
    errors.push(`exam ${code}: scoredCount must be an integer from 1 to questionCount (${exam.questionCount})`)
}

function isExam(v: unknown): v is ExamDefinition {
  return !!v && typeof v === 'object' && typeof (v as ExamDefinition).code === 'string' && Array.isArray((v as ExamDefinition).domains)
}

// ── Question files ──────────────────────────────────────────────────────────
const files = (readdirSync(CONTENT, { recursive: true }) as string[])
  .filter((p) => /(^|[/\\])questions\.[^/\\]+\.json$/.test(p))
  .sort()
if (!files.length) errors.push(`no questions.*.json files under ${relative(process.cwd(), CONTENT)}`)

const seenIds = new Map<string, string>()
let total = 0
const perStatus: Record<string, number> = {}

for (const rel of files) {
  const path = join(CONTENT, rel)
  const where = relative(process.cwd(), path)
  let data: unknown
  try {
    data = JSON.parse(readFileSync(path, 'utf8'))
  } catch (e) {
    errors.push(`${where}: invalid JSON: ${(e as Error).message}`)
    continue
  }
  if (!Array.isArray(data)) {
    errors.push(`${where}: top level must be an array of questions`)
    continue
  }
  data.forEach((q, i) => {
    total++
    const id = isObj(q) && typeof q.id === 'string' ? q.id : `#${i}`
    const err = (msg: string) => errors.push(`${where} ${id}: ${msg}`)
    if (!isObj(q)) return err('question must be an object')

    for (const k of Object.keys(q)) if (!QUESTION_KEYS.has(k)) err(`unknown field "${k}"`)

    // id
    if (typeof q.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(q.id)) err('id must be a lowercase kebab-case string')
    else {
      const prev = seenIds.get(q.id)
      if (prev) err(`duplicate id (also in ${prev})`)
      seenIds.set(q.id, where)
    }

    // exam, domain, task, scenario
    const exam = typeof q.examCode === 'string' ? exams.get(q.examCode) : undefined
    if (typeof q.examCode !== 'string') err('examCode is required')
    else if (!exam) err(`examCode "${q.examCode}" has no exam definition`)
    else if (typeof q.id === 'string' && !q.id.startsWith(q.examCode.toLowerCase() + '-')) err(`id must start with "${q.examCode.toLowerCase()}-"`)
    if (typeof q.domainId !== 'string') err('domainId is required')
    else if (exam && !exam.domains.some((d) => d.id === q.domainId)) err(`domainId "${q.domainId}" is not a domain of ${exam.code}`)
    if (q.taskId !== undefined) {
      if (typeof q.taskId !== 'string' || !/^\d+\.\d+$/.test(q.taskId)) err('taskId must look like "1.3"')
      else if (typeof q.domainId === 'string' && /^D\d+$/.test(q.domainId) && q.taskId.split('.')[0] !== q.domainId.slice(1))
        err(`taskId ${q.taskId} does not belong to domain ${q.domainId}`)
    }
    if (q.scenarioId !== undefined) {
      if (typeof q.scenarioId !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(q.scenarioId)) err('scenarioId must be kebab-case')
      else if (exam && exam.scenarios.length && !exam.scenarios.some((s) => s.id === q.scenarioId))
        err(`scenarioId "${q.scenarioId}" is not a scenario of ${exam.code}`)
    }

    // text
    checkText(q.stem, 'stem', err)
    // An explanation may be empty only when the item is flagged "no-explanation" in review notes.
    const noExplanation = isObj(q.review) && typeof q.review.notes === 'string' && q.review.notes.includes('no-explanation')
    checkText(q.explanation, 'explanation', err, noExplanation)

    // options and answer
    const optionIds: string[] = []
    if (!Array.isArray(q.options) || q.options.length < 2) err('options must be an array of at least 2')
    else {
      q.options.forEach((o, oi) => {
        if (!isObj(o)) return err(`options[${oi}] must be an object`)
        for (const k of Object.keys(o)) if (k !== 'id' && k !== 'text') err(`options[${oi}] unknown field "${k}"`)
        if (typeof o.id !== 'string' || !o.id) err(`options[${oi}].id is required`)
        else if (optionIds.includes(o.id)) err(`option id "${o.id}" is not unique`)
        else optionIds.push(o.id)
        checkText(o.text, `options[${oi}].text`, err)
      })
    }
    if (q.type !== 'single' && q.type !== 'multiple') err('type must be "single" or "multiple"')
    if (typeof q.selectCount !== 'number' || !Number.isInteger(q.selectCount) || q.selectCount < 1) err('selectCount must be an integer >= 1')
    else {
      if (q.type === 'single' && q.selectCount !== 1) err(`type "single" needs selectCount 1, got ${q.selectCount}`)
      if (q.type === 'multiple' && q.selectCount < 2) err(`type "multiple" needs selectCount >= 2, got ${q.selectCount}`)
      if (optionIds.length && q.selectCount >= optionIds.length) err(`selectCount ${q.selectCount} must be less than the number of options (${optionIds.length})`)
    }
    if (!Array.isArray(q.correctOptionIds) || !q.correctOptionIds.every((c) => typeof c === 'string'))
      err('correctOptionIds must be an array of option ids')
    else {
      const c = q.correctOptionIds as string[]
      if (new Set(c).size !== c.length) err('correctOptionIds has duplicates')
      const missing = c.filter((x) => !optionIds.includes(x))
      if (missing.length) err(`correctOptionIds ${JSON.stringify(missing)} not among options ${JSON.stringify(optionIds)}`)
      if (typeof q.selectCount === 'number' && c.length !== q.selectCount)
        err(`correctOptionIds has ${c.length} id(s) but selectCount is ${q.selectCount}`)
    }
    if (q.optionRationales !== undefined) {
      if (!isObj(q.optionRationales)) err('optionRationales must be an object keyed by option id')
      else
        for (const [k, v] of Object.entries(q.optionRationales)) {
          if (!optionIds.includes(k)) err(`optionRationales key "${k}" is not an option id`)
          checkText(v, `optionRationales.${k}`, err)
        }
    }

    // refs (optional): official pages only
    if (q.refs !== undefined) {
      if (!Array.isArray(q.refs) || q.refs.length === 0) err('refs must be a non-empty array when present')
      else {
        if (q.refs.length > MAX_REFS) err(`refs has ${q.refs.length} items; at most ${MAX_REFS}`)
        const seen = new Set<string>()
        q.refs.forEach((r, ri) => {
          if (!isObj(r)) return err(`refs[${ri}] must be an object`)
          for (const k of Object.keys(r)) if (!REF_KEYS.has(k)) err(`refs[${ri}] unknown field "${k}"`)
          if (typeof r.title !== 'string' || !r.title.trim()) err(`refs[${ri}].title is required`)
          const host = (() => {
            try {
              return typeof r.url === 'string' && r.url.startsWith('https://') ? new URL(r.url).hostname : ''
            } catch {
              return ''
            }
          })()
          if (!host) err(`refs[${ri}].url must be an https URL`)
          else if (!isOfficialUrl(r.url)) err(`refs[${ri}].url host ${host} is not an official documentation host (src/lib/refs.ts)`)
          if (typeof r.url === 'string') {
            if (seen.has(r.url)) err(`refs[${ri}].url is listed twice`)
            seen.add(r.url)
          }
        })
      }
    }

    // source
    if (!isObj(q.source)) err('source is required')
    else {
      const s = q.source
      for (const k of Object.keys(s)) if (!SOURCE_KEYS.has(k)) err(`source: unknown field "${k}"`)
      if (typeof s.name !== 'string' || !s.name.trim()) err('source.name is required')
      if (typeof s.url !== 'string' || !/^https:\/\/\S+$/.test(s.url)) err('source.url must be an https URL')
      if (typeof s.license !== 'string' || !LICENSES.has(s.license)) err(`source.license must be one of ${[...LICENSES].join(', ')}; got ${JSON.stringify(s.license)}`)
      if (typeof s.author !== 'string' || !s.author.trim()) err('source.author is required')
      if (s.originalId !== undefined && typeof s.originalId !== 'string') err('source.originalId must be a string')
    }

    // review
    if (!isObj(q.review)) err('review is required')
    else {
      for (const k of Object.keys(q.review)) if (!REVIEW_KEYS.has(k)) err(`review: unknown field "${k}"`)
      if (typeof q.review.status !== 'string' || !STATUSES.has(q.review.status)) err(`review.status must be one of ${[...STATUSES].join(', ')}`)
      else perStatus[q.review.status] = (perStatus[q.review.status] ?? 0) + 1
      if (q.review.notes !== undefined && typeof q.review.notes !== 'string') err('review.notes must be a string')
    }
  })
}

for (const [code, exam] of exams) if (!exam.scenarios.length) warnings.push(`${code} defines no scenarios, so scenarioId values were not checked`)

for (const w of warnings) console.warn(`warning: ${w}`)
if (errors.length) {
  console.error(`\n${errors.length} error(s) in ${files.length} file(s):`)
  for (const e of errors.slice(0, 200)) console.error(`  ✗ ${e}`)
  if (errors.length > 200) console.error(`  … and ${errors.length - 200} more`)
  process.exit(1)
}
console.log(
  `✓ ${total} questions in ${files.length} file(s) valid (` +
    Object.entries(perStatus).map(([k, v]) => `${k}: ${v}`).join(', ') +
    `); exams: ${[...exams.keys()].join(', ')}`,
)

// ── helpers ─────────────────────────────────────────────────────────────────
function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function checkText(v: unknown, field: string, err: (m: string) => void, allowEmpty = false): void {
  if (!isObj(v)) return err(`${field} must be a localized text object`)
  if (typeof v.en !== 'string' || (!allowEmpty && !v.en.trim())) err(`${field}.en is required`)
  for (const [k, t] of Object.entries(v)) {
    if (!LOCALES.has(k)) err(`${field}: unknown locale "${k}"`)
    else if (typeof t !== 'string') err(`${field}.${k} must be a string`)
  }
}
