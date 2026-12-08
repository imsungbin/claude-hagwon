# Claude 학원 (app)

An unofficial, Korean-first study app for the Claude certification exams: timed mock exams, practice with instant feedback, and spaced review. It covers Claude Certified Architect – Foundations (CCAR-F) and Claude Certified Associate – Foundations (CCAO-F); people choose the exam they are preparing for with the exam switch on home, the exam and study pages, or in Settings (see "Exams" in [`docs/engine.md`](docs/engine.md)). It is a static single-page app with no backend and no accounts. All progress lives in the browser's `localStorage`. The app is not affiliated with Anthropic.

- Product and voice: [`../PRODUCT.md`](../PRODUCT.md). Visual system: [`../DESIGN.md`](../DESIGN.md).
- Engine, routes, hooks, storage and i18n: [`docs/engine.md`](docs/engine.md).

Stack: TanStack Start (SPA mode with prerendered pages), Vite, React 19, TypeScript, Paraglide i18n (`messages/{ko,en}.json`), Vitest, Playwright.

## Requirements

- Node `26.14.0` (from `../.nvmrc`; `engines` and `engineStrict` enforce it).
- pnpm `12.25.1` (from `packageManager`; run `corepack enable`, or install that version).

```sh
cd ..            # repo root
nvm use          # reads .nvmrc
cd app
pnpm install --frozen-lockfile
```

`pnpm-workspace.yaml` holds the supply-chain settings: new versions must be at least 24 hours old (`minimumReleaseAge`), trust evidence may not downgrade (`trustPolicy`), there are no git or tarball subdependencies, and no install scripts run (`strictDepBuilds`, empty `allowBuilds`). Pin exact versions when you add a dependency. Renovate (`../renovate.json`) proposes updates.

## Run

```sh
pnpm dev                 # dev server on http://localhost:3000 (also serves /dev/mascot)
pnpm build               # production build into dist/client (see "Build" below)
pnpm serve               # serve dist/client exactly like Cloudflare Pages (_redirects, _headers, 404.html) on :4173
```

`pnpm preview` (Vite's preview server) works too, but it ignores `_headers`, so it does not exercise the Content-Security-Policy. Use `pnpm serve` for that.

## Test

| Command | What it checks |
|---|---|
| `pnpm typecheck` | Compiles the i18n messages, then runs `tsc --noEmit` (app, unit tests, e2e) |
| `pnpm test` | Vitest unit tests (`src/**/*.test.ts`, Node environment) |
| `node app/scripts/validate-content.ts` (from the repo root) | Every question bank file against the content contract |
| `node app/scripts/notes/validate-notes.ts` (from the repo root) | Every concept note against the note format and its fact ledger (see `scripts/notes/README.md`) |
| `node app/scripts/notes/publish-ledger.ts --check` (from the repo root) | The committed ledgers and `tasks.json` carry no source quotes or exam-guide bullets; with the local `research/` folder present, also that they match it |
| `pnpm audit` | Known vulnerabilities in dependencies |
| `pnpm test:e2e` | Playwright smoke tests against the production build (run `pnpm build` first) |

E2E needs Chromium once: `pnpm exec playwright install chromium`. The suite starts its own `scripts/serve-dist.ts` on port 4319 (override with `E2E_PORT`), so it runs with the real `_redirects`, `_headers` and `404.html` and Pages' trailing-slash redirects. Every test fails on a console error, an uncaught error (including React hydration error #418), or a CSP violation; the only allowed console error is the browser's note about a page that is deliberately served with status 404. The suite covers the home page, a full mock exam (answer, flag, reload to resume, submit, result), keyboard practice, the language preset persisting, the 404 page, recovery from corrupt saved data, bank download failures and retry, and a direct-load sweep (`e2e/hydration.spec.ts`): every kind of URL, in Korean and English browsers, fresh and with saved progress, must hydrate without errors and mark the right nav item as current.

CI (`../.github/workflows/ci.yml`) runs all of the above on every push and pull request, in this order: frozen install, typecheck, unit tests, content validation, build, audit, then e2e on Chromium.

## Build

`pnpm build` runs `vite build`, then `node scripts/spa-fallback.ts` (the 404 fallback, see below), then `node scripts/csp.ts` and `node scripts/sitemap.ts`.

- Vite and TanStack Start write static files to `dist/client`. `/`, `/exam`, `/study`, `/settings`, `/sources` and the session pages are prerendered to `<path>/index.html` (the home page is `index.html`).
- The SPA shell, for URLs without a page of their own, is `_shell.html`. It is rendered for no particular URL, so its header has no current item and its `<main>` is empty; a page that boots from it renders the same neutral markup for its first (hydration) render, then mounts the route (`src/lib/shell.ts`). `scripts/spa-fallback.ts` copies it to `404.html` and fails the build if `index.html` is the shell.
- `scripts/csp.ts` hashes every inline `<script>` in the prerendered HTML and writes the hashes into the Content-Security-Policy in `dist/client/_headers`. Those scripts are the boot script that applies a saved theme and hides the default exam's content from someone who chose another exam until hydration (`BOOT_SCRIPT` in `src/settings/boot.ts`) and TanStack Start's hydration scripts, which embed hashed chunk names. Edit the policy in `public/_headers`: its `'inline-script-hashes'` placeholder is replaced at build time. The build fails if the placeholder is missing or a header line exceeds the 2,000-character limit on Pages. `src/settings/csp.test.ts` checks that the hash matches the boot script exactly as React renders it.
- Scripts never get `'unsafe-inline'`. Styles do, because the prerendered markup has React `style` attributes and React 19 hoists the mascot's `<style>`.

## Deploy (GitHub Pages)

The live site is https://imsungbin.github.io/claude-hagwon/. `.github/workflows/pages.yml` builds and deploys it on every push to `main`.

- The site is served under `/claude-hagwon/`. The workflow builds with `BASE_PATH` set to that path, so Vite prefixes every asset URL and TanStack Start sets the router's basepath to match. URLs written by hand (head links, plain `<a>` elements) go through `withBase()` in `src/lib/base.ts`. `manifest.webmanifest` uses URLs relative to itself.
- The workflow passes the full deployment URL from `configure-pages` as `SITE_URL` (for example, `https://imsungbin.github.io/claude-hagwon`, with or without a trailing slash). Vite embeds it for absolute sharing and canonical URLs. The last build step writes `dist/client/sitemap.xml` and adds its address to `dist/client/robots.txt`. Local and CI builds can omit `SITE_URL` to skip those outputs and absolute-URL tags.
- Without `BASE_PATH` the build targets a domain root, as below and in the e2e suite.
- GitHub Pages serves `404.html` (the shell copy) with status 404 for any path without a file, including mock exam results (`/exam/result/<id>`), and the app renders the right page from it. It reads neither `_headers` nor `_redirects`, so the workflow drops them; the site has no CSP or other security headers there.

## Deploy (Cloudflare Pages)

| Setting | Value |
|---|---|
| Root directory | `app` |
| Build command | `pnpm build` |
| Build output directory | `dist/client` |
| Environment variables | `NODE_VERSION=26.14.0` and `PNPM_VERSION=12.25.1` (Pages reads version files only from the root directory, and `.nvmrc` is one level up) |

- URLs without a prerendered page get the SPA shell. Unknown paths: Pages serves the top-level `404.html` (a copy of the shell) with status 404, and the app shows its 404 page. Mock exam results (`/exam/result/<id>`, stored only in the browser): `public/_redirects` rewrites them to `/_shell` with status 200. Pages applies `_redirects` before looking for files, so only prefixes that never have a prerendered page belong there; a catch-all `/* … 200` would hide every page and asset. The rewrite targets `/_shell`, not `/_shell.html`, because Pages redirects `.html` URLs to their extension-less form.
- Pages serves `exam/index.html` at `/exam/` and redirects `/exam` there (308); the router accepts both.
- Response headers come from the generated `dist/client/_headers`: the CSP, HSTS, `X-Frame-Options: DENY` with `frame-ancestors 'none'`, COOP, nosniff, Referrer-Policy and Permissions-Policy, plus long-lived caching for `/assets/*`.
- Keep Cloudflare features that inject scripts turned off for this site (Rocket Loader, email obfuscation, Web Analytics auto-injection, Zaraz). Their inline scripts are not in the CSP and would be blocked. If you add a custom domain, also add `<link rel="canonical">`, `og:url` and an absolute `og:image` (all left out while the domain is unknown).

## Content pipeline

The question bank is JSON under `src/content/<exam>/questions.*.json`. Its contract is `src/data/types.ts`. Exam definitions are in `src/data/exams/`. All commands run from the repo root.

1. **Import**: one importer per exam parses openly licensed community repos (as text, never executed) into `questions.<slug>.json`.
   - CCAR-F: `node app/scripts/import-ccar-f/main.ts --src <dir with cloned source repos>`. Hand edits to English text live in `scripts/import-ccar-f/data/review.json`. `--compare` writes nothing and lists every question whose English text, key or `refs` differ from the committed bank, so run it after refreshing a source.
   - CCAO-F: `node app/scripts/import-ccao-f/fetch.ts --dest <dir>` downloads the pinned source files, then `node app/scripts/import-ccao-f/main.ts --src <dir>` builds the bank. Per-item domain and task mapping, status and fact-check edits live in `scripts/import-ccao-f/data/review.json`. Re-importing drops the `ko` fields, so run the merge (step 3) again afterwards.
   - **Hand edits** (both exams): `data/review.json` is keyed `<slug>:<originalId>` and applied by `scripts/lib/review-patch.ts`. Fields: `edits` (`[{field, from, to}]`, exact text that must occur once in the source), `rationales` (`{optionId: text}`, only where the source has none), `refs` (up to 3 `{url, title}` official links), and whole-text `stem`, `options`, `explanation`, `optionRationales`, `correctOptionIds`. A patch that no longer applies, or names an item the import does not produce, fails the import and nothing is written. Never edit English text only in the bank files, and list each edited question in `SOURCES.md` (the licences require a modification notice).
2. **Translate**: `node app/scripts/i18n-chunks.ts --exam <ccar-f|ccao-f> --chunks N --emit all` writes English work chunks to `src/content/<exam>/i18n/work/`. `--exam` defaults to `ccar-f`. Translators write Korean overlays to `i18n/ko/chunk-<k>.json`, following `i18n/glossary.md`.
3. **Merge**: `node app/scripts/merge-translations.ts --exam <ccar-f|ccao-f>` validates the overlays and folds them in as `ko` fields. `--check` reports coverage and writes nothing. Overlays may also correct `domainId` and `taskId`, and set `review.status` (they carry Korean text, status and domain/task, never English). A question with `optionRationales` needs a Korean rationale for every option in its overlay, so add the Korean next to any English rationale you add.
   **Explanation batches**: `node scripts/apply-explanations.ts --exam <ccar-f|ccao-f> --dir <folder of <task>.json> [--check]` validates writers' batch files (shape in `scripts/lib/explanations.ts`), then writes Korean explanations and rationales to the overlay chunks, English rationales and `refs` to `scripts/import-<exam>/data/review.json` (and the bank), and runs the merge. Idempotent; `--check` writes nothing; `flag`s go to one report. For CCAR-F, `--task none` takes the questions that have no task (its refs must name another task's facts, like `4.3:f2`). `--resolutions <file.json>` applies decisions on flagged questions (shape in `scripts/lib/resolutions.ts`): per question it may replace English explanation or rationales (with a required `reason`; never a stem, option or key), set Korean text and refs, and set `status: "needs-fix"` with a note. English changes are appended as exact-text edits to `review.json`, Korean text and status go to the overlay, and the bank stats are regenerated. `--check` prints every English change as was/now; `--report <file>` saves them. Ref titles come from the task's note, then the ledger's `reading`, then `scripts/notes/ref-titles.json`; a ref with no known title blocks the write.
   **Original questions**: `node scripts/add-own-questions.ts --exam <ccar-f|ccao-f> --dir <folder of <task>.json> [--task 1.1,4.6] [--prune] [--check]` validates files of questions we write ourselves (an array per task, no ids, Korean in the file, `refs` as ledger fact ids; shape and rules in `scripts/lib/ownQuestions.ts`) with the bank contract and the text rules of explanation batches, then writes `src/content/<exam>/questions.own.json` (ids `<exam>-own-NNNN`, `source.license: "original"`), refreshes the bank stats and validates. A question is recognised by its English stem, so re-running with the same input changes nothing and never renumbers; editing a stem adds a new question unless the old one is dropped with `--prune`. Nothing is written if anything fails. The `own` file needs no overlay and is skipped by `merge-translations.ts`, `i18n-chunks.ts` and `apply-explanations.ts`.
4. **Validate**: `node app/scripts/validate-content.ts` (also run by CI).
5. **Refresh counts**: the home page uses precounted bank stats. After changing the bank, run `UPDATE_BANK_STATS=1 pnpm test src/bank/stats.test.ts` to rewrite `src/bank/stats.generated.ts`. A plain `pnpm test` fails while they are stale.

Questions with `review.status: "needs-fix"` stay in the files but never appear in exams or practice.

## Licences and attribution

- Each question carries its source, licence (MIT, CC-BY-4.0 or original) and author in `source`. The `/sources` page shows that attribution to users.
- Upstream licence texts: `src/content/<exam>/licenses/`. Per-source notes: `src/content/<exam>/SOURCES.md` (CCAR-F and CCAO-F).
- Fonts are self-hosted from `@fontsource` packages (SIL Open Font License). Their licence files ship inside each package in `node_modules`.

## Data and recovery

- Storage keys are prefixed `ccs.` and wrapped in `{ v, data }` envelopes, so each store can migrate (`src/lib/storage.ts`).
- On load, each store validates its data. Corrupt data resets that store only: a copy is kept under `ccs.<key>.unreadable`, and the site shows a notice. Data from a newer app version is left untouched.
- If a write exceeds the storage quota, or storage is blocked, the value stays in memory for the tab and the site shows a notice. Storage becomes persistent again once a later write succeeds.
- Settings → Data exports and imports a JSON backup. An import is all or nothing: every entry must pass its store's check, or nothing is written.
- If a screen fails to render, a recovery panel offers reload, home and export (`src/components/ErrorRecovery.tsx`).

## Icons

`public/favicon.svg` is the site mark (`src/components/BrandMark.tsx`) with its colours resolved. To regenerate the PNG and ICO icons from it, run `sh scripts/icons.sh` (needs `rsvg-convert` and Python with Pillow).
