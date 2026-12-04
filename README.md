# claude-hagwon

Anthropic Claude 인증(Partner Certification)을 준비하는 한국어 사용자를 위한 **비공식** 모의시험 앱과 학습 자료 모음.

> 이 프로젝트는 Anthropic, Pearson VUE와 관계없는 비공식 프로젝트입니다. 실제 시험 문항은 쓰지 않으며, 모든 문항은 공개 라이선스(MIT, CC BY 4.0) 자료를 출처와 함께 쓰거나 직접 작성한 것입니다.

## 다루는 인증

| 인증 | 코드 | 대상 | 범위 |
|---|---|---|---|
| Claude Certified Architect - Foundations | CCAR-F (CCA-F) | API, Agent SDK, Claude Code, MCP 실무 엔지니어 | 배포 플랫폼 선택, 에이전트 아키텍처, 평가/비용, 안전 계획 |
| Claude Certified Associate - Foundations | CCAO-F | 컨설턴트, 세일즈, 딜리버리 리드 | 고객 맞춤 Claude 활용 사례 제안, 사업 수행 기반 세팅 |

- 형식: 시나리오 기반 객관식 (복수 응답 포함), 1000점 만점 중 720점 이상 합격
- 학습 과정: Partner Academy Prep Course + 공식 Exam Guide
- **Associate는 2026-12-07부터 New Exam Guide 적용** (Architect Foundations는 변경 없음)
- 공식 페이지: https://anthropic-partners.skilljar.com/page/partner-certifications

## 모의시험 앱 (`app/`)

**바로 풀어 보기: https://imsungbin.github.io/claude-hagwon/**

실전과 같은 조건(문항 수, 120분, 1000점 환산)의 모의시험과, 틀린 문제를 간격을 두고 다시 푸는 학습 모드. 문제는 영어 원문, 해설은 한국어 기본(영어 전환 가능). 백엔드와 계정 없이 진행 기록은 브라우저에만 저장한다.

```sh
nvm use                       # .nvmrc
cd app
pnpm install --frozen-lockfile
pnpm dev
```

실행, 테스트, 빌드, 배포, 문제은행 파이프라인은 [`app/README.md`](app/README.md)에 있다.

## 학습 자료

| 목적 | 추천 자료 |
|---|---|
| Architect 한국어 가이드 | [paullarionov/claude-certified-architect](https://github.com/paullarionov/claude-certified-architect) `guide_ko.md` |
| Architect 개념 정리 | [daronyondem/claude-architect-exam-guide](https://github.com/daronyondem/claude-architect-exam-guide) |
| Architect 문제풀이 | [avidevelops/claude-architect-exam-prep](https://github.com/avidevelops/claude-architect-exam-prep) |
| Associate (12/7 개정 반영) | [preporato/claude-certification-guide](https://github.com/preporato/claude-certification-guide) |
| 전 인증 공식 Exam Guide 모음 | [Amey-Thakur/CLAUDE-CERTIFICATIONS](https://github.com/Amey-Thakur/CLAUDE-CERTIFICATIONS) |

전체 목록과 평가(repo, GitHub Pages 사이트, 무료 모의고사, 아티클)는 [`resources.md`](resources.md).

## 문서

| 문서 | 내용 |
|---|---|
| [`PRODUCT.md`](PRODUCT.md) | 제품 방향, 사용자, 원칙 |
| [`DESIGN.md`](DESIGN.md) | 디자인 시스템 (토큰, 컴포넌트, 마스코트 토리) |
| [`app/README.md`](app/README.md) | 앱 실행, 테스트, 빌드, 배포, 문제은행 |
| [`app/docs/engine.md`](app/docs/engine.md) | 엔진, 라우트, 저장소, i18n |
| [`AGENTS.md`](AGENTS.md) | 코딩 에이전트 공용 지침 (`CLAUDE.md`는 이 파일을 가리키는 symlink) |

## 라이선스

- 코드: [MIT](LICENSE)
- 문제은행: 문항마다 원 저작자의 라이선스(MIT 또는 CC BY 4.0)를 따른다. 출처와 변경 내역은 `app/src/content/<시험>/SOURCES.md`, 라이선스 원문은 `app/src/content/<시험>/licenses/`.
- Claude와 Anthropic은 Anthropic PBC의 상표이며, 이 프로젝트의 라이선스는 상표에 적용되지 않는다.
