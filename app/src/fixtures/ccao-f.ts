import type { Question, QuestionSource } from '../data/types'

/**
 * DEV-ONLY FIXTURE. Clearly fake questions used only when the real bank
 * (src/content/ccao-f/questions.*.json) is empty, and only in dev/test builds.
 * They exercise the UI for the Associate exam: six domains (D1–D6), single and multiple
 * ("Select 2"), Korean present and missing, a per-option rationale, and a needs-fix item.
 * Do not treat any of this as study material.
 */

const source: QuestionSource = {
  name: 'claude-cert-study dev fixture',
  url: 'https://example.com/fixture',
  license: 'original',
  author: 'claude-cert-study contributors',
}

const opt = (id: string, en: string, ko?: string) => ({ id, text: ko ? { en, ko } : { en } })

const four = (correct: string) =>
  ['A', 'B', 'C', 'D'].map((id) => opt(id, id === correct ? `Option ${id} (fixture, correct)` : `Option ${id} (fixture)`, id === correct ? `보기 ${id} (픽스처, 정답)` : `보기 ${id} (픽스처)`))

export const ccaoFFixture: Question[] = [
  {
    id: 'ccao-f-fixture-001',
    examCode: 'CCAO-F',
    domainId: 'D1',
    type: 'single',
    selectCount: 1,
    stem: {
      en: '[SAMPLE] A fake prompting question for the Associate exam. Which option is marked correct?',
      ko: '[샘플] Associate 시험용 가짜 프롬프팅 문항입니다. 정답으로 표시된 보기는?',
    },
    options: four('C'),
    correctOptionIds: ['C'],
    explanation: { en: 'Fixture: C is correct by construction.', ko: '픽스처: C가 정답이 되도록 만든 문항입니다.' },
    optionRationales: { A: { en: 'Fixture rationale for A.', ko: 'A에 대한 픽스처 설명.' } },
    source,
    review: { status: 'verified' },
  },
  {
    id: 'ccao-f-fixture-002',
    examCode: 'CCAO-F',
    domainId: 'D2',
    type: 'multiple',
    selectCount: 2,
    stem: { en: '[SAMPLE] A fake output-evaluation question. Which TWO options are correct? (Select 2)' },
    options: [
      opt('A', 'Option A (fixture)'),
      opt('B', 'Option B (fixture, correct)'),
      opt('C', 'Option C (fixture)'),
      opt('D', 'Option D (fixture, correct)'),
      opt('E', 'Option E (fixture)'),
    ],
    correctOptionIds: ['B', 'D'],
    explanation: { en: 'Fixture: B and D are correct. Korean translation intentionally missing.' },
    source,
    review: { status: 'imported' },
  },
  {
    id: 'ccao-f-fixture-003',
    examCode: 'CCAO-F',
    domainId: 'D2',
    type: 'single',
    selectCount: 1,
    stem: { en: '[SAMPLE] A fake quality-control question. Korean stem missing on purpose.' },
    options: four('A'),
    correctOptionIds: ['A'],
    explanation: { en: 'Fixture: A is correct.', ko: '픽스처: A가 정답입니다. (문제 한국어 번역은 일부러 비워 둠)' },
    source,
    review: { status: 'verified' },
  },
  {
    id: 'ccao-f-fixture-004',
    examCode: 'CCAO-F',
    domainId: 'D3',
    type: 'single',
    selectCount: 1,
    stem: { en: '[SAMPLE] A fake model-selection question.', ko: '[샘플] 가짜 모델 선택 문항입니다.' },
    options: four('D'),
    correctOptionIds: ['D'],
    explanation: { en: 'Fixture: D is correct.', ko: '픽스처: D가 정답입니다.' },
    source,
    review: { status: 'verified' },
  },
  {
    id: 'ccao-f-fixture-005',
    examCode: 'CCAO-F',
    domainId: 'D4',
    type: 'multiple',
    selectCount: 2,
    stem: { en: '[SAMPLE] A fake workflow-design question. (Select 2)', ko: '[샘플] 가짜 워크플로 설계 문항입니다. (2개 선택)' },
    options: [opt('A', 'Option A (correct)', '보기 A (정답)'), opt('B', 'Option B', '보기 B'), opt('C', 'Option C (correct)', '보기 C (정답)'), opt('D', 'Option D', '보기 D')],
    correctOptionIds: ['A', 'C'],
    explanation: { en: 'Fixture: A and C are correct.', ko: '픽스처: A와 C가 정답입니다.' },
    source,
    review: { status: 'imported' },
  },
  {
    id: 'ccao-f-fixture-006',
    examCode: 'CCAO-F',
    domainId: 'D5',
    type: 'single',
    selectCount: 1,
    stem: { en: '[SAMPLE] A fake Project-configuration question.', ko: '[샘플] 가짜 프로젝트 설정 문항입니다.' },
    options: four('B'),
    correctOptionIds: ['B'],
    explanation: { en: 'Fixture: B is correct.' },
    source,
    review: { status: 'verified' },
  },
  {
    id: 'ccao-f-fixture-007',
    examCode: 'CCAO-F',
    domainId: 'D6',
    type: 'single',
    selectCount: 1,
    stem: { en: '[SAMPLE] A fake data-protection question.', ko: '[샘플] 가짜 데이터 보호 문항입니다.' },
    options: four('A'),
    correctOptionIds: ['A'],
    explanation: { en: 'Fixture: A is correct.', ko: '픽스처: A가 정답입니다.' },
    source,
    review: { status: 'verified' },
  },
  {
    id: 'ccao-f-fixture-008',
    examCode: 'CCAO-F',
    domainId: 'D6',
    type: 'multiple',
    selectCount: 2,
    stem: { en: '[SAMPLE] A fake governance question. (Select 2)', ko: '[샘플] 가짜 거버넌스 문항입니다. (2개 선택)' },
    options: [opt('A', 'Option A', '보기 A'), opt('B', 'Option B (correct)', '보기 B (정답)'), opt('C', 'Option C', '보기 C'), opt('D', 'Option D (correct)', '보기 D (정답)')],
    correctOptionIds: ['B', 'D'],
    explanation: { en: 'Fixture: B and D are correct.', ko: '픽스처: B와 D가 정답입니다.' },
    source,
    review: { status: 'imported' },
  },
  {
    id: 'ccao-f-fixture-009',
    examCode: 'CCAO-F',
    domainId: 'D3',
    type: 'single',
    selectCount: 1,
    stem: { en: '[SAMPLE] A fake question marked needs-fix. It must never appear in exams or practice.' },
    options: four('A'),
    correctOptionIds: ['A'],
    explanation: { en: 'Fixture: excluded because review.status is needs-fix.' },
    source,
    review: { status: 'needs-fix', notes: 'fixture: exercises exclusion' },
  },
]
