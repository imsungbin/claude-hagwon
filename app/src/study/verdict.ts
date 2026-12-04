import type { Card } from './leitner'
import type { PracticeSession } from './practice'

/**
 * Which headline the study dock shows after "check". The headline names what just happened
 * (a streak, a near miss, a question that keeps tripping the learner) instead of one fixed
 * "correct / missed", so feedback does not read the same on every question.
 */
export type VerdictCase =
  /** Right in the deepest box: the question graduates. */
  | { kind: 'mastered' }
  /** Right on a question missed before. */
  | { kind: 'recovered' }
  /** `count` right answers in a row in this session (3 or more). */
  | { kind: 'streak'; count: number }
  | { kind: 'correct' }
  /** `count` misses in a row in this session (3 or more): slow down, no blame. */
  | { kind: 'rough-patch'; count: number }
  /** Multi-select: `right` of the `of` picks were correct. */
  | { kind: 'partial'; right: number; of: number }
  /** Missed a question the learner had since been getting right. */
  | { kind: 'slipped' }
  /** Missed a question that was already in the review pile, again. */
  | { kind: 'again' }
  | { kind: 'missed' }

export const RUN_THRESHOLD = 3

export interface VerdictInput {
  correct: boolean
  /** The question's review card before this answer (undefined: never missed). */
  before: Card | undefined
  /** The card after this answer graduated. */
  mastered: boolean
  selected: readonly string[]
  correctOptionIds: readonly string[]
  /** Same-result answers in a row ending with this one (1 = just this one). */
  run: number
}

export function verdictCase(i: VerdictInput): VerdictCase {
  if (i.correct) {
    if (i.mastered) return { kind: 'mastered' }
    if (i.before && !i.before.mastered) return { kind: 'recovered' }
    if (i.run >= RUN_THRESHOLD) return { kind: 'streak', count: i.run }
    return { kind: 'correct' }
  }
  if (i.run >= RUN_THRESHOLD) return { kind: 'rough-patch', count: i.run }
  const right = i.selected.filter((id) => i.correctOptionIds.includes(id)).length
  if (i.correctOptionIds.length > 1 && right > 0) return { kind: 'partial', right, of: i.correctOptionIds.length }
  if (i.before && (i.before.mastered || i.before.box > 1)) return { kind: 'slipped' }
  if (i.before) return { kind: 'again' }
  return { kind: 'missed' }
}

/**
 * How many checked answers in a row, ending at the current question, share its result.
 * Walks back through the session's order; an unchecked question ends the run.
 */
export function sameResultRun(s: Pick<PracticeSession, 'questionIds' | 'answers' | 'index'>): number {
  const current = s.answers[s.questionIds[s.index] ?? '']
  if (!current?.checked) return 0
  let run = 0
  for (let i = s.index; i >= 0; i--) {
    const a = s.answers[s.questionIds[i] ?? '']
    if (!a?.checked || a.correct !== current.correct) break
    run++
  }
  return run
}
