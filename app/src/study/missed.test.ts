import { describe, expect, it } from 'vitest'
import { buildPracticeQueue, practiceStartExam } from './practice'
import { makeQuestion } from '../test/helpers'

describe("practice mode 'missed'", () => {
  const qs = [makeQuestion(), makeQuestion(), makeQuestion()]
  const ids = qs.map((q) => q.id)

  it('keeps the given order and skips unknown or ineligible ids and repeats', () => {
    const queue = buildPracticeQueue({
      mode: 'missed',
      questions: qs.slice(0, 2), // the third is not eligible (e.g. needs-fix)
      cards: [],
      today: '2026-12-02',
      seed: 1,
      questionIds: [ids[1]!, 'gone', ids[2]!, ids[0]!, ids[1]!],
    })
    expect(queue).toEqual([ids[1], ids[0]])
  })

  it('honours an explicit size and is empty without ids', () => {
    const base = { mode: 'missed' as const, questions: qs, cards: [], today: '2026-12-02', seed: 1 }
    expect(buildPracticeQueue({ ...base, questionIds: ids, size: 2 })).toEqual(ids.slice(0, 2))
    expect(buildPracticeQueue(base)).toEqual([])
  })
})

describe('which exam a practice link starts', () => {
  const attempts = [
    { id: 'a1', examCode: 'CCAR-F' },
    { id: 'a2', examCode: 'CCAO-F' },
  ]

  it('follows the link, else the exam being prepared for', () => {
    expect(practiceStartExam({ mode: 'random', exam: 'CCAR-F' }, attempts, 'CCAO-F')).toBe('CCAR-F')
    expect(practiceStartExam({ mode: 'domain' }, attempts, 'CCAO-F')).toBe('CCAO-F')
  })

  it("follows the attempt for 'missed', whose questions only exist in that exam", () => {
    expect(practiceStartExam({ mode: 'missed', attempt: 'a1' }, attempts, 'CCAO-F')).toBe('CCAR-F')
    expect(practiceStartExam({ mode: 'missed', attempt: 'a1', exam: 'CCAO-F' }, attempts, 'CCAO-F')).toBe('CCAR-F')
    expect(practiceStartExam({ mode: 'missed', attempt: 'gone', exam: 'CCAO-F' }, attempts, 'CCAR-F')).toBe('CCAO-F')
    expect(practiceStartExam({ mode: 'missed', attempt: 'gone' }, attempts, 'CCAR-F')).toBe('CCAR-F')
  })
})
