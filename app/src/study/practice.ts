import type { Question } from '../data/types'
import type { DayKey } from '../lib/day'
import { mulberry32, shuffle } from '../lib/random'
import { isCorrectSelection } from '../exam/scoring'
import { dueCards, type Card } from './leitner'

/** Study-mode practice: a short queue of questions with immediate feedback per question. */

/**
 * `missed`: a fixed list, e.g. the questions missed in one mock exam (practised right after submitting).
 * `task`: questions of one exam-guide task (started from that task's concept note).
 */
export type PracticeMode = 'review' | 'domain' | 'random' | 'missed' | 'task'
export const PRACTICE_MODES: readonly PracticeMode[] = ['review', 'domain', 'random', 'missed', 'task']
export const PRACTICE_SIZE = 10
export const REVIEW_MAX = 20

export interface PracticeAnswer {
  selected: string[]
  checked: boolean
  correct?: boolean
}

export interface PracticeSession {
  id: string
  examCode: string
  mode: PracticeMode
  domainId?: string
  /** For `task`: the exam-guide task id ("1.1"). */
  taskId?: string
  questionIds: string[]
  /** Option display order per question (seeded at start); null = source order. */
  optionOrder: Record<string, string[]> | null
  index: number
  answers: Record<string, PracticeAnswer>
  startedAt: number
  xpEarned: number
  finished: boolean
}

export interface QueueOptions {
  mode: PracticeMode
  /** Eligible questions of one exam (needs-fix already excluded). */
  questions: readonly Question[]
  cards: Iterable<Card>
  today: DayKey
  seed: number
  domainId?: string
  taskId?: string
  size?: number
  /** For `missed`: the questions to practise, in this order (unknown or ineligible ids are skipped). */
  questionIds?: readonly string[]
}

export function buildPracticeQueue({ mode, questions, cards, today, seed, domainId, taskId, size, questionIds }: QueueOptions): string[] {
  const ids = new Set(questions.map((q) => q.id))
  if (mode === 'missed') {
    const picked = [...new Set(questionIds ?? [])].filter((id) => ids.has(id))
    return size === undefined ? picked : picked.slice(0, size)
  }
  if (mode === 'review') {
    return dueCards(cards, today)
      .filter((c) => ids.has(c.questionId))
      .slice(0, size ?? REVIEW_MAX)
      .map((c) => c.questionId)
  }
  const pool =
    mode === 'domain' ? questions.filter((q) => q.domainId === domainId) : mode === 'task' ? questions.filter((q) => !!taskId && q.taskId === taskId) : questions
  const sorted = pool.map((q) => q.id).sort()
  return shuffle(sorted, mulberry32(seed)).slice(0, size ?? PRACTICE_SIZE)
}

export function selectPracticeOption(s: PracticeSession, q: Pick<Question, 'id' | 'selectCount'>, optionId: string): PracticeSession {
  const a = s.answers[q.id] ?? { selected: [], checked: false }
  if (a.checked) return s
  let selected: string[]
  if (q.selectCount <= 1) selected = [optionId]
  else if (a.selected.includes(optionId)) selected = a.selected.filter((o) => o !== optionId)
  else if (a.selected.length >= q.selectCount) return s
  else selected = [...a.selected, optionId]
  return { ...s, answers: { ...s.answers, [q.id]: { ...a, selected } } }
}

/** Check the current answer. Requires exactly `selectCount` selections. */
export function checkPracticeAnswer(s: PracticeSession, q: Pick<Question, 'id' | 'selectCount' | 'correctOptionIds'>): PracticeSession {
  const a = s.answers[q.id]
  if (!a || a.checked || a.selected.length !== q.selectCount) return s
  return {
    ...s,
    answers: { ...s.answers, [q.id]: { ...a, checked: true, correct: isCorrectSelection(a.selected, q.correctOptionIds) } },
  }
}

export function advancePractice(s: PracticeSession): PracticeSession {
  if (s.index >= s.questionIds.length - 1) return { ...s, finished: true }
  return { ...s, index: s.index + 1 }
}

export function practiceTally(s: PracticeSession): { answered: number; correct: number; total: number } {
  const checked = Object.values(s.answers).filter((a) => a.checked)
  return { answered: checked.length, correct: checked.filter((a) => a.correct).length, total: s.questionIds.length }
}

/**
 * Which exam a practice started from a link (`/study/session?start=…`) belongs to: for `missed`,
 * the attempt's exam (its questions only exist in that bank); otherwise the link's own `exam`,
 * else the exam being prepared for. Links name their exam because domain ids (D1…) repeat
 * across exams and a finished practice can be repeated after a switch of exam.
 */
export function practiceStartExam(
  start: { mode: PracticeMode; exam?: string; attempt?: string },
  attempts: readonly { id: string; examCode: string }[],
  activeExamCode: string,
): string {
  const attempt = start.mode === 'missed' ? attempts.find((a) => a.id === start.attempt) : undefined
  return attempt?.examCode ?? start.exam ?? activeExamCode
}
