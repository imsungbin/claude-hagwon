import { describe, expect, it } from 'vitest'
import { ccarF } from '../data/exams/ccar-f'
import { ccarFFixture } from '../fixtures/ccar-f'
import { validateQuestion, validateQuestions } from './validate'
import { buildBank } from './load'

describe('question validator', () => {
  it('accepts every fixture question', () => {
    const r = validateQuestions(ccarFFixture, ccarF)
    expect(r.issues).toEqual([])
    expect(r.valid).toHaveLength(ccarFFixture.length)
  })

  it('reports and drops invalid items', () => {
    const good = ccarFFixture[0]!
    const bad = { ...good, id: 'bad', domainId: 'D9', correctOptionIds: ['Z'], source: undefined }
    const r = validateQuestions([good, bad, 'nope'], ccarF)
    expect(r.valid).toHaveLength(1)
    expect(r.issues.map((i) => i.index)).toEqual([1, 2])
    const problems = r.issues[0]!.problems.join('\n')
    expect(problems).toMatch(/domainId/)
    expect(problems).toMatch(/correctOptionIds/)
    expect(problems).toMatch(/source/)
  })

  it('checks multiple-response consistency', () => {
    const multi = ccarFFixture[1]!
    expect(validateQuestion({ ...multi, selectCount: 3 }, ccarF).join()).toMatch(/correctOptionIds: length/)
    expect(validateQuestion({ ...multi, type: 'single' }, ccarF).join()).toMatch(/selectCount: must be 1/)
  })

  it('a bank excludes needs-fix from eligible questions', () => {
    const bank = buildBank(ccarF, ccarFFixture, 'fixture')
    expect(bank.questions).toHaveLength(8)
    expect(bank.eligible).toHaveLength(7)
    expect(bank.eligible.some((q) => q.review.status === 'needs-fix')).toBe(false)
  })
})
