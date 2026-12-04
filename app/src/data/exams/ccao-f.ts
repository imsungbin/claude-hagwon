import type { ExamDefinition } from '../types'

/**
 * Claude Certified Associate – Foundations, as of the exam guide that applies from 2026-12-07
 * (Skilljar "Claude Certified Associate – Foundations Exam Guide, updated Dec 7" PDF).
 *
 * - 70 items, of which 60 are scored and 10 are unscored; the guide says unscored items "are
 *   not identified and do not affect your score".
 * - The guide names no scenario set ("items assess judgment in work scenarios"), so there are
 *   no scenarios here. Items can be multiple-response ("each item states how many responses
 *   to select").
 */
export const ccaoF: ExamDefinition = {
  code: 'CCAO-F',
  name: 'Claude Certified Associate – Foundations',
  questionCount: 70,
  scoredCount: 60,
  durationMinutes: 120,
  passingScore: 720,
  scaleMin: 100,
  scaleMax: 1000,
  domains: [
    { id: 'D1', name: { en: 'Task Definition and Prompting', ko: '작업 정의와 프롬프팅' }, weight: 15 },
    { id: 'D2', name: { en: 'Output Evaluation and Quality Control', ko: '출력 평가와 품질 관리' }, weight: 20 },
    { id: 'D3', name: { en: 'Capability, Model, and Context Selection', ko: '기능·모델·컨텍스트 선택' }, weight: 15 },
    { id: 'D4', name: { en: 'Workflow Design and Integration', ko: '워크플로 설계와 연동' }, weight: 18 },
    { id: 'D5', name: { en: 'Configuration and Knowledge Management', ko: '설정과 지식 관리' }, weight: 15 },
    { id: 'D6', name: { en: 'Responsible Use, Data Protection, and Governance', ko: '책임 있는 사용, 데이터 보호, 거버넌스' }, weight: 17 },
  ],
  scenarios: [],
}
