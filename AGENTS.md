# AGENTS.md

모든 코딩 에이전트(Claude Code, Codex, 그 밖에 `AGENTS.md`를 읽는 도구)가 함께 쓰는 작업 지침이다. 사람용 소개는 [`README.md`](README.md)에 있다.

## 이 저장소

Anthropic Claude 인증(CCAR-F Architect, CCAO-F Associate) 준비용 비공식 저장소. 두 부분으로 되어 있다.

- **학습 자료** (루트): `resources.md`. 한국어로 쓴다.
- **모의고사 앱** (`app/`): 정적 SPA (TanStack Start, Vite, React 19, TypeScript, Paraglide i18n, Vitest, Playwright). 백엔드 없음, 진행 상황은 `localStorage`에만 저장한다.

## 주제별 기준 문서

주제마다 기준 문서가 하나다. 내용을 다른 곳에 옮겨 적지 말고 그 문서를 고친다.

| 주제 | 기준 문서 |
| --- | --- |
| 제품 방향, 사용자, 문체 | [`PRODUCT.md`](PRODUCT.md) |
| 한국어 문장 (해설, 보기 설명, 개념 노트) | [`app/docs/writing-ko.md`](app/docs/writing-ko.md) |
| 비주얼 시스템, 컴포넌트, 마스코트 | [`DESIGN.md`](DESIGN.md) |
| 앱 실행, 테스트, 빌드, 배포, 문제은행 파이프라인 | [`app/README.md`](app/README.md) |
| 엔진, 라우트, 저장소, i18n | [`app/docs/engine.md`](app/docs/engine.md) |
| 외부 자료 목록과 평가 | [`resources.md`](resources.md) |
| 문제 출처와 라이선스 | `app/src/content/<시험>/SOURCES.md` |

## 명령

Node 버전은 `.nvmrc`, pnpm 버전은 `app/package.json`의 `packageManager`를 따른다. 앱 명령은 `app/`에서 실행한다.

```sh
cd app
pnpm install --frozen-lockfile
pnpm typecheck && pnpm lint && pnpm test   # 기본 검사
node scripts/validate-content.ts           # 문제은행 계약 검사 (루트에서는 node app/scripts/validate-content.ts)
pnpm build && pnpm test:e2e                # 프로덕션 빌드 + Playwright
```

CI(`.github/workflows/ci.yml`)도 같은 순서로 돌린다. 작업을 끝냈다고 하기 전에 바꾼 범위에 맞는 검사를 돌리고 결과를 그대로 보고한다.

## 작업 규칙

- **커밋**: 사용자가 요청할 때만 한다. 기본 git 설정(사용자 본인 identity)으로 커밋하고, 에이전트를 author나 `Co-authored-by:`로 넣지 않는다.
- **의존성**: 정확한 버전으로 고정한다. 공급망 설정은 `app/pnpm-workspace.yaml`에 있다.
- **dev 서버를 여러 에이전트가 동시에 띄울 때**: `app/node_modules/.vite` 캐시를 공유하면 서로의 사전 번들을 무효화해서 504 "Outdated Optimize Dep"가 난다. 에이전트마다 자기 `cacheDir`와 포트를 쓴다(예: Vite API `createServer({ configFile: 'vite.config.ts', cacheDir: <개인 경로>, server: { port: <개인 포트>, strictPort: true } })`). `:3000`은 쓰지 않는다. `pnpm typecheck`는 `src/paraglide/`를 다시 생성하므로 실행 중인 dev 서버가 리로드된다.
- **자료 정리**: `resources.md`에는 직접 확인한 링크와 날짜만 적는다.
- **문항**: 라이선스가 확인된 공개 자료(MIT, CC BY 4.0)만 출처와 함께 가져온다. 문항이 부족한 과제에는 공식 문서를 근거로 직접 쓴 문항을 더할 수 있다(`app/README.md`의 Original questions). 실제 시험 유출 문항과 시험 가이드의 예시 문항은 절대 쓰지 않는다.
- **UI 작업**: `app-design` 스킬(`.agents/skills/app-design/`)을 따른다.
- **시안**: 결정용 HTML은 `design-proposal` 스킬대로 `design-proposals/`(git 무시)에 만든다. 시안 파일은 커밋하지 않고, 고른 방향만 앱과 `DESIGN.md`에 반영한다.

## 에이전트 하네스

공유하는 것은 도구 중립적인 이름으로 한 번만 두고, 도구별 이름은 그것을 가리키는 상대 경로 symlink다.

| 공유 대상 | 실제 파일 (여기를 고친다) | 포인터 (고치지 않는다) | 누가 읽나 |
| --- | --- | --- | --- |
| 지침 | `AGENTS.md` | `CLAUDE.md` → `AGENTS.md` | Codex 등은 `AGENTS.md`, Claude Code는 `CLAUDE.md` |
| 스킬 | `.agents/skills/` | `.claude/skills` → `../.agents/skills` | Codex는 `.agents/skills/`, Claude Code는 `.claude/skills/` |

- 실제 파일만 고친다. 포인터를 복사본으로 바꾸지 않는다(두 벌이 되면 내용이 어긋난다).
- symlink는 상대 경로라서 clone과 worktree에서도 유지된다. 새로 만들 때는 `ln -s <상대 대상> <포인터>`.
- 새 스킬은 `.agents/skills/<name>/SKILL.md`에 두고, frontmatter에 `name: <name>`과 `description:`을 적는다. 두 도구 모두 따로 연결하지 않아도 읽는다.
- 지침과 스킬은 어떤 에이전트든 따를 수 있게 쓴다. 특정 도구의 기능 이름 대신 결과와 명령을 적는다.
- 한 도구만 이해하는 설정은 그 도구 폴더에 두고 미러링하지 않는다: Claude Code 서브에이전트(`.claude/agents/`), 설정과 hook(`.claude/settings*.json`).
- `scripts/check-agent-links.sh`가 포인터가 없거나, 일반 파일이거나, 다른 곳을 가리키면 실패한다. CI에서도 돌린다.
