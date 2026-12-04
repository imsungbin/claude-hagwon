import type { DomainStat } from './progress'

/** A question's task id, when the bank knows it. */
export type TaskOf = (questionId: string) => string | undefined

/**
 * The learner's record per exam-guide task (pure). It is stored under its own key
 * (`ccs.study.tasks`), apart from the study state, so writing it can never touch review cards,
 * domain stats, XP or the day log, and every write re-reads it from storage first
 * (`taskRecordStore.update`). Counting is idempotent per mock exam: `counted` holds the ids of
 * attempts already in `tasks`, and an id is never taken out while it could still be stored, so
 * an attempt counts once whichever tab sees it first and in whatever order its writes arrive.
 */
export interface TaskRecord {
  /** examCode → task id → answers to questions of that task (practice and mock exams). */
  tasks: Record<string, Record<string, DomainStat>>
  /** Mock-exam attempts already counted in `tasks`, oldest first. */
  counted: string[]
}

export const TASK_RECORD_KEY = 'study.tasks'
export const TASK_RECORD_VERSION = 1
/**
 * How many counted attempt ids are kept. Far above the 50 attempts the history stores, so an id
 * only falls off long after its attempt did (pruning against the stored list instead would
 * un-count an attempt whose list write had not reached this tab yet, and count it again).
 */
export const MAX_COUNTED = 500

export const emptyTaskRecord = (): TaskRecord => ({ tasks: {}, counted: [] })

export interface CountableAttempt {
  id: string
  examCode: string
  items: readonly { questionId: string; selected: readonly string[]; correct: boolean }[]
}

/** One more answer to a question of `taskId`. */
export function addTaskAnswer(record: TaskRecord, examCode: string, taskId: string, correct: boolean): TaskRecord {
  const exam = record.tasks[examCode] ?? {}
  const s = exam[taskId] ?? { answered: 0, correct: 0 }
  return { ...record, tasks: { ...record.tasks, [examCode]: { ...exam, [taskId]: { answered: s.answered + 1, correct: s.correct + (correct ? 1 : 0) } } } }
}

/** Count a mock exam's answered items once; the same record when it is already counted. */
export function countAttempt(record: TaskRecord, attempt: CountableAttempt, taskOf: TaskOf): TaskRecord {
  if (record.counted.includes(attempt.id)) return record
  let next = record
  for (const i of attempt.items) {
    const t = i.selected.length > 0 ? taskOf(i.questionId) : undefined
    if (t) next = addTaskAnswer(next, attempt.examCode, t, i.correct)
  }
  return { ...next, counted: [...record.counted, attempt.id].slice(-MAX_COUNTED) }
}

/** Count every stored attempt of one exam not counted yet. The same record when there is none. */
export function backfillTaskRecord(record: TaskRecord, attempts: readonly CountableAttempt[], examCode: string, taskOf: TaskOf): TaskRecord {
  // Oldest first, so `counted` keeps history order.
  return [...attempts].reverse().reduce((r, a) => (a.examCode === examCode ? countAttempt(r, a, taskOf) : r), record)
}

/** True when some stored attempt of this exam is not yet counted. */
export function needsTaskBackfill(record: Pick<TaskRecord, 'counted'>, attempts: readonly { id: string; examCode: string }[], examCode: string): boolean {
  return attempts.some((a) => a.examCode === examCode && !record.counted.includes(a.id))
}

export interface TaskAccuracy {
  answered: number
  correct: number
  /** correct / answered, or null when nothing answered yet. */
  accuracy: number | null
}

/** One exam's record per task id (tasks never answered are absent). */
export function taskAccuracy(record: Pick<TaskRecord, 'tasks'>, examCode: string): Record<string, TaskAccuracy> {
  const out: Record<string, TaskAccuracy> = {}
  for (const [id, s] of Object.entries(record.tasks[examCode] ?? {}))
    out[id] = { answered: s.answered, correct: s.correct, accuracy: s.answered ? s.correct / s.answered : null }
  return out
}

/**
 * Task ids ordered weakest first: tasks with a record by accuracy (lowest first, then fewer
 * answers first), then tasks without one, each group in guide order.
 */
export function weakestFirst(ids: readonly string[], record: Readonly<Record<string, TaskAccuracy>>): string[] {
  const guide = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true })
  return [...ids].sort((a, b) => {
    const x = record[a]?.accuracy ?? null
    const y = record[b]?.accuracy ?? null
    if (x === null || y === null) return x === y ? guide(a, b) : x === null ? 1 : -1
    return x - y || (record[a]?.answered ?? 0) - (record[b]?.answered ?? 0) || guide(a, b)
  })
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0)

export function migrateTaskRecord(data: unknown, _from: number): TaskRecord {
  if (!isObj(data)) return emptyTaskRecord()
  const tasks: TaskRecord['tasks'] = {}
  if (isObj(data.tasks))
    for (const [exam, m] of Object.entries(data.tasks)) {
      if (!isObj(m)) continue
      tasks[exam] = {}
      for (const [id, s] of Object.entries(m)) if (isObj(s)) tasks[exam][id] = { answered: num(s.answered), correct: num(s.correct) }
    }
  const counted = Array.isArray(data.counted) ? [...new Set(data.counted.filter((x): x is string => typeof x === 'string'))].slice(-MAX_COUNTED) : []
  return { tasks, counted }
}
