# CCAO-F 한국어 번역 가이드

여러 명이 나눠 번역하므로 아래 규칙을 반드시 같이 지킨다. 앞부분(말투, 그대로 두는 것, 용어집, 보기 글자, 검토)은 CCAR-F 가이드(`../../ccar-f/i18n/glossary.md`)와 같고, 뒤의 "CCAO-F" 절이 이 시험에만 해당한다.

## 말투

| 필드 | 말투 | 예 |
|---|---|---|
| `stem` (문제) | 해요체, 질문은 "~할까요?" / "~무엇인가요?" | "가장 먼저 해야 할 일은 무엇인가요?" |
| `options` (보기) | 다체(평서형), 원문이 명사구면 명사구 | "인용된 수치를 원본 PDF와 대조한다." |
| `explanation`, `optionRationales` | 해요체, 짧은 문장 | "그럴듯한 출처 표기가 정확성을 보장하지는 않아요." |

- "Select two", "Choose 2" 같은 지시가 stem에 남아 있으면 "(2개 선택)"으로. (가져올 때 대부분 지웠고 `selectCount`가 개수를 가진다.)
- 원문에 없는 내용을 추가하지 않는다. 다만 해설이 너무 압축돼 이해가 어려우면 한 문장까지 풀어 쓸 수 있다.
- 영국식/미국식 철자 차이(summarise, organisation)는 번역에 영향 없음.

## 그대로 두는 것

- 코드, 식별자, 파일명, 설정 키, URL. 원문의 백틱 그대로.
- 제품명과 제품 기능 이름 (아래 "CCAO-F 용어" 참고): Claude, Anthropic, claude.ai, Projects, Artifacts, Skills, Research 등.
- 모델 이름: Haiku, Sonnet, Opus.
- 숫자, 단위, 퍼센트, 금액.
- Markdown 구조 (굵게, 목록, 링크). 해설 끝의 `References:` 목록과 `[Source: …]` 표기는 링크를 그대로 두고 "참고:" / "[출처: …]"로만 바꾼다.

## 용어집 (CCAR-F와 공통)

| English | 한국어 |
|---|---|
| prompt / system prompt | 프롬프트 / 시스템 프롬프트 |
| context window | 컨텍스트 윈도우 |
| few-shot examples | 퓨샷 예시 |
| structured output / structured data | 구조화 출력 / 구조화 데이터 |
| hallucination | 환각 |
| escalation / escalate to a human | 에스컬레이션 / 사람에게 넘기기 |
| handoff | 인계 |
| guardrail | 가드레일 |
| latency | 지연 시간 |
| batch | 배치 |
| provenance / citation | 출처 / 인용 |
| confidence | 신뢰도 |
| edge case | 엣지 케이스 |
| best practice | 권장 방식 |
| anti-pattern | 안티패턴 |
| false positive | 오탐 |
| extended thinking | 확장 사고(extended thinking) |
| "Which two" | (2개 선택) |

목록에 없는 용어는 실무자가 실제로 쓰는 말을 고르고, 처음 나올 때 의미가 애매하면 "한국어(English)"로 쓴다.

## 보기 글자 언급

앱이 보기 순서를 섞기 때문에 해설에서 "B는 틀렸다" 같은 글자 언급은 한국어판에서 쓰지 않는다. 보기 내용을 짧게 가리켜 바꾼다.
- 원문: "Option B is wrong because regenerating does not add the missing facts."
- 번역: "'다시 생성하기' 보기는 빠진 사실을 채워 주지 않아서 틀려요."

가져올 때 영어 해설의 글자 언급도 대부분 보기 내용으로 바꿔 두었다. preporato 문항은 해설이 보기 원문을 “ ”로 인용한다. 번역에서는 인용 전체를 옮기지 말고 '…' 보기처럼 짧게 가리켜도 된다.

## 검토 (review)

번역하면서 정답이 맞는지도 본다.
- `verified`: 정답이 해설과 맞고, 현재 Claude 문서 기준으로도 맞다고 판단될 때.
- `needs-fix`: 정답이 틀렸거나, 보기와 해설이 어긋나거나, 지금은 바뀐 기능을 근거로 할 때. `notes`에 한국어로 이유를 쓴다. 확신이 없을 정도의 사소한 의문은 `verified`로 두되 notes에 남긴다.
- CCAO-F 12/7 가이드는 "가격, 컨텍스트 윈도우 크기, 사용량 한도 같은 공개 수치의 암기는 요구하지 않는다"고 한다. 정답이 이런 수치, 모델 버전 암기, API/개발자 내부 동작에 달려 있으면 `needs-fix`로 하고 이유를 쓴다.

## CCAO-F: 도메인 매핑 확인

이 문제은행의 대부분(chitboon, raybeecham, foundersbr, Amey-Thakur, evggzzz)은 옛 v1.0 블루프린트(7도메인)로 쓰였고, 가져올 때 12/7 도메인과 과제(task)를 임시로 매겼다. 작업 파일(`work/chunk-N.json`)의 각 문항에 지금 값(`domainId`, `taskId`)과 근거(`notes`: "v1.0 domain: …; mapped to …")가 들어 있다.

- 매핑이 맞으면 아무것도 하지 않는다.
- 틀렸으면 overlay 항목에 `domainId`와 `taskId`를 함께 적는다 (예: `"domainId": "D5", "taskId": "5.4"`). 도메인을 바꿀 때는 그 도메인 안의 `taskId`도 반드시 준다. `review.notes`에 이유를 한 줄 남긴다 (예: "도메인 D1→D5: 원인이 프롬프트가 아니라 Project 지식").
- 과제 번호 n.m은 공식 가이드에 없는, 가이드 순서대로 우리가 붙인 번호다.

### 도메인 (12/7)

| id | English | 한국어 | 비중 |
|---|---|---|---:|
| D1 | Task Definition and Prompting | 작업 정의와 프롬프팅 | 15% |
| D2 | Output Evaluation and Quality Control | 출력 평가와 품질 관리 | 20% |
| D3 | Capability, Model, and Context Selection | 기능·모델·컨텍스트 선택 | 15% |
| D4 | Workflow Design and Integration | 워크플로 설계와 연동 | 18% |
| D5 | Configuration and Knowledge Management | 설정과 지식 관리 | 15% |
| D6 | Responsible Use, Data Protection, and Governance | 책임 있는 사용, 데이터 보호, 거버넌스 | 17% |

### 과제 (task, 비공식 번호)

| id | English | 한국어 |
|---|---|---|
| 1.1 | Prompt Construction | 프롬프트 구성 |
| 1.2 | Task Decomposition and Sequencing | 작업 분해와 순서 정하기 |
| 1.3 | Prompt Diagnosis and Iteration | 프롬프트 진단과 반복 개선 |
| 2.1 | Output Evaluation and Fitness for Purpose | 출력 평가와 목적 적합성 |
| 2.2 | Hallucination Detection and Verification | 환각 찾기와 검증 |
| 2.3 | Review Depth and Escalation | 검토 깊이와 에스컬레이션 |
| 2.4 | Output Adaptation and Format Selection | 출력 조정과 형식 선택 |
| 3.1 | Capability Selection | 기능 선택 |
| 3.2 | Model and Effort Selection | 모델과 effort 선택 |
| 3.3 | Context and Memory Management | 컨텍스트와 memory 관리 |
| 4.1 | End-to-End Deliverable Workflows | 결과물까지 이어지는 워크플로 |
| 4.2 | Delegation and Workflow Redesign | 위임과 워크플로 재설계 |
| 4.3 | Repeatable Workflow Design | 반복 가능한 워크플로 설계 |
| 4.4 | Capability Communication | Claude의 능력과 한계 전달 |
| 5.1 | Project Configuration | Project 설정 |
| 5.2 | Connector and Knowledge Management | connector와 지식 관리 |
| 5.3 | Persistent-Instruction Design | 지속 지시 설계 |
| 5.4 | Configuration Lifecycle and Degradation | 설정 수명 주기와 품질 저하 |
| 6.1 | Use-Case Appropriateness | 사용 사례의 적절성 |
| 6.2 | Data Protection in Practice | 실무 데이터 보호 |
| 6.3 | Policy, Ethics, and Diligence | 정책, 윤리, 성실성(Diligence) |

## CCAO-F 용어

### AI Fluency 4D

영어를 살리고, 한 문항(또는 해설) 안에서 처음 나올 때만 한국어 풀이를 붙인다. 이후에는 영어만 써도 된다.

| English | 첫 등장 표기 |
|---|---|
| AI Fluency | AI Fluency |
| Delegation | 위임(Delegation) |
| Description | 설명(Description) |
| Discernment | 분별(Discernment) |
| Diligence | 성실성(Diligence) |
| Problem / Platform / Task Awareness | 문제 인식(Problem Awareness) 등 같은 방식 |
| Product / Process / Performance Description | 결과물 설명(Product Description) 등 같은 방식 |
| Creation / Transparency / Deployment Diligence | 생성 단계 성실성(Creation Diligence) 등 같은 방식 |
| automation / augmentation / agency | 자동화 / 증강 / 에이전시(agency) |
| Description–Discernment loop | 설명–분별 루프 |

### 제품 기능 이름 (영어 그대로)

화면에 보이는 기능 이름이라 번역하지 않는다. 문장 안에서는 조사만 붙인다 ("Project에 올린다", "Skill을 붙인다").

| English | 표기 | 비고 |
|---|---|---|
| Project(s) | Project | "프로젝트"라는 일반 명사로 쓰인 경우만 한국어 |
| Project instructions / knowledge | Project 지시 / Project 지식 | knowledge base = 지식 베이스 |
| Artifact(s) | Artifact | |
| Skill(s) | Skill | 일반 명사 "기술"과 혼동 주의 |
| connector(s) | connector | Google Drive, Gmail, Google Calendar 그대로 |
| memory | memory | "기억"으로 풀지 않는다. 일반적인 의미의 기억이면 한국어 |
| incognito chat | incognito chat | 처음 한 번 "incognito chat(시크릿 채팅)" |
| effort / effort level | effort / effort 수준 | |
| extended thinking | 확장 사고(extended thinking) | |
| Research / research mode | Research | |
| web search | 웹 검색 | |
| code execution / code-executed analysis | 코드 실행 / 코드 실행 분석 | |
| chat | 채팅 | |
| Claude Code, Claude API, Console | 그대로 | |

### 그 밖의 용어

| English | 한국어 |
|---|---|
| stakeholder | 이해관계자 |
| deliverable | 결과물 |
| fit for purpose | 목적에 맞는 |
| ready to use / requires revision / requires human correction | 바로 사용 가능 / 수정 필요 / 사람이 바로잡아야 함 |
| appropriate / appropriate with safeguards / inappropriate | 적절함 / 안전장치가 있으면 적절함 / 부적절함 |
| AI-executed / human-retained / human-reviewed | AI가 수행 / 사람이 맡음 / 사람이 검토 |
| over-delegation | 과잉 위임 |
| policy gap / training gap | 정책 공백 / 교육 공백 |
| de-identify / anonymize / pseudonymize / redact | 비식별화 / 익명화 / 가명화 / 가림 처리 |
| personal data / PII | 개인정보 |
| data classification | 데이터 분류 |
| usage policy / Anthropic Usage Policy | 사용 정책 / Anthropic 사용 정책 |
| disclosure | (AI 사용) 고지 |
| accountability / accountable | 책임 / 책임지는 |
| human in the loop | 사람 개입(human in the loop) |
| source material | 원자료 |
| specification gap | 명세 부족 |
| drift / degradation | 품질이 흐트러짐 / 품질 저하 |
| stale (knowledge) | 오래된 (지식) |
| owner (of a configuration) | 담당자 |
| sycophancy | 아첨(sycophancy) |
| knowledge cutoff | 학습 데이터 기준 시점 |

## 학습 용어 정의

해설과 개념 노트에서 여는 짧은 뜻이에요. ` / `는 같은 정의를 여는 표기를 구분해요. 정의는 본문의 언어를 따르고, 영어 표기도 두 언어에서 찾을 수 있어요. 근거는 작업별 사실 번호 또는 저장한 문서 경로이며, 앱에는 정의만 표시해요. 번역 지시와 일반 문구는 이 표에 넣지 않아요.

| English aliases | 한국어 표기 | English definition | 한국어 뜻 | 근거 |
|---|---|---|---|---|
| prompt / prompts | 프롬프트 | Instructions that give Claude a task and the context needed to carry it out. | Claude에게 할 일과 그 일을 수행하는 데 필요한 맥락을 알려 주는 지시예요. | 1.1:f1,1.1:f2,1.1:f5 |
| context window / context windows | 컨텍스트 윈도우 | The limited working space containing the information the model can attend to. | 모델이 참고할 정보를 담는 작업 공간이에요. 담을 수 있는 양에는 한도가 있어요. | 3.3:f2 |
| few-shot examples / multishot examples | 퓨샷 예시 | Examples that show the desired output format, tone and structure. | 원하는 출력 형식과 말투, 구조를 보여 주는 예시예요. | 1.1:f9 |
| hallucination / hallucinations | 환각 | An incorrect or misleading response produced by the model. | 모델이 사실과 다르거나 오해를 일으키는 응답을 내는 현상이에요. | 2.2:f1 |
| citation / citations | 인용 | A reference to a source that lets you check the information in an answer. | 답변의 정보를 확인할 수 있도록 출처를 가리키는 표시예요. | 2.2:f4,2.2:f26 |
| Project / Projects | Project | A workspace with its own conversations and knowledge base. | 대화 기록과 지식 베이스를 따로 갖는 작업 공간이에요. | 3.1:f15 |
| Project instructions | Project 지시 | Instructions that tailor Claude’s responses within a particular Project. | 특정 Project 안에서 Claude의 응답 방식을 정하는 지시예요. | 5.1:f3 |
| Artifact / Artifacts | Artifact | A deliverable that opens beside the conversation for editing, revisiting and sharing. | 대화 옆에서 열어 편집하고 다시 보거나 공유할 수 있는 결과물이에요. | 3.1:f14 |
| Skill / Skills | Skill | Instructions, scripts and resources loaded when relevant to a specialized task. | 특정 작업에 필요할 때 불러오는 지시와 스크립트, 자료 묶음이에요. | 5.1:f7,5.1:f8 |
| connector / connectors | connector | A connection that lets Claude use an external service or data source through MCP. | Claude가 MCP로 외부 서비스나 데이터 소스를 쓸 수 있게 해 주는 연결이에요. | 5.2:f29 |
| memory | memory | Information Claude saves as individual topics during conversations. | Claude가 대화 중에 주제별로 저장하는 정보예요. | 3.1:f23 |
| incognito chat / incognito chats | 시크릿 채팅 | A temporary conversation excluded from chat history and memory. | 대화 기록과 memory에 저장되지 않는 임시 대화예요. | 3.3:f27 |
| Research / research mode | Research | A feature that gathers information from multiple sources and combines it into a cited report. | 여러 출처의 정보를 모아 인용이 있는 보고서로 정리하는 기능이에요. | 3.1:f5 |
| web search | 웹 검색 | A feature for retrieving current information from the web. | 웹에서 최신 정보를 찾아오는 기능이에요. | 4.4:f21 |
| code execution / code-executed analysis | 코드 실행 / 코드 실행 분석 | Running code to create or work with files during a conversation. | 대화 중 코드를 실행해 파일을 만들거나 다루는 기능이에요. | 3.1:f11 |
| Delegation | 위임 | Deciding how to divide work between people and AI. | 사람과 AI가 일을 어떻게 나눠 맡을지 정하는 일이에요. | 4.2:f2 |
| Discernment | 분별 | Evaluating AI’s outputs, its process and its behavior during collaboration. | AI의 결과물과 작업 과정, 협업 중 행동을 평가하는 능력이에요. | 2.1:f1 |
| Diligence | 성실성 | Attending to ethics and safety when choosing AI, explaining its role and sharing its outputs. | AI를 고르고 역할을 알리고 결과물을 공유할 때 윤리와 안전을 살피는 일이에요. | 6.3:f1,6.3:f3,6.3:f4,6.3:f5 |
| AI Fluency | AI Fluency | The ability to work with AI effectively, efficiently, ethically and safely. | AI와 효과적이고 효율적이며 윤리적이고 안전하게 일하는 능력이에요. | 6.3:f2 |
| automation | 자동화 | Having AI carry out specific tasks according to your instructions. | 사람이 준 지시에 따라 AI가 특정 작업을 수행하는 방식이에요. | 4.2:f7 |
| augmentation | 증강 | People and AI working together as partners in thinking and execution. | 사람과 AI가 함께 생각하고 일을 수행하는 방식이에요. | 4.2:f7 |
| agency | 에이전시 | Guiding AI to act independently on your behalf by shaping its knowledge and behavior. | AI의 지식과 행동 방식을 정해 사람을 대신해 독립적으로 일하게 하는 방식이에요. | 4.2:f7 |
| human in the loop | 사람 개입 | A person with authority to review and change AI recommendations. | AI의 권고를 검토하고 바꿀 권한이 있는 사람이 개입하는 방식이에요. | 6.1:f1 |
| disclosure | 고지 | Being open with the people who need to know about AI’s role in the work. | AI가 작업에서 맡은 역할을 알아야 하는 사람에게 알리는 일이에요. | 2.3:f5 |
