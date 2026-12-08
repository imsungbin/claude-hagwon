import type { ExamDefinition, Question } from '../data/types'

export const testExam: ExamDefinition = {
  code: 'TEST-X',
  name: 'Test exam',
  questionCount: 60,
  durationMinutes: 120,
  passingScore: 720,
  scaleMin: 100,
  scaleMax: 1000,
  domains: [
    { id: 'D1', name: { en: 'One' }, weight: 27 },
    { id: 'D2', name: { en: 'Two' }, weight: 18 },
    { id: 'D3', name: { en: 'Three' }, weight: 20 },
    { id: 'D4', name: { en: 'Four' }, weight: 20 },
    { id: 'D5', name: { en: 'Five' }, weight: 15 },
  ],
  scenarios: [],
}

let n = 0
export function makeQuestion(over: Partial<Question> = {}): Question {
  n++
  const multiple = over.type === 'multiple'
  return {
    id: `q-${String(n).padStart(4, '0')}`,
    examCode: testExam.code,
    domainId: 'D1',
    type: 'single',
    selectCount: multiple ? 2 : 1,
    stem: { en: 'Stem' },
    options: ['A', 'B', 'C', 'D'].map((id) => ({ id, text: { en: `Answer text ${id.toLowerCase()}` } })),
    correctOptionIds: multiple ? ['A', 'C'] : ['A'],
    explanation: { en: 'Because.' },
    source: { name: 'test', url: 'https://example.com', license: 'MIT', author: 'Tester' },
    review: { status: 'verified' },
    ...over,
  }
}

/** `count` questions per domain. */
export function makeBank(perDomain: Record<string, number>): Question[] {
  return Object.entries(perDomain).flatMap(([domainId, count]) =>
    Array.from({ length: count }, () => makeQuestion({ domainId })),
  )
}
