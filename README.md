<div align="center">

<img src="app/public/icon-512.png" width="96" alt="마스코트 토리" />

# claude-hagwon

**실전처럼 풀고, 한국어로 이해해요**

Claude 인증(CCAR-F · CCAO-F)을 준비하는 한국어 사용자를 위한 **비공식** 모의시험 앱과 학습 자료

[![CI](https://github.com/imsungbin/claude-hagwon/actions/workflows/ci.yml/badge.svg)](https://github.com/imsungbin/claude-hagwon/actions/workflows/ci.yml)
[![Pages](https://github.com/imsungbin/claude-hagwon/actions/workflows/pages.yml/badge.svg)](https://github.com/imsungbin/claude-hagwon/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-e07a45)](LICENSE)
![React 19](https://img.shields.io/badge/React-19-4b3a33?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-4b3a33?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-TanStack_Start-4b3a33?logo=vite&logoColor=white)

### [▶ 바로 풀어 보기](https://imsungbin.github.io/claude-hagwon/)

[특징](#특징) · [다루는 인증](#다루는-인증) · [빠른 시작](#빠른-시작) · [학습 자료](#학습-자료) · [문서](#문서)

<a href="https://imsungbin.github.io/claude-hagwon/"><img src=".github/assets/home.png" width="820" alt="홈 화면: 학습실과 모의시험" /></a>

</div>

> [!IMPORTANT]
> Anthropic, Pearson VUE와 관계없는 비공식 프로젝트입니다. 실제 시험 문항은 쓰지 않습니다. 모든 문항은 공개 라이선스(MIT, CC BY 4.0) 자료를 출처와 함께 쓰거나 직접 작성했습니다.

## 특징

| | |
|---|---|
| ⏱️ **실전 모의시험** | 실제와 같은 문항 수, 120분, 1000점 환산. Flag, 검토 화면, 보기 지우기, 메모 |
| 🌰 **학습실** | 문항마다 바로 채점, 틀린 문제 간격 복습, 연속 학습일, 하루 목표 |
| 🇰🇷 **한국어 해설** | 문제는 영어 원문 그대로, 해설은 한국어 기본(영어 전환 가능) |
| 📚 **문제은행 약 1,500문항** | 문항마다 출처와 라이선스 기록, CI에서 계약 검사 |
| 🔒 **계정·서버 없음** | 진행 기록은 브라우저에만 저장 |
| ⌨️ **어디서나** | 키보드 단축키, 어두운 화면, 모바일 지원 |

| 학습실 | 모의시험 |
|---|---|
| <img src=".github/assets/study.png" alt="학습실: 정답 확인과 토리의 피드백" /> | <img src=".github/assets/exam.png" alt="모의시험: 타이머, 표시, 검토 화면" /> |

## 다루는 인증

| 인증 | 코드 | 대상 | 모의시험 |
|---|---|---|---|
| Claude Certified Architect – Foundations | CCAR-F | API, Agent SDK, Claude Code, MCP 실무 엔지니어 | 60문항 · 120분 |
| Claude Certified Associate – Foundations | CCAO-F | 컨설턴트, 세일즈, 딜리버리 리드 | 70문항 · 120분 |

객관식(복수 응답 포함, Architect는 시나리오 기반), 1000점 만점에 720점 이상 합격. Associate는 **2026-12-07 시행 Exam Guide** 기준입니다. [공식 페이지](https://anthropic-partners.skilljar.com/page/partner-certifications)

## 빠른 시작

```sh
nvm use                       # .nvmrc
cd app
pnpm install --frozen-lockfile
pnpm dev
```

테스트, 빌드, 배포, 문제은행 파이프라인은 [`app/README.md`](app/README.md)에 있습니다. PR마다 CI가 타입 검사, 린트, 단위 테스트, 문제은행 검사, 빌드, 의존성 감사, E2E를 돌립니다.

## 학습 자료

| 목적 | 추천 자료 |
|---|---|
| Architect 한국어 가이드 | [paullarionov/claude-certified-architect](https://github.com/paullarionov/claude-certified-architect) `guide_ko.md` |
| Architect 개념 정리 | [daronyondem/claude-architect-exam-guide](https://github.com/daronyondem/claude-architect-exam-guide) |
| Architect 문제풀이 | [avidevelops/claude-architect-exam-prep](https://github.com/avidevelops/claude-architect-exam-prep) |
| Associate (12/7 개정 반영) | [preporato/claude-certification-guide](https://github.com/preporato/claude-certification-guide) |
| 전 인증 공식 Exam Guide 모음 | [Amey-Thakur/CLAUDE-CERTIFICATIONS](https://github.com/Amey-Thakur/CLAUDE-CERTIFICATIONS) |

전체 목록과 평가는 [`resources.md`](resources.md).

## 문서

| 문서 | 내용 |
|---|---|
| [`PRODUCT.md`](PRODUCT.md) | 제품 방향, 사용자, 원칙 |
| [`DESIGN.md`](DESIGN.md) | 디자인 시스템 (토큰, 컴포넌트, 마스코트 토리) |
| [`app/README.md`](app/README.md) | 앱 실행, 테스트, 빌드, 배포, 문제은행 |
| [`app/docs/engine.md`](app/docs/engine.md) | 엔진, 라우트, 저장소, i18n |
| [`AGENTS.md`](AGENTS.md) | 코딩 에이전트 공용 지침 |

## 기여

이슈와 PR을 환영합니다. 문항은 라이선스가 확인된 공개 자료(MIT, CC BY 4.0)나 직접 쓴 것만 받고, 실제 시험 유출 문항은 받지 않습니다.

## 라이선스

- 코드: [MIT](LICENSE)
- 문제은행: 문항마다 원 저작자의 라이선스(MIT 또는 CC BY 4.0)를 따릅니다. 출처는 `app/src/content/<시험>/SOURCES.md`, 라이선스 원문은 `app/src/content/<시험>/licenses/`.
- Claude와 Anthropic은 Anthropic PBC의 상표이며, 이 프로젝트의 라이선스는 상표에 적용되지 않습니다.
