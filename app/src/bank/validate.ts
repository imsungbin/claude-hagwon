import type { ExamDefinition, LocalizedText, Question } from '../data/types'

/**
 * Hand-written runtime validator for `Question` (see src/data/types.ts).
 * No schema library: the contract is small and a validator this size is easier to
 * audit than a dependency. Returns human-readable problems; empty = valid.
 */

const LICENSES = new Set(['MIT', 'CC-BY-4.0', 'original'])
const STATUSES = new Set(['imported', 'verified', 'needs-fix'])

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x)
const isStr = (x: unknown): x is string => typeof x === 'string'
const nonEmpty = (x: unknown): x is string => isStr(x) && x.trim().length > 0

function checkLocalized(x: unknown, path: string, problems: string[]): x is LocalizedText {
  if (!isObj(x)) {
    problems.push(`${path}: expected { en, ko? }`)
    return false
  }
  if (!nonEmpty(x.en)) problems.push(`${path}.en: required non-empty string`)
  if (x.ko !== undefined && !isStr(x.ko)) problems.push(`${path}.ko: must be a string when present`)
  return true
}

export function validateQuestion(x: unknown, exam?: ExamDefinition): string[] {
  const p: string[] = []
  if (!isObj(x)) return ['not an object']

  if (!nonEmpty(x.id)) p.push('id: required')
  if (!nonEmpty(x.examCode)) p.push('examCode: required')
  else if (exam && x.examCode !== exam.code) p.push(`examCode: "${x.examCode}" is not ${exam.code}`)

  if (!nonEmpty(x.domainId)) p.push('domainId: required')
  else if (exam && !exam.domains.some((d) => d.id === x.domainId)) p.push(`domainId: unknown "${x.domainId}"`)

  if (x.taskId !== undefined && !isStr(x.taskId)) p.push('taskId: must be a string')
  if (x.scenarioId !== undefined && !isStr(x.scenarioId)) p.push('scenarioId: must be a string')

  if (x.type !== 'single' && x.type !== 'multiple') p.push('type: must be "single" or "multiple"')

  checkLocalized(x.stem, 'stem', p)
  checkLocalized(x.explanation, 'explanation', p)

  const optionIds: string[] = []
  if (!Array.isArray(x.options) || x.options.length < 2) {
    p.push('options: need at least 2')
  } else {
    x.options.forEach((o, i) => {
      if (!isObj(o) || !nonEmpty(o.id)) {
        p.push(`options[${i}].id: required`)
        return
      }
      if (optionIds.includes(o.id)) p.push(`options[${i}].id: duplicate "${o.id}"`)
      optionIds.push(o.id)
      checkLocalized(o.text, `options[${i}].text`, p)
    })
  }

  const sc = x.selectCount
  if (typeof sc !== 'number' || !Number.isInteger(sc) || sc < 1) {
    p.push('selectCount: positive integer required')
  } else {
    if (x.type === 'single' && sc !== 1) p.push('selectCount: must be 1 for single')
    if (x.type === 'multiple' && sc < 2) p.push('selectCount: must be ≥ 2 for multiple')
    if (optionIds.length > 0 && sc >= optionIds.length) p.push('selectCount: must be less than option count')
  }

  if (!Array.isArray(x.correctOptionIds) || x.correctOptionIds.length === 0) {
    p.push('correctOptionIds: required')
  } else {
    const ids = x.correctOptionIds
    if (!ids.every(isStr)) p.push('correctOptionIds: strings only')
    else {
      if (new Set(ids).size !== ids.length) p.push('correctOptionIds: duplicates')
      const unknown = ids.filter((id) => !optionIds.includes(id))
      if (optionIds.length > 0 && unknown.length) p.push(`correctOptionIds: unknown ${unknown.join(',')}`)
      if (typeof sc === 'number' && ids.length !== sc) p.push('correctOptionIds: length must equal selectCount')
    }
  }

  if (x.optionRationales !== undefined) {
    if (!isObj(x.optionRationales)) p.push('optionRationales: must be an object')
    else
      for (const [k, v] of Object.entries(x.optionRationales)) {
        if (optionIds.length > 0 && !optionIds.includes(k)) p.push(`optionRationales.${k}: unknown option`)
        checkLocalized(v, `optionRationales.${k}`, p)
      }
  }

  if (x.refs !== undefined) {
    if (!Array.isArray(x.refs)) p.push('refs: must be a list')
    else
      x.refs.forEach((r, i) => {
        if (!isObj(r) || !isStr(r.url) || !/^https:\/\/\S+$/.test(r.url)) p.push(`refs[${i}].url: https URL required`)
        if (!isObj(r) || !nonEmpty(r.title)) p.push(`refs[${i}].title: required`)
      })
  }

  const s = x.source
  if (!isObj(s)) p.push('source: required (attribution is mandatory)')
  else {
    if (!nonEmpty(s.name)) p.push('source.name: required')
    if (!nonEmpty(s.author)) p.push('source.author: required')
    if (!isStr(s.license) || !LICENSES.has(s.license)) p.push('source.license: MIT | CC-BY-4.0 | original')
    if (!isStr(s.url) || !/^https?:\/\//.test(s.url)) {
      // Questions written for this app may have no external URL.
      if (!(s.license === 'original' && (s.url === '' || s.url === undefined))) p.push('source.url: http(s) URL required')
    }
    if (s.originalId !== undefined && !isStr(s.originalId)) p.push('source.originalId: must be a string')
  }

  const r = x.review
  if (!isObj(r) || !isStr(r.status) || !STATUSES.has(r.status)) p.push('review.status: imported | verified | needs-fix')
  else if (r.notes !== undefined && !isStr(r.notes)) p.push('review.notes: must be a string')

  return p
}

export interface ValidationIssue {
  file?: string
  index: number
  id?: string
  problems: string[]
}

export interface ValidationResult {
  valid: Question[]
  issues: ValidationIssue[]
}

export function validateQuestions(raw: unknown, exam?: ExamDefinition, file?: string): ValidationResult {
  if (!Array.isArray(raw)) return { valid: [], issues: [{ file, index: -1, problems: ['file is not a JSON array'] }] }
  const valid: Question[] = []
  const issues: ValidationIssue[] = []
  raw.forEach((item, index) => {
    const problems = validateQuestion(item, exam)
    if (problems.length === 0) valid.push(item as Question)
    else issues.push({ file, index, id: isObj(item) && isStr(item.id) ? item.id : undefined, problems })
  })
  return { valid, issues }
}

/** Questions that may appear in mock exams and practice. */
export function isEligible(q: Question): boolean {
  return q.review.status !== 'needs-fix'
}
