# CCAO-F question bank: sources and licences

Every question in `questions.<slug>.json` comes from one of the openly licensed community repositories below, except the original questions described under "Original questions". Each question's `source` field records the repository, a permalink to the file at the commit we imported, the licence, the copyright holder exactly as the LICENSE file gives it, and the question's id in the source. The full licence text of each repository is in [`licenses/`](licenses/).

None of these repositories is affiliated with Anthropic, and neither is this app. Each repository says its questions are original practice material, not real exam content. We excluded every item that copies or closely paraphrases a sample question from Anthropic's official exam guide (v1.0 of 2026-07 or the guide that applies from 2026-12-07); see [Official sample questions](#official-sample-questions).

Imported 2026-12-02 with `app/scripts/import-ccao-f/` (`fetch.ts` downloads the pinned files, `main.ts` builds the bank, `data/review.json` holds the importer's per-item review). Validate with `node app/scripts/validate-content.ts`.

On 2026-12-06, Job D aligned 32 glossary-term occurrences across 32 Korean stem and option fields in 16 questions, including the first-use Korean glosses for AI Fluency terms and the singular product names. Adjacent Korean particles were adjusted where the canonical term required them. Imported-question changes are recorded in the translation overlays; the original-question change uses `add-own-questions.ts`. English text, answer keys, explanations, option rationales, task mappings and review statuses were unchanged.

## Blueprint, domains and tasks

The bank targets the CCAO-F exam guide that applies from **2026-12-07**: six domains (D1–D6) and 21 named skills. The official guide does not number the skills. The task ids `1.1`–`6.3` in `taskId` follow the guide's order and are ours, not Anthropic's. The list is in [`i18n/glossary.md`](i18n/glossary.md#과제-task-비공식-번호).

- **12/7 sources** (preporato, mkhalid1, JordiiSM) tag the 12/7 domains, and we kept those tags. They do not give tasks, so the importer assigned a `taskId` to each item.
- **v1.0 sources** (chitboon, raybeecham, foundersbr, Amey-Thakur, evggzzz) tag the older seven-domain blueprint. The importer assigned each item a provisional 12/7 `domainId` and `taskId` from its content, starting from a v1.0 → 12/7 domain correspondence we drew from the two official exam guides. v1.0 D7 (Troubleshooting and Optimization) has no 12/7 domain. Its items went to 1.3, 5.4, 4.3 or 3.2 (or another task) by what the item is about. Each item's `review.notes` starts with the source's own tag and our mapping, for example "v1.0 domain: D7 Troubleshooting and Optimization [source tag: v1.0 d7]; mapped to D5 task 5.4 Configuration Lifecycle and Degradation (…)".
- Reviewers can correct a mapping in a translation overlay with `domainId` / `taskId` (see `app/scripts/i18n/overlay.ts`).

## Review status

The per-source counts below are as imported. After import, every eligible item went through a Korean translation and fact-check pass (2026-12-02, overlays in `i18n/ko/chunk-1…6.json`, merged with `node app/scripts/merge-translations.ts --exam ccao-f`). Each keyed answer was checked against current Anthropic sources: the Claude Help Center, the Claude docs, the AI Fluency course material and the 12/7 exam guide. Result: **510 `verified`, 20 `needs-fix`**. Items marked `needs-fix` are excluded from exams until fixed. `review.notes` gives the reason: "importer review: …" for the import pass, "ko-review: …" for the fact-check pass.

The fact-check pass marked three more items `needs-fix`:

- ame practice #33: the key says Project knowledge never updates itself. Google Docs added from Drive do stay in sync (https://support.claude.com/en/articles/10166901), so as written the item teaches the wrong lesson.
- chi sequencing #18: the distractor that grants access before documenting is about as defensible as the key.
- pre practice #13: the explanation calls Sonnet "the everyday default". Current Anthropic guidance makes Opus 5.5 the default model on paid plans. The 12/7 guide also tests model tiers and effort, not model names.

Fact-check edits made during that pass (recorded in `app/scripts/import-ccao-f/data/review.json`; keys unchanged):

- chi mock-exam-60 #15: removed "Sections 1 and 3 of the guide both state that Associates escalate these". That is v1.0 guide wording; the 12/7 guide has no such sentence.
- chi mock-exam-60 #31: removed the italic note arguing the item belongs under D2. That was v1.0 D3 wording; 12/7 task 3.1 names code-executed analysis.
- fou ao6-11: the stem said "Claude-generated images and text". Claude does not generate photos or illustrations (https://support.claude.com/en/articles/9002504), so it now says "text and charts".
- evg Question 6: dropped the "(>20k token)" figure from the stem. The 12/7 guide does not test recall of published figures.
- evg Question 9: "Artifacts display content but don't compute" overstated the limitation, because artifacts can draw charts with code. We reworded it and now cite the Help Center article on file creation (https://support.claude.com/en/articles/12111783) instead of the API tool doc.

Accuracy edits made later (2026-12-05, also in `data/review.json`, applied by the importer; keys unchanged). Items edited in this way are counted per source below, and the exact edit of each is in `data/review.json`. The earliest of these edits are listed here:

- chi sequencing #4: removed "the documented troubleshooting order", for which we found no documentation; the explanation now calls it the order that fits the failure.
- ray practice-exam-03 #32: removed the claim that Sonnet is a defensible tier for Research; Research runs on Claude Opus 5.5 whichever model the chat uses (https://support.claude.com/en/articles/11088861-use-research-on-claude).
- fou ao7-08: added that models where thinking is always on have no thinking toggle and a lower effort level is the control (https://support.claude.com/en/articles/8664678).
- fou ao5-04: added that the account-wide setting is called Instructions, and that the old Use style menu is deprecated in the AI Fluency course (https://academy.claude.com/courses/claude-101/introduction-to-projects).

The import pass gave these reasons for `needs-fix`:

- **Out of scope for the 12/7 guide.** The guide says items "do not require recall of published figures such as pricing, context-window sizes, or rate limits". It also no longer names models in its tasks and targets business users rather than developers. Items whose answer turns on such recall, on model or version trivia, or on API and developer internals are marked `needs-fix`.
- **A broken or contradictory key**, or an explanation that contradicts the keyed option.

## Edits after import

On 2026-12-05 we made further changes across the bank, in addition to the edits listed above and under each source. We rewrote the Korean explanation and option rationales of every eligible question. We added English option rationales where the source had none, edited some English explanations and existing option rationales so that they match current Claude documentation, added official documentation links (`refs`), and marked more questions `needs-fix`. No stem, option text or answer key was changed in this pass; the few earlier changes to those are listed above and under each source. Every English change to a source's text is kept per question in `app/scripts/import-ccao-f/data/review.json` (the fields `rationales`, `edits`, `explanation`, `optionRationales` and `refs`, under the key `<source>:<original id>`), so a reader can see the exact edit, and the importer re-applies it. The English edits are changes to the sources' text for the purposes of their licences; each source's section below gives its counts.

On 2026-12-06, Job B repaired wording and both-language explanations and option rationales through the importer edit records and Korean overlays. The source sections list every repair and newly excluded item. Original keyed option ids were retained; excluded questions remain stored with `needs-fix` and do not enter the pool.

Current imported-question totals from `review.json` and the bank (2026-12-06): 438 questions with added English option rationales, 200 with edited English explanations or existing option rationales, 435 with official documentation links (`refs`), and 12 marked `needs-fix`. Each category counts a question once; categories can overlap.

## pre: preporato/claude-certification-guide

- Repository: https://github.com/preporato/claude-certification-guide
- Commit: `eab02948a33b5d15408486716f25d7d88d38d3cd` (2026-11-26)
- Licence: MIT. Copyright (c) 2026 preporato.com. See [`licenses/pre-LICENSE`](licenses/pre-LICENSE). It adds a notice that the repository is not affiliated with Anthropic and that exam names and blueprints belong to their owners. This is why GitHub shows the licence as `NOASSERTION`, but the grant is the MIT licence.
- What we took:
  - the 30 practice items in `practice/ccao-f.json`, tagged d1–d6 on the 12/7 blueprint;
  - the 12 "Worked questions" in `ccao-f/guide.md`, which have no domain tag.
- What we excluded: practice #24. It closely paraphrases 12/7 official sample 2: a Project whose instructions are unchanged starts leaking another client's details, and the fix is to delete the cross-client memories. Its explanation also restates the official rationale ("the signature of memory accumulated across" work streams).
- What we wrote: **41** questions, all `imported`.
- Changes made:
  - We reformatted the items into JSON.
  - In `ccao-f.json` the author lists the correct option(s) first and shuffles them at build time. We shuffle each item's options once at import, deterministically (seeded by the item), so the key is not always A.
  - The explanations name options with `{a}`…`{e}` placeholders. We replaced each placeholder with the option's own text in “curly quotes”, never with a letter.
  - We removed "(Select TWO)" from stems; `type` and `selectCount` carry it.
  - In the 12 worked questions, the explanations' letter references ("Option B assumes…, C invents…") were reworded to name the option's content. Nothing else changed.
- Later edits (2026-12-05 and 2026-12-06): 41 questions got English option rationales the source did not have, 15 questions had their English explanation or an existing option rationale edited, 39 questions got official documentation links (`refs`), and none is marked `needs-fix` (this count includes the ones marked at import, described above). The exact wording of every English change is recorded per question under the key `pre:<original id>` in `app/scripts/import-ccao-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). The 2026-12-05 pass left stems, options and keys unchanged; the 2026-12-06 repairs are listed below. All original keyed option ids are retained.
- Job B repairs and exclusions (2026-12-06):
  - `ccao-f-pre-0013`: Repaired and verified. Ask about model tiers and task stakes without relying on named models or an obsolete default-model claim.


## mkh: mkhalid1/claude-certification-study-notes

- Repository: https://github.com/mkhalid1/claude-certification-study-notes
- Commit: `3315355a31d4828cada14a28390ba62b0ee4cac3` (2026-11-26)
- Licence: MIT. Copyright (c) 2026 Claude Certification Study Notes contributors. See [`licenses/mkh-LICENSE`](licenses/mkh-LICENSE).
- What we took: the "Practice items" on the six domain pages, `docs/associate/01-…06-*.md` (4 + 5 + 4 + 4 + 4 + 4 = 25). The page sets the 12/7 domain. The author states the items are original and are not taken from Anthropic's exam or exam guide.
- What we wrote: **25** questions, all `imported`.
- Changes made:
  - We reformatted the items into JSON.
  - Each "**A** is wrong because …" line became that option's rationale, written as "Wrong because …".
  - We removed "(Choose two.)" from stems.
- Later edits (2026-12-05): 1 question had its English explanation or an existing option rationale edited, 22 questions got official documentation links (`refs`), and none is marked `needs-fix`. The exact wording of every English change is recorded per question under the key `mkh:<original id>` in `app/scripts/import-ccao-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). No stem, option text or answer key was changed in this pass.

## jor: JordiiSM/claude-certified-associate-practice-questions

- Repository: https://github.com/JordiiSM/claude-certified-associate-practice-questions
- Commit: `f42d441e5974a5d8860effdcff604984f9e5cb5e` (2026-11-30)
- Licence: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/legalcode. Copyright (c) 2026 CertifyDeck. See [`licenses/jor-LICENSE`](licenses/jor-LICENSE).
- Attribution: "Source: CertifyDeck, JordiiSM/claude-certified-associate-practice-questions, https://github.com/JordiiSM/claude-certified-associate-practice-questions, CC BY 4.0", with changes as listed below.
- What we took: the 10 questions in `README.md` with their domain tags (12/7 domain names), answers, explanations and reference links.
- What we wrote: **10** questions, all `imported`. Three carry review notes:
  - Question 1 and Question 2 rest on product-behaviour claims to verify in the fact-check pass: try a higher effort before a larger model, and Drive-synced Google Docs in a private Project.
  - Question 6 ("Use account memory" on the Project page) was checked against the Claude Help Center on 2026-12-02.
- Changes made (indicated as CC BY requires):
  - We reformatted the questions into JSON.
  - Each explanation keeps its "References:" list as Markdown links.
  - The question wording is unchanged.
  - Any Korean translation added later goes in a `ko` field and counts as a further change.
- Later edits (2026-12-05): 10 questions got English option rationales the source did not have, 2 questions had their English explanation or an existing option rationale edited, 9 questions got official documentation links (`refs`), and none is marked `needs-fix`. The exact wording of every English change is recorded per question under the key `jor:<original id>` in `app/scripts/import-ccao-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). No stem, option text or answer key was changed in this pass.

## chi: chitboon/ccao-f-field-guide

- Repository: https://github.com/chitboon/ccao-f-field-guide
- Commit: `6cd7f3dd48570a5d6d435dd3b8eb6b520ef6618d` (2026-08-30)
- Licence: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Copyright (c) 2026 Chit Boon Lee. See [`licenses/chi-LICENSE`](licenses/chi-LICENSE). The LICENSE says the original writing and practice items are CC BY 4.0. Anthropic's course content and the official guide's domain names and weights are not covered. We took only the practice items and their explanations.
- Attribution: "Source: Chit Boon Lee, chitboon/ccao-f-field-guide, https://github.com/chitboon/ccao-f-field-guide, CC BY 4.0", with changes as listed below.
- What we took:
  - `practice/mock-exam-60.md` with the answers, v1.0 domain and task wording, and rationales from `practice/mock-exam-60-key.md` (60);
  - `practice/frameworks.md`, the AI Fluency framework items (28; the file header says 22);
  - `practice/sequencing.md`, five-step ordering items with five candidate orders (18).
- What we wrote: **106** questions, 101 `imported` and 5 `needs-fix`:
  - frameworks #14 is pure recall of a four-step "Describe → Discern → Refine → Integrate" loop. The source itself says most accounts omit its fourth step, and it is not confirmed as Anthropic terminology.
  - frameworks #19 rests on the source's own claim that working memory fails at an edge with silent truncation.
  - frameworks #20 recalls a source-specific mapping from model properties to competencies, and its key is arguable.
  - sequencing #2 has a middle order the source calls convention to memorise, and the alternative order is as defensible.
  - sequencing #3 has a distractor order that is at least as defensible as the key.
- Changes made (indicated as CC BY requires):
  - We reformatted everything into JSON.
  - We removed "(Select TWO/THREE)" from stems, and the `[tag]` labels from framework and sequencing stems. We recorded the labels in `review.notes`.
  - We dropped the "> *Multi-response discipline:* …" study tips that follow some key entries.
  - The rationales cite options by letter ("A and D ask for research but…", "B is the trap"). We reworded each letter reference to name the option's content, and moved sentences about a single distractor into that option's rationale.
  - We removed references to other items of the source paper ("contrast item 43", "see also items 39 and 31"). We also removed remarks addressed to the author's own study plan ("this is your historical miss pattern's territory").
  - Otherwise the wording is unchanged, except for these edits. Each one is recorded in the item's `review.notes`:
    - mock-exam-60 #7 (fact-check edit): the freeze option's rationale said "no such edit-lock exists in the product — so it fails twice over". Shared Projects do have view-only and can-edit permissions, so we removed that clause. The key is unchanged.
    - mock-exam-60 #43: one distractor's rationale gave a figure ("works for 85% of cases") from a different item. It now says "works for the simple cases".
    - mock-exam-60 #44: the source said two options "offer anonymisation as the fix", but only one does. The rationale is now attached to that option only.
    - sequencing #4: see "Accuracy edits made later" above: one explanation phrase removed as unsupported.
    - frameworks #1 and #27: in the source, a letter-relabelling slip turned "one of the 4Ds" into "a *different* B" and "A statement" into "B statement". We restored the intended words.
  - Any Korean translation added later goes in a `ko` field and counts as a further change.
- Later edits (2026-12-05 and 2026-12-06): 46 questions got English option rationales the source did not have, 100 questions had their English explanation or an existing option rationale edited, 86 questions got official documentation links (`refs`), and 5 are marked `needs-fix` (this count includes the ones marked at import, described above). The exact wording of every English change is recorded per question under the key `chi:<original id>` in `app/scripts/import-ccao-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). The 2026-12-05 pass left stems, options and keys unchanged; the 2026-12-06 repairs are listed below. All original keyed option ids are retained.
- Job B repairs and exclusions (2026-12-06):
  - `ccao-f-chi-0106`: Repaired and verified. State the handover prerequisites: documentation and access before a test, then a successful test before ownership transfer.


## ray: raybeecham/claude-certified-associate-foundations

- Repository: https://github.com/raybeecham/claude-certified-associate-foundations
- Commit: `fc48da4be28f3c985fdbf717c9cd3c1cfd854a94` (2026-08-03)
- Licence: MIT. Copyright (c) 2026 Ray Beecham. See [`licenses/ray-LICENSE`](licenses/ray-LICENSE).
- What we took: the 60 items of `practice-exams/practice-exam-03-blueprint-weighted.md`, with answers, v1.0 domains and rationales from `…-answers.md`.
- What we did not take:
  - `data/questions.json` (56 module-quiz items). Practice exams 01 and 02 are the same 56 items.
  - Those items are module-numbered rather than domain-tagged and lean on API and engineering topics (Messages API, prompt caching, latency budgets). They fit the developer exams, not the Associate audience.
- What we wrote: **60** questions, all `imported`.
- Changes made:
  - We reformatted the items into JSON.
  - We removed the "**Select two.**" / "**Select three.**" markers from stems.
  - The wording is otherwise unchanged; the rationales name no option letters.
- Later edits (2026-12-05): 60 questions got English option rationales the source did not have, 3 questions had their English explanation or an existing option rationale edited, 52 questions got official documentation links (`refs`), and none is marked `needs-fix`. The exact wording of every English change is recorded per question under the key `ray:<original id>` in `app/scripts/import-ccao-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). No stem, option text or answer key was changed in this pass.

## fou: foundersbr/anthropic-simulate-exame

- Repository: https://github.com/foundersbr/anthropic-simulate-exame
- Commit: `91b8369ccc242674ced4184065b48834dd0b7f6d` (2026-11-29)
- Licence: MIT. Copyright (c) 2026 keltec-max. See [`licenses/fou-LICENSE`](licenses/fou-LICENSE). keltec-max is the author of the commits in this organisation repository, which is not a fork.
- What we took: the 202 English items in `assets/js/bank/ccao-f.js`.
  - We read the file as a JavaScript literal and did not execute it.
  - The file header says the items are "original questions written for this simulator against the public exam guide … (exam guide v1.0)".
  - We did not take the Portuguese translations, or the `community.js` bank, which holds another repository's CCAR-F items.
- What we wrote: **202** questions, 198 `imported` and 4 `needs-fix`, all out of scope for 12/7:
  - `ao3-02` (Claude Code);
  - `ao3-03` (Claude API / Console for a custom product);
  - `ao3-12` (API batch integration);
  - `ao7-14` (plan usage limits).
- Changes made:
  - We reformatted the items into JSON.
  - The author writes the correct option first and lets the simulator shuffle. When an item has no `ans`, the key defaults to the first option. We shuffled each item's options once at import, deterministically.
  - The importer's review read every key against its stem and explanation, and found no wrong key.
  - We removed "(Select 2.)" from stems, together with a stray ")" that the source's marker left at the end of some stems.
- Later edits (2026-12-05 and 2026-12-06): 199 questions got English option rationales the source did not have, 4 questions had their English explanation or an existing option rationale edited, 159 questions got official documentation links (`refs`), and 3 are marked `needs-fix` (this count includes the ones marked at import, described above). The exact wording of every English change is recorded per question under the key `fou:<original id>` in `app/scripts/import-ccao-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). The 2026-12-05 pass left stems, options and keys unchanged; the 2026-12-06 repairs are listed below. All original keyed option ids are retained.
- Job B repairs and exclusions (2026-12-06):
  - `ccao-f-fou-0128`: Repaired and verified. Remove the deprecated Style choice and use the documented account-wide Instructions setting.
  - `ccao-f-fou-0194`: Repaired and verified. Replace plan-limit and upgrade policy recall with routine-task effort and request-efficiency choices.


## ame: Amey-Thakur/CLAUDE-CERTIFICATIONS

- Repository: https://github.com/Amey-Thakur/CLAUDE-CERTIFICATIONS
- Commit: `8abca40db185a5ff68bec219d3dae4f087cc4823` (2026-11-30)
- Licence: MIT. Copyright (c) 2026 Amey Thakur. See [`licenses/ame-LICENSE`](licenses/ame-LICENSE).
- What we took:
  - `associate-foundations/practice-questions.md` (35, with v1.0 domain labels and rationales);
  - `mock-exam-1…3.md` (15 each, keyed in each file's answer-key table).
  - We used the Markdown files, not the repo's `question-bank.json`, which mis-keys practice #5.
- What we excluded (6), all close paraphrases of the official v1.0 sample questions:
  - practice #1 (sample 1: a cited section in a summary; send / ask confidence / reword);
  - practice #5 (sample 2: high-volume routine replies → a faster, lower-cost model);
  - practice #9 (sample 3: remove personal identifiers before uploading);
  - mock-exam-1 #1, #3 and #5, which restate samples 1, 2 and 3 in order with the same option sets.
- What we wrote: **74** questions, 73 `imported` and 1 `needs-fix`. In practice #11 the explanation calls an "unmarked estimate" wrong while the key marks it as approximate.
- Changes made:
  - We reformatted the items into JSON.
  - The rationales cite options with parenthesised letters ("Self-checking (B) is not independent evidence"). We deleted these or reworded them to name the option's content.
  - The rest of the wording is unchanged.
- Later edits (2026-12-05 and 2026-12-06): 74 questions got English option rationales the source did not have, 64 questions had their English explanation or an existing option rationale edited, 61 questions got official documentation links (`refs`), and none is marked `needs-fix` (this count includes the ones marked at import, described above). The exact wording of every English change is recorded per question under the key `ame:<original id>` in `app/scripts/import-ccao-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). The 2026-12-05 pass left stems, options and keys unchanged; the 2026-12-06 repairs are listed below. All original keyed option ids are retained.
- Job B repairs and exclusions (2026-12-06):
  - `ccao-f-ame-0011`: Repaired and verified. Explain why an estimate labelled approximate still lacks evidence, rather than misdescribing it as unmarked.
  - `ccao-f-ame-0033`: Repaired and verified. Limit the maintenance claim to manually uploaded files and distinguish synced Google Docs.


## evg: evggzzz/ccao-f-guide

- Repository: https://github.com/evggzzz/ccao-f-guide
- Commit: `8f6641dd91a696e501ab4a77ec384f5a30587d70` (2026-07-13)
- Licence: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/legalcode.ja. The LICENSE is a Japanese declaration that names no holder and asks for credit to "this repository and its author". See [`licenses/evg-LICENSE`](licenses/evg-LICENSE).
- Attribution: "Source: evggzzz, https://github.com/evggzzz/ccao-f-guide, CC BY 4.0", with changes as listed below.
- What we took: Questions 4–15 of the "Sample Questions" in `guide.md`, with their domains from the section's "Domain coverage" line. Where an item has two domains ("Q6 (D2/D7)"), we used the first as the v1.0 domain and kept both in `review.notes`.
- What we excluded: Questions 1–3. The author says they are the official v1.0 exam-guide sample questions.
- What we wrote: **12** questions, 5 `imported` and 7 `needs-fix`. The 7 are API or trivia items out of scope for 12/7, and one has a doubtful key:
  - Q4: XML-tag prompt structure as an API technique;
  - Q5: few-shot `<example>` tags;
  - Q8: Structured Outputs / constrained decoding;
  - Q11: the cited source is managed-agent memory stores, not Projects;
  - Q12: "Project sync sources" are cited from a compliance API, and Gmail is a connector, not a sync source;
  - Q14: recall of the Constitution's priority ordering;
  - Q15: JSON retry mechanics.
- Changes made (indicated as CC BY requires):
  - We reformatted the questions into JSON.
  - We removed "(Select TWO)" from stems.
  - We reworded letter references in the explanations to name the option's content.
  - The "[Source: …]" citations are kept.
  - Any Korean translation added later goes in a `ko` field and counts as a further change.
- Later edits (2026-12-05 and 2026-12-06): 8 questions got English option rationales the source did not have, 11 questions had their English explanation or an existing option rationale edited, 7 questions got official documentation links (`refs`), and 4 are marked `needs-fix` (this count includes the ones marked at import, described above). The exact wording of every English change is recorded per question under the key `evg:<original id>` in `app/scripts/import-ccao-f/data/review.json` (`rationales` for added rationales, `edits` or `explanation` and `optionRationales` for edited text, `refs` for links). The 2026-12-05 pass left stems, options and keys unchanged; the 2026-12-06 repairs are listed below. All original keyed option ids are retained.
- Job B repairs and exclusions (2026-12-06):
  - `ccao-f-evg-0008`: Repaired and verified. Replace the unrelated managed-agent memory-store mechanism with Project upload curation.
  - `ccao-f-evg-0009`: Repaired and verified. Replace Gmail with the documented GitHub Project knowledge integration and distinguish refresh behavior.
  - `ccao-f-evg-0012`: Repaired and verified. Use code-executed recomputation for exact totals and remove developer-only output-limit framing.


## Original questions

`questions.own.json` holds questions written for this app, not taken from any repository above. They cover task statements where the imported questions are thin. They are written from the official documentation and the exam guide's task statements, are not real exam content, and do not copy or closely paraphrase the guide's sample questions or any question above. Each one carries its Korean text in the file, and its `refs` name the documentation pages it rests on.

- Source name: `claude-hagwon`, https://github.com/imsungbin/claude-hagwon
- Licence: MIT, the licence of this repository ([`LICENSE`](../../../../LICENSE) at the repository root). `source.license` is `"original"` and `source.author` is `claude-hagwon contributors`.
- Ids: `ccao-f-own-NNNN`. Add or update them with `node app/scripts/add-own-questions.ts --exam ccao-f --dir <folder>` (see `app/README.md`); the file is never rewritten by an importer or by `merge-translations.ts`.

## Not imported

- shourabhmodak (5 items) and rajeshyandrathi (9 items, written before the guide was published) are too small to be worth it.
- CorporateChittyChat is licensed CC BY-NC-SA 4.0, which is outside our MIT / CC BY 4.0 policy.
- Aayush1003 is an unattributed copy of the Amey-Thakur file.
- Jason-smithy is CCAR-F content under a CCAO-F name.
- Repositories without a licence were skipped.


## Official sample questions

The two official guides contain six sample questions: three in v1.0 (2026-07) and three in the 12/7 guide. We compared every parsed item with all six. The comparison used token Jaccard similarity of stems and of options, and we also read the closest items by theme for each sample. Excluded:

- evggzzz Q1–Q3 (verbatim copies).
- Amey-Thakur practice #1, #5 and #9, and mock-exam-1 #1, #3 and #5 (close paraphrases of v1.0 samples 1–3).
- preporato practice #24 (close paraphrase of 12/7 sample 2).

Kept after reading. Each item shares a theme with a sample, but neither the scenario nor the option set follows it:

- preporato practice #23: two price sheets in Project knowledge.
- preporato practice #26: an incident report with customer names.
- preporato practice #6: a contract clause checked by asking for the quote.
- JordiiSM Question 2: a stale PDF copy of a Google Doc.
- Amey-Thakur practice #2: unsourced market-share figures.

## Duplicates

Two items count as duplicates if their stems are identical after normalising, or if their stem token Jaccard is 0.6 or higher. Similarity is computed after lower-casing, removing punctuation and removing stop words. Of two duplicates, we would keep the better-explained one. **No pair reached the threshold**, within a source or across sources. The closest pairs are the four AI Fluency definition items in chitboon `frameworks.md` ("Which best describes **Delegation** / **Description** / …", 0.5). They test different competencies and were kept.
