# CCAR-F 한국어 번역 가이드

4명이 나눠 번역하므로 아래 규칙을 반드시 같이 지킨다.

## 말투

| 필드 | 말투 | 예 |
|---|---|---|
| `stem` (문제) | 해요체, 질문은 "~할까요?" / "~무엇인가요?" | "가장 효과적인 방법은 무엇인가요?" |
| `options` (보기) | 다체(평서형), 원문이 명사구면 명사구 | "도구 결과를 메시지에 추가하고 루프를 계속한다." |
| `explanation`, `optionRationales` | 해요체, 짧은 문장 | "stop_reason이 tool_use이면 아직 끝난 게 아니에요." |

- "Select two", "Choose 2" 같은 지시는 stem에 있으면 "(2개 선택)"으로.
- 원문에 없는 내용을 추가하지 않는다. 다만 해설이 너무 압축돼 이해가 어려우면 한 문장까지 풀어 쓸 수 있다.

## 그대로 두는 것

- 코드, 식별자, 파일명, 설정 키, CLI 명령, API 필드: `tool_use`, `stop_reason`, `end_turn`, `CLAUDE.md`, `.mcp.json`, `settings.json`, `--allowedTools`, `context: fork`, `max_tokens`, `tool_choice` 등. 원문의 백틱 그대로.
- 제품명: Claude, Claude Code, Claude Agent SDK, Messages API, Batch API, MCP, Anthropic.
- 숫자, 단위, 퍼센트.
- Markdown 구조 (굵게, 목록, 코드 블록).

## 용어집

| English | 한국어 |
|---|---|
| agent / agentic loop | 에이전트 / 에이전트 루프 |
| subagent | 서브에이전트 |
| orchestrator / coordinator | 오케스트레이터 / 코디네이터 |
| tool / tool call / tool result | 도구 / 도구 호출 / 도구 결과 |
| tool definition / description | 도구 정의 / 도구 설명 |
| MCP server / resource / prompt | MCP 서버 / 리소스 / 프롬프트 |
| hook | 훅 |
| skill | 스킬 |
| slash command | 슬래시 명령 |
| context window | 컨텍스트 윈도우 |
| prompt caching | 프롬프트 캐싱 |
| system prompt | 시스템 프롬프트 |
| few-shot examples | 퓨샷 예시 |
| structured output / JSON schema | 구조화 출력 / JSON 스키마 |
| extraction | 추출 |
| validation / retry | 검증 / 재시도 |
| escalation / escalate to a human | 에스컬레이션 / 사람에게 넘기기 |
| handoff | 인계 |
| guardrail | 가드레일 |
| hallucination | 환각 |
| latency / throughput | 지연 시간 / 처리량 |
| batch | 배치 |
| session / fork | 세션 / 포크 |
| permission | 권한 |
| CI pipeline | CI 파이프라인 |
| code review | 코드 리뷰 |
| provenance / citation | 출처 / 인용 |
| confidence | 신뢰도 |
| edge case | 엣지 케이스 |
| best practice | 권장 방식 |
| anti-pattern | 안티패턴 |

목록에 없는 용어는 개발자들이 실제로 쓰는 말을 고르고, 처음 나올 때 의미가 애매하면 "한국어(English)"로 쓴다.

## 보기 글자 언급

앱이 보기 순서를 섞기 때문에 해설에서 "B는 틀렸다" 같은 글자 언급은 한국어판에서 쓰지 않는다. 보기 내용을 짧게 가리켜 바꾼다.
- 원문: "Option B is wrong because regex can't catch every phrase."
- 번역: "'종료 문구 정규식 확장' 보기는 모든 문구를 잡을 수 없어서 틀려요."

## 검토 (review)

번역하면서 정답이 맞는지도 본다.
- `verified`: 정답이 해설과 맞고, 현재 Claude 문서 기준으로도 맞다고 판단될 때.
- `needs-fix`: 정답이 틀렸거나, 보기와 해설이 어긋나거나, 지금은 바뀐 기능을 근거로 할 때. `notes`에 한국어로 이유를 쓴다. 확신이 없을 정도의 사소한 의문은 `verified`로 두되 notes에 남긴다.

## 추가 용어 (번역 중 합의, chunk 3에서)

| English | 한국어 |
|---|---|
| "Exam Takeaway:" | `**시험 포인트:**` |
| plan mode / direct execution | 플랜 모드 / 바로 실행 |
| interview pattern | 인터뷰 패턴 |
| prompt chaining | 프롬프트 체이닝 |
| dynamic decomposition | 동적 분해 |
| attention dilution | 주의력 분산 |
| false positive | 오탐 |
| calibration | 보정 |
| stratified sampling | 층화 표본 |
| case facts (block) | 케이스 사실 (블록) |
| anchor text | 기준 텍스트(anchor) |
| frontmatter | 프런트매터 |
| extended thinking | 확장 사고(extended thinking) |
| "Which two" | (2개 선택) |
| scratchpad | 스크래치패드 |
| first-contact resolution | 첫 응대 해결률 |
| stratified random sampling | 층화 무작위 표본 추출 |
| lost in the middle | 중간에서 길을 잃는(lost in the middle) |
| fixture | 픽스처 |
| mock, diff, glob | 그대로 |
