# CCAR-F question bank: sources and licences

Every question in `questions.<slug>.json` comes from one of the openly licensed community repositories below, except the original questions described under "Original questions". Each question's `source` field records the repository, a permalink to the file at the commit we imported, the licence, the copyright holder, and the question's id in the source. The full licence text of each repository is in [`licenses/`](licenses/).

None of these repositories is affiliated with Anthropic, and neither is this app. Each repository says its questions are original practice material, not real exam content.

Imported 2026-12-02 with `app/scripts/import-ccar-f/main.ts`. Validate with `node app/scripts/validate-content.ts`.

## Edits after import

On 2026-12-05 we made further changes across the bank, in addition to the fact-check edits listed under each source. We rewrote the Korean explanation and option rationales of every eligible question. We added English option rationales where the source had none, edited some English explanations and existing option rationales so that they match current Claude documentation, added up to three official documentation links (`refs`) per question, and marked more questions `needs-fix`. No stem, option text or answer key was changed in this pass; the few earlier changes to those are listed under each source below. Every English change to a source's text is kept per question in `app/scripts/import-ccar-f/data/review.json` (the fields `rationales`, `edits`, `explanation`, `optionRationales` and `refs`, under the key `<source>:<original id>`), so a reader can see the exact edit, and the importer re-applies it, so the bank can be rebuilt from the sources plus that file; an edit that no longer applies makes the import fail. The English edits are changes to the sources' text for the purposes of their licences; each source's section below gives its counts. Korean text, review status and domain or task corrections are kept in `i18n/ko/chunk-1…5.json`.

On 2026-12-06 we removed option-letter citations from the English explanations of 163 eligible questions (151 from `utk`, 12 from `ham`), naming the referenced option's content instead. We also aligned 19 paired Korean explanations with that content or its identifier formatting. These English changes are recorded as exact-text edits in `review.json`; Korean changes are kept in the translation overlays.

On 2026-12-06, Job B repaired wording and both-language explanations and option rationales through the importer edit records and Korean overlays. The source sections list every repair and newly excluded item. Original keyed option ids were retained; excluded questions remain stored with `needs-fix` and do not enter the pool.

Current imported-question totals from `review.json` and the bank (2026-12-06): 399 questions with added English option rationales, 463 with edited English explanations or existing option rationales, 915 with official documentation links (`refs`), and 36 marked `needs-fix`. Each category counts a question once; categories can overlap.

On 2026-12-06, Job D assigned tasks to 15 eligible questions without a task, correcting 14 domain tags to match. Two other eligible taskless questions were left unchanged for a later wording and key review. The assignments and evidence ids are recorded in the Korean overlays:

- `4.5`: `ccar-f-avi-0003`; `4.3`: `ccar-f-avi-0006`; `1.3`: `ccar-f-avi-0023`; `5.5`: `ccar-f-avi-0029`, `ccar-f-utk-0238`.
- `1.5`: `ccar-f-utk-0193`, `ccar-f-utk-0222`, `ccar-f-utk-0255`, `ccar-f-utk-0311`, `ccar-f-utk-0318`; `1.4`: `ccar-f-utk-0226`.
- `5.4`: `ccar-f-utk-0200`, `ccar-f-utk-0260`, `ccar-f-utk-0320`; `5.1`: `ccar-f-utk-0293`.

Job D also aligned 23 glossary-term occurrences across 22 Korean stem and option fields in 18 questions, using the translation overlays for imported questions and `add-own-questions.ts` for the original question. English text, answer keys, explanations, option rationales and review statuses were unchanged.

## utk: utkarsh1agarwal/claude-architect-exam-guide

- Repository: https://github.com/utkarsh1agarwal/claude-architect-exam-guide
- Commit: `2849ab6ee49e9295ac460cbc8327bc3a890ab75a` (2026-11-27)
- Licence: MIT. Copyright (c) 2026 Claude Architect Exam Guide Contributors. See [`licenses/utk-LICENSE`](licenses/utk-LICENSE). Under that licence's own note, the Claude and Anthropic trademarks are not covered by it.
- What we took: the 360 Foundations mock-exam questions in `mock-exam/exam-1…6-questions.md`, plus the answer keys, domain tags and rationales in `mock-exam/exam-1…6-answers.md`. We did not take the Professional (CCAR-P) exams.
- What we wrote: 355 questions. We dropped 5 as near-duplicates of other items in the same repo.
- Changes made: we reformatted the questions into JSON. The wording is unchanged except for the fact-check edits listed below. We removed the "(Select TWO)" marker from the start of multiple-response stems because `type` and `selectCount` now carry it. Where the source tags more than one domain (for example `D2, D5`), we used the first one and recorded all of them in `review.notes`.
  - Fact-check edits (2026-12-02), made so the questions match current Claude Code documentation or work with shuffled options:
    - `ccar-f-utk-0193`: option B and the explanation said a hook blocks on any non-zero exit code; changed to exit code 2 (other non-zero codes are non-blocking errors, https://code.claude.com/docs/en/hooks#exit-code-output). The key is unchanged.
    - `ccar-f-utk-0311`: same correction in the stem, option B and the explanation ("non-zero" → "exit code 2"). The key is unchanged.
    - `ccar-f-utk-0255`: the source keyed B ("hooks run in a defined order; reorder them"). Claude Code runs all hooks matching an event in parallel (https://code.claude.com/docs/en/hooks), so we changed the key to A (combine both steps into one hook script) and rewrote the explanation.
    - `ccar-f-utk-0179`: option B referred to other options by letter ("Both B and C are acceptable…"), which breaks when options are shuffled; it now names their content. The explanation's reference to "B" was reworded the same way.
    - `ccar-f-utk-0229`: the explanation referred to "Q41" of the source exam; it now describes the point instead.
    - `ccar-f-utk-0256`: the explanation named the skill's blocking field `disallowedTools`; it is `disallowed-tools` (https://code.claude.com/docs/en/skills.md). The key is unchanged.
    - `ccar-f-utk-0028` and `ccar-f-utk-0076`: added a sentence that the current docs call the subagent tool Agent (Task is an alias) and treat `allowedTools` as an auto-approve list. The key is unchanged (it follows the exam guide).
    - `ccar-f-utk-0044` and `ccar-f-utk-0112`: the explanation said vague "be conservative" instructions do not work; the current docs say a recent model may follow them and report less (precision tends to rise, recall can fall) (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5). The key is unchanged.
    - `ccar-f-utk-0346`: the stem put the token in an `auth_token` field, which `.mcp.json` does not define and where `${VAR}` is not expanded; it now uses `headers` (expansion works in command, args, env, url and headers, https://code.claude.com/docs/en/mcp). The key is unchanged.
- Later edits (2026-12-05 and 2026-12-06): 345 questions got English option rationales the source did not have, 218 questions had their English explanation or an existing option rationale edited, 311 questions got official documentation links (`refs`), and 28 are marked `needs-fix` (this count includes the ones marked at import, described above). The exact wording of every English change is recorded per question under the key `utk:<original id>` in `app/scripts/import-ccar-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). The 2026-12-05 pass left stems, options and keys unchanged; the 2026-12-06 repairs are listed below. All original keyed option ids are retained.
- Job B repairs and exclusions (2026-12-06):
  - `ccar-f-utk-0097`: Repaired and verified. Name the documented tool-removal field while preserving the original keyed option id.
  - `ccar-f-utk-0132`: Repaired and verified. Name the documented tool-removal field while preserving the original keyed option id.
  - `ccar-f-utk-0204`: Repaired and verified. Separate valid empty search results from categorized access, timeout, and input errors.
  - `ccar-f-utk-0229`: Repaired and verified. State the cross-PR carry-over that the independent-invocation key is intended to fix.
  - `ccar-f-utk-0238`: Repaired and verified. The reported 0.78 is the arithmetic mean, not the geometric mean; preserve the scenario numbers and correct the statistic.
  - `ccar-f-utk-0284`: Repaired and verified. A second matching rule does not override the first; narrow the production rule as well.
  - `ccar-f-utk-0246`: Repaired and verified. Correct the confidence failure example to hard cases, and correct the reversed threshold wording in the wrong option.
  - `ccar-f-utk-0305`: Repaired and verified. Make strict tool use explicit and limit its guarantee to required-field presence, not the truth or usefulness of values.
  - `ccar-f-utk-0323`: Repaired and verified. Pair resource exposure with explicit host loading and reuse rather than claiming exposure eliminates model retrieval.
  - `ccar-f-utk-0332`: Repaired and verified. Specify host loading and session reuse of the current server catalog, without claiming resources are inherently free of tool calls.
  - `ccar-f-utk-0336`: Repaired and verified. Require prevention of the invalid directory scan and acknowledge that post-execution output replacement can protect model context.
  - `ccar-f-utk-0344`: Repaired and verified. Remove invented prior temperature experiments and describe the category-specific correction supported by the scenario.
  - `ccar-f-utk-0358`: Repaired and verified. The partial migration keeps later invoices synchronous; reject it because no 2 PM submission has a 24-hour buffer before 5 PM.
  - `ccar-f-utk-0335`: Excluded as `needs-fix`. Host resource inclusion and prompt injection can both avoid repeated metadata retrieval; resource exposure alone provides no retrieval guarantee.
  - `ccar-f-utk-0084`: Excluded as `needs-fix`. Excluded because the question copies or closely paraphrases an official guide sample; explanation edits cannot resolve its source provenance.
  - `ccar-f-utk-0114`: Excluded as `needs-fix`. Excluded because the question copies or closely paraphrases an official guide sample; explanation edits cannot resolve its source provenance.
  - `ccar-f-utk-0120`: Excluded as `needs-fix`. Excluded because the question copies or closely paraphrases an official guide sample; explanation edits cannot resolve its source provenance.
  - `ccar-f-utk-0126`: Excluded as `needs-fix`. Excluded because the question copies or closely paraphrases an official guide sample; explanation edits cannot resolve its source provenance.
  - `ccar-f-utk-0142`: Excluded as `needs-fix`. Excluded because the question copies or closely paraphrases an official guide sample; explanation edits cannot resolve its source provenance.
  - `ccar-f-utk-0160`: Excluded as `needs-fix`. Excluded because the question copies or closely paraphrases an official guide sample; explanation edits cannot resolve its source provenance.
  - `ccar-f-utk-0224`: Excluded as `needs-fix`. Excluded because the question copies or closely paraphrases an official guide sample; explanation edits cannot resolve its source provenance.
  - `ccar-f-utk-0326`: Excluded as `needs-fix`. Excluded because the question copies or closely paraphrases an official guide sample; explanation edits cannot resolve its source provenance.


## avi: avidevelops/claude-architect-exam-prep

- Repository: https://github.com/avidevelops/claude-architect-exam-prep
- Commit: `94e7d6a201c21a72270af611b8b2a6184605eb56` (2026-06-19)
- Licence: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Copyright (c) 2026 avidevelops. See [`licenses/avi-LICENSE`](licenses/avi-LICENSE).
- Attribution: "Source: avidevelops, https://github.com/avidevelops/claude-architect-exam-prep, CC BY 4.0", with changes as listed below.
- What we took: the questions in `README.md` (Q1–Q33): stem, options, correct answer, "Why this is correct", "Why the others are weaker", "Real-World Note" and "Exam Takeaway". The README has no domain tags, so domain ids come from `contrib/expanded-counter-explanations.json`, a CC BY 4.0 enrichment by MSApps Mobile × OpsAgents in the same repo. We overrode two of those domains (Q19 → D2, Q24 → D1); `review.notes` gives the reason for each.
- What we wrote: 32 questions. We skipped Q29 because it has no answer options.
- Changes made (indicated as CC BY requires):
  - We reformatted everything into JSON.
  - We split "Why the others are weaker" into a rationale for each option.
  - We joined "Why this is correct", "Real-World Note" and "Exam Takeaway" into one explanation, with **Real-World Note:** and **Exam Takeaway:** as labels.
  - We removed the emoji from the section labels.
  - Any Korean translation added later goes in a `ko` field and counts as a further change.
  - The initial import left question wording unchanged; subsequent repairs are listed below.
  - Q3 was marked `needs-fix` at import because the README and contrib JSON disagreed. The timing criterion was repaired on 2026-12-06 as recorded below.
- Later edits (2026-12-05 and 2026-12-06): 32 questions had their English explanation or an existing option rationale edited, 24 questions got official documentation links (`refs`), and 1 is marked `needs-fix` (this count includes the ones marked at import, described above). The exact wording of every English change is recorded per question under the key `avi:<original id>` in `app/scripts/import-ccar-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). The 2026-12-05 pass left stems, options and keys unchanged; the 2026-12-06 repairs are listed below. All original keyed option ids are retained.
- Job B repairs and exclusions (2026-12-06):
  - `ccar-f-avi-0003`: Repaired and verified. Replace unsupported cost-efficiency ranking with the longest submission interval allowed by the stated 30-hour timing model.


## ham: hamzafarooq/claude-certified-architect

- Repository: https://github.com/hamzafarooq/claude-certified-architect
- Commit: `75473f1fea1e4def232ab8e4011710e275a35900` (2026-09-10)
- Licence: MIT. Copyright (c) 2025 Hamza Farooq. See [`licenses/ham-LICENSE`](licenses/ham-LICENSE).
- What we took: the questions in `practice-exam.html` (55 items, with their domain sections) and `quick-quiz.html` (10 items). We read them as data and did not execute the pages. `quick-quiz.html` has no domains, so we assigned a domain and task to each of its items and recorded that in `review.notes`.
- What we excluded: 25 items that copy or closely paraphrase the sample questions in Anthropic's official exam guide. The guide's text belongs to Anthropic and is not covered by this repository's MIT licence.
  - 8 of these items are marked "★ exact sample question" in the source.
  - The other 17 match the stems in the repo's `cheat-sheet/sample-questions.md` ("Official sample questions") at a token similarity of 0.4 or higher.
  - We did not import `sample-questions.md` itself.
- What we wrote: 39 questions. We dropped 1 more as a duplicate of another item in the repo.
- Changes made: we reformatted the questions into JSON. We converted the inline HTML to the Markdown subset used across the bank (`<code>` → backticks, `<strong>` → `**`) and decoded HTML entities. The wording is unchanged except for the fact-check edits listed below. We marked 3 quick-quiz items `needs-fix` because their answer keys look wrong; `review.notes` explains each one.
  - Fact-check edits (2026-12-02):
    - `ccar-f-ham-0055`: the keyed option and the explanation configured a skill with `fork_session`, which is an Agent SDK session option. Skills isolate with `context: fork` in their frontmatter (https://code.claude.com/docs/en/skills#run-skills-in-a-subagent), so we reworded option B and the explanation to use it. The key is unchanged.
    - `ccar-f-ham-0056`: the explanation gave the import syntax as `@import path/to/file.md`; it is `@path/to/file.md` (https://code.claude.com/docs/en/memory#import-additional-files). Also corrected the claim that imports load only when relevant: imported files load with the importing CLAUDE.md and do not reduce context cost.
    - `ccar-f-ham-0005`: added the same Agent / `allowedTools` sentence as utk-0028. The key is unchanged.
    - `ccar-f-ham-0026`: the explanation said "high-confidence" instructions do not change what is flagged; it now says a recent model may report less (precision up, recall down) and that criteria still decide what to report. The key is unchanged.
- Later edits (2026-12-05 and 2026-12-06): 39 questions got English option rationales the source did not have, 26 questions had their English explanation or an existing option rationale edited, 38 questions got official documentation links (`refs`), and 6 are marked `needs-fix` (this count includes the ones marked at import, described above). The exact wording of every English change is recorded per question under the key `ham:<original id>` in `app/scripts/import-ccar-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). The 2026-12-05 pass left stems, options and keys unchanged; the 2026-12-06 repairs are listed below. All original keyed option ids are retained.
- Job B repairs and exclusions (2026-12-06):
  - `ccar-f-ham-0030`: Repaired and verified. Make schema enforcement explicit and describe fabrication as a risk rather than an inevitable outcome.
  - `ccar-f-ham-0053`: Repaired and verified. Use stop_reason, including non-final stop handling, rather than treating all text-only responses as final.
  - `ccar-f-ham-0057`: Repaired and verified. Store shared MCP definitions in .mcp.json and use environment expansion rather than a settings file.
  - `ccar-f-ham-0042`: Repaired and verified. Require current-session compaction with explicit focus instructions, preserving the valid fresh-session alternative for other scenarios.
  - `ccar-f-ham-0045`: Repaired and verified. A saved compaction summary survives resume; scope the question to fresh sessions and preserve findings in a reusable file.
  - `ccar-f-ham-0039`: Excluded as `needs-fix`. Application-layer normalization explicitly repairs the date format, and post-processing also remains defensible; the model-retry answer is not unique.
  - `ccar-f-ham-0009`: Excluded as `needs-fix`. Excluded because the question copies or closely paraphrases an official guide sample; explanation edits cannot resolve its source provenance.
  - `ccar-f-ham-0019`: Excluded as `needs-fix`. Excluded because the question copies or closely paraphrases an official guide sample; explanation edits cannot resolve its source provenance.
  - `ccar-f-ham-0031`: Excluded as `needs-fix`. Excluded because the question copies or closely paraphrases an official guide sample; explanation edits cannot resolve its source provenance.


## aid: AidenHiew/ccar-f-claude-architect-mock-exams

- Repository: https://github.com/AidenHiew/ccar-f-claude-architect-mock-exams
- Commit: `6b1b03c63cda489eb7d8d882a0a67c34e33b6dad` (2026-11-16)
- Licence: MIT. Copyright (c) 2026 the CCA-exam-prep authors. See [`licenses/aid-LICENSE`](licenses/aid-LICENSE).
- What we took: all 19 papers. We read every file as data and executed none of them.
  - 16 built papers come from the builder's source data, `tutor/build/data/*.js`: stem, options, answer, task statement (`ts`), scenario (`s`), `why`, and the per-distractor `wrong[].text`.
  - 3 early quizzes come from `tutor/mock-exam.html`, `tutor/d3-exam-quiz-2026-10-16.html` and `tutor/d4-exam-quiz-2026-10-13.html`.
  - We did not take each paper's scenario intro text (`META.blocks[].intro`), the trap labels, or the `cite` fields.
- What we wrote: 551 questions out of 625 parsed. The repo says many papers reuse earlier questions with a different company or tool name, and we dropped 74 of these as near-duplicates. For each duplicate we kept the copy with the richer explanation.
- Changes made: we reformatted the questions into JSON. In the early quizzes we split the combined feedback into an explanation and a rationale for each option, and dropped the trap labels and citation spans. We converted inline HTML to Markdown and decoded HTML entities. The wording is unchanged, except for these fact-check edits (2026-12-02):
  - `ccar-f-aid-0508`: the source's rationales for options C and D were attached to the wrong letters; we swapped them back.
  - `ccar-f-aid-0354`: option B said to use `context: fork` when a subagent needs the whole history; a `context: fork` skill does not receive the conversation, so it now says to fork the conversation (https://code.claude.com/docs/en/skills#run-skills-in-a-subagent). The key is unchanged.
  - `ccar-f-aid-0361`: the explanation now lists every model on which forced `tool_choice` returns 400 (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools#forcing-tool-use).
  - `ccar-f-aid-0362`: the explanation's list of fields with `${VAR}` expansion now includes `command` (https://code.claude.com/docs/en/mcp).
  - `ccar-f-aid-0375`: the explanation said plan mode sends every file-edit and shell-write tool to approval regardless of allow rules; only file edits do, so it now says that (https://code.claude.com/docs/en/agent-sdk/permissions).
  - `ccar-f-aid-0106` and `ccar-f-aid-0370`: the explanations said Claude Code does not read AGENTS.md; it reads it by default only when there is no CLAUDE.md on the path (https://code.claude.com/docs/en/memory.md). The keys are unchanged.
  - `ccar-f-aid-0369`: the explanation now says imports organise a file but do not reduce its context cost. The key is unchanged.
  - `ccar-f-aid-0076`: added that the current docs describe `argument-hint` as an autocomplete hint, and corrected the rationale that said `allowed-tools` restricts tools (it pre-approves them). The key is unchanged (it follows the exam guide).
  - `ccar-f-aid-0220` and `ccar-f-aid-0469`: added the same Agent / `allowedTools` sentence as utk-0028. The keys are unchanged.
  - `ccar-f-aid-0355`: the explanation said PostToolUse can only inject context; it can also replace the output Claude sees (https://code.claude.com/docs/en/agent-sdk/hooks.md). The key is unchanged.
  - `ccar-f-aid-0378`: added that `--bare` also skips CLAUDE.md and auto memory (https://code.claude.com/docs/en/headless.md). The key is unchanged.
  - `ccar-f-aid-0390`: option B and the explanation said batch results stay downloadable for 29 days after the batch ends; it is 29 days after the batch is created (https://platform.claude.com/docs/en/build-with-claude/batch-processing). The key is unchanged.
- Later edits (2026-12-05 and 2026-12-06): 15 questions got English option rationales the source did not have, 187 questions had their English explanation or an existing option rationale edited, 542 questions got official documentation links (`refs`), and 1 is marked `needs-fix` (this count includes the ones marked at import, described above). The exact wording of every English change is recorded per question under the key `aid:<original id>` in `app/scripts/import-ccar-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). The 2026-12-05 pass left stems, options and keys unchanged; the 2026-12-06 repairs are listed below. All original keyed option ids are retained.
- Job B repairs and exclusions (2026-12-06):
  - `ccar-f-aid-0133`: Repaired and verified. Use the documented skill tool-removal field instead of treating pre-approval as a restriction.
  - `ccar-f-aid-0318`: Repaired and verified. Tool removal needs disallowed-tools, and an autocomplete hint does not enforce a required version argument.
  - `ccar-f-aid-0364`: Repaired and verified. Prefer focused Edit changes without rewriting unrelated content, while retaining Read and Write for complete rewrites.
  - `ccar-f-aid-0426`: Repaired and verified. Remove Bash from this skill while explicitly preserving tool access in other sessions.
  - `ccar-f-aid-0045`: Repaired and verified. At the stated reviewer rate, 600 documents need three additional reviewers, not two.
  - `ccar-f-aid-0046`: Repaired and verified. Raising a confidence threshold sends more documents to review; lowering it does the opposite.
  - `ccar-f-aid-0370`: Repaired and verified. Qualify default AGENTS.md loading and preserve one shared source without renaming it or changing other tools.


## Original questions

`questions.own.json` holds questions written for this app, not taken from any repository above. They cover task statements where the imported questions are thin. They are written from the official documentation and the exam guide's task statements, are not real exam content, and do not copy or closely paraphrase the guide's sample questions or any question above. Each one carries its Korean text in the file, and its `refs` name the documentation pages it rests on.

- Source name: `claude-hagwon`, https://github.com/imsungbin/claude-hagwon
- Licence: MIT, the licence of this repository ([`LICENSE`](../../../../LICENSE) at the repository root). `source.license` is `"original"` and `source.author` is `claude-hagwon contributors`.
- Ids: `ccar-f-own-NNNN`. Add or update them with `node app/scripts/add-own-questions.ts --exam ccar-f --dir <folder>` (see `app/README.md`); the file is never rewritten by an importer or by `merge-translations.ts`.

## How duplicates were found

Two questions count as duplicates if any of the following holds. Similarity is token Jaccard, computed after lower-casing, removing punctuation and removing stop words.

- The stems are identical after normalising.
- Stem similarity is 0.75 or higher.
- Stem similarity is 0.6 or higher and option similarity is 0.5 or higher.
- Stem similarity is 0.4 or higher and the explanations are near-identical (0.95 or higher).
- Stem similarity is 0.5 or higher, and both options and explanation are at 0.75 or higher.

The question we kept lists the ids it absorbed in `review.notes` ("duplicates dropped: …"). We found no duplicates across different sources.
