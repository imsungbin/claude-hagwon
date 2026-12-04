import type { LocalizedText, Question } from '../../../src/data/types.ts'
import { repoUrl, type SourceConfig } from '../config.ts'

/** A parsed question before ids are assigned, duplicates are removed and review data is applied. */
export interface Draft {
  /** Key used for `source.originalId`, unique within the source. */
  originalId: string
  /** Repo-relative path of the file the question came from. */
  file: string
  /** 12/7 domain id, when the source tags the 12/7 blueprint (otherwise assigned from data/review.json). */
  domainId?: string
  taskId?: string
  /** v1.0 domain number (1–7) when the source tags the v1.0 blueprint. */
  v10?: number
  /** The source's own domain/task wording, recorded in review.notes. */
  sourceTag?: string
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

export interface SourceResult {
  drafts: Draft[]
  /** Items not imported at all, with reasons. */
  skipped: { originalId: string; file: string; reason: string }[]
}

export const LETTERS = 'ABCDEFGHIJ'.split('')

const SELECT_WORDS: Record<string, number> = { two: 2, three: 3, '2': 2, '3': 3 }

/**
 * Remove a "(Select TWO)" / "**Select two.**" / "Choose two" marker from a stem; the count moves to type/selectCount.
 * Returns the cleaned stem and the count (1 when there was no marker).
 */
export function stripSelectMarker(stem: string): { stem: string; count: number } {
  const re = /\s*(?:\*\*)?\(?\s*(?:select|choose)\s+(two|three|2|3)\s*\.?\s*\)?\.?(?:\*\*)?\s*/i
  const m = re.exec(stem)
  if (!m) return { stem, count: 1 }
  const before = stem.slice(0, m.index)
  const after = stem.slice(m.index + m[0].length)
  const out = (before && after ? `${before} ${after}` : before || after).replace(/\s{2,}/g, ' ').trim()
  return { stem: out, count: SELECT_WORDS[m[1]!.toLowerCase()]! }
}

/** Deterministic 32-bit hash (FNV-1a) of a string. */
function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Deterministic Fisher–Yates shuffle seeded by `seed` (mulberry32). Same seed → same order on every run. */
export function seededShuffle<T>(items: T[], seed: string): T[] {
  let a = hash(seed)
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

function en(text: string): LocalizedText {
  return { en: text }
}

export function toQuestion(d: Draft, id: string, src: SourceConfig): Question {
  return {
    id,
    examCode: 'CCAO-F',
    domainId: d.domainId!,
    ...(d.taskId ? { taskId: d.taskId } : {}),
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
      name: src.name,
      url: `${repoUrl(src)}/blob/${src.sha}/${d.file}`,
      license: src.license,
      author: src.author,
      originalId: d.originalId,
    },
    review: {
      status: d.status,
      ...(d.notes.length ? { notes: d.notes.join('; ') } : {}),
    },
  }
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
    d.notes.push(`answer key has ${d.correctOptionIds.length} answer(s) but the stem asks for ${d.selectCount}`)
  }
  if (d.options.length < 2) {
    d.status = 'needs-fix'
    d.notes.push('fewer than 2 options')
  }
  if (new Set(d.options.map((o) => o.text.trim().toLowerCase())).size !== d.options.length) {
    d.status = 'needs-fix'
    d.notes.push('duplicate option text')
  }
  d.type = d.selectCount > 1 ? 'multiple' : 'single'
}

/** Join wrapped Markdown lines of one option / one paragraph. */
export function joinLines(lines: string[]): string {
  return lines.map((l) => l.trim()).filter(Boolean).join(' ')
}
