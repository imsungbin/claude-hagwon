import { describe, expect, it } from 'vitest'
import type { Question } from '../data/types'
import { assembleExam } from '../exam/assemble'
import { loadBank } from './load'

// Raw files, read independently of the loader, to prove nothing valid is dropped.
const raw = import.meta.glob<Question[]>('../content/ccar-f/questions.*.json', { eager: true, import: 'default' })
const rawQuestions = Object.values(raw).flat()

describe.skipIf(rawQuestions.length === 0)('real CCAR-F bank', () => {
  it('loads every question with no validation issues and excludes only needs-fix', async () => {
    const bank = await loadBank('CCAR-F')
    expect(bank.origin).toBe('content')
    expect(bank.issues).toEqual([])
    expect(bank.questions).toHaveLength(rawQuestions.length)
    expect(bank.eligible).toHaveLength(rawQuestions.filter((q) => q.review.status !== 'needs-fix').length)
    expect(new Set(bank.questions.map((q) => q.id)).size).toBe(bank.questions.length)
  })

  it('assembles a full exam from 4 scenarios with exact domain quotas, for many seeds', async () => {
    const bank = await loadBank('CCAR-F')
    for (let seed = 1; seed <= 50; seed++) {
      const a = assembleExam({ exam: bank.exam, questions: bank.eligible, seed })
      expect(a.questionIds).toHaveLength(60)
      expect(a.scenarioIds).toHaveLength(4)
      expect(a.shortfall).toBe(0)
      const counts: Record<string, number> = {}
      for (const id of a.questionIds) {
        const q = bank.byId.get(id)!
        expect(q.review.status).not.toBe('needs-fix')
        counts[q.domainId] = (counts[q.domainId] ?? 0) + 1
      }
      expect(counts).toEqual({ D1: 16, D2: 11, D3: 12, D4: 12, D5: 9 })
    }
  })
})
