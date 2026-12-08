import { describe, expect, it } from 'vitest'
import { createSession } from './assemble'
import { filterReview, reviewCounts, reviewItems } from './review'
import { isCorrectSelection, scaledScore, scoreSession } from './scoring'
import * as S from './session'
import { crossedThreshold, elapsedMs, isExpired, remainingMs, submitTime } from './timer'
import { examAnswerEvents, examMissSplit } from '../study/progress'
import { makeQuestion, testExam } from '../test/helpers'
import type { ExamSession } from './types'

const single = makeQuestion({ domainId: 'D1' })
const multi = makeQuestion({ domainId: 'D2', type: 'multiple' }) // correct A + C
const third = makeQuestion({ domainId: 'D3' })
const questions = [single, multi, third]
const byId = new Map(questions.map((q) => [q.id, q]))

function session(): ExamSession {
  const { session } = createSession({ exam: testExam, questions, seed: 1, id: 's', now: 0, questionLocale: 'en', count: 3 })
  return session
}

describe('selection', () => {
  it('single replaces, multiple toggles and caps at selectCount', () => {
    let s = session()
    s = S.selectOption(s, single.id, 'A')
    s = S.selectOption(s, single.id, 'B')
    expect(s.answers[single.id]).toEqual(['B'])

    s = S.selectOption(s, multi.id, 'A')
    s = S.selectOption(s, multi.id, 'C')
    const capped = S.selectOption(s, multi.id, 'D')
    expect(capped).toBe(s)
    s = S.selectOption(s, multi.id, 'A')
    expect(s.answers[multi.id]).toEqual(['C'])
  })

  it('strike-through deselects, and selecting un-strikes', () => {
    let s = S.selectOption(session(), single.id, 'A')
    s = S.toggleStrike(s, single.id, 'A')
    expect(s.answers[single.id]).toEqual([])
    expect(s.struck[single.id]).toEqual(['A'])
    s = S.selectOption(s, single.id, 'A')
    expect(s.struck[single.id]).toEqual([])
  })

  it('navigation clamps to the question range', () => {
    let s = session()
    s = S.prev(s)
    expect(s.currentIndex).toBe(0)
    s = S.goTo(s, 99)
    expect(s.currentIndex).toBe(2)
  })
})

describe('scoring', () => {
  it('multiple-response is all-or-nothing', () => {
    expect(isCorrectSelection(['C', 'A'], ['A', 'C'])).toBe(true)
    expect(isCorrectSelection(['A'], ['A', 'C'])).toBe(false)
    expect(isCorrectSelection(['A', 'B'], ['A', 'C'])).toBe(false)
    expect(isCorrectSelection(['A', 'A'], ['A', 'C'])).toBe(false)
    expect(isCorrectSelection([], ['A'])).toBe(false)
  })

  it('scales linearly and rounds', () => {
    expect(scaledScore(0, 60, testExam)).toBe(100)
    expect(scaledScore(60, 60, testExam)).toBe(1000)
    expect(scaledScore(41, 60, testExam)).toBe(715) // 100 + 900*41/60 = 715
    expect(scaledScore(42, 60, testExam)).toBe(730)
  })

  it('scores a session with per-domain breakdown and pass/fail', () => {
    let s = session()
    s = S.selectOption(s, single.id, 'A') // correct
    s = S.selectOption(s, multi.id, 'A') // partial → wrong
    s = S.toggleFlag(s, third.id)
    const a = scoreSession({ session: s, exam: testExam, questions: byId, now: 60_000, autoSubmitted: false })
    expect(a.total).toBe(3)
    expect(a.correct).toBe(1)
    expect(a.scaledScore).toBe(400)
    expect(a.passed).toBe(false)
    expect(a.byDomain).toEqual([
      { domainId: 'D1', total: 1, correct: 1 },
      { domainId: 'D2', total: 1, correct: 0 },
      { domainId: 'D3', total: 1, correct: 0 },
    ])
    expect(a.items.find((i) => i.questionId === third.id)?.flagged).toBe(true)
    expect(a.elapsedMs).toBe(60_000)
  })

  it('passes at the passing score', () => {
    let s = session()
    for (const q of questions) for (const c of q.correctOptionIds) s = S.selectOption(s, q.id, c)
    const a = scoreSession({ session: s, exam: testExam, questions: byId, now: 1, autoSubmitted: false })
    expect(a.scaledScore).toBe(1000)
    expect(a.passed).toBe(true)
  })

  it('leaves questions missing from the bank unscored', () => {
    const a = scoreSession({ session: session(), exam: testExam, questions: new Map([[single.id, single]]), now: 1, autoSubmitted: false })
    expect(a.total).toBe(1)
    expect(a.missingQuestionIds).toHaveLength(2)
  })

  it('scores only the scored items, keeps the unscored ones in the attempt and names them', () => {
    let s: ExamSession = { ...session(), unscoredIds: [multi.id] }
    s = S.selectOption(s, single.id, 'A') // correct, scored
    s = S.selectOption(s, multi.id, 'A')
    s = S.selectOption(s, multi.id, 'C') // correct, but unscored
    const a = scoreSession({ session: s, exam: testExam, questions: byId, now: 1, autoSubmitted: false })
    expect(a.total).toBe(2)
    expect(a.correct).toBe(1)
    expect(a.scaledScore).toBe(550) // 100 + 900 × 1/2
    expect(a.unscoredIds).toEqual([multi.id])
    expect(a.items.map((i) => i.questionId)).toEqual(s.questionIds) // every item, for review and study
    expect(a.items.find((i) => i.questionId === multi.id)?.correct).toBe(true)
    // Domain results cover the scored items only: D2 held just the unscored one.
    expect(a.byDomain).toEqual([
      { domainId: 'D1', total: 1, correct: 1 },
      { domainId: 'D3', total: 1, correct: 0 },
    ])
  })

  it('still feeds unscored answers into study progress like any answer', () => {
    let s: ExamSession = { ...session(), unscoredIds: [single.id] }
    s = S.selectOption(s, single.id, 'B') // wrong and unscored: still buried for review
    const a = scoreSession({ session: s, exam: testExam, questions: byId, now: 1, autoSubmitted: false })
    const events = examAnswerEvents({ examCode: a.examCode, submittedDay: '2026-12-02', items: a.items })
    expect(events).toMatchObject([{ questionId: single.id, correct: false, source: 'exam' }])
    expect(examMissSplit(a)).toEqual({ buried: 1, blank: 2, missed: 3 })
  })

  it('decides pass and fail on the scored items alone', () => {
    let s: ExamSession = { ...session(), unscoredIds: [third.id] }
    for (const q of [single, multi]) for (const c of q.correctOptionIds) s = S.selectOption(s, q.id, c)
    const a = scoreSession({ session: s, exam: testExam, questions: byId, now: 1, autoSubmitted: false })
    expect(a.items.find((i) => i.questionId === third.id)?.correct).toBe(false) // missed, but unscored
    expect(a.scaledScore).toBe(1000)
    expect(a.passed).toBe(true)
  })
})

describe('timer', () => {
  const s = { startedAt: 1_000_000, durationMs: 120 * 60_000 }
  it('resumes from the stored start time after a reload', () => {
    const afterReload = s.startedAt + 45 * 60_000 // page reopened 45 min later
    expect(remainingMs(s, afterReload)).toBe(75 * 60_000)
    expect(isExpired(s, afterReload)).toBe(false)
  })
  it('expires at the deadline and never goes negative', () => {
    const end = s.startedAt + s.durationMs
    expect(isExpired(s, end - 1)).toBe(false)
    expect(isExpired(s, end)).toBe(true)
    expect(remainingMs(s, end + 5_000)).toBe(0)
  })
  it('scores a late-reopened expired session at the deadline', () => {
    const muchLater = s.startedAt + 10 * 60 * 60_000
    expect(submitTime(s, muchLater)).toBe(s.startedAt + s.durationMs)
    expect(elapsedMs(s, muchLater)).toBe(s.durationMs)
  })
  it('announces 30/10/5/1-minute thresholds once', () => {
    expect(crossedThreshold(15 * 60_000 + 500, 15 * 60_000 - 500)).toBe(15)
    expect(crossedThreshold(29 * 60_000, 28 * 60_000)).toBeUndefined()
    expect(crossedThreshold(60_500, 59_500)).toBe(1)
  })
})

describe('review screen', () => {
  it('filters all / unanswered (incl. incomplete multi) / flagged', () => {
    let s = session()
    s = S.selectOption(s, single.id, 'A') // answered
    s = S.selectOption(s, multi.id, 'A') // incomplete (1 of 2)
    s = S.toggleFlag(s, single.id)
    const items = reviewItems(s)
    const id = (list: ReturnType<typeof reviewItems>) => list.map((i) => i.questionId).sort()

    expect(filterReview(items, 'all')).toHaveLength(3)
    expect(id(filterReview(items, 'unanswered'))).toEqual([multi.id, third.id].sort())
    expect(id(filterReview(items, 'flagged'))).toEqual([single.id])
    expect(items.find((i) => i.questionId === multi.id)?.status).toBe('incomplete')
    expect(reviewCounts(items)).toEqual({ all: 3, answered: 1, unanswered: 2, flagged: 1 })
  })

  it('keeps exam order and index for jump-to', () => {
    const s = session()
    const items = reviewItems(s)
    expect(items.map((i) => i.questionId)).toEqual(s.questionIds)
    expect(items.map((i) => i.index)).toEqual([0, 1, 2])
  })
})
