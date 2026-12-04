import type { ContentLocale } from '../data/types'
import { newId, newSeed } from '../lib/random'
import { createPersistentStore, useStore } from '../lib/store'
import type { Bank } from '../bank/load'
import { recordExamAttempt } from '../study/store'
import { createSession, type Assembly } from './assemble'
import { scoreSession } from './scoring'
import { clampInt, filterRecord, isFiniteNumber, isObj, isStringArray } from '../lib/guards'
import type { Attempt, AttemptItem, DomainScore, ExamSession, SessionQuestionMeta } from './types'

/** Keep the most recent attempts only (each is a few KB). */
export const MAX_ATTEMPTS = 50

const isMeta = (x: unknown): x is SessionQuestionMeta =>
  isObj(x) && typeof x.domainId === 'string' && isFiniteNumber(x.selectCount) && x.selectCount >= 1

const isTrue = (x: unknown): x is true => x === true

/** Structural check of a stored session: everything the session screen reads without a fallback. */
export function isSession(x: unknown): x is ExamSession {
  return (
    isObj(x) &&
    typeof x.id === 'string' &&
    typeof x.examCode === 'string' &&
    isStringArray(x.questionIds) &&
    x.questionIds.length > 0 &&
    isObj(x.meta) &&
    x.questionIds.every((id) => isMeta((x.meta as Record<string, unknown>)[id])) &&
    isFiniteNumber(x.startedAt) &&
    isFiniteNumber(x.durationMs) &&
    x.durationMs > 0 &&
    isObj(x.answers) &&
    isObj(x.flagged) &&
    isObj(x.struck) &&
    isFiniteNumber(x.currentIndex)
  )
}

/** A valid session with corrupt inner entries dropped and the index clamped. */
export function sanitizeSession(d: unknown): ExamSession | null {
  if (!isSession(d)) return null
  return {
    ...d,
    seed: isFiniteNumber(d.seed) ? d.seed : 0,
    questionLocale: d.questionLocale === 'ko' ? 'ko' : 'en',
    answers: filterRecord(d.answers, isStringArray),
    flagged: filterRecord(d.flagged, isTrue),
    struck: filterRecord(d.struck, isStringArray),
    notes: typeof d.notes === 'string' ? d.notes : '',
    optionOrder: isObj(d.optionOrder) ? filterRecord(d.optionOrder, isStringArray) : null,
    scenarioIds: isStringArray(d.scenarioIds) ? d.scenarioIds : [],
    // Sessions stored before unscored items existed have none: every item counts.
    unscoredIds: isStringArray(d.unscoredIds) ? d.unscoredIds.filter((id) => d.questionIds.includes(id)) : [],
    currentIndex: clampInt(d.currentIndex, 0, d.questionIds.length - 1),
  }
}

const isItem = (x: unknown): x is AttemptItem =>
  isObj(x) && typeof x.questionId === 'string' && typeof x.domainId === 'string' && isStringArray(x.selected) && typeof x.correct === 'boolean'

const isDomainScore = (x: unknown): x is DomainScore =>
  isObj(x) && typeof x.domainId === 'string' && isFiniteNumber(x.total) && isFiniteNumber(x.correct)

export function isAttempt(x: unknown): x is Attempt {
  return (
    isObj(x) &&
    typeof x.id === 'string' &&
    typeof x.examCode === 'string' &&
    isFiniteNumber(x.scaledScore) &&
    isFiniteNumber(x.submittedAt) &&
    Array.isArray(x.items) &&
    x.items.every(isItem) &&
    Array.isArray(x.byDomain) &&
    x.byDomain.every(isDomainScore)
  )
}

/** Valid attempts only (a corrupt one is dropped, the rest of the history is kept). */
export function sanitizeAttempts(d: unknown): Attempt[] {
  return Array.isArray(d)
    ? d.filter(isAttempt).map((a) => ({
        ...a,
        items: a.items.map((i) => ({ ...i, flagged: i.flagged === true })),
        optionOrder: isObj(a.optionOrder) ? filterRecord(a.optionOrder, isStringArray) : null,
        scenarioIds: isStringArray(a.scenarioIds) ? a.scenarioIds : [],
        // Attempts stored before unscored items existed scored every item; their totals stand.
        unscoredIds: isStringArray(a.unscoredIds) ? a.unscoredIds : [],
        missingQuestionIds: isStringArray(a.missingQuestionIds) ? a.missingQuestionIds : [],
      }))
    : []
}

export const activeExamStore = createPersistentStore<ExamSession | null>({
  key: 'exam.active',
  version: 1,
  validate: (d) => d === null || isSession(d),
  migrate: sanitizeSession,
  fallback: () => null,
})

export const attemptsStore = createPersistentStore<Attempt[]>({
  key: 'exam.attempts',
  version: 1,
  validate: (d) => Array.isArray(d),
  migrate: sanitizeAttempts,
  fallback: () => [],
})

export const useActiveExam = () => useStore(activeExamStore)
export const useAttempts = () => useStore(attemptsStore)
export function useAttempt(id: string): Attempt | undefined {
  return useAttempts().find((a) => a.id === id)
}

export type StartResult =
  | { ok: true; session: ExamSession; assembly: Assembly }
  | { ok: false; reason: 'active-exists' | 'no-questions' }

/** Start a mock exam. Only one active session at a time: abandon or submit the old one first. */
export function startExam(opts: { bank: Bank; questionLocale: ContentLocale; shuffleOptions: boolean; now?: number; seed?: number }): StartResult {
  if (activeExamStore.get()) return { ok: false, reason: 'active-exists' }
  if (opts.bank.eligible.length === 0) return { ok: false, reason: 'no-questions' }
  const { session, assembly } = createSession({
    id: newId(),
    exam: opts.bank.exam,
    questions: opts.bank.eligible,
    seed: opts.seed ?? newSeed(),
    now: opts.now ?? Date.now(),
    questionLocale: opts.questionLocale,
    shuffleOptions: opts.shuffleOptions,
  })
  activeExamStore.set(session)
  return { ok: true, session, assembly }
}

export function updateActiveExam(fn: (s: ExamSession) => ExamSession): void {
  activeExamStore.set((s) => (s ? fn(s) : s))
}

export function abandonActiveExam(): void {
  activeExamStore.set(null)
}

/**
 * Score the active session, store the attempt, feed wrong answers into the study queue,
 * and clear the session. Returns the attempt (or undefined when there is no session).
 */
export function submitActiveExam(bank: Bank, opts: { now?: number; autoSubmitted?: boolean } = {}): Attempt | undefined {
  const session = activeExamStore.get()
  if (!session || session.examCode !== bank.exam.code) return undefined
  const attempt = scoreSession({
    session,
    exam: bank.exam,
    questions: bank.byId,
    now: opts.now ?? Date.now(),
    autoSubmitted: opts.autoSubmitted ?? false,
  })
  attemptsStore.set((list) => [attempt, ...list.filter((a) => a.id !== attempt.id)].slice(0, MAX_ATTEMPTS))
  recordExamAttempt(attempt, (id) => bank.byId.get(id)?.taskId)
  activeExamStore.set(null)
  return attempt
}
