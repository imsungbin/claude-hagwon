import { describe, expect, it } from 'vitest'
import { DEFAULT_EXAM_CODE, EXAMS, examShortName, getExam, resolveExamCode, scoredCountOf } from './exams'

describe('exam registry', () => {
  it('has unique codes and the default among them', () => {
    const codes = EXAMS.map((e) => e.code)
    expect(new Set(codes).size).toBe(codes.length)
    expect(codes).toContain(DEFAULT_EXAM_CODE)
    expect(codes).toEqual(['CCAR-F', 'CCAO-F'])
  })

  for (const exam of EXAMS) {
    describe(exam.code, () => {
      it('weights its domains to 100 percent, with unique ids and names in both languages', () => {
        expect(exam.domains.reduce((sum, d) => sum + d.weight, 0)).toBe(100)
        expect(exam.domains.every((d) => Number.isInteger(d.weight) && d.weight > 0)).toBe(true)
        expect(new Set(exam.domains.map((d) => d.id)).size).toBe(exam.domains.length)
        for (const d of exam.domains) {
          expect(d.name.en.trim()).not.toBe('')
          expect(d.name.ko?.trim()).toBeTruthy()
        }
      })

      it('has a sane format', () => {
        expect(Number.isInteger(exam.questionCount) && exam.questionCount > 0).toBe(true)
        expect(Number.isInteger(exam.durationMinutes) && exam.durationMinutes > 0).toBe(true)
        expect(exam.scaleMin).toBeLessThan(exam.scaleMax)
        expect(exam.passingScore).toBeGreaterThan(exam.scaleMin)
        expect(exam.passingScore).toBeLessThanOrEqual(exam.scaleMax)
        if (exam.scoredCount !== undefined) {
          expect(Number.isInteger(exam.scoredCount)).toBe(true)
          expect(exam.scoredCount).toBeGreaterThan(0)
          expect(exam.scoredCount).toBeLessThanOrEqual(exam.questionCount)
        }
        expect(new Set(exam.scenarios.map((s) => s.id)).size).toBe(exam.scenarios.length)
      })
    })
  }

  it('states the official formats', () => {
    expect(getExam('CCAR-F')).toMatchObject({ questionCount: 60, durationMinutes: 120, passingScore: 720 })
    expect(scoredCountOf(getExam('CCAR-F')!)).toBe(60)
    expect(getExam('CCAO-F')).toMatchObject({ questionCount: 70, scoredCount: 60, durationMinutes: 120, passingScore: 720, scenarios: [] })
    expect(getExam('CCAO-F')!.domains.map((d) => [d.id, d.weight])).toEqual([
      ['D1', 15],
      ['D2', 20],
      ['D3', 15],
      ['D4', 18],
      ['D5', 15],
      ['D6', 17],
    ])
  })

  it('resolves codes case-insensitively and falls back to the default', () => {
    expect(resolveExamCode('ccao-f')).toBe('CCAO-F')
    expect(resolveExamCode('CCAR-F')).toBe('CCAR-F')
    expect(resolveExamCode('CCDV-F')).toBe(DEFAULT_EXAM_CODE)
    expect(resolveExamCode(42)).toBe(DEFAULT_EXAM_CODE)
    expect(resolveExamCode(undefined)).toBe(DEFAULT_EXAM_CODE)
  })

  it('reads the scored count, treating a missing or invalid one as every item', () => {
    expect(scoredCountOf({ questionCount: 70, scoredCount: 60 })).toBe(60)
    expect(scoredCountOf({ questionCount: 60 })).toBe(60)
    expect(scoredCountOf({ questionCount: 60, scoredCount: 0 })).toBe(60)
    expect(scoredCountOf({ questionCount: 60, scoredCount: 61 })).toBe(60)
    expect(scoredCountOf({ questionCount: 60, scoredCount: 59.5 })).toBe(60)
  })

  it('gives each exam a short name for the switch', () => {
    expect(EXAMS.map(examShortName)).toEqual(['Architect', 'Associate'])
    expect(examShortName({ code: 'CCDV-F', name: 'Claude Certified Developer – Foundations' })).toBe('Developer')
    expect(examShortName({ code: 'X-1', name: '' })).toBe('X-1')
  })
})
