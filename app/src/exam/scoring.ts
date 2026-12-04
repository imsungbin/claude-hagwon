import type { ExamDefinition, Question } from '../data/types'
import { elapsedMs, submitTime } from './timer'
import type { Attempt, AttemptItem, DomainScore, ExamSession } from './types'

/** All-or-nothing: the selected set must equal the correct set exactly. */
export function isCorrectSelection(selected: readonly string[], correct: readonly string[]): boolean {
  if (selected.length !== correct.length) return false
  const set = new Set(correct)
  return new Set(selected).size === selected.length && selected.every((s) => set.has(s))
}

/**
 * Linear estimate: scaleMin + (scaleMax − scaleMin) × correct / total, rounded.
 * Anthropic does not publish its scaling, so the UI must label this an estimate.
 */
export function scaledScore(correct: number, total: number, exam: Pick<ExamDefinition, 'scaleMin' | 'scaleMax'>): number {
  if (total <= 0) return exam.scaleMin
  return Math.round(exam.scaleMin + ((exam.scaleMax - exam.scaleMin) * correct) / total)
}

export interface ScoreOptions {
  session: ExamSession
  exam: ExamDefinition
  questions: ReadonlyMap<string, Question>
  now: number
  autoSubmitted: boolean
}

/**
 * Score a session. Unscored items (`session.unscoredIds`) stay in `items` (the result page
 * reveals them and study progress records them) but are left out of the total, the scaled
 * score, pass/fail and the per-domain results.
 */
export function scoreSession({ session, exam, questions, now, autoSubmitted }: ScoreOptions): Attempt {
  const items: AttemptItem[] = []
  const missing: string[] = []
  for (const id of session.questionIds) {
    const q = questions.get(id)
    if (!q) {
      missing.push(id)
      continue
    }
    const selected = session.answers[id] ?? []
    items.push({
      questionId: id,
      domainId: q.domainId,
      selected,
      correct: isCorrectSelection(selected, q.correctOptionIds),
      flagged: !!session.flagged[id],
    })
  }
  const unscored = new Set(session.unscoredIds)
  const scored = items.filter((i) => !unscored.has(i.questionId))
  const byDomain: DomainScore[] = exam.domains
    .map((d) => {
      const own = scored.filter((i) => i.domainId === d.id)
      return { domainId: d.id, total: own.length, correct: own.filter((i) => i.correct).length }
    })
    .filter((d) => d.total > 0)
  const total = scored.length
  const correct = scored.filter((i) => i.correct).length
  const scaled = scaledScore(correct, total, exam)
  const submittedAt = submitTime(session, now)
  return {
    id: session.id,
    examCode: session.examCode,
    seed: session.seed,
    startedAt: session.startedAt,
    submittedAt,
    durationMs: session.durationMs,
    elapsedMs: elapsedMs(session, submittedAt),
    autoSubmitted,
    questionLocale: session.questionLocale,
    optionOrder: session.optionOrder,
    scenarioIds: session.scenarioIds,
    total,
    correct,
    unscoredIds: items.filter((i) => unscored.has(i.questionId)).map((i) => i.questionId),
    scaledScore: scaled,
    passingScore: exam.passingScore,
    scaleMin: exam.scaleMin,
    scaleMax: exam.scaleMax,
    passed: total > 0 && scaled >= exam.passingScore,
    byDomain,
    items,
    missingQuestionIds: missing,
  }
}
