import type { ContentLocale } from '../data/types'

/** Snapshot of what the engine needs per question, so review/timer logic needs no bank. */
export interface SessionQuestionMeta {
  domainId: string
  selectCount: number
}

/** One in-progress mock exam. Serializable; stored as the single active session. */
export interface ExamSession {
  id: string
  examCode: string
  /** PRNG seed used for assembly (same seed + same bank = same questions and order). */
  seed: number
  questionIds: string[]
  meta: Record<string, SessionQuestionMeta>
  /** Display order of option ids per question when options are shuffled; null = source order. */
  optionOrder: Record<string, string[]> | null
  /** Scenarios drawn for this exam (exam order of definition). */
  scenarioIds: string[]
  /**
   * Items drawn as unscored (exams whose `scoredCount` is below `questionCount`), seeded at
   * assembly. Never shown during the exam: the session screen does not read it. Empty for
   * exams where every item counts, and for sessions stored before the field existed.
   */
  unscoredIds: string[]
  /** Epoch ms. The countdown is always derived from this, so reloads resume correctly. */
  startedAt: number
  durationMs: number
  /** Question language, frozen at start (see settings.examQuestionsInEnglish). */
  questionLocale: ContentLocale
  answers: Record<string, string[]>
  flagged: Record<string, true>
  /** Options the candidate crossed out (eliminated), per question. */
  struck: Record<string, string[]>
  /** On-screen scratch notes ("whiteboard") for this session. */
  notes: string
  currentIndex: number
}

export interface DomainScore {
  domainId: string
  total: number
  correct: number
}

export interface AttemptItem {
  questionId: string
  domainId: string
  selected: string[]
  correct: boolean
  flagged: boolean
}

/** A submitted exam. Stored in history. */
export interface Attempt {
  id: string
  examCode: string
  seed: number
  startedAt: number
  submittedAt: number
  durationMs: number
  /** Time actually used (≤ durationMs). */
  elapsedMs: number
  /** True when the countdown reached 0 and the exam submitted itself. */
  autoSubmitted: boolean
  questionLocale: ContentLocale
  /** Option display order used in the exam, so result review shows the same letters. */
  optionOrder: Record<string, string[]> | null
  scenarioIds: string[]
  /** Scored items (unscored ones are left out), and how many of them were right. */
  total: number
  correct: number
  /**
   * Items that were served but not scored (revealed on the result page). `items` still holds
   * them, so they feed study progress like any answer; `total`, `correct`, the scaled score
   * and `byDomain` leave them out. Empty for attempts stored before the field existed.
   */
  unscoredIds: string[]
  /** Estimated scaled score (linear; Anthropic does not publish its scaling). */
  scaledScore: number
  passingScore: number
  scaleMin: number
  scaleMax: number
  passed: boolean
  /** Per-domain results over the scored items. */
  byDomain: DomainScore[]
  /** Every item served (scored and unscored), in exam order. */
  items: AttemptItem[]
  /** Questions that were in the session but missing from the bank at submit time (unscored). */
  missingQuestionIds: string[]
}

export type ReviewFilter = 'all' | 'unanswered' | 'flagged'

export type ItemStatus = 'unanswered' | 'incomplete' | 'answered'

export interface ReviewItem {
  index: number
  questionId: string
  status: ItemStatus
  selectedCount: number
  selectCount: number
  flagged: boolean
}
