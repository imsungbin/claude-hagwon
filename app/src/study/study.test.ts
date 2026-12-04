import { describe, expect, it } from 'vitest'
import { addDays, daysBetween } from '../lib/day'
import { INTERVAL_DAYS, dueCards, scheduleAnswer, type Card } from './leitner'
import { buildPracticeQueue, checkPracticeAnswer, selectPracticeOption, type PracticeSession } from './practice'
import {
  XP_EXPLANATION,
  XP_RECOVERED,
  computeStreak,
  emptyStudyState,
  examAnswerEvents,
  examMissSplit,
  migrateStudy,
  recordAnswer,
  recordExplanationRead,
  summarize,
  type DayLog,
} from './progress'
import { makeQuestion, testExam } from '../test/helpers'

const ref = { questionId: 'q1', examCode: 'TEST-X', domainId: 'D1' }
const T = '2026-12-02'

describe('day keys', () => {
  it('handles month/year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
  })
})

describe('Leitner scheduling', () => {
  it('a miss creates a box-1 card due tomorrow; a correct first answer creates nothing', () => {
    expect(scheduleAnswer(undefined, ref, true, T).card).toBeUndefined()
    const { card } = scheduleAnswer(undefined, ref, false, T)
    expect(card).toMatchObject({ box: 1, due: '2026-12-03', lapses: 1, mastered: false })
  })

  it('moves up one box per correct due review with growing intervals, then masters', () => {
    let card = scheduleAnswer(undefined, ref, false, T).card!
    let day = card.due
    for (let box = 2; box <= 5; box++) {
      const r = scheduleAnswer(card, ref, true, day)
      expect(r.wasDue).toBe(true)
      expect(r.recovered).toBe(true)
      card = r.card!
      expect(card.box).toBe(box)
      expect(daysBetween(day, card.due)).toBe(INTERVAL_DAYS[box - 1])
      day = card.due
    }
    card = scheduleAnswer(card, ref, true, day).card!
    expect(card.mastered).toBe(true)
    expect(dueCards([card], addDays(day, 100))).toHaveLength(0)
  })

  it('a correct answer before the due date changes nothing', () => {
    const card = scheduleAnswer(undefined, ref, false, T).card!
    const r = scheduleAnswer(card, ref, true, T) // same day, due tomorrow
    expect(r.wasDue).toBe(false)
    expect(r.card!.box).toBe(1)
    expect(r.card!.due).toBe(card.due)
  })

  it('a miss sends any card back to box 1', () => {
    const card: Card = { ...ref, box: 4, due: T, lapses: 1, lastReviewed: T, mastered: false }
    const r = scheduleAnswer(card, ref, false, T)
    expect(r.card).toMatchObject({ box: 1, due: '2026-12-03', lapses: 2 })
  })

  it('due queue is per local day, oldest first', () => {
    const a: Card = { ...ref, questionId: 'a', box: 2, due: '2026-12-01', lapses: 1, lastReviewed: T, mastered: false }
    const b: Card = { ...ref, questionId: 'b', box: 1, due: '2026-11-28', lapses: 1, lastReviewed: T, mastered: false }
    const c: Card = { ...ref, questionId: 'c', box: 1, due: '2026-12-03', lapses: 1, lastReviewed: T, mastered: false }
    expect(dueCards([a, b, c], T).map((x) => x.questionId)).toEqual(['b', 'a'])
    expect(dueCards([a, b, c], '2026-12-03').map((x) => x.questionId)).toEqual(['b', 'a', 'c'])
  })
})

describe('streak', () => {
  const log = (answered: number): DayLog => ({ answered, correct: 0, recovered: 0, xp: 0, explanationsRead: [] })

  it('counts consecutive local days ending today', () => {
    const days = { '2026-11-30': log(3), '2026-12-01': log(1), '2026-12-02': log(5) }
    expect(computeStreak(days, '2026-12-02')).toEqual({ current: 3, best: 3, todayActive: true })
  })
  it('stays alive until today ends if yesterday was active', () => {
    const days = { '2026-11-30': log(3), '2026-12-01': log(1) }
    expect(computeStreak(days, '2026-12-02')).toMatchObject({ current: 2, todayActive: false })
  })
  it('breaks after a missed day, keeps the best run, and crosses month/year boundaries', () => {
    const days = { '2026-12-29': log(1), '2026-12-30': log(1), '2026-12-31': log(1), '2027-01-01': log(1), '2027-01-03': log(1) }
    expect(computeStreak(days, '2027-01-03')).toEqual({ current: 1, best: 4, todayActive: true })
    expect(computeStreak(days, '2027-01-05')).toMatchObject({ current: 0 })
  })
})

describe('progress and XP', () => {
  it('awards XP for recovering a missed question, not for plain volume', () => {
    let s = emptyStudyState()
    const correctFresh = recordAnswer(s, { ...ref, questionId: 'fresh', correct: true, today: T, source: 'practice' })
    expect(correctFresh.xpGained).toBe(0)
    s = recordAnswer(s, { ...ref, correct: false, today: T, source: 'exam' }).state
    const tomorrow = addDays(T, 1)
    const r = recordAnswer(s, { ...ref, correct: true, today: tomorrow, source: 'practice' })
    expect(r.xpGained).toBe(XP_RECOVERED)
    expect(r.state.xpTotal).toBe(XP_RECOVERED)
    expect(r.state.days[tomorrow]).toMatchObject({ answered: 1, correct: 1, recovered: 1 })
  })

  it('exam answers feed study only when answered: wrong ones are buried, blanks are ignored', () => {
    const outcome = {
      examCode: 'TEST-X',
      submittedDay: T,
      items: [
        { questionId: 'right', domainId: 'D1', selected: ['A'], correct: true },
        { questionId: 'wrong', domainId: 'D1', selected: ['B'], correct: false },
        { questionId: 'blank1', domainId: 'D2', selected: [], correct: false },
        { questionId: 'blank2', domainId: 'D2', selected: [], correct: false },
      ],
    }
    const events = examAnswerEvents(outcome)
    expect(events.map((e) => e.questionId)).toEqual(['right', 'wrong'])
    const s = events.reduce((acc, e) => recordAnswer(acc, e).state, emptyStudyState())
    expect(Object.keys(s.cards)).toEqual(['wrong'])
    expect(s.cards.wrong).toMatchObject({ box: 1, due: '2026-12-03' })
    expect(s.days[T]).toMatchObject({ answered: 2, correct: 1 }) // exam answers count toward goal/streak
    expect(s.domains['TEST-X']).toEqual({ D1: { answered: 2, correct: 1 } }) // blanks don't touch accuracy
    expect(examMissSplit(outcome)).toEqual({ buried: 1, blank: 2, missed: 3 })
  })

  it('an early submit with mostly blanks does not flood the review queue', () => {
    const items = Array.from({ length: 60 }, (_, n) => ({ questionId: `q${n}`, domainId: 'D1', selected: n < 4 ? ['A'] : [], correct: n === 0 }))
    const s = examAnswerEvents({ examCode: 'TEST-X', submittedDay: T, items }).reduce((acc, e) => recordAnswer(acc, e).state, emptyStudyState())
    expect(Object.keys(s.cards)).toHaveLength(3)
    expect(examMissSplit({ items })).toEqual({ buried: 3, blank: 56, missed: 59 })
  })

  it('a correct exam answer still promotes a due card', () => {
    let s = recordAnswer(emptyStudyState(), { ...ref, correct: false, today: T, source: 'practice' }).state
    const tomorrow = addDays(T, 1)
    const [e] = examAnswerEvents({ examCode: 'TEST-X', submittedDay: tomorrow, items: [{ questionId: 'q1', domainId: 'D1', selected: ['A'], correct: true }] })
    s = recordAnswer(s, e!).state
    expect(s.cards.q1).toMatchObject({ box: 2 })
  })

  it('explanation XP once per question per day', () => {
    let s = emptyStudyState()
    const a = recordExplanationRead(s, 'q1', T)
    expect(a.xpGained).toBe(XP_EXPLANATION)
    s = a.state
    expect(recordExplanationRead(s, 'q1', T).xpGained).toBe(0)
    expect(recordExplanationRead(s, 'q1', addDays(T, 1)).xpGained).toBe(XP_EXPLANATION)
  })

  it('summarizes due, goal and domain accuracy for the dashboard', () => {
    let s = emptyStudyState()
    s = recordAnswer(s, { ...ref, correct: false, today: T, source: 'practice' }).state
    s = recordAnswer(s, { ...ref, questionId: 'q2', domainId: 'D2', correct: true, today: T, source: 'practice' }).state
    const sum = summarize(s, testExam, addDays(T, 1), 10)
    expect(sum.dueToday).toBe(1)
    expect(sum.todayAnswered).toBe(0)
    expect(sum.streak.current).toBe(1)
    const today = summarize(s, testExam, T, 2)
    expect(today.goalMet).toBe(true)
    expect(today.domains.find((d) => d.domainId === 'D1')).toMatchObject({ answered: 1, correct: 0, accuracy: 0 })
    expect(today.domains.find((d) => d.domainId === 'D3')?.accuracy).toBeNull()
  })

  it('migration drops malformed records', () => {
    const s = migrateStudy({ cards: { x: { due: 'bad' }, y: { examCode: 'E', domainId: 'D1', due: T, box: 9 } }, days: { nope: {} }, xpTotal: 'a' }, 1)
    expect(Object.keys(s.cards)).toEqual(['y'])
    expect(s.cards.y!.box).toBe(5)
    expect(s.days).toEqual({})
    expect(s.xpTotal).toBe(0)
  })
})

describe('practice', () => {
  const qs = [makeQuestion({ domainId: 'D1' }), makeQuestion({ domainId: 'D2', type: 'multiple' }), makeQuestion({ domainId: 'D2' })]

  it('builds review queues from due cards that still exist', () => {
    const card: Card = { questionId: qs[0]!.id, examCode: 'TEST-X', domainId: 'D1', box: 1, due: T, lapses: 1, lastReviewed: T, mastered: false }
    const gone: Card = { ...card, questionId: 'deleted' }
    expect(buildPracticeQueue({ mode: 'review', questions: qs, cards: [card, gone], today: T, seed: 1 })).toEqual([qs[0]!.id])
    expect(buildPracticeQueue({ mode: 'domain', domainId: 'D2', questions: qs, cards: [], today: T, seed: 1 }).sort()).toEqual([qs[1]!.id, qs[2]!.id].sort())
  })

  it('requires exactly selectCount selections to check', () => {
    const q = qs[1]!
    let s: PracticeSession = { id: 'p', examCode: 'TEST-X', mode: 'random', questionIds: [q.id], optionOrder: null, index: 0, answers: {}, startedAt: 0, xpEarned: 0, finished: false }
    s = selectPracticeOption(s, q, 'A')
    expect(checkPracticeAnswer(s, q)).toBe(s)
    s = selectPracticeOption(s, q, 'C')
    s = checkPracticeAnswer(s, q)
    expect(s.answers[q.id]).toMatchObject({ checked: true, correct: true })
    expect(selectPracticeOption(s, q, 'B')).toBe(s) // locked after checking
  })
})
