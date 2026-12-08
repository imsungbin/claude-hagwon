import type { Question } from '../data/types'
import { dayKey, type DayKey } from '../lib/day'
import { mulberry32, newId, newSeed } from '../lib/random'
import { shuffleOptionOrder } from '../exam/assemble'
import { createPersistentStore, useStore } from '../lib/store'
import type { Bank } from '../bank/load'
import type { Attempt } from '../exam/types'
import {
  STUDY_KEY,
  STUDY_VERSION,
  emptyStudyState,
  examAnswerEvents,
  migrateStudy,
  recordAnswer,
  recordExplanationRead,
  type StudyState,
} from './progress'
import {
  PRACTICE_MODES,
  advancePractice,
  buildPracticeQueue,
  checkPracticeAnswer,
  selectPracticeOption,
  type PracticeAnswer,
  type PracticeMode,
  type PracticeSession,
} from './practice'
import { clampInt, filterRecord, isFiniteNumber, isObj, isStringArray } from '../lib/guards'
import {
  TASK_RECORD_KEY,
  TASK_RECORD_VERSION,
  addTaskAnswer,
  backfillTaskRecord,
  countAttempt,
  emptyTaskRecord,
  migrateTaskRecord,
  type CountableAttempt,
  type TaskOf,
  type TaskRecord,
} from './taskRecord'

export const studyStore = createPersistentStore<StudyState>({
  key: STUDY_KEY,
  version: STUDY_VERSION,
  validate: (d) => isObj(d),
  migrate: migrateStudy,
  fallback: emptyStudyState,
})

const isPracticeAnswer = (x: unknown): x is PracticeAnswer =>
  isObj(x) && isStringArray(x.selected) && typeof x.checked === 'boolean' && (x.correct === undefined || typeof x.correct === 'boolean')

export function isPractice(x: unknown): x is PracticeSession {
  return (
    isObj(x) &&
    typeof x.id === 'string' &&
    typeof x.examCode === 'string' &&
    PRACTICE_MODES.includes(x.mode as PracticeMode) &&
    isStringArray(x.questionIds) &&
    x.questionIds.length > 0 &&
    isFiniteNumber(x.index) &&
    isObj(x.answers)
  )
}

/** A valid practice session with corrupt answers dropped and the index clamped. */
export function sanitizePractice(d: unknown): PracticeSession | null {
  if (!isPractice(d)) return null
  return {
    ...d,
    domainId: typeof d.domainId === 'string' ? d.domainId : undefined,
    taskId: typeof d.taskId === 'string' ? d.taskId : undefined,
    optionOrder: isObj(d.optionOrder) ? filterRecord(d.optionOrder, isStringArray) : null,
    index: clampInt(d.index, 0, d.questionIds.length - 1),
    answers: filterRecord(d.answers, isPracticeAnswer),
    startedAt: isFiniteNumber(d.startedAt) ? d.startedAt : 0,
    xpEarned: isFiniteNumber(d.xpEarned) ? d.xpEarned : 0,
    finished: d.finished === true,
  }
}

export const practiceStore = createPersistentStore<PracticeSession | null>({
  key: 'study.practice',
  version: 1,
  validate: (d) => d === null || isPractice(d),
  migrate: sanitizePractice,
  fallback: () => null,
})

export const useStudyState = () => useStore(studyStore)
export const usePracticeSession = () => useStore(practiceStore)

/**
 * The per-task record, under its own key so that writing it never touches the study state.
 * Every write goes through `update`, which re-reads storage first (see study/taskRecord.ts).
 */
export const taskRecordStore = createPersistentStore<TaskRecord>({
  key: TASK_RECORD_KEY,
  version: TASK_RECORD_VERSION,
  validate: (d) => isObj(d),
  migrate: migrateTaskRecord,
  fallback: emptyTaskRecord,
})

export const useTaskRecordState = () => useStore(taskRecordStore)

/**
 * Feed every answered exam item into the study engine; wrong answers enter the review queue.
 * With `taskOf` (the bank's task ids) the attempt is also counted per task, once.
 */
export function recordExamAttempt(attempt: Attempt, taskOf?: TaskOf): void {
  const events = examAnswerEvents({ examCode: attempt.examCode, submittedDay: dayKey(new Date(attempt.submittedAt)), items: attempt.items })
  studyStore.set((s) => events.reduce((acc, e) => recordAnswer(acc, e).state, s))
  if (taskOf) taskRecordStore.update((r) => countAttempt(r, attempt, taskOf))
}

/**
 * Count the stored attempts of the bank's exam that the task record does not hold yet. Both the
 * record and `readAttempts()` are read from storage at this moment, never from a stale copy.
 */
export function backfillTasks(bank: Bank, readAttempts: () => readonly CountableAttempt[]): void {
  taskRecordStore.update((r) => backfillTaskRecord(r, readAttempts(), bank.exam.code, (id) => bank.byId.get(id)?.taskId))
}

// --- practice ------------------------------------------------------------------

export interface StartPracticeOptions {
  bank: Bank
  mode: PracticeMode
  today: DayKey
  domainId?: string
  /** For `task`: the exam-guide task id. */
  taskId?: string
  size?: number
  /** For `missed`: the question ids to practise (see buildPracticeQueue). */
  questionIds?: readonly string[]
  shuffleOptions: boolean
  /** Fixed seed for the queue and option order (dev captures and tests); default random. */
  seed?: number
}

/** Start (and replace any) practice session. Returns null when there is nothing to practice. */
export function startPractice({ bank, mode, today, domainId, taskId, size, questionIds: wanted, shuffleOptions, seed: fixedSeed }: StartPracticeOptions): PracticeSession | null {
  const seed = fixedSeed ?? newSeed()
  const questionIds = buildPracticeQueue({
    mode,
    questions: bank.eligible,
    cards: Object.values(studyStore.get().cards).filter((c) => c.examCode === bank.exam.code),
    today,
    seed,
    domainId,
    taskId,
    size,
    questionIds: wanted,
  })
  if (questionIds.length === 0) return null
  const questions = questionIds.map((id) => bank.byId.get(id)!).filter(Boolean)
  const session: PracticeSession = {
    id: newId(),
    examCode: bank.exam.code,
    mode,
    domainId: mode === 'domain' ? domainId : undefined,
    taskId: mode === 'task' ? taskId : undefined,
    questionIds,
    optionOrder: shuffleOptions ? shuffleOptionOrder(questions, mulberry32(seed ^ 0x9e3779b9)) : null,
    index: 0,
    answers: {},
    startedAt: Date.now(),
    xpEarned: 0,
    finished: false,
  }
  practiceStore.set(session)
  return session
}

export function practiceSelect(q: Question, optionId: string): void {
  practiceStore.set((s) => (s ? selectPracticeOption(s, q, optionId) : s))
}

/** Check the answer, record it in the study state, and return XP gained. */
export function practiceCheck(q: Question, today: DayKey): number {
  const s = practiceStore.get()
  if (!s) return 0
  const nextS = checkPracticeAnswer(s, q)
  if (nextS === s) return 0
  const correct = nextS.answers[q.id]?.correct === true
  const res = recordAnswer(studyStore.get(), {
    questionId: q.id,
    examCode: q.examCode,
    domainId: q.domainId,
    correct,
    today,
    source: 'practice',
  })
  studyStore.set(res.state)
  const taskId = q.taskId
  if (taskId) taskRecordStore.update((r) => addTaskAnswer(r, q.examCode, taskId, correct))
  practiceStore.set({ ...nextS, xpEarned: nextS.xpEarned + res.xpGained })
  return res.xpGained
}

/** Record that the explanation was opened; returns XP gained (0 if already counted today). */
export function markExplanationRead(questionId: string, today: DayKey): number {
  const res = recordExplanationRead(studyStore.get(), questionId, today)
  if (res.xpGained > 0) {
    studyStore.set(res.state)
    practiceStore.set((s) => (s && s.questionIds.includes(questionId) ? { ...s, xpEarned: s.xpEarned + res.xpGained } : s))
  }
  return res.xpGained
}

export function practiceNext(): void {
  practiceStore.set((s) => (s ? advancePractice(s) : s))
}

export function endPractice(): void {
  practiceStore.set(null)
}
