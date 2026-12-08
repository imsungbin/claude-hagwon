# Notes tooling: official docs cache and fact ledgers

Concept notes (one per exam-guide task) must trace every claim to an official page. Three pieces make that checkable offline, and `validate-notes.ts` checks the notes themselves.

| Piece | What it does |
| --- | --- |
| `fetch-docs.ts` | Downloads official docs into a local cache and writes `index.json` (URL, local path, fetch time, SHA-256, source). `pdf-to-text.py` extracts the exam-guide PDFs. |
| `tasks.json` | The 51 exam-guide tasks (`CCAR-F` 30, `CCAO-F` 21) with titles and statements. The guide's knowledge and skill bullets (`points`) exist only in the local `research/tasks.full.json`. CCAO-F task numbers are ours (the guide does not number skills). |
| `verify-ledger.ts` | Checks each fact of the full local ledgers: its URL is in the cache index and its quote appears on that cached page. |
| `publish-ledger.ts` | Writes the committed, quote-free ledgers and `tasks.json` from the full local ones; `--check` verifies them. |
| `validate-notes.ts` | Checks every concept note against the format below. Needs no cache (CI runs it). |

## Cache

Default location: `research/docs-cache/` at the repo root (git-excluded). **Never commit it.** It holds English pages only:

- Claude developer docs (`platform.claude.com/llms.txt`), Claude Code docs (`code.claude.com/docs/llms.txt`), MCP docs (`modelcontextprotocol.io/llms.txt`), stored as Markdown.
- The whole English help centre (`support.claude.com`, from its sitemap; source `help-center`) and the English academy.claude.com pages that are public (from its sitemap, skipping what robots.txt disallows and anything behind a login), stored as plain text. One file per help-centre article: every URL form (`/en/articles/<id>` and `/en/articles/<id>-<slug>`) is indexed to it.
- Other anthropic.com / claude.com pages cited in the question bank, stored as plain text.
- Any page listed in `extra-urls.txt` (see below).
- The CCAR-F and CCAO-F (effective 2026-12-07) exam guides, stored as text next to the PDF.

```sh
node app/scripts/notes/fetch-docs.ts                  # fetch what is missing
node app/scripts/notes/fetch-docs.ts --refresh        # re-download everything
node app/scripts/notes/fetch-docs.ts --dest <dir>     # use another cache directory
```

`extra-urls.txt` holds one official URL per line (`#` comments allowed) for pages the crawl missed; run the fetcher again to download them. Only these hosts are accepted, others are rejected with an error: platform.claude.com, docs.claude.com, code.claude.com, modelcontextprotocol.io, support.claude.com, academy.claude.com, anthropic.com, www.anthropic.com, claude.com, cc.sj-cdn.net.

Requests use a generic User-Agent, at most 4 at a time, and at least 1 s apart on support.claude.com (its robots.txt crawl delay). A full help-centre crawl takes several minutes. Non-200 responses are listed at the end and the exit code is 1. PDF extraction needs `python3` with `pypdf` (or `pdfminer.six`). Page URLs in the cache are the `.md` forms for docs sites; the verifier accepts the URL with or without `.md` and ignores `#fragments`.

## Ledgers: where the evidence lives

Evidence stays local. The full ledgers hold verbatim source quotes (including from the exam guide) and the full task file holds the guide's bullet points. The project republishes only openly licensed material and never reproduces exam-guide text or sample questions, so none of that is committed.

| | Full (local, git-excluded, never commit) | Committed (generated) |
| --- | --- | --- |
| Ledgers | `research/ledger/<exam code lowercase>/<taskId>.json` | `app/scripts/notes/ledger/<exam code lowercase>/<taskId>.json` |
| Tasks | `research/tasks.full.json` | `app/scripts/notes/tasks.json` |
| Used by | `verify-ledger.ts`, writers and reviewers | `validate-notes.ts`, the app (`virtual:exam-tasks` reads only id, domain, title, statement), CI |

Full ledger format:

```json
{
  "examCode": "CCAR-F",
  "taskId": "1.1",
  "facts": [
    { "id": "f1", "claim": "one checkable statement in English", "url": "https://...", "quote": "exact sentence(s) copied from the page", "checked": "2026-12-05" }
  ],
  "reading": [{ "url": "https://...", "title": "Page title", "why": "why it matters" }]
}
```

The committed copy keeps per fact only `id`, `claim`, `url`, `checked` and `point` (a reference id), plus `reading`. No `quote`, `gaps`, `bankConflicts`, `missing` or `notes`; the committed `tasks.json` has no `points`. Edit the full files, then publish:

```sh
node app/scripts/notes/publish-ledger.ts           # write the committed files from research/
node app/scripts/notes/publish-ledger.ts --check   # no quotes or points committed; matches research/ when present (CI runs this without research/)
node app/scripts/notes/verify-ledger.ts            # research/ledger/*: quotes against the docs cache
node app/scripts/notes/verify-ledger.ts path/to/1.1.json
node app/scripts/notes/verify-ledger.ts --self-test
```

`validate-notes.ts` reads the committed files, so it works without `research/`; when `research/ledger/` exists it also runs the `--check`, so a stale committed copy fails locally. `verify-ledger.ts` reads `research/ledger/` and says so and exits 1 when it is absent.

Quotes must be 20 to 400 characters. Matching ignores whitespace, Markdown emphasis and links, ligatures and smart quotes; wording must otherwise match exactly. The verifier exits 1 and prints file, fact id and reason for every failure.

## Concept notes

One note per exam-guide task in each of Korean and English, at `app/src/content/<exam code lowercase>/notes/<taskId>.<ko|en>.md` (for example `app/src/content/ccar-f/notes/1.1.ko.md`).

```markdown
---
exam: CCAR-F
task: "1.1"
title: 에이전트 루프와 `stop_reason`
summary: 루프는 `stop_reason`으로 돌고 멈춰요.
refs:
  - url: https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons
    title: Handling stop reasons
---

## 시험이 묻는 것

- 루프를 이어 갈지 끝낼지 무엇으로 정하나요?

## 핵심 개념

### 제어 신호는 `stop_reason`

모델이 응답을 멈춘 이유는 `stop_reason`에 들어 있어요. {f1 f2}

## 자주 나오는 함정

- **텍스트가 있으면 끝났다고 보기.** 한 응답에 텍스트와 `tool_use`가 함께 올 수 있어요. {f4}

## 시험 가이드와 지금 문서

- 가이드는 ...라고 가르쳐요. 지금 문서는 ...라고 적어요. {f11 f12}
```

Character counts leave out fact markers, backticks, `**` and link syntax (links count as their text).

Frontmatter (flat YAML, exactly these keys):

- `exam`: `CCAR-F` or `CCAO-F`, matching the folder. `task`: quoted id such as `"1.1"`, matching the file name and `tasks.json`.
- `title`: at most 20 characters in Korean or 60 in English, a short label for the task in the file's language, not a translation of the guide's statement. Code identifiers in backticks.
- `summary`: one or two sentences, at most 60 characters in Korean or 160 in English.
- `refs`: 3 to 5 items, each `url` + `title` (the page's own English title). Every URL must be in that task's ledger (`reading` or a fact `url`); compared ignoring a trailing `.md`, `#fragment` and trailing `/`. Write the human page URL: a `refs` URL must not end in `.md` (the ledger's cached URLs do).

Korean body (English uses the same structure with the limits below):

- No `#` heading. `##` headings in this order: `시험이 묻는 것`, `핵심 개념`, `자주 나오는 함정`, and optionally last `시험 가이드와 지금 문서`. `###` only inside `핵심 개념`.
- `시험이 묻는 것`: 2 to 4 bullets, each a question the exam poses about this task, at most 50 characters, no marker.
- `핵심 개념`: 2 to 4 `###` subsections, each with 1 to 3 paragraphs (a bullet list of up to 4 items counts as one paragraph). 500 to 1,100 characters for the section (paragraph and item text only; `###` headings and code excluded). At most one fenced code block in the whole note, at most 12 lines of at most 40 columns.
- `자주 나오는 함정`: 3 to 5 bullets shaped `- **이름.** 이유`, at most 120 characters each.
- `시험 가이드와 지금 문서`: only when the ledger records a real difference between the guide and the current docs. 1 to 3 bullets, at most 160 characters each, each with a marker. State both sides (the guide side needs a fact that quotes the guide). Never claim which side the real exam follows, because we do not know the answer key: see the `exam-claim` rule below. Say what the guide says, what the docs say now, and that the learner should know both.
- Whole body 1,100 to 2,300 characters (headings and prose; code excluded). Do not pad a short note to reach a length.

English notes keep the same frontmatter, section order, subsection counts, references and fact-marker rules. Write from the full ledger quotes, using the Korean note's cited facts as the evidence boundary, rather than translating sentence by sentence. Both languages must convey the same facts. English section names are `What the exam asks`, `Key concepts`, `Common traps` and optionally `Exam guide and current docs` (shared in `src/notes/format.ts`). These are section labels, not claims about real exam questions.

English character limits account for the space needed to express the same content:

| Element | Korean | English |
| --- | --- | --- |
| Title | 20 | 60 |
| Summary (at most two sentences) | 60 | 160 |
| Each question | 50 | 100 |
| Key concepts, prose only | 500–1,100 | 900–2,300 |
| Each common-trap bullet | 120 | 240 |
| Each guide-difference bullet | 160 | 360 |
| Whole body | 1,100–2,300 | 1,700–4,600 |

Do not pad text to reach a minimum. English guide-only concept blocks name the guide in that block or an earlier block of the same subsection. Each guide-difference bullet names the guide and cites both guide and product evidence. English prose must not claim what the real exam tests, expects or keys, or cite choices by letter. The English setting displays the English note without a fallback marker; an actually missing locale still uses the loader's marked fallback.

Fact markers:

- Every paragraph and list item in `핵심 개념`, and every bullet in `자주 나오는 함정` and `시험 가이드와 지금 문서`, ends with a marker listing the ledger facts it rests on: `{f3}` or `{f3 f7}`. A marker may also follow an earlier sentence in the same paragraph (to pin each claim to its facts), but the paragraph or item must still end with one. Ids come from the task's ledger; a fact from another task's ledger is `{2.1:f4}` (same exam). Markers are stripped when rendering.
- A sentence may say only what the quotes of its listed facts support. The ledger's `claim` is a reading aid; the `quote` is the evidence.

Markup:

- Inline code in backticks for every identifier, field, flag, file name and literal value. `**bold**` sparingly. No tables, images, raw HTML or footnotes.
- Body links only to other notes of the same exam, `[과제 1.4](note:1.4)`, and the task must exist in `tasks.json`. Official pages go in `refs`, never in the body (no bare URLs either).
- Never state what the real exam does or keys (`exam-claim`): no "시험은 ", "시험이 기대", "시험에서는 ", "시험 답", "시험 기준", "정답은 가이드" anywhere in the body, except in the `시험이 묻는 것` heading and its questions. Attribute guide-sourced points to the guide ("시험 가이드 기준으로는", "가이드는 ~라고 적어요").
- Attribution of exam-guide material (`guide-attribution`). A guide fact is any ledger fact whose url host is `cc.sj-cdn.net`. In `핵심 개념`, a paragraph or list that cites only guide facts must contain "가이드", or follow a block of the same `###` subsection that does (a list inherits from the paragraph that introduces it); blocks citing at least one non-guide fact and the trap bullets are exempt. In `시험 가이드와 지금 문서` every bullet contains "가이드" and cites at least one guide fact and one non-guide fact. Cross-task markers resolve through that task's ledger.
- Not a failure: the validator prints each note's count of source-frame sentences ("가이드는", "가이드도", "가이드 기준", "문서는", "문서도", "문서에는", or ending "라고 적어요"/"라고 해요") and warns above 6.
- No option letters (A, B). No em dashes, no arrows (`→`, `->`, `=>`).

```sh
node app/scripts/notes/validate-notes.ts                 # every note; also reports tasks without a note yet
node app/scripts/notes/validate-notes.ts path/to/1.1.ko.md
node app/scripts/notes/validate-notes.ts --self-test
```

Failures print as `file:line rule: message`, then a summary line; exit code 1 on any failure. Coverage (tasks with no note) is reported, never a failure. Both `<taskId>.ko.md` and `<taskId>.en.md` are validated; missing files are reported per exam and locale. `parseNote()` and `validateNote()` are exported for reuse.

## Reference titles

`node app/scripts/notes/ref-titles.ts` writes `ref-titles.json` (real page title for every URL cited in `research/ledger/*/*.json`, read from the cache; never typed by hand) and lists pages without a title. `--check` writes nothing and exits 1 when a ledger URL has no title.
