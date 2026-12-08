import type { ExamDefinition } from '../data/types'
import { addDays, daysBetween, isDayKey, type DayKey } from '../lib/day'
import { dueCards, scheduleAnswer, type Card, type CardRef } from './leitner'

/**
 * Study progress: Leitner cards, per-day logs (goal, streak, XP) and domain accuracy.
 * Pure functions over a serializable `StudyState`.
 *
 * XP is for learning, not volume:
 * - XP_RECOVERED: answering a previously missed question correctly when it is due.
 * - XP_EXPLANATION: opening an explanation (once per question per day).
 * Plain correct answers earn no XP. No hearts, no leaderboards.
 */

export const XP_RECOVERED = 10
export const XP_EXPLANATION = 2
/** Answers needed on a day for it to count toward the streak. */
export const STREAK_MIN_ANSWERS = 1

export interface DayLog {
  answered: number
  correct: number
  /** Correct answers on due cards that had been missed before. */
  recovered: number
  xp: number
  /** Question ids whose explanation was opened today. */
  explanationsRead: string[]
}

export interface DomainStat {
  answered: number
  correct: number
}

export interface StudyState {
  cards: Record<string, Card>
  days: Record<DayKey, DayLog>
  /** examCode → domainId → stats (practice and mock exam answers). */
  domains: Record<string, Record<string, DomainStat>>
  xpTotal: number
}

export const emptyStudyState = (): StudyState => ({ cards: {}, days: {}, domains: {}, xpTotal: 0 })

const emptyDay = (): DayLog => ({ answered: 0, correct: 0, recovered: 0, xp: 0, explanationsRead: [] })

export type AnswerSource = 'practice' | 'exam'

export interface AnswerEvent extends CardRef {
  correct: boolean
  today: DayKey
  source: AnswerSource
}

export interface AnswerResult {
  state: StudyState
  xpGained: number
  card: Card | undefined
  recovered: boolean
}

export function recordAnswer(state: StudyState, e: AnswerEvent): AnswerResult {
  const { card, recovered } = scheduleAnswer(state.cards[e.questionId], e, e.correct, e.today)
  const cards = { ...state.cards }
  if (card) cards[e.questionId] = card
  else delete cards[e.questionId]

  const xpGained = recovered ? XP_RECOVERED : 0
  const day = state.days[e.today] ?? emptyDay()
  const days = {
    ...state.days,
    [e.today]: {
      ...day,
      answered: day.answered + 1,
      correct: day.correct + (e.correct ? 1 : 0),
      recovered: day.recovered + (recovered ? 1 : 0),
      xp: day.xp + xpGained,
    },
  }

  const examStats = state.domains[e.examCode] ?? {}
  const stat = examStats[e.domainId] ?? { answered: 0, correct: 0 }
  const domains = {
    ...state.domains,
    [e.examCode]: { ...examStats, [e.domainId]: { answered: stat.answered + 1, correct: stat.correct + (e.correct ? 1 : 0) } },
  }

  return { state: { cards, days, domains, xpTotal: state.xpTotal + xpGained }, xpGained, card, recovered }
}

/** The parts of a submitted exam the study engine needs (structural, so this module stays exam-agnostic). */
export interface ExamOutcome {
  examCode: string
  submittedDay: DayKey
  items: readonly { questionId: string; domainId: string; selected: readonly string[]; correct: boolean }[]
}

/**
 * Which exam answers feed the study engine. Only ANSWERED questions do:
 * - answered and wrong → buried (Leitner box 1, due tomorrow), counts toward goal/streak/accuracy;
 * - answered and right → counts toward goal/streak/accuracy, and promotes a due card;
 * - left blank → ignored. A blank says nothing about what the learner knows, and burying
 *   every blank of an early submit floods the review queue. Blanks stay reachable from the
 *   result page ("practise missed": wrong + blank) via `missedQuestionIds`.
 */
export function examAnswerEvents(o: ExamOutcome): AnswerEvent[] {
  return o.items
    .filter((i) => i.selected.length > 0)
    .map((i) => ({ questionId: i.questionId, examCode: o.examCode, domainId: i.domainId, correct: i.correct, today: o.submittedDay, source: 'exam' as const }))
}

/** Result-page counts: `buried` (answered wrong, now in review) vs `blank` (not queued). */
export function examMissSplit(o: Pick<ExamOutcome, 'items'>): { buried: number; blank: number; missed: number } {
  const blank = o.items.filter((i) => i.selected.length === 0).length
  const buried = o.items.filter((i) => i.selected.length > 0 && !i.correct).length
  return { buried, blank, missed: buried + blank }
}

/** Opening an explanation earns XP once per question per day. */
export function recordExplanationRead(state: StudyState, questionId: string, today: DayKey): { state: StudyState; xpGained: number } {
  const day = state.days[today] ?? emptyDay()
  if (day.explanationsRead.includes(questionId)) return { state, xpGained: 0 }
  return {
    state: {
      ...state,
      days: { ...state.days, [today]: { ...day, xp: day.xp + XP_EXPLANATION, explanationsRead: [...day.explanationsRead, questionId] } },
      xpTotal: state.xpTotal + XP_EXPLANATION,
    },
    xpGained: XP_EXPLANATION,
  }
}

export interface Streak {
  /** Consecutive active days ending today (or yesterday, if today has no activity yet). */
  current: number
  best: number
  /** Today already counts. When false and current > 0, the streak is alive but needs today. */
  todayActive: boolean
}

const isActive = (d: DayLog | undefined) => !!d && d.answered >= STREAK_MIN_ANSWERS

export function computeStreak(days: Record<DayKey, DayLog>, today: DayKey): Streak {
  const todayActive = isActive(days[today])
  let current = 0
  let cursor = todayActive ? today : addDays(today, -1)
  while (isActive(days[cursor])) {
    current++
    cursor = addDays(cursor, -1)
  }
  const activeKeys = Object.keys(days)
    .filter((k) => isDayKey(k) && isActive(days[k]))
    .sort()
  let best = 0
  let run = 0
  let prev: DayKey | undefined
  for (const k of activeKeys) {
    run = prev && daysBetween(prev, k) === 1 ? run + 1 : 1
    best = Math.max(best, run)
    prev = k
  }
  return { current, best: Math.max(best, current), todayActive }
}

export interface DomainAccuracy {
  domainId: string
  answered: number
  correct: number
  /** correct / answered, or null when nothing answered yet. */
  accuracy: number | null
}

export interface StudySummary {
  today: DayKey
  dueToday: number
  streak: Streak
  todayAnswered: number
  todayCorrect: number
  dailyGoal: number
  goalMet: boolean
  /** 0..1, capped at 1. */
  goalProgress: number
  xpToday: number
  xpTotal: number
  /** Cards still scheduled (not mastered), the "buried acorns". */
  inQueue: number
  mastered: number
  domains: DomainAccuracy[]
}

/** Everything the dashboard/mascot screens need, for one exam. */
export function summarize(state: StudyState, exam: ExamDefinition, today: DayKey, dailyGoal: number): StudySummary {
  const day = state.days[today] ?? emptyDay()
  const cards = Object.values(state.cards).filter((c) => c.examCode === exam.code)
  const stats = state.domains[exam.code] ?? {}
  return {
    today,
    dueToday: dueCards(cards, today).length,
    streak: computeStreak(state.days, today),
    todayAnswered: day.answered,
    todayCorrect: day.correct,
    dailyGoal,
    goalMet: day.answered >= dailyGoal,
    goalProgress: dailyGoal > 0 ? Math.min(1, day.answered / dailyGoal) : 1,
    xpToday: day.xp,
    xpTotal: state.xpTotal,
    inQueue: cards.filter((c) => !c.mastered).length,
    mastered: cards.filter((c) => c.mastered).length,
    domains: exam.domains.map((d) => {
      const s = stats[d.id] ?? { answered: 0, correct: 0 }
      return { domainId: d.id, answered: s.answered, correct: s.correct, accuracy: s.answered ? s.correct / s.answered : null }
    }),
  }
}

// --- persistence shape -------------------------------------------------------

export const STUDY_KEY = 'study'
export const STUDY_VERSION = 1

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)

export function migrateStudy(data: unknown, _from: number): StudyState {
  if (!isObj(data)) return emptyStudyState()
  const cards: Record<string, Card> = {}
  if (isObj(data.cards))
    for (const [id, c] of Object.entries(data.cards)) {
      if (!isObj(c) || !isDayKey(c.due) || typeof c.examCode !== 'string' || typeof c.domainId !== 'string') continue
      cards[id] = {
        questionId: id,
        examCode: c.examCode,
        domainId: c.domainId,
        box: Math.min(5, Math.max(1, Math.round(num(c.box)) || 1)),
        due: c.due,
        lapses: num(c.lapses),
        lastReviewed: isDayKey(c.lastReviewed) ? c.lastReviewed : c.due,
        mastered: c.mastered === true,
      }
    }
  const days: Record<DayKey, DayLog> = {}
  if (isObj(data.days))
    for (const [k, d] of Object.entries(data.days)) {
      if (!isDayKey(k) || !isObj(d)) continue
      days[k] = {
        answered: num(d.answered),
        correct: num(d.correct),
        recovered: num(d.recovered),
        xp: num(d.xp),
        explanationsRead: Array.isArray(d.explanationsRead) ? d.explanationsRead.filter((x): x is string => typeof x === 'string') : [],
      }
    }
  const domains: StudyState['domains'] = {}
  if (isObj(data.domains))
    for (const [exam, m] of Object.entries(data.domains)) {
      if (!isObj(m)) continue
      domains[exam] = {}
      for (const [dom, s] of Object.entries(m)) if (isObj(s)) domains[exam][dom] = { answered: num(s.answered), correct: num(s.correct) }
    }
  return { cards, days, domains, xpTotal: num(data.xpTotal) }
}
