import type { Question, QuestionSource } from '../data/types'

/**
 * DEV-ONLY FIXTURE. Clearly fake questions used only when the real bank
 * (src/content/ccar-f/questions.*.json) is empty, and only in dev/test builds.
 * They exist to exercise the UI: single + multiple ("Select 2"), D1–D5,
 * Korean present and missing, per-option rationales, and a needs-fix item.
 * Do not treat any of this as study material.
 */

const source: QuestionSource = {
  name: 'claude-cert-study dev fixture',
  url: 'https://example.com/fixture',
  license: 'original',
  author: 'claude-cert-study contributors',
}

const opt = (id: string, en: string, ko?: string) => ({ id, text: ko ? { en, ko } : { en } })

export const ccarFFixture: Question[] = [
  {
    id: 'ccar-f-fixture-001',
    examCode: 'CCAR-F',
    domainId: 'D1',
    type: 'single',
    selectCount: 1,
    stem: {
      en: '[SAMPLE] A fake orchestration question. Which option is marked correct in this fixture?',
      ko: '[샘플] 가짜 오케스트레이션 문항입니다. 이 픽스처에서 정답으로 표시된 보기는?',
    },
    options: [
      opt('A', 'Option A (fixture)', '보기 A (픽스처)'),
      opt('B', 'Option B (fixture, correct)', '보기 B (픽스처, 정답)'),
      opt('C', 'Option C (fixture)', '보기 C (픽스처)'),
      opt('D', 'Option D (fixture)', '보기 D (픽스처)'),
    ],
    correctOptionIds: ['B'],
    explanation: { en: 'Fixture: B is correct by construction.', ko: '픽스처: B가 정답이 되도록 만든 문항입니다.' },
    optionRationales: {
      A: { en: 'Fixture rationale for A.', ko: 'A에 대한 픽스처 설명.' },
      C: { en: 'Fixture rationale for C.' },
    },
    source,
    review: { status: 'verified' },
  },
  {
    id: 'ccar-f-fixture-002',
    examCode: 'CCAR-F',
    domainId: 'D1',
    type: 'multiple',
    selectCount: 2,
    stem: {
      en: '[SAMPLE] A fake multiple-response question. Which TWO options are correct in this fixture? (Select 2)',
    },
    options: [
      opt('A', 'Option A (fixture, correct)'),
      opt('B', 'Option B (fixture)'),
      opt('C', 'Option C (fixture, correct)'),
      opt('D', 'Option D (fixture)'),
      opt('E', 'Option E (fixture)'),
    ],
    correctOptionIds: ['A', 'C'],
    explanation: { en: 'Fixture: A and C are correct. Korean translation intentionally missing.' },
    source,
    review: { status: 'imported' },
  },
  {
    id: 'ccar-f-fixture-003',
    examCode: 'CCAR-F',
    domainId: 'D2',
    type: 'single',
    selectCount: 1,
    stem: { en: '[SAMPLE] A fake tool-design question. Pick the fixture answer.', ko: '[샘플] 가짜 도구 설계 문항입니다. 픽스처 정답을 고르세요.' },
    options: [opt('A', 'Option A (fixture, correct)', '보기 A (정답)'), opt('B', 'Option B', '보기 B'), opt('C', 'Option C', '보기 C'), opt('D', 'Option D', '보기 D')],
    correctOptionIds: ['A'],
    explanation: { en: 'Fixture: A is correct.', ko: '픽스처: A가 정답입니다.' },
    source,
    review: { status: 'verified' },
  },
  {
    id: 'ccar-f-fixture-004',
    examCode: 'CCAR-F',
    domainId: 'D3',
    type: 'single',
    selectCount: 1,
    stem: { en: '[SAMPLE] A fake Claude Code configuration question. Korean stem missing on purpose.' },
    options: [opt('A', 'Option A'), opt('B', 'Option B'), opt('C', 'Option C (fixture, correct)'), opt('D', 'Option D')],
    correctOptionIds: ['C'],
    explanation: { en: 'Fixture: C is correct.', ko: '픽스처: C가 정답입니다. (문제 한국어 번역은 일부러 비워 둠)' },
    source,
    review: { status: 'imported' },
  },
  {
    id: 'ccar-f-fixture-005',
    examCode: 'CCAR-F',
    domainId: 'D3',
    type: 'multiple',
    selectCount: 2,
    stem: { en: '[SAMPLE] Another fake multiple-response question. (Select 2)', ko: '[샘플] 또 다른 가짜 복수 응답 문항입니다. (2개 선택)' },
    options: [opt('A', 'Option A', '보기 A'), opt('B', 'Option B (correct)', '보기 B (정답)'), opt('C', 'Option C', '보기 C'), opt('D', 'Option D (correct)', '보기 D (정답)')],
    correctOptionIds: ['B', 'D'],
    explanation: { en: 'Fixture: B and D are correct.', ko: '픽스처: B와 D가 정답입니다.' },
    source,
    review: { status: 'verified' },
  },
  {
    id: 'ccar-f-fixture-006',
    examCode: 'CCAR-F',
    domainId: 'D4',
    type: 'single',
    selectCount: 1,
    stem: { en: '[SAMPLE] A fake prompt-engineering question.', ko: '[샘플] 가짜 프롬프트 엔지니어링 문항입니다.' },
    options: [opt('A', 'Option A', '보기 A'), opt('B', 'Option B', '보기 B'), opt('C', 'Option C', '보기 C'), opt('D', 'Option D (correct)', '보기 D (정답)')],
    correctOptionIds: ['D'],
    explanation: { en: 'Fixture: D is correct.', ko: '픽스처: D가 정답입니다.' },
    source,
    review: { status: 'verified' },
  },
  {
    id: 'ccar-f-fixture-007',
    examCode: 'CCAR-F',
    domainId: 'D5',
    type: 'single',
    selectCount: 1,
    stem: { en: '[SAMPLE] A fake context-management question.', ko: '[샘플] 가짜 컨텍스트 관리 문항입니다.' },
    options: [opt('A', 'Option A (correct)', '보기 A (정답)'), opt('B', 'Option B', '보기 B'), opt('C', 'Option C', '보기 C'), opt('D', 'Option D', '보기 D')],
    correctOptionIds: ['A'],
    explanation: { en: 'Fixture: A is correct.' },
    source,
    review: { status: 'imported' },
  },
  {
    id: 'ccar-f-fixture-008',
    examCode: 'CCAR-F',
    domainId: 'D5',
    type: 'single',
    selectCount: 1,
    stem: { en: '[SAMPLE] A fake question marked needs-fix. It must never appear in exams or practice.' },
    options: [opt('A', 'Option A'), opt('B', 'Option B'), opt('C', 'Option C'), opt('D', 'Option D')],
    correctOptionIds: ['A'],
    explanation: { en: 'Fixture: excluded because review.status is needs-fix.' },
    source,
    review: { status: 'needs-fix', notes: 'fixture: exercises exclusion' },
  },
]
