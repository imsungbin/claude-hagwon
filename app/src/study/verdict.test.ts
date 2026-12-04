import { describe, expect, it } from 'vitest'
import type { Card } from './leitner'
import { sameResultRun, verdictCase, type VerdictInput } from './verdict'

const T = '2026-12-04'
const card = (over: Partial<Card>): Card => ({ questionId: 'q', examCode: 'X', domainId: 'D1', box: 1, due: T, lapses: 1, lastReviewed: T, mastered: false, ...over })
const input = (over: Partial<VerdictInput>): VerdictInput => ({
  correct: true,
  before: undefined,
  mastered: false,
  selected: ['A'],
  correctOptionIds: ['A'],
  run: 1,
  ...over,
})

describe('verdictCase', () => {
  it('right answers: mastered, then recovered, then streak, then plain', () => {
    expect(verdictCase(input({ mastered: true, before: card({ box: 5 }), run: 5 }))).toEqual({ kind: 'mastered' })
    expect(verdictCase(input({ before: card({}), run: 4 }))).toEqual({ kind: 'recovered' })
    expect(verdictCase(input({ before: card({ mastered: true }), run: 3 }))).toEqual({ kind: 'streak', count: 3 })
    expect(verdictCase(input({ run: 2 }))).toEqual({ kind: 'correct' })
  })

  it('misses: rough patch, then partial, then slipped or again, then plain', () => {
    const miss = { correct: false, selected: ['B'] }
    expect(verdictCase(input({ ...miss, run: 3, before: card({ box: 3 }) }))).toEqual({ kind: 'rough-patch', count: 3 })
    expect(verdictCase(input({ ...miss, selected: ['A', 'C'], correctOptionIds: ['A', 'B'], before: card({ box: 3 }) }))).toEqual({
      kind: 'partial',
      right: 1,
      of: 2,
    })
    expect(verdictCase(input({ ...miss, before: card({ box: 2 }) }))).toEqual({ kind: 'slipped' })
    expect(verdictCase(input({ ...miss, before: card({ box: 1, mastered: true }) }))).toEqual({ kind: 'slipped' })
    expect(verdictCase(input({ ...miss, before: card({ box: 1 }) }))).toEqual({ kind: 'again' })
    expect(verdictCase(input({ ...miss, run: 2 }))).toEqual({ kind: 'missed' })
  })

  it('a multi-select miss with no right pick is a plain miss', () => {
    expect(verdictCase(input({ correct: false, selected: ['C', 'D'], correctOptionIds: ['A', 'B'] }))).toEqual({ kind: 'missed' })
  })
})

describe('sameResultRun', () => {
  const answers = {
    a: { selected: ['A'], checked: true, correct: false },
    b: { selected: ['A'], checked: true, correct: true },
    c: { selected: ['A'], checked: true, correct: true },
    d: { selected: [], checked: false, correct: false },
  }
  const questionIds = ['a', 'b', 'c', 'd']

  it('counts same-result answers back from the current question', () => {
    expect(sameResultRun({ questionIds, answers, index: 2 })).toBe(2)
    expect(sameResultRun({ questionIds, answers, index: 0 })).toBe(1)
  })

  it('is 0 while the current question is unchecked', () => {
    expect(sameResultRun({ questionIds, answers, index: 3 })).toBe(0)
  })
})
