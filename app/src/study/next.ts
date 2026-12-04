import type { ExamDefinition } from '../data/types'
import { daysBetween, type DayKey } from '../lib/day'
import { BOX_COUNT, isDue, type Card } from './leitner'
import type { PracticeMode, PracticeSession } from './practice'
import type { DomainAccuracy, StudySummary } from './progress'

/**
 * What the study room recommends next, and the small facts around it (weakest domain, the
 * next day with acorns to dig up, what happened to an acorn after an answer).
 * Pure functions: the home page, the study dashboard and practice feedback read them.
 */

/** Accuracy that maps to the passing score on the linear estimate (720 on 100–1000 → about 69%). */
export function targetAccuracy(exam: Pick<ExamDefinition, 'passingScore' | 'scaleMin' | 'scaleMax'>): number {
  const span = exam.scaleMax - exam.scaleMin
  return span > 0 ? (exam.passingScore - exam.scaleMin) / span : 0
}

/** Answers a domain needs before it can be called weak; fewer is noise. */
export const WEAK_DOMAIN_MIN_ANSWERS = 5

/**
 * The domain with the lowest accuracy below `target`, among domains with at least
 * `minAnswered` answers. Ties go to the heavier exam weight, then the domain id.
 * Null when no domain qualifies (not enough data, or every domain is at or above target).
 */
export function weakestDomain(
  domains: readonly DomainAccuracy[],
  target: number,
  weights: Readonly<Record<string, number>> = {},
  minAnswered = WEAK_DOMAIN_MIN_ANSWERS,
): DomainAccuracy | null {
  const weight = (d: DomainAccuracy) => weights[d.domainId] ?? 0
  const candidates = domains.filter((d) => d.accuracy !== null && d.answered >= minAnswered && d.accuracy < target)
  candidates.sort(
    (a, b) => a.accuracy! - b.accuracy! || weight(b) - weight(a) || (a.domainId < b.domainId ? -1 : a.domainId > b.domainId ? 1 : 0),
  )
  return candidates[0] ?? null
}

/** No study or mock exam history at all for this exam. */
export function isNewLearner(summary: StudySummary, attempts: number): boolean {
  return (
    attempts === 0 &&
    summary.todayAnswered === 0 &&
    summary.streak.best === 0 &&
    summary.inQueue === 0 &&
    summary.mastered === 0 &&
    summary.xpTotal === 0 &&
    summary.domains.every((d) => d.answered === 0)
  )
}

/** Acorns per Leitner box (index 0 = box 1), not counting mastered ones, for one exam. */
export function boxCounts(cards: Iterable<Card>, examCode: string): number[] {
  const counts = Array.from({ length: BOX_COUNT }, () => 0)
  for (const c of cards) {
    if (c.examCode !== examCode || c.mastered) continue
    const i = Math.min(BOX_COUNT, Math.max(1, c.box)) - 1
    counts[i] = (counts[i] ?? 0) + 1
  }
  return counts
}

export interface DigDay {
  day: DayKey
  /** Days from today (≥ 1). */
  inDays: number
  count: number
}

/** The next day after today with acorns to dig up, and how many come up that day. */
export function nextDigDay(cards: Iterable<Card>, today: DayKey, examCode: string): DigDay | null {
  let next: DigDay | null = null
  for (const c of cards) {
    if (c.examCode !== examCode || c.mastered) continue
    const inDays = daysBetween(today, c.due)
    if (inDays <= 0) continue
    if (!next || inDays < next.inDays) next = { day: c.due, inDays, count: 1 }
    else if (inDays === next.inDays) next.count += 1
  }
  return next
}

export type NextAction =
  | { kind: 'resume-exam' }
  | { kind: 'resume-practice'; mode: PracticeMode; domainId?: string; done: number; total: number }
  | { kind: 'review'; due: number }
  | { kind: 'first' }
  | { kind: 'weak-domain'; domainId: string; accuracy: number; answered: number }
  | { kind: 'random' }
  | { kind: 'rest' }

export interface NextActionInput {
  summary: StudySummary
  examCode: string
  /** A mock exam is running (its clock does not stop). */
  examActive: boolean
  practice: Pick<PracticeSession, 'examCode' | 'mode' | 'domainId' | 'questionIds' | 'answers' | 'finished'> | null
  /** Submitted mock exams for this exam. */
  attempts: number
  /** Accuracy a domain needs to count as on track (see targetAccuracy). */
  target: number
  /** Exam weight per domain id, for tie-breaks. */
  weights?: Readonly<Record<string, number>>
}

/**
 * The one thing to do next, in priority order: a running mock exam (its clock is ticking),
 * a practice left half way, acorns due today, a first session for a new learner, the weakest
 * domain while today's goal is open, ten random questions, and rest once the goal is met.
 */
export function recommendNext(i: NextActionInput): NextAction {
  if (i.examActive) return { kind: 'resume-exam' }
  const p = i.practice
  if (p && !p.finished && p.examCode === i.examCode && p.questionIds.length > 0) {
    const done = Object.values(p.answers).filter((a) => a.checked).length
    return { kind: 'resume-practice', mode: p.mode, domainId: p.domainId, done, total: p.questionIds.length }
  }
  if (i.summary.dueToday > 0) return { kind: 'review', due: i.summary.dueToday }
  if (isNewLearner(i.summary, i.attempts)) return { kind: 'first' }
  if (!i.summary.goalMet) {
    const weak = weakestDomain(i.summary.domains, i.target, i.weights)
    if (weak && weak.accuracy !== null)
      return { kind: 'weak-domain', domainId: weak.domainId, accuracy: weak.accuracy, answered: weak.answered }
    return { kind: 'random' }
  }
  return { kind: 'rest' }
}

/** What happened to a question's acorn after one practice answer (feedback copy). */
export type AcornOutcome =
  /** Right, and it was never missed (or already graduated): nothing to bury. */
  | { kind: 'kept-out' }
  /** First miss: buried, comes back in `inDays`. */
  | { kind: 'buried'; inDays: number }
  /** Missed again: back to the shallowest box. */
  | { kind: 'reburied'; inDays: number }
  /** Dug up on time and right: buried deeper, back in `inDays`. */
  | { kind: 'moved'; box: number; inDays: number }
  /** Right in the deepest box: it graduates and leaves the queue. */
  | { kind: 'mastered' }
  /** Right before it was due: no cramming credit, the schedule stays (back in `inDays`). */
  | { kind: 'early'; inDays: number }

export function acornOutcome(before: Card | undefined, after: Card | undefined, correct: boolean, today: DayKey): AcornOutcome {
  if (!correct) {
    const inDays = after ? Math.max(1, daysBetween(today, after.due)) : 1
    return before ? { kind: 'reburied', inDays } : { kind: 'buried', inDays }
  }
  if (!before || before.mastered) return { kind: 'kept-out' }
  if (after?.mastered) return { kind: 'mastered' }
  if (!isDue(before, today)) return { kind: 'early', inDays: Math.max(1, daysBetween(today, before.due)) }
  if (!after) return { kind: 'kept-out' }
  return { kind: 'moved', box: after.box, inDays: Math.max(1, daysBetween(today, after.due)) }
}

/** True when this session's answers carried today's count across the daily goal. */
export function crossedGoal(todayAnswered: number, sessionAnswered: number, goal: number): boolean {
  return goal > 0 && todayAnswered >= goal && todayAnswered - sessionAnswered < goal
}
