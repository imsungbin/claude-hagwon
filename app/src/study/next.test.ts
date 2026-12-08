import { describe, expect, it } from 'vitest'
import { addDays } from '../lib/day'
import type { Card } from './leitner'
import { scheduleAnswer } from './leitner'
import {
  acornOutcome,
  boxCounts,
  crossedGoal,
  isNewLearner,
  nextDigDay,
  recommendNext,
  targetAccuracy,
  weakestDomain,
  type NextActionInput,
} from './next'
import { emptyStudyState, recordAnswer, summarize, type DomainAccuracy, type StudySummary } from './progress'
import { testExam } from '../test/helpers'

const T = '2026-12-02'
const ref = { questionId: 'q1', examCode: 'TEST-X', domainId: 'D1' }
const card = (over: Partial<Card>): Card => ({ ...ref, box: 1, due: T, lapses: 1, lastReviewed: T, mastered: false, ...over })
const dom = (domainId: string, answered: number, correct: number): DomainAccuracy => ({
  domainId,
  answered,
  correct,
  accuracy: answered ? correct / answered : null,
})

const blank = (): StudySummary => summarize(emptyStudyState(), testExam, T, 10)

describe('targetAccuracy', () => {
  it('maps the passing score onto the linear estimate', () => {
    expect(targetAccuracy(testExam)).toBeCloseTo(620 / 900, 6)
    expect(targetAccuracy({ passingScore: 5, scaleMin: 5, scaleMax: 5 })).toBe(0)
  })
})

describe('weakestDomain', () => {
  const target = 0.69
  it('picks the lowest accuracy below target with enough answers', () => {
    const d = [dom('D1', 10, 6), dom('D2', 4, 0), dom('D3', 8, 3), dom('D4', 0, 0), dom('D5', 9, 8)]
    expect(weakestDomain(d, target)?.domainId).toBe('D3') // D2 has too few answers
  })
  it('returns null when every domain is on track or has too little data', () => {
    expect(weakestDomain([dom('D1', 10, 9), dom('D2', 2, 0)], target)).toBeNull()
  })
  it('breaks ties by exam weight, then id', () => {
    const d = [dom('D2', 10, 5), dom('D1', 10, 5), dom('D3', 10, 5)]
    expect(weakestDomain(d, target, { D1: 27, D2: 18, D3: 20 })?.domainId).toBe('D1')
    expect(weakestDomain(d, target)?.domainId).toBe('D1')
  })
})

describe('isNewLearner', () => {
  it('is true only with no history at all', () => {
    expect(isNewLearner(blank(), 0)).toBe(true)
    expect(isNewLearner(blank(), 1)).toBe(false)
    const s = recordAnswer(emptyStudyState(), { ...ref, correct: true, today: T, source: 'practice' }).state
    expect(isNewLearner(summarize(s, testExam, addDays(T, 3), 10), 0)).toBe(false)
  })
})

describe('boxCounts and nextDigDay', () => {
  const cards = [
    card({ questionId: 'a', box: 1, due: T }),
    card({ questionId: 'b', box: 2, due: addDays(T, 2) }),
    card({ questionId: 'c', box: 2, due: addDays(T, 2) }),
    card({ questionId: 'd', box: 5, due: addDays(T, 9) }),
    card({ questionId: 'e', box: 5, due: T, mastered: true }),
    card({ questionId: 'f', box: 3, due: addDays(T, 1), examCode: 'OTHER' }),
  ]
  it('counts acorns per box for one exam, without mastered ones', () => {
    expect(boxCounts(cards, 'TEST-X')).toEqual([1, 2, 0, 0, 1])
  })
  it('finds the next day after today with acorns due', () => {
    expect(nextDigDay(cards, T, 'TEST-X')).toEqual({ day: addDays(T, 2), inDays: 2, count: 2 })
    expect(nextDigDay([cards[0]!], T, 'TEST-X')).toBeNull()
  })
})

describe('recommendNext', () => {
  const base = (over: Partial<NextActionInput> = {}): NextActionInput => ({
    summary: blank(),
    examCode: 'TEST-X',
    examActive: false,
    practice: null,
    attempts: 0,
    target: 0.69,
    ...over,
  })
  const practice = { examCode: 'TEST-X', mode: 'random' as const, questionIds: ['x', 'y', 'z'], answers: { x: { selected: ['A'], checked: true } }, finished: false }

  it('puts a running mock exam first', () => {
    expect(recommendNext(base({ examActive: true, practice })).kind).toBe('resume-exam')
  })
  it('then a practice left half way', () => {
    expect(recommendNext(base({ practice }))).toEqual({ kind: 'resume-practice', mode: 'random', domainId: undefined, done: 1, total: 3 })
    expect(recommendNext(base({ practice: { ...practice, finished: true } })).kind).toBe('first')
    expect(recommendNext(base({ practice: { ...practice, examCode: 'OTHER' } })).kind).toBe('first')
  })
  it('then acorns due today', () => {
    expect(recommendNext(base({ summary: { ...blank(), dueToday: 4, inQueue: 6 } }))).toEqual({ kind: 'review', due: 4 })
  })
  it('a brand-new learner gets a first session', () => {
    expect(recommendNext(base()).kind).toBe('first')
  })
  it('with the goal open, the weakest domain, else ten random questions', () => {
    const domains = [dom('D1', 10, 4), dom('D2', 10, 9), dom('D3', 0, 0), dom('D4', 0, 0), dom('D5', 0, 0)]
    const summary = { ...blank(), domains, xpTotal: 4, streak: { current: 1, best: 1, todayActive: false } }
    expect(recommendNext(base({ summary }))).toEqual({ kind: 'weak-domain', domainId: 'D1', accuracy: 0.4, answered: 10 })
    const onTrack = { ...summary, domains: [dom('D1', 10, 8)] }
    expect(recommendNext(base({ summary: onTrack })).kind).toBe('random')
  })
  it('rests once the goal is met and nothing is due', () => {
    const summary = { ...blank(), todayAnswered: 10, goalMet: true, goalProgress: 1, streak: { current: 1, best: 1, todayActive: true } }
    expect(recommendNext(base({ summary })).kind).toBe('rest')
  })
})

describe('acornOutcome', () => {
  it('a first miss buries the acorn until tomorrow', () => {
    const after = scheduleAnswer(undefined, ref, false, T).card
    expect(acornOutcome(undefined, after, false, T)).toEqual({ kind: 'buried', inDays: 1 })
  })
  it('a repeat miss reburies it in the shallowest box', () => {
    const before = card({ box: 4, due: T })
    const after = scheduleAnswer(before, ref, false, T).card
    expect(acornOutcome(before, after, false, T)).toEqual({ kind: 'reburied', inDays: 1 })
  })
  it('a right answer on a never-missed question keeps nothing', () => {
    expect(acornOutcome(undefined, undefined, true, T)).toEqual({ kind: 'kept-out' })
  })
  it('a right answer on a due acorn buries it deeper', () => {
    const before = card({ box: 2, due: T })
    const after = scheduleAnswer(before, ref, true, T).card
    expect(acornOutcome(before, after, true, T)).toEqual({ kind: 'moved', box: 3, inDays: 4 })
  })
  it('a right answer in the deepest box graduates it', () => {
    const before = card({ box: 5, due: T })
    const after = scheduleAnswer(before, ref, true, T).card
    expect(acornOutcome(before, after, true, T)).toEqual({ kind: 'mastered' })
  })
  it('a right answer before the due day changes no schedule', () => {
    const before = card({ box: 2, due: addDays(T, 2) })
    const after = scheduleAnswer(before, ref, true, T).card
    expect(acornOutcome(before, after, true, T)).toEqual({ kind: 'early', inDays: 2 })
  })
})

describe('crossedGoal', () => {
  it('is true only for the session that carried the count across the goal', () => {
    expect(crossedGoal(10, 4, 10)).toBe(true)
    expect(crossedGoal(12, 2, 10)).toBe(false) // goal was already met before this session
    expect(crossedGoal(9, 9, 10)).toBe(false)
    expect(crossedGoal(3, 3, 0)).toBe(false)
  })
})
