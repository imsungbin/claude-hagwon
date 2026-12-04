/**
 * Import the CCAR-F question bank from openly licensed community repos.
 *
 * Usage (from repo root, Node 26):
 *   node app/scripts/import-ccar-f/main.ts --src <dir with cloned repos> [--out app/src/content/ccar-f] [--report <file.json>]
 *     [--review <file.json>]  hand edits to English text, default scripts/import-ccar-f/data/review.json
 *     [--only utk,avi,...]    import only these sources (used by the test fixture)
 *     [--compare]             write nothing; list every question whose English text, answer key or refs differ from the
 *                             bank in --out (proves sources + review.json reproduce the committed bank)
 *
 * The cloned repos are untrusted data: nothing in them is executed; files are parsed as text.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import type { Question } from '../../src/data/types.ts'
import { toQuestion, type Draft, type SourceInfo, type SourceResult } from './lib/model.ts'
import { jaccard, normForDedupe, tokens } from './lib/text.ts'
import { applyReviewPatch, type PatchEntry } from '../lib/review-patch.ts'
import { parseAid } from './sources/aid.ts'
import { parseAvi } from './sources/avi.ts'
import { parseHam } from './sources/ham.ts'
import { parseUtk } from './sources/utk.ts'

const { values } = parseArgs({
  options: {
    src: { type: 'string' },
    out: { type: 'string', default: resolve(import.meta.dirname, '../../src/content/ccar-f') },
    report: { type: 'string' },
    review: { type: 'string', default: resolve(import.meta.dirname, 'data/review.json') },
    only: { type: 'string' },
    compare: { type: 'boolean', default: false },
  },
})
if (!values.src) {
  console.error('--src <dir> is required (directory holding the cloned source repos)')
  process.exit(2)
}
const SRC = resolve(values.src)
const OUT = resolve(values.out!)

function sha(dir: string): string {
  return execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
}

const SOURCES: { dir: string; info: Omit<SourceInfo, 'sha'>; parse: (root: string, info: SourceInfo) => SourceResult }[] = [
  {
    dir: 'claude-architect-exam-guide',
    info: { slug: 'utk', name: 'utkarsh1agarwal/claude-architect-exam-guide', repoUrl: 'https://github.com/utkarsh1agarwal/claude-architect-exam-guide', license: 'MIT', author: 'Claude Architect Exam Guide Contributors' },
    parse: parseUtk,
  },
  {
    dir: 'claude-architect-exam-prep',
    info: { slug: 'avi', name: 'avidevelops/claude-architect-exam-prep', repoUrl: 'https://github.com/avidevelops/claude-architect-exam-prep', license: 'CC-BY-4.0', author: 'avidevelops' },
    parse: parseAvi,
  },
  {
    dir: 'claude-certified-architect',
    info: { slug: 'ham', name: 'hamzafarooq/claude-certified-architect', repoUrl: 'https://github.com/hamzafarooq/claude-certified-architect', license: 'MIT', author: 'Hamza Farooq' },
    parse: parseHam,
  },
  {
    dir: 'ccar-f-claude-architect-mock-exams',
    info: { slug: 'aid', name: 'AidenHiew/ccar-f-claude-architect-mock-exams', repoUrl: 'https://github.com/AidenHiew/ccar-f-claude-architect-mock-exams', license: 'MIT', author: 'the CCA-exam-prep authors' },
    parse: parseAid,
  },
]

interface Item { id: string; draft: Draft; info: SourceInfo; order: number; tok: Set<string>; optTok: Set<string>; expTok: Set<string>; norm: string }

const ONLY = values.only ? new Set(values.only.split(',')) : undefined
const REVIEW_FILE = resolve(values.review!)
const REVIEW: Record<string, PatchEntry> = existsSync(REVIEW_FILE) ? JSON.parse(readFileSync(REVIEW_FILE, 'utf8')) : {}

const results = SOURCES.filter((s) => !ONLY || ONLY.has(s.info.slug)).map((s) => {
  const root = join(SRC, s.dir)
  const info: SourceInfo = { ...s.info, sha: sha(root) }
  return s.parse(root, info)
})

// Ids: assigned in source parse order before any exclusion, so they stay stable when dedupe rules change.
const items: Item[] = []
let order = 0
for (const r of results) {
  r.drafts.forEach((d, i) => {
    items.push({
      id: `ccar-f-${r.info.slug}-${String(i + 1).padStart(4, '0')}`,
      draft: d,
      info: r.info,
      order: order++,
      tok: tokens(d.stem),
      optTok: tokens(d.options.map((o) => o.text).join(' ')),
      expTok: tokens(d.explanation),
      norm: normForDedupe(d.stem),
    })
  })
}

// 1) Exclude copies of the official exam guide's sample questions (not covered by the repos' licenses).
const officialStems = results.flatMap((r) => r.officialSampleStems ?? []).map((s) => ({ s, tok: tokens(s) }))
const excludedOfficial: { id: string; originalId: string; score: number }[] = []
const nearOfficial: { id: string; originalId: string; score: number }[] = []
// >= 0.4 catches close paraphrases (same numbers and setting) as well as copies; checked by hand on this corpus.
const OFFICIAL_JACCARD = 0.4
for (const it of items) {
  let best = 0
  for (const o of officialStems) best = Math.max(best, jaccard(it.tok, o.tok))
  if (best >= OFFICIAL_JACCARD) excludedOfficial.push({ id: it.id, originalId: it.draft.originalId, score: round(best) })
  else if (best >= 0.3) nearOfficial.push({ id: it.id, originalId: it.draft.originalId, score: round(best) })
}
const excludedIds = new Set(excludedOfficial.map((e) => e.id))
for (const n of nearOfficial) {
  const it = items.find((x) => x.id === n.id)!
  it.draft.notes.push(`stem resembles an official exam-guide sample question (token Jaccard ${n.score}); check it is not a copy`)
}

// 2) De-duplicate within and across sources.
// Duplicate if: stems near-identical; or stems and options both highly similar; or the same item re-skinned
// to a new setting (moderately similar stem, but near-identical options and explanation).
// Thresholds were tuned by reading the pairs on either side of each cut on this corpus.
const STEM_JACCARD = 0.75
const STEM_AND_OPTIONS = { stem: 0.6, opts: 0.5 }
const SAME_EXPLANATION = { stem: 0.4, exp: 0.95 }
const RESKIN = { stem: 0.5, opts: 0.75, exp: 0.75 }
const live = items.filter((it) => !excludedIds.has(it.id))
const parent = new Map<string, string>(live.map((it) => [it.id, it.id]))
const find = (x: string): string => {
  let p = parent.get(x)!
  while (p !== parent.get(p)) p = parent.get(p)!
  parent.set(x, p)
  return p
}
const pairs: { a: string; b: string; stem: number; opts: number; exp: number }[] = []
const borderline: { a: string; b: string; stem: number; opts: number; exp: number }[] = []
for (let i = 0; i < live.length; i++) {
  for (let j = i + 1; j < live.length; j++) {
    const a = live[i]!
    const b = live[j]!
    const stem = a.norm === b.norm ? 1 : jaccard(a.tok, b.tok)
    if (stem < 0.4) continue
    const opts = jaccard(a.optTok, b.optTok)
    const exp = jaccard(a.expTok, b.expTok)
    const dup =
      stem >= STEM_JACCARD ||
      (stem >= STEM_AND_OPTIONS.stem && opts >= STEM_AND_OPTIONS.opts) ||
      (stem >= SAME_EXPLANATION.stem && exp >= SAME_EXPLANATION.exp) ||
      (stem >= RESKIN.stem && opts >= RESKIN.opts && exp >= RESKIN.exp)
    const rec = { a: a.id, b: b.id, stem: round(stem), opts: round(opts), exp: round(exp) }
    if (dup) {
      pairs.push(rec)
      parent.set(find(a.id), find(b.id))
    } else if (stem >= 0.55 || (stem >= 0.4 && (opts >= 0.6 || exp >= 0.6))) borderline.push(rec)
  }
}
const richness = (d: Draft) =>
  (d.status === 'imported' ? 1e6 : 0) +
  d.explanation.length +
  Object.values(d.optionRationales ?? {}).reduce((n, t) => n + t.length, 0)
const clusters = new Map<string, Item[]>()
for (const it of live) {
  const root = find(it.id)
  clusters.set(root, [...(clusters.get(root) ?? []), it])
}
const dropped: { id: string; keptId: string; originalId: string }[] = []
const kept = new Set<string>()
for (const members of clusters.values()) {
  members.sort((x, y) => richness(y.draft) - richness(x.draft) || x.order - y.order)
  const [keep, ...rest] = members
  kept.add(keep!.id)
  if (rest.length) keep!.draft.notes.push(`duplicates dropped: ${rest.map((r) => r.id).join(', ')}`)
  for (const r of rest) dropped.push({ id: r.id, keptId: keep!.id, originalId: `${r.info.slug}:${r.draft.originalId}` })
}

// 3) Importer review flags: answer keys that look wrong on reading (status → needs-fix, excluded from exams).
const REVIEW_FLAGS: Record<string, string> = {
  'ham:quick-quiz #6':
    'explanation letters do not match option order (it calls A "confidence scores" but A is the keyed answer); also the guide\'s loop signal is stop_reason, which no option names',
  'ham:quick-quiz #8':
    'keyed answer configures a Claude Code skill with `fork_session` (an Agent SDK session option); skills isolate via `context: fork` in SKILL.md frontmatter',
  'ham:quick-quiz #10':
    'keyed answer puts a shared MCP server in `.claude/settings.json`; project-scoped MCP servers live in `.mcp.json` with ${ENV_VAR} expansion',
}
for (const it of items) {
  const flag = REVIEW_FLAGS[`${it.info.slug}:${it.draft.originalId}`]
  if (flag) {
    it.draft.status = 'needs-fix'
    it.draft.notes.push(`importer review: ${flag}`)
  }
}

// 4) Hand edits (data/review.json, keyed "<slug>:<originalId>"; see scripts/lib/review-patch.ts). Any patch that does
// not apply fails the import before anything is written.
const problems: string[] = []
const usedReview = new Set<string>()
for (const it of items) {
  if (!kept.has(it.id)) continue
  const key = `${it.info.slug}:${it.draft.originalId}`
  const r = REVIEW[key]
  if (!r) continue
  usedReview.add(key)
  applyReviewPatch(key, r, it.draft, problems)
}
const activeSlugs = new Set(results.map((r) => r.info.slug))
for (const k of Object.keys(REVIEW)) if (activeSlugs.has(k.split(':')[0] as never) && !usedReview.has(k)) problems.push(`review.json entry ${k} matches no surviving item`)
if (problems.length) {
  for (const p of problems) console.error(`✗ ${p}`)
  console.error('nothing written')
  process.exit(1)
}

// 5) Write (or, with --compare, only report differences from the bank already in --out).
if (values.compare) {
  const diffs: string[] = []
  for (const r of results) {
    const file = join(OUT, `questions.${r.info.slug}.json`)
    const have = new Map((existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Question[]) : []).map((q) => [q.id, q]))
    const fresh = items.filter((it) => it.info.slug === r.info.slug && kept.has(it.id)).map((it) => toQuestion(it.draft, it.id, r.info))
    const view = (q: Question) =>
      JSON.stringify({
        stem: q.stem.en,
        options: q.options.map((o) => [o.id, o.text.en]),
        key: q.correctOptionIds,
        explanation: q.explanation.en,
        rationales: Object.fromEntries(Object.entries(q.optionRationales ?? {}).map(([k, v]) => [k, v.en])),
        refs: q.refs ?? [],
      })
    for (const q of fresh) {
      const h = have.get(q.id)
      if (!h) diffs.push(`${q.id}: not in the bank`)
      else if (view(h) !== view(q)) diffs.push(`${q.id}: English text, key or refs differ from the bank`)
      have.delete(q.id)
    }
    for (const id of have.keys()) diffs.push(`${id}: in the bank but not produced by the import`)
  }
  for (const d of diffs) console.log(d)
  console.log(`${diffs.length} difference(s)`)
  process.exit(diffs.length ? 1 : 0)
}

mkdirSync(OUT, { recursive: true })
const summary: Record<string, unknown> = {}
for (const r of results) {
  const qs: Question[] = items
    .filter((it) => it.info.slug === r.info.slug && kept.has(it.id))
    .map((it) => toQuestion(it.draft, it.id, r.info))
  writeFileSync(join(OUT, `questions.${r.info.slug}.json`), JSON.stringify(qs, null, 2) + '\n')
  summary[r.info.slug] = {
    sha: r.info.sha,
    parsed: r.drafts.length,
    skipped: r.skipped,
    written: qs.length,
  }
}

const report = { summary, excludedOfficial, nearOfficial, dropped, pairs, borderline }
if (values.report) writeFileSync(resolve(values.report), JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({ summary, excludedOfficial: excludedOfficial.length, nearOfficial: nearOfficial.length, dropped: dropped.length, borderline: borderline.length }, null, 2))

function round(n: number): number {
  return Math.round(n * 100) / 100
}
