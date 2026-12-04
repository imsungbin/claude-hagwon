/**
 * Import the CCAO-F (Claude Certified Associate – Foundations) question bank from openly licensed community repos.
 *
 * Usage (from the repo root, Node 26):
 *   node app/scripts/import-ccao-f/fetch.ts --dest <dir>          download the pinned source files (config.ts)
 *   node app/scripts/import-ccao-f/main.ts --src <dir> [--out app/src/content/ccao-f] [--report <file.json>]
 *     [--official <samples.json>]   also report similarity to Anthropic's official sample questions
 *                                   ([{ "id", "stem", "options": [..] }]; kept outside the repo — Anthropic's text)
 *     [--dump <file.json>]          write every surviving item (after exclusions and de-duplication) for review
 *
 * The downloaded files are untrusted data: nothing in them is executed; files are parsed as text.
 *
 * Review data (data/review.json, keyed "<slug>:<originalId>") is applied after parsing:
 *   domainId / taskId   12/7 domain and our unofficial task id (1.1–6.3); required for every imported item
 *   why                 short reason for the mapping (recorded in review.notes for v1.0 items)
 *   status / note       "needs-fix" with the reason (out-of-scope recall, doubtful key, …)
 *   stem / options / explanation / optionRationales
 *                       importer edits: option-letter references reworded to option content, cross-item and
 *                       author-personal remarks removed. Listed per source in SOURCES.md.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import type { Question } from '../../src/data/types.ts'
import { jaccard, normForDedupe, tokens } from '../import-ccar-f/lib/text.ts'
import { SOURCES, type Slug, type SourceConfig } from './config.ts'
import { DOMAINS_1207, TASKS_1207, v10Label } from './lib/blueprint.ts'
import { toQuestion, type Draft, type SourceResult } from './lib/model.ts'
import { parseAme } from './sources/ame.ts'
import { parseChi } from './sources/chi.ts'
import { parseEvg } from './sources/evg.ts'
import { parseFou } from './sources/fou.ts'
import { parseJor } from './sources/jor.ts'
import { parseMkh } from './sources/mkh.ts'
import { parsePre } from './sources/pre.ts'
import { parseRay } from './sources/ray.ts'

const { values } = parseArgs({
  options: {
    src: { type: 'string' },
    out: { type: 'string', default: resolve(import.meta.dirname, '../../src/content/ccao-f') },
    report: { type: 'string' },
    official: { type: 'string' },
    dump: { type: 'string' },
  },
})
if (!values.src) {
  console.error('--src <dir> is required (the directory fetch.ts wrote)')
  process.exit(2)
}
const SRC = resolve(values.src)
const OUT = resolve(values.out!)

const PARSERS: Record<Slug, (root: string, files: string[]) => SourceResult> = {
  pre: (r) => parsePre(r),
  mkh: parseMkh,
  jor: (r) => parseJor(r),
  chi: (r) => parseChi(r),
  ray: parseRay,
  fou: parseFou,
  ame: parseAme,
  evg: parseEvg,
}

/**
 * Items excluded after reading them: close paraphrases of Anthropic's official sample questions
 * (v1.0 or 12/7 exam guide), which the repos' licences cannot cover. evggzzz Questions 1–3 are skipped by its parser.
 */
const EXCLUDE: Record<string, string> = {
  'ame:practice-questions #1':
    'close paraphrase of official v1.0 sample 1 (confident summary citing a specific section; options "send since cited / ask confidence / reword formally")',
  'ame:practice-questions #5': 'close paraphrase of official v1.0 sample 2 (high-volume routine replies → faster, lower-cost model)',
  'ame:practice-questions #9': 'close paraphrase of official v1.0 sample 3 (remove personal identifiers before uploading for analysis)',
  // Amey's mock-exam-1 items 1, 3 and 5 restate official v1.0 samples 1, 2 and 3 in order, with the same option sets.
  'ame:mock-exam-1 #1':
    'close paraphrase of official v1.0 sample 1 (cited summary before circulation; options "circulate since cited / ask Claude to self-check / verify / cosmetic change")',
  'ame:mock-exam-1 #3': 'close paraphrase of official v1.0 sample 2 (hundreds of routine drafts, cost and latency dominate → fast, low-cost model)',
  'ame:mock-exam-1 #5':
    'close paraphrase of official v1.0 sample 3 (spreadsheet with customer names, policy forbids personal data; options "upload since requested / upload and tell Claude to ignore / strip identifiers / give up")',
  'pre:practice #24':
    'close paraphrase of official 12/7 sample 2 (Project with unchanged instructions starts leaking another client\'s details → delete the cross-client memories; the explanation restates the official rationale "signature of memory accumulated across" work streams)',
}

interface ReviewEntry {
  domainId?: string
  taskId?: string
  why?: string
  status?: 'imported' | 'needs-fix'
  note?: string
  stem?: string
  options?: Record<string, string>
  explanation?: string
  optionRationales?: Record<string, string>
}
const REVIEW_FILE = join(import.meta.dirname, 'data/review.json')
const REVIEW: Record<string, ReviewEntry> = existsSync(REVIEW_FILE) ? JSON.parse(readFileSync(REVIEW_FILE, 'utf8')) : {}

interface Item { id: string; key: string; draft: Draft; src: SourceConfig; order: number; tok: Set<string>; optTok: Set<string>; norm: string }

const results = SOURCES.map((s) => ({ src: s, ...PARSERS[s.slug](join(SRC, s.slug), s.files) }))

// Ids: assigned in source parse order before any exclusion, so they stay stable when exclusion rules change.
const items: Item[] = []
let order = 0
for (const r of results) {
  r.drafts.forEach((d, i) => {
    items.push({
      id: `ccao-f-${r.src.slug}-${String(i + 1).padStart(4, '0')}`,
      key: `${r.src.slug}:${d.originalId}`,
      draft: d,
      src: r.src,
      order: order++,
      tok: tokens(d.stem),
      optTok: tokens(d.options.map((o) => o.text).join(' ')),
      norm: normForDedupe(d.stem),
    })
  })
}
const keys = new Set<string>()
for (const it of items) {
  if (keys.has(it.key)) throw new Error(`duplicate originalId ${it.key}`)
  keys.add(it.key)
}

// 1) Exclusions decided by reading (official-sample paraphrases).
const excluded = items.filter((it) => EXCLUDE[it.key]).map((it) => ({ id: it.id, key: it.key, reason: EXCLUDE[it.key]! }))
for (const k of Object.keys(EXCLUDE)) if (!keys.has(k)) throw new Error(`EXCLUDE names unknown item ${k}`)
const excludedIds = new Set(excluded.map((e) => e.id))

// Optional: similarity to the official sample questions (report only; decisions go in EXCLUDE).
const official: { id: string; score: number; opts: number; with: string }[] = []
if (values.official) {
  const samples = JSON.parse(readFileSync(resolve(values.official), 'utf8')) as { id: string; stem: string; options: string[] }[]
  const st = samples.map((s) => ({ id: s.id, tok: tokens(s.stem), optTok: tokens(s.options.join(' ')) }))
  for (const it of items) {
    let best = { score: 0, opts: 0, with: '' }
    for (const s of st) {
      const score = jaccard(it.tok, s.tok)
      const opts = jaccard(it.optTok, s.optTok)
      if (score + opts > best.score + best.opts) best = { score, opts, with: s.id }
    }
    if (best.score >= 0.2 || best.opts >= 0.2) official.push({ id: it.id, score: round(best.score), opts: round(best.opts), with: best.with })
  }
  official.sort((a, b) => b.score + b.opts - (a.score + a.opts))
}

// 2) De-duplicate: stems identical after normalising, or stem token Jaccard >= 0.6. Keep the better-explained item.
const STEM_JACCARD = 0.6
const live = items.filter((it) => !excludedIds.has(it.id))
const parent = new Map<string, string>(live.map((it) => [it.id, it.id]))
const find = (x: string): string => {
  let p = parent.get(x)!
  while (p !== parent.get(p)) p = parent.get(p)!
  parent.set(x, p)
  return p
}
const pairs: { a: string; b: string; stem: number; opts: number }[] = []
const borderline: { a: string; b: string; stem: number; opts: number }[] = []
for (let i = 0; i < live.length; i++) {
  for (let j = i + 1; j < live.length; j++) {
    const a = live[i]!
    const b = live[j]!
    const stem = a.norm === b.norm ? 1 : jaccard(a.tok, b.tok)
    if (stem < 0.35) continue
    const opts = jaccard(a.optTok, b.optTok)
    const rec = { a: a.id, b: b.id, stem: round(stem), opts: round(opts) }
    if (stem >= STEM_JACCARD) {
      pairs.push(rec)
      parent.set(find(a.id), find(b.id))
    } else if (stem >= 0.45 || opts >= 0.5) borderline.push(rec)
  }
}
const richness = (d: Draft) =>
  (d.status === 'imported' ? 1e6 : 0) + d.explanation.length + Object.values(d.optionRationales ?? {}).reduce((n, t) => n + t.length, 0)
const clusters = new Map<string, Item[]>()
for (const it of live) {
  const root = find(it.id)
  clusters.set(root, [...(clusters.get(root) ?? []), it])
}
const dropped: { id: string; keptId: string; key: string }[] = []
const kept = new Set<string>()
for (const members of clusters.values()) {
  members.sort((x, y) => richness(y.draft) - richness(x.draft) || x.order - y.order)
  const [keep, ...rest] = members
  kept.add(keep!.id)
  if (rest.length) keep!.draft.notes.push(`near-duplicates dropped: ${rest.map((r) => `${r.id} (${r.key})`).join(', ')}`)
  for (const r of rest) dropped.push({ id: r.id, keptId: keep!.id, key: r.key })
}
const survivors = live.filter((it) => kept.has(it.id))

if (values.dump) {
  const dump = survivors.map((it) => ({
    id: it.id,
    key: it.key,
    sourceTag: it.draft.sourceTag ?? null,
    domainId: it.draft.domainId ?? null,
    type: it.draft.type,
    selectCount: it.draft.selectCount,
    stem: it.draft.stem,
    options: Object.fromEntries(it.draft.options.map((o) => [o.id, o.text])),
    correctOptionIds: it.draft.correctOptionIds,
    explanation: it.draft.explanation,
    ...(it.draft.optionRationales && Object.keys(it.draft.optionRationales).length ? { optionRationales: it.draft.optionRationales } : {}),
    ...(it.draft.notes.length ? { parserNotes: it.draft.notes } : {}),
    parserStatus: it.draft.status,
  }))
  writeFileSync(resolve(values.dump), JSON.stringify(dump, null, 1) + '\n')
  console.log(`dumped ${dump.length} items → ${values.dump}`)
}

// 3) Apply review data: mapping, status, edits.
const problems: string[] = []
const usedReview = new Set<string>()
for (const it of survivors) {
  const d = it.draft
  const r = REVIEW[it.key]
  if (r) usedReview.add(it.key)
  if (r?.stem !== undefined) d.stem = r.stem
  if (r?.options) {
    for (const [id, text] of Object.entries(r.options)) {
      const o = d.options.find((x) => x.id === id)
      if (!o) problems.push(`${it.key}: review edits unknown option ${id}`)
      else o.text = text
    }
  }
  if (r?.explanation !== undefined) d.explanation = r.explanation
  if (r?.optionRationales) {
    for (const k of Object.keys(r.optionRationales)) if (!d.options.some((o) => o.id === k)) problems.push(`${it.key}: rationale for unknown option ${k}`)
    d.optionRationales = r.optionRationales
  }
  const sourceDomain = d.domainId
  if (r?.domainId) d.domainId = r.domainId
  if (r?.taskId) d.taskId = r.taskId
  if (!d.domainId || !DOMAINS_1207[d.domainId]) problems.push(`${it.key}: no 12/7 domain`)
  if (!d.taskId || !TASKS_1207[d.taskId]) problems.push(`${it.key}: no 12/7 task`)
  else if (d.domainId && d.taskId.split('.')[0] !== d.domainId.slice(1)) problems.push(`${it.key}: task ${d.taskId} is not in ${d.domainId}`)

  const mapping = `${d.domainId} task ${d.taskId} ${TASKS_1207[d.taskId ?? ''] ?? ''}`.trim()
  const why = r?.why ? ` (${r.why})` : ''
  const notes: string[] = []
  if (d.v10 !== undefined) notes.push(`v1.0 domain: ${v10Label(d.v10)}${d.sourceTag ? ` [source tag: ${d.sourceTag}]` : ''}; mapped to ${mapping}${why}`)
  else if (sourceDomain && sourceDomain !== d.domainId) notes.push(`source domain ${sourceDomain} [${d.sourceTag}] overridden to ${mapping}${why}`)
  else if (sourceDomain) notes.push(`12/7 domain from source [${d.sourceTag}]; task ${d.taskId} assigned by importer${why}`)
  else notes.push(`no domain in source${d.sourceTag ? ` [${d.sourceTag}]` : ''}; assigned ${mapping}${why}`)
  if (r?.status === 'needs-fix') {
    d.status = 'needs-fix'
    notes.push(`importer review: ${r.note ?? 'needs fixing'}`)
  } else if (r?.note) notes.push(`importer review: ${r.note}`)
  d.notes = [...notes, ...d.notes]
}
for (const k of Object.keys(REVIEW)) if (!usedReview.has(k)) problems.push(`review.json entry ${k} matches no surviving item`)
if (problems.length && !values.dump) {
  console.error(`${problems.length} problem(s):`)
  for (const p of problems.slice(0, 100)) console.error(`  ✗ ${p}`)
  process.exit(1)
}

// 4) Write.
if (!values.dump || !problems.length) {
  mkdirSync(OUT, { recursive: true })
}
const summary: Record<string, unknown> = {}
for (const r of results) {
  const qs: Question[] = survivors.filter((it) => it.src.slug === r.src.slug).map((it) => toQuestion(it.draft, it.id, r.src))
  if (!problems.length) writeFileSync(join(OUT, `questions.${r.src.slug}.json`), JSON.stringify(qs, null, 2) + '\n')
  summary[r.src.slug] = {
    parsed: r.drafts.length,
    skipped: r.skipped.length,
    excluded: excluded.filter((e) => e.key.startsWith(`${r.src.slug}:`)).length,
    duplicatesDropped: dropped.filter((e) => e.key.startsWith(`${r.src.slug}:`)).length,
    written: qs.length,
    needsFix: qs.filter((q) => q.review.status === 'needs-fix').length,
  }
}
const domains: Record<string, number> = {}
for (const it of survivors) if (it.draft.status !== 'needs-fix') domains[it.draft.domainId ?? '?'] = (domains[it.draft.domainId ?? '?'] ?? 0) + 1
const skipped = results.flatMap((r) => r.skipped.map((s) => ({ slug: r.src.slug, ...s })))
const report = { summary, domains, skipped, excluded, dropped, pairs, borderline, official, problems }
if (values.report) writeFileSync(resolve(values.report), JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({ summary, domains, skipped: skipped.length, excluded: excluded.length, dropped: dropped.length, borderline: borderline.length, problems: problems.length }, null, 2))

function round(n: number): number {
  return Math.round(n * 100) / 100
}
