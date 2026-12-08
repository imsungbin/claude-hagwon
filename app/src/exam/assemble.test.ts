import { describe, expect, it } from 'vitest'
import { allocateByDomain, assembleExam, createSession, largestRemainder, orderedOptions, pickUnscored, unscoredCount } from './assemble'
import { makeBank, makeQuestion, testExam } from '../test/helpers'

describe('largestRemainder', () => {
  it('apportions 60 questions by the CCAR-F weights', () => {
    // quotas 16.2, 10.8, 12, 12, 9 → floors 59, the spare seat goes to the .8
    expect(largestRemainder([27, 18, 20, 20, 15], 60)).toEqual([16, 11, 12, 12, 9])
  })
  it('always sums to the total and breaks ties by order', () => {
    expect(largestRemainder([1, 1, 1], 4)).toEqual([2, 1, 1])
    for (const total of [1, 7, 33, 60, 61]) {
      expect(largestRemainder([27, 18, 20, 20, 15], total).reduce((a, b) => a + b)).toBe(total)
    }
  })
  it('treats all-zero weights as equal', () => {
    expect(largestRemainder([0, 0], 3)).toEqual([2, 1])
  })
})

describe('allocateByDomain', () => {
  it('redistributes a short domain to the others by weight', () => {
    const alloc = allocateByDomain(testExam.domains, 60, { D1: 5, D2: 100, D3: 100, D4: 100, D5: 100 })
    expect(alloc.D1).toBe(5)
    expect(Object.values(alloc).reduce((a, b) => a + b)).toBe(60)
    // D2..D5 split the remaining 55 by 18:20:20:15
    expect(alloc).toEqual({ D1: 5, D2: 14, D3: 15, D4: 15, D5: 11 })
  })
  it('caps at what exists', () => {
    const alloc = allocateByDomain(testExam.domains, 60, { D1: 3, D2: 2, D3: 0, D4: 1, D5: 0 })
    expect(alloc).toEqual({ D1: 3, D2: 2, D3: 0, D4: 1, D5: 0 })
  })
})

describe('assembleExam', () => {
  const bank = makeBank({ D1: 40, D2: 40, D3: 40, D4: 40, D5: 40 })

  it('draws a stratified 60-question exam', () => {
    const a = assembleExam({ exam: testExam, questions: bank, seed: 1 })
    expect(a.questionIds).toHaveLength(60)
    expect(new Set(a.questionIds).size).toBe(60)
    const byId = new Map(bank.map((q) => [q.id, q]))
    const counts: Record<string, number> = {}
    for (const id of a.questionIds) {
      const d = byId.get(id)!.domainId
      counts[d] = (counts[d] ?? 0) + 1
    }
    expect(counts).toEqual({ D1: 16, D2: 11, D3: 12, D4: 12, D5: 9 })
    expect(a.shortfall).toBe(0)
    expect(a.optionOrder).toBeNull()
  })

  it('is reproducible from the seed and independent of input order', () => {
    const a = assembleExam({ exam: testExam, questions: bank, seed: 42 })
    const b = assembleExam({ exam: testExam, questions: [...bank].reverse(), seed: 42 })
    const c = assembleExam({ exam: testExam, questions: bank, seed: 43 })
    expect(b.questionIds).toEqual(a.questionIds)
    expect(c.questionIds).not.toEqual(a.questionIds)
  })

  it('excludes needs-fix questions and reports a shortfall for small banks', () => {
    const small = [
      ...makeBank({ D1: 2, D2: 2 }),
      makeQuestion({ domainId: 'D3', review: { status: 'needs-fix' } }),
    ]
    const a = assembleExam({ exam: testExam, questions: small, seed: 7 })
    expect(a.questionIds).toHaveLength(4)
    expect(a.shortfall).toBe(56)
    expect(a.questionIds).not.toContain(small[4]!.id)
  })

  it('shuffles option order only when asked, deterministically', () => {
    const a = assembleExam({ exam: testExam, questions: bank, seed: 5, shuffleOptions: true })
    const b = assembleExam({ exam: testExam, questions: bank, seed: 5, shuffleOptions: true })
    expect(a.optionOrder).toEqual(b.optionOrder)
    for (const id of a.questionIds) expect([...a.optionOrder![id]!].sort()).toEqual(['A', 'B', 'C', 'D'])
  })

  it('creates a session with meta and a duration from the exam', () => {
    const { session } = createSession({ exam: testExam, questions: bank, seed: 1, id: 's1', now: 1000, questionLocale: 'en' })
    expect(session.durationMs).toBe(120 * 60_000)
    expect(Object.keys(session.meta)).toHaveLength(60)
    expect(session.currentIndex).toBe(0)
  })
})

describe('scenario-aware assembly', () => {
  const scenarioExam = {
    ...testExam,
    scenarios: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'].map((id) => ({ id, name: { en: id } })),
  }
  const inScenarios = (domainId: string, perScenario: number) =>
    scenarioExam.scenarios.flatMap((s) => Array.from({ length: perScenario }, () => makeQuestion({ domainId, scenarioId: s.id })))

  it('draws 4 of 6 scenarios (seeded) and fills every quota from them when possible', () => {
    const bank = ['D1', 'D2', 'D3', 'D4', 'D5'].flatMap((d) => inScenarios(d, 10))
    const a = assembleExam({ exam: scenarioExam, questions: bank, seed: 9, scenarioCount: 4 })
    const b = assembleExam({ exam: scenarioExam, questions: bank, seed: 9, scenarioCount: 4 })
    expect(a.scenarioIds).toHaveLength(4)
    expect(b.scenarioIds).toEqual(a.scenarioIds)
    expect(a.tiers).toEqual({ drawnScenarios: 60, otherScenarios: 0, noScenario: 0 })
    const byId = new Map(bank.map((q) => [q.id, q]))
    expect(a.questionIds.every((id) => a.scenarioIds.includes(byId.get(id)!.scenarioId!))).toBe(true)
    expect(a.allocation).toEqual({ D1: 16, D2: 11, D3: 12, D4: 12, D5: 9 })
  })

  it('tops up a short domain from other scenarios, then from scenario-less questions', () => {
    // D1 quota is 16: 2 per scenario → 8 from the 4 drawn scenarios, 4 from the other 2,
    // and the remaining 4 from the 20 questions without a scenario.
    const d1 = [...inScenarios('D1', 2), ...Array.from({ length: 20 }, () => makeQuestion({ domainId: 'D1' }))]
    const rest = ['D2', 'D3', 'D4', 'D5'].flatMap((d) => inScenarios(d, 10))
    const a = assembleExam({ exam: scenarioExam, questions: [...d1, ...rest], seed: 3, scenarioCount: 4 })
    const byId = new Map([...d1, ...rest].map((q) => [q.id, q]))
    const picked = a.questionIds.map((id) => byId.get(id)!).filter((q) => q.domainId === 'D1')
    expect(picked).toHaveLength(16)
    const drawn = picked.filter((q) => q.scenarioId && a.scenarioIds.includes(q.scenarioId))
    const other = picked.filter((q) => q.scenarioId && !a.scenarioIds.includes(q.scenarioId))
    const none = picked.filter((q) => !q.scenarioId)
    expect([drawn.length, other.length, none.length]).toEqual([8, 4, 4])
    expect(a.tiers).toEqual({ drawnScenarios: 8 + 44, otherScenarios: 4, noScenario: 4 })
  })

  it('treats exams without scenarios as one pool', () => {
    const a = assembleExam({ exam: testExam, questions: makeBank({ D1: 20, D2: 20, D3: 20, D4: 20, D5: 20 }), seed: 1 })
    expect(a.scenarioIds).toEqual([])
    expect(a.tiers.noScenario).toBe(60)
  })

  it('orderedOptions follows the stored order and falls back on a stale one', () => {
    const q = makeQuestion()
    expect(orderedOptions(q, { [q.id]: ['C', 'A', 'D', 'B'] }).map((o) => o.id)).toEqual(['C', 'A', 'D', 'B'])
    expect(orderedOptions(q, { [q.id]: ['C', 'A'] }).map((o) => o.id)).toEqual(['A', 'B', 'C', 'D'])
    expect(orderedOptions(q, null).map((o) => o.id)).toEqual(['A', 'B', 'C', 'D'])
  })
})

describe('unscored items', () => {
  // The CCAO-F shape: 70 served, 60 scored, six domains weighted 15/20/15/18/15/17.
  const associate = {
    ...testExam,
    code: 'TEST-U',
    questionCount: 70,
    scoredCount: 60,
    domains: [
      { id: 'D1', name: { en: 'One' }, weight: 15 },
      { id: 'D2', name: { en: 'Two' }, weight: 20 },
      { id: 'D3', name: { en: 'Three' }, weight: 15 },
      { id: 'D4', name: { en: 'Four' }, weight: 18 },
      { id: 'D5', name: { en: 'Five' }, weight: 15 },
      { id: 'D6', name: { en: 'Six' }, weight: 17 },
    ],
  }
  const bank = makeBank({ D1: 30, D2: 30, D3: 30, D4: 30, D5: 30, D6: 30 }).map((q) => ({ ...q, examCode: associate.code }))
  const byId = new Map(bank.map((q) => [q.id, q]))
  const perDomain = (ids: readonly string[]) => {
    const counts: Record<string, number> = {}
    for (const id of ids) {
      const d = byId.get(id)!.domainId
      counts[d] = (counts[d] ?? 0) + 1
    }
    return counts
  }

  it('serves all 70 by weight, of which 10 are unscored and the scored 60 follow the weights too', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const a = assembleExam({ exam: associate, questions: bank, seed })
      expect(a.questionIds).toHaveLength(70)
      expect(perDomain(a.questionIds)).toEqual({ D1: 11, D2: 14, D3: 10, D4: 13, D5: 10, D6: 12 })
      expect(a.unscoredIds).toHaveLength(10)
      expect(new Set(a.unscoredIds).size).toBe(10)
      expect(a.unscoredIds.every((id) => a.questionIds.includes(id))).toBe(true)
      const scored = a.questionIds.filter((id) => !a.unscoredIds.includes(id))
      expect(perDomain(scored)).toEqual({ D1: 9, D2: 12, D3: 9, D4: 11, D5: 9, D6: 10 })
      // Listed in exam order.
      expect(a.unscoredIds).toEqual(a.questionIds.filter((id) => a.unscoredIds.includes(id)))
    }
  })

  it('is reproducible, varies with the seed, and never changes the draw itself', () => {
    const a = assembleExam({ exam: associate, questions: bank, seed: 11, shuffleOptions: true })
    const again = assembleExam({ exam: associate, questions: bank, seed: 11, shuffleOptions: true })
    const other = assembleExam({ exam: associate, questions: bank, seed: 12 })
    expect(again.unscoredIds).toEqual(a.unscoredIds)
    expect(new Set(other.unscoredIds)).not.toEqual(new Set(a.unscoredIds))
    // Same questions, order and option order as an exam that scores everything.
    const allScored = assembleExam({ exam: { ...associate, scoredCount: undefined }, questions: bank, seed: 11, shuffleOptions: true })
    expect(allScored.unscoredIds).toEqual([])
    expect(allScored.questionIds).toEqual(a.questionIds)
    expect(allScored.optionOrder).toEqual(a.optionOrder)
  })

  it('has none when every item is scored', () => {
    expect(assembleExam({ exam: testExam, questions: makeBank({ D1: 40, D2: 40, D3: 40, D4: 40, D5: 40 }), seed: 1 }).unscoredIds).toEqual([])
    expect(unscoredCount({ questionCount: 60 }, 60)).toBe(0)
    expect(unscoredCount({ questionCount: 60, scoredCount: 60 }, 60)).toBe(0)
  })

  it('scales down with a short bank and always leaves a scored item', () => {
    expect(unscoredCount(associate, 70)).toBe(10)
    expect(unscoredCount(associate, 35)).toBe(5)
    expect(unscoredCount(associate, 8)).toBe(1)
    expect(unscoredCount(associate, 6)).toBe(0)
    expect(unscoredCount({ questionCount: 2, scoredCount: 1 }, 2)).toBe(1)
    expect(unscoredCount({ questionCount: 2, scoredCount: 1 }, 1)).toBe(0)
    const short = assembleExam({ exam: associate, questions: bank.filter((q) => q.domainId !== 'D2').slice(0, 35), seed: 4 })
    expect(short.questionIds).toHaveLength(35)
    expect(short.unscoredIds).toHaveLength(5)
  })

  it('keeps a lopsided draw near the weights when picking which to leave unscored', () => {
    // Drawn: D1 30, D2 4, D3 30, D4 6. The scored 60 go by weight, capped by what each domain
    // drew (D2 4, D4 6, then D1 and D3 25 each), so the 10 unscored come from D1 and D3 only.
    const d2 = bank.filter((q) => q.domainId === 'D2').slice(0, 4)
    const others = bank.filter((q) => q.domainId !== 'D2').slice(0, 66)
    const unscored = pickUnscored(associate, [...d2, ...others], 3)
    expect(unscored).toHaveLength(10)
    expect(perDomain(unscored)).toEqual({ D1: 5, D3: 5 })
  })

  it('copies the unscored items into the session', () => {
    const { session, assembly } = createSession({ exam: associate, questions: bank, seed: 2, id: 's', now: 0, questionLocale: 'en' })
    expect(session.unscoredIds).toEqual(assembly.unscoredIds)
    expect(session.unscoredIds).toHaveLength(10)
    expect(session.questionIds).toHaveLength(70)
    expect(session.durationMs).toBe(120 * 60_000)
  })
})
