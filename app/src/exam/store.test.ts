import { describe, expect, it } from 'vitest'
import { isSession, sanitizeAttempts, sanitizeSession } from './store'
import { sanitizePractice } from '../study/store'

const session = () => ({
  id: 's1',
  examCode: 'TEST-X',
  seed: 1,
  questionIds: ['q1', 'q2', 'q3'],
  meta: { q1: { domainId: 'D1', selectCount: 1 }, q2: { domainId: 'D2', selectCount: 2 }, q3: { domainId: 'D1', selectCount: 1 } },
  optionOrder: null,
  scenarioIds: [],
  unscoredIds: ['q3'],
  startedAt: 1_000,
  durationMs: 60_000,
  questionLocale: 'en',
  answers: { q1: ['A'] },
  flagged: { q2: true },
  struck: {},
  notes: '',
  currentIndex: 1,
})

describe('stored exam session validation', () => {
  it('accepts a well-formed session unchanged', () => {
    expect(sanitizeSession(session())).toEqual(session())
  })

  it('rejects sessions the screen cannot render', () => {
    const bad: unknown[] = [
      null,
      [],
      { ...session(), questionIds: [] },
      { ...session(), questionIds: ['q1', 7] },
      { ...session(), meta: { q1: { domainId: 'D1', selectCount: 1 } } }, // q2, q3 missing
      { ...session(), durationMs: 0 },
      { ...session(), startedAt: 'yesterday' },
      { ...session(), answers: null },
    ]
    for (const b of bad) {
      expect(isSession(b)).toBe(false)
      expect(sanitizeSession(b)).toBeNull()
    }
  })

  it('drops corrupt inner entries and clamps the index instead of crashing', () => {
    const s = sanitizeSession({
      ...session(),
      answers: { q1: ['A'], q2: 'B', q3: [1] },
      flagged: { q1: true, q2: 'yes' },
      struck: { q1: ['B'], q2: null },
      optionOrder: { q1: ['B', 'A'], q2: 'nope' },
      currentIndex: 99,
      questionLocale: 'fr',
      notes: 5,
    })!
    expect(s.answers).toEqual({ q1: ['A'] })
    expect(s.flagged).toEqual({ q1: true })
    expect(s.struck).toEqual({ q1: ['B'] })
    expect(s.optionOrder).toEqual({ q1: ['B', 'A'] })
    expect(s.currentIndex).toBe(2)
    expect(s.questionLocale).toBe('en')
    expect(s.notes).toBe('')
  })

  it('keeps the unscored items, and reads a session stored before they existed as all scored', () => {
    const legacy: Record<string, unknown> = session()
    delete legacy.unscoredIds
    expect(isSession(legacy)).toBe(true)
    expect(sanitizeSession(legacy)?.unscoredIds).toEqual([])
    expect(sanitizeSession({ ...session(), unscoredIds: 'q1' })?.unscoredIds).toEqual([])
    // Ids that are not in the exam are dropped.
    expect(sanitizeSession({ ...session(), unscoredIds: ['q2', 'zz', 4] })?.unscoredIds).toEqual([])
    expect(sanitizeSession({ ...session(), unscoredIds: ['q2', 'zz'] })?.unscoredIds).toEqual(['q2'])
  })
})

describe('stored attempt history validation', () => {
  const attempt = (id: string) => ({
    id,
    examCode: 'TEST-X',
    scaledScore: 800,
    submittedAt: 2_000,
    items: [{ questionId: 'q1', domainId: 'D1', selected: ['A'], correct: true, flagged: false }],
    byDomain: [{ domainId: 'D1', total: 1, correct: 1 }],
  })

  it('keeps valid attempts and drops only the corrupt ones', () => {
    const list = sanitizeAttempts([attempt('a'), { ...attempt('b'), items: [{ questionId: 'q1' }] }, 'junk', { ...attempt('c'), byDomain: null }, attempt('d')])
    expect(list.map((a) => a.id)).toEqual(['a', 'd'])
    expect(list[0]).toMatchObject({ optionOrder: null, scenarioIds: [], missingQuestionIds: [] })
  })

  it('keeps unscored items and leaves attempts stored before them as they were scored', () => {
    const [legacy, withUnscored] = sanitizeAttempts([attempt('old'), { ...attempt('new'), unscoredIds: ['q9'] }])
    expect(legacy).toMatchObject({ scaledScore: 800, unscoredIds: [] })
    expect(withUnscored?.unscoredIds).toEqual(['q9'])
  })

  it('returns an empty history for non-lists', () => {
    expect(sanitizeAttempts({ a: 1 })).toEqual([])
  })
})

describe('stored practice session validation', () => {
  const practice = () => ({
    id: 'p1',
    examCode: 'TEST-X',
    mode: 'random',
    questionIds: ['q1', 'q2'],
    optionOrder: null,
    index: 0,
    answers: { q1: { selected: ['A'], checked: true, correct: true } },
    startedAt: 1,
    xpEarned: 3,
    finished: false,
  })

  it('accepts a well-formed session', () => {
    expect(sanitizePractice(practice())).toEqual({ ...practice(), domainId: undefined })
  })

  it('rejects unknown modes and empty queues, and repairs the rest', () => {
    expect(sanitizePractice({ ...practice(), mode: 'speedrun' })).toBeNull()
    expect(sanitizePractice({ ...practice(), questionIds: [] })).toBeNull()
    const p = sanitizePractice({ ...practice(), index: -4, answers: { q1: { selected: 'A' }, q2: { selected: [], checked: false } }, xpEarned: 'lots' })!
    expect(p.index).toBe(0)
    expect(p.answers).toEqual({ q2: { selected: [], checked: false } })
    expect(p.xpEarned).toBe(0)
  })
})
