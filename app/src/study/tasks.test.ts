import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Bank } from '../bank/load'
import { writeVersioned, readRaw, __resetStorageForTests } from '../lib/storage'
import { buildPracticeQueue, practiceStartExam } from './practice'
import { emptyStudyState, recordAnswer, STUDY_KEY, STUDY_VERSION, type StudyState } from './progress'
import { backfillTasks, studyStore, taskRecordStore } from './store'
import {
  MAX_COUNTED,
  TASK_RECORD_KEY,
  TASK_RECORD_VERSION,
  addTaskAnswer,
  backfillTaskRecord,
  countAttempt,
  emptyTaskRecord,
  migrateTaskRecord,
  needsTaskBackfill,
  taskAccuracy,
  weakestFirst,
  type CountableAttempt,
  type TaskRecord,
} from './taskRecord'
import { installFakeWindow } from '../test/fakeStorage'
import { makeQuestion } from '../test/helpers'

const T = '2026-12-05'
const item = (questionId: string, correct: boolean, selected = ['A']) => ({ questionId, domainId: 'D1', selected, correct, flagged: false })
const TASK: Record<string, string> = { q1: '1.1', q2: '1.1', q3: '1.2' }
const taskOf = (id: string) => TASK[id]
const X: CountableAttempt = { id: 'x', examCode: 'CCAR-F', items: [item('q1', true), item('q2', false), item('q3', false, [])] }

describe('per-task record', () => {
  it('counts answers per exam and task', () => {
    let r = emptyTaskRecord()
    r = addTaskAnswer(r, 'CCAR-F', '1.1', true)
    r = addTaskAnswer(r, 'CCAR-F', '1.1', false)
    r = addTaskAnswer(r, 'CCAO-F', '1.1', true)
    expect(r.tasks).toEqual({ 'CCAR-F': { '1.1': { answered: 2, correct: 1 } }, 'CCAO-F': { '1.1': { answered: 1, correct: 1 } } })
    expect(taskAccuracy(r, 'CCAR-F')).toEqual({ '1.1': { answered: 2, correct: 1, accuracy: 0.5 } })
  })

  it('counts a mock exam once, answered items of questions with a task only', () => {
    const r = countAttempt(emptyTaskRecord(), X, taskOf)
    expect(r.tasks).toEqual({ 'CCAR-F': { '1.1': { answered: 2, correct: 1 } } })
    expect(r.counted).toEqual(['x'])
    expect(countAttempt(r, X, taskOf)).toBe(r)
  })

  it('backfills uncounted attempts of one exam, oldest first, and is a no-op after', () => {
    const older = { id: 'o', examCode: 'CCAR-F', items: [item('q3', true)] }
    const other = { id: 'b', examCode: 'CCAO-F', items: [item('q1', true)] }
    const list = [X, other, older] // newest first, as stored
    expect(needsTaskBackfill(emptyTaskRecord(), list, 'CCAR-F')).toBe(true)
    const r = backfillTaskRecord(emptyTaskRecord(), list, 'CCAR-F', taskOf)
    expect(r.counted).toEqual(['o', 'x'])
    expect(r.tasks['CCAR-F']).toEqual({ '1.1': { answered: 2, correct: 1 }, '1.2': { answered: 1, correct: 1 } })
    expect(needsTaskBackfill(r, list, 'CCAR-F')).toBe(false)
    expect(backfillTaskRecord(r, list, 'CCAR-F', taskOf)).toBe(r)
  })

  // Two tabs: the tab that submits writes the attempt list, then its record. Another tab may
  // see either first; an attempt must count once either way.
  it('counts an attempt once when the attempt list arrives before the record', () => {
    const seenFirst = backfillTaskRecord(emptyTaskRecord(), [X], 'CCAR-F', taskOf) // this tab counts it
    const writtenBySubmitter = countAttempt(emptyTaskRecord(), X, taskOf)
    expect(seenFirst).toEqual(writtenBySubmitter) // whichever write lands last, X is in it once
    expect(backfillTaskRecord(writtenBySubmitter, [X], 'CCAR-F', taskOf)).toBe(writtenBySubmitter)
  })

  it('counts an attempt once when the record arrives before the attempt list', () => {
    const record = countAttempt(emptyTaskRecord(), X, taskOf)
    // This tab's attempt list does not have X yet: X must stay counted, not be pruned.
    const early = backfillTaskRecord(record, [], 'CCAR-F', taskOf)
    expect(early).toBe(record)
    const late = backfillTaskRecord(early, [X], 'CCAR-F', taskOf)
    expect(late.tasks['CCAR-F']!['1.1']).toEqual({ answered: 2, correct: 1 })
  })

  it('keeps the newest counted ids within its cap', () => {
    let r = emptyTaskRecord()
    for (let i = 0; i < MAX_COUNTED + 3; i++) r = countAttempt(r, { id: `a${i}`, examCode: 'CCAR-F', items: [] }, taskOf)
    expect(r.counted).toHaveLength(MAX_COUNTED)
    expect(r.counted[0]).toBe('a3')
  })

  it('reads stored data defensively', () => {
    expect(migrateTaskRecord(null, 1)).toEqual(emptyTaskRecord())
    expect(migrateTaskRecord({ tasks: { 'CCAR-F': { '1.1': { answered: 2, correct: 'x' } } }, counted: ['a', 'a', 3] }, 1)).toEqual({
      tasks: { 'CCAR-F': { '1.1': { answered: 2, correct: 0 } } },
      counted: ['a'],
    })
  })

  it('orders tasks weakest first, then the ones without a record in guide order', () => {
    const rec = {
      '1.2': { answered: 10, correct: 9, accuracy: 0.9 },
      '1.3': { answered: 4, correct: 2, accuracy: 0.5 },
      '1.10': { answered: 2, correct: 1, accuracy: 0.5 },
      '2.1': { answered: 5, correct: 1, accuracy: 0.2 },
    }
    expect(weakestFirst(['1.1', '1.2', '1.3', '1.10', '2.1', '1.4'], rec)).toEqual(['2.1', '1.10', '1.3', '1.2', '1.1', '1.4'])
  })
})

describe('backfill against storage shared with another tab', () => {
  let uninstall: () => void
  const bank = { exam: { code: 'CCAR-F' }, byId: new Map(Object.entries(TASK).map(([id, taskId]) => [id, { taskId }])) } as unknown as Bank
  const stored = <V>(key: string) => (JSON.parse(readRaw(key) ?? 'null') as { data: V } | null)?.data
  const otherTabStudy = (): StudyState =>
    recordAnswer(emptyStudyState(), { questionId: 'q2', examCode: 'CCAR-F', domainId: 'D1', correct: false, today: T, source: 'exam' }).state

  beforeEach(() => {
    ;({ uninstall } = installFakeWindow())
    __resetStorageForTests()
    studyStore.reload()
    taskRecordStore.reload()
    studyStore.get() // this tab has read its (empty) study state
  })
  afterEach(() => {
    uninstall()
    __resetStorageForTests()
  })

  it("never writes this tab's stale study state over the other tab's", () => {
    // The other tab submitted: list, study state and record are all in storage, but this tab has
    // only heard about the list so far.
    writeVersioned(STUDY_KEY, STUDY_VERSION, otherTabStudy())
    writeVersioned(TASK_RECORD_KEY, TASK_RECORD_VERSION, countAttempt(emptyTaskRecord(), X, taskOf))
    backfillTasks(bank, () => [X])
    expect(Object.keys(stored<StudyState>(STUDY_KEY)!.cards)).toEqual(['q2'])
    expect(stored<TaskRecord>(TASK_RECORD_KEY)!.tasks['CCAR-F']!['1.1']).toEqual({ answered: 2, correct: 1 })
  })

  it('counts once when the list reaches this tab before the record, and the record lands after', () => {
    writeVersioned(STUDY_KEY, STUDY_VERSION, otherTabStudy())
    backfillTasks(bank, () => [X]) // record not here yet: this tab counts X
    writeVersioned(TASK_RECORD_KEY, TASK_RECORD_VERSION, countAttempt(emptyTaskRecord(), X, taskOf)) // the other tab's write lands
    backfillTasks(bank, () => [X])
    expect(stored<TaskRecord>(TASK_RECORD_KEY)!.tasks['CCAR-F']!['1.1']).toEqual({ answered: 2, correct: 1 })
    expect(Object.keys(stored<StudyState>(STUDY_KEY)!.cards)).toEqual(['q2'])
  })

  it('counts once when the record reaches this tab before the list', () => {
    writeVersioned(TASK_RECORD_KEY, TASK_RECORD_VERSION, countAttempt(emptyTaskRecord(), X, taskOf))
    backfillTasks(bank, () => []) // list not here yet
    backfillTasks(bank, () => [X])
    expect(stored<TaskRecord>(TASK_RECORD_KEY)!.tasks['CCAR-F']!['1.1']).toEqual({ answered: 2, correct: 1 })
    expect(stored<TaskRecord>(TASK_RECORD_KEY)!.counted).toEqual(['x'])
  })
})

describe("practice mode 'task'", () => {
  const qs = [makeQuestion({ taskId: '1.1' }), makeQuestion({ taskId: '1.2' }), makeQuestion({ taskId: '1.1' }), makeQuestion()]

  it('draws only that task’s questions, shuffled by the seed', () => {
    const queue = buildPracticeQueue({ mode: 'task', taskId: '1.1', questions: qs, cards: [], today: T, seed: 3 })
    expect([...queue].sort()).toEqual([qs[0]!.id, qs[2]!.id].sort())
    expect(buildPracticeQueue({ mode: 'task', taskId: '1.1', questions: qs, cards: [], today: T, seed: 3 })).toEqual(queue)
    expect(buildPracticeQueue({ mode: 'task', taskId: '9.9', questions: qs, cards: [], today: T, seed: 3 })).toEqual([])
    expect(buildPracticeQueue({ mode: 'task', questions: qs, cards: [], today: T, seed: 3 })).toEqual([])
  })

  it('belongs to the exam its link names', () => {
    expect(practiceStartExam({ mode: 'task', exam: 'CCAO-F' }, [], 'CCAR-F')).toBe('CCAO-F')
    expect(practiceStartExam({ mode: 'task' }, [], 'CCAR-F')).toBe('CCAR-F')
  })
})
