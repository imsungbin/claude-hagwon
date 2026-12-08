import type { LocalizedText, Question, QuestionSource } from '../../../src/data/types.ts'

/** A parsed question before ids are assigned and duplicates are removed. */
export interface Draft {
  /** Key used for `source.originalId`, unique within the source. */
  originalId: string
  /** Repo-relative path of the file the question came from. */
  file: string
  domainId: string
  taskId?: string
  scenarioId?: string
  type: 'single' | 'multiple'
  selectCount: number
  stem: string
  options: { id: string; text: string }[]
  correctOptionIds: string[]
  explanation: string
  optionRationales?: Record<string, string>
  refs?: { url: string; title: string }[]
  notes: string[]
  status: 'imported' | 'needs-fix'
}

export interface SourceInfo {
  slug: 'utk' | 'avi' | 'ham' | 'aid'
  name: string
  repoUrl: string
  sha: string
  license: QuestionSource['license']
  author: string
}

export interface SourceResult {
  info: SourceInfo
  drafts: Draft[]
  /** Items that could not be represented as a Question at all, with reasons. */
  skipped: { originalId: string; file: string; reason: string }[]
  /** Stems the source itself marks as copies of the official exam guide's sample questions. */
  officialSampleStems?: string[]
}

export const LETTERS = 'ABCDEFGHIJ'.split('')

/** The six scenarios of the CCAR-F exam guide (as cited by the sources), keyed by canonical slug. */
export const CANONICAL_SCENARIOS: { id: string; name: string; match: RegExp }[] = [
  { id: 'customer-support-resolution-agent', name: 'Customer Support Resolution Agent', match: /customer support/i },
  { id: 'code-generation-with-claude-code', name: 'Code Generation with Claude Code', match: /code generation/i },
  { id: 'multi-agent-research-system', name: 'Multi-Agent Research System', match: /multi-agent research/i },
  { id: 'developer-productivity-with-claude', name: 'Developer Productivity with Claude', match: /developer productivity/i },
  { id: 'claude-code-for-continuous-integration', name: 'Claude Code for Continuous Integration', match: /continuous integration|\bfor ci\b|ci\/cd/i },
  { id: 'structured-data-extraction', name: 'Structured Data Extraction', match: /(structured )?data extraction/i },
]

/** Map a source's scenario label to a canonical scenario slug, if it names one of the six. */
export function canonicalScenario(label: string | undefined): string | undefined {
  if (!label) return undefined
  return CANONICAL_SCENARIOS.find((s) => s.match.test(label))?.id
}

export function domainFromTask(ts: string | undefined): string | undefined {
  const m = ts && /^([1-5])\.\d+$/.exec(ts)
  return m ? `D${m[1]}` : undefined
}

function en(text: string): LocalizedText {
  return { en: text }
}

export function toQuestion(d: Draft, id: string, info: SourceInfo): Question {
  const q: Question = {
    id,
    examCode: 'CCAR-F',
    domainId: d.domainId,
    ...(d.taskId ? { taskId: d.taskId } : {}),
    ...(d.scenarioId ? { scenarioId: d.scenarioId } : {}),
    type: d.type,
    selectCount: d.selectCount,
    stem: en(d.stem),
    options: d.options.map((o) => ({ id: o.id, text: en(o.text) })),
    correctOptionIds: d.correctOptionIds,
    explanation: en(d.explanation),
    ...(d.optionRationales && Object.keys(d.optionRationales).length
      ? { optionRationales: Object.fromEntries(Object.entries(d.optionRationales).map(([k, v]) => [k, en(v)])) }
      : {}),
    ...(d.refs?.length ? { refs: d.refs.map((r) => ({ url: r.url, title: r.title })) } : {}),
    source: {
      name: info.name,
      url: `${info.repoUrl}/blob/${info.sha}/${d.file}`,
      license: info.license,
      author: info.author,
      originalId: d.originalId,
    },
    review: {
      status: d.status,
      ...(d.notes.length ? { notes: d.notes.join('; ') } : {}),
    },
  }
  return q
}

/** Shared sanity checks every parser runs on its drafts. */
export function checkDraft(d: Draft): void {
  const ids = d.options.map((o) => o.id)
  if (!d.explanation.trim()) d.notes.push('no-explanation')
  const missing = d.correctOptionIds.filter((c) => !ids.includes(c))
  if (missing.length) {
    d.status = 'needs-fix'
    d.notes.push(`answer key references missing option(s) ${missing.join(',')}`)
  }
  if (d.correctOptionIds.length !== d.selectCount) {
    d.status = 'needs-fix'
    d.notes.push(`answer key has ${d.correctOptionIds.length} answer(s) but selectCount is ${d.selectCount}`)
  }
  if (d.options.length < 2) {
    d.status = 'needs-fix'
    d.notes.push('fewer than 2 options')
  }
  if (new Set(d.options.map((o) => o.text.trim().toLowerCase())).size !== d.options.length) {
    d.status = 'needs-fix'
    d.notes.push('duplicate option text')
  }
}
