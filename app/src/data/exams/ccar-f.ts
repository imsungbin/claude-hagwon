import type { ExamDefinition } from '../types'

export const ccarF: ExamDefinition = {
  code: 'CCAR-F',
  name: 'Claude Certified Architect – Foundations',
  questionCount: 60,
  durationMinutes: 120,
  passingScore: 720,
  scaleMin: 100,
  scaleMax: 1000,
  domains: [
    { id: 'D1', name: { en: 'Agentic Architecture & Orchestration', ko: '에이전트 아키텍처와 오케스트레이션' }, weight: 27 },
    { id: 'D2', name: { en: 'Tool Design & MCP Integration', ko: '도구 설계와 MCP 연동' }, weight: 18 },
    { id: 'D3', name: { en: 'Claude Code Configuration & Workflows', ko: 'Claude Code 설정과 워크플로' }, weight: 20 },
    { id: 'D4', name: { en: 'Prompt Engineering & Structured Output', ko: '프롬프트 엔지니어링과 구조화 출력' }, weight: 20 },
    { id: 'D5', name: { en: 'Context Management & Reliability', ko: '컨텍스트 관리와 신뢰성' }, weight: 15 },
  ],
  // Names as cited from the exam guide by two independent community sources
  // (utkarsh1agarwal study-guide/scenarios.md, AidenHiew tutor/build/statements.js).
  // The real exam draws 4 of these 6. Re-check against the official guide when it changes.
  scenarios: [
    { id: 'customer-support-resolution-agent', name: { en: 'Customer Support Resolution Agent', ko: '고객 문의를 해결하는 에이전트' } },
    { id: 'code-generation-with-claude-code', name: { en: 'Code Generation with Claude Code', ko: 'Claude Code로 코드 생성' } },
    { id: 'multi-agent-research-system', name: { en: 'Multi-Agent Research System', ko: '멀티 에이전트 리서치 시스템' } },
    { id: 'developer-productivity-with-claude', name: { en: 'Developer Productivity with Claude', ko: 'Claude로 개발 생산성 높이기' } },
    { id: 'claude-code-for-continuous-integration', name: { en: 'Claude Code for Continuous Integration', ko: 'CI에서 Claude Code 활용' } },
    { id: 'structured-data-extraction', name: { en: 'Structured Data Extraction', ko: '구조화 데이터 추출' } },
  ],
}
