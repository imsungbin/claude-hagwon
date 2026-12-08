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

## 학습 용어 정의

해설과 개념 노트에서 여는 짧은 뜻이에요. ` / `는 같은 정의를 여는 표기를 구분해요. 정의는 본문의 언어를 따르고, 영어 표기도 두 언어에서 찾을 수 있어요. 근거는 작업별 사실 번호 또는 저장한 문서 경로이며, 앱에는 정의만 표시해요. 번역 지시와 일반 문구는 이 표에 넣지 않아요.

| English aliases | 한국어 표기 | English definition | 한국어 뜻 | 근거 |
|---|---|---|---|---|
| agent / agents | 에이전트 | A system in which a language model directs its own steps and tool use. | 언어 모델이 진행 단계와 도구 사용을 스스로 정하는 시스템이에요. | 1.1:f15 |
| agentic loop / agent loop | 에이전트 루프 | A repeated cycle of model requests, tool execution and returned results. | 모델의 요청, 도구 실행, 결과 전달을 반복하는 흐름이에요. | 1.1:f1 |
| subagent / subagents | 서브에이전트 | A separate agent assigned a focused part of the main agent’s work. | 주 에이전트의 작업 중 특정 부분을 맡는 별도 에이전트예요. | 1.2:f1 |
| orchestrator / coordinator | 오케스트레이터 / 코디네이터 | The lead model that divides work, delegates subtasks and combines the results. | 작업을 나누고 하위 작업을 맡긴 뒤 결과를 모으는 주 모델이에요. | 1.2:f9 |
| tool call / tool calls | 도구 호출 | A model’s request to execute an available operation. | 사용할 수 있는 작업을 실행해 달라는 모델의 요청이에요. | 1.1:f1 |
| tool result / tool results | 도구 결과 | The outcome of tool execution returned to the model so it can continue. | 모델이 작업을 이어 갈 수 있도록 전달하는 도구 실행 결과예요. | 1.1:f1 |
| tool definition / tool definitions | 도구 정의 | A description of an available operation and the shape of its inputs and outputs. | 사용할 수 있는 작업과 그 입력·출력 형식을 설명한 것이에요. | 1.1:f17 |
| hook / hooks | 훅 | An action configured to run at a particular point in Claude Code’s lifecycle. | Claude Code의 특정 실행 시점에 동작하도록 설정하는 작업이에요. | docs:code.claude.com/docs/en/hooks-guide.md |
| skill / skills | 스킬 | A package of instructions and optional resources for a specialized task. | 특정 작업을 위한 지시와 필요한 자료를 묶은 것이에요. | docs:platform.claude.com/docs/en/agents-and-tools/agent-skills/overview.md |
| slash command / slash commands | 슬래시 명령 | A custom command whose older Markdown-file format is now part of skills. | 예전 Markdown 파일 형식이 현재 스킬에 통합된 사용자 명령이에요. | 3.2:f1,3.2:f2 |
| context window / context windows | 컨텍스트 윈도우 | The model’s working space for the information it can use and the response it generates. | 모델이 참고할 정보와 생성하는 응답을 담는 작업 공간이에요. | docs:platform.claude.com/docs/en/build-with-claude/context-windows.md |
| prompt caching | 프롬프트 캐싱 | Reusing a cached prompt prefix to reduce input processing cost and delay. | 저장한 프롬프트 앞부분을 재사용해 입력 처리 비용과 시간을 줄이는 방식이에요. | docs:platform.claude.com/docs/en/build-with-claude/prompt-caching.md |
| system prompt | 시스템 프롬프트 | Instructions that establish an agent’s role and behavior. | 에이전트의 역할과 행동 방식을 정하는 지시예요. | 1.3:f10 |
| few-shot examples / multishot examples | 퓨샷 예시 | Examples in a prompt that guide the output’s format, tone and structure. | 출력 형식과 말투, 구조를 보여 주려고 프롬프트에 넣는 예시예요. | 4.2:f1 |
| structured output / structured outputs | 구조화 출력 | Output constrained to follow a specified schema. | 지정한 스키마를 따르도록 형식을 제한한 출력이에요. | 4.3:f2 |
| JSON schema | JSON 스키마 | A specification of the field types and required fields a JSON value must follow. | JSON 값이 따라야 할 필드 타입과 필수 필드를 정한 명세예요. | 4.3:f2,4.3:f4 |
| escalation / escalate to a human | 에스컬레이션 / 사람에게 넘기기 | Passing a request to a person when it needs human intervention. | 사람의 개입이 필요한 요청을 사람에게 넘기는 일이에요. | 1.4:f22 |
| batch / batches | 배치 | A group of requests processed asynchronously, with each request handled independently. | 각 요청을 독립적으로 비동기 처리하는 요청 묶음이에요. | 4.5:f8 |
| fork / forks | 포크 | A new session that begins with a copy of the original conversation history. | 원래 대화 기록의 사본으로 시작하는 새 세션이에요. | 1.3:f14,1.3:f15 |
| plan mode | 플랜 모드 | A mode for investigating and proposing changes without editing source files. | 소스 파일을 고치지 않고 조사해 변경 계획을 제안하는 모드예요. | 3.4:f1 |
| lost in the middle | 중간에서 길을 잃는 | The tendency to miss information in the middle of a long input. | 긴 입력의 중간에 있는 정보를 놓치는 경향이에요. | 5.1:f3 |
| citation / citations | 인용 | A reference that identifies the source behind a piece of information. | 정보의 근거가 되는 출처를 가리키는 표시예요. | 5.6:f10 |
