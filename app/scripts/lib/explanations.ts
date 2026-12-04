/**
 * Validate and apply a writer's batch of explanations, rationales and doc links for one task (pure logic;
 * the CLI is scripts/apply-explanations.ts). A batch file is `<task>.json`:
 *
 *   { "<question id>": { "ko": { "explanation", "rationales": { "<wrong option>": "…" } },
 *                        "en": { "rationales": { "<wrong option lacking English>": "…" } },
 *                        "refs": ["f2", "2.1:f4"], "flag": "optional" } }
 *
 * Korean text goes to the Korean overlay, English rationales and refs to the exam's importer review file.
 */
import { isOfficialUrl, refHref } from '../../src/lib/refs.ts'
import type { Question, QuestionRef } from '../../src/data/types.ts'
import type { KoOverlayEntry } from '../i18n/overlay.ts'
import { lintText } from '../ko-style.ts'
import type { PatchEntry } from './review-patch.ts'

export const MAX_KO_RATIONALE = 120
export const MAX_REFS = 3

export interface BatchEntry {
  ko?: { explanation?: unknown; rationales?: unknown }
  en?: { rationales?: unknown; explanation?: unknown }
  refs?: unknown
  flag?: unknown
}

export interface LedgerInfo {
  /** fact id -> url as the ledger carries it */
  facts: Map<string, string>
  /** urlKey -> title, from the task's note refs first, then the ledger's `reading` */
  titles: Map<string, string>
}

export interface Ctx {
  exam: string
  questions: Map<string, Question>
  ledger: (task: string) => LedgerInfo | undefined
  /** urlKey -> title for pages no note or ledger names (scripts/notes/ref-titles.json) */
  extraTitles: Map<string, string>
}

export interface State {
  questions: Map<string, Question>
  overlay: Record<string, KoOverlayEntry>
  review: Record<string, PatchEntry>
}

export interface Plan {
  id: string
  /** Omitted: keep the existing Korean explanation. */
  koExplanation?: string
  /** Only the options the writer gave; the rest keep their Korean. */
  koRationales: Record<string, string>
  /** A minimal English explanation edit (allowed only with a flag): `from` occurs once in the current text. */
  enExplanation?: { from: string; to: string; text: string }
  enAdd: Record<string, string>
  refs: QuestionRef[]
  flag?: string
}

export interface Checked {
  plans: Plan[]
  /** one line per English explanation edit, for the person reading the summary */
  enEdits: string[]
  errors: string[]
  warnings: string[]
  /** urls of chosen refs that have no known title */
  untitled: string[]
}

export const urlKey = (url: string): string => url.trim().replace(/#.*$/, '').replace(/\/+$/, '').replace(/\.md$/, '')

/** The reviewer key of an importer patch: "<slug>:<originalId>". */
export const reviewKey = (q: Question): string => `${q.id.split('-')[2]}:${q.source.originalId}`

/** The question's own stem and option text in one language, for `styleErrors`. */
export const ownText = (q: Question, lang: 'en' | 'ko'): string => [q.stem[lang] ?? '', ...q.options.map((o) => o.text[lang] ?? '')].join('\n')

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const stripCode = (s: string) => s.replace(/`[^`\n]*`/g, '')
/** A bracketed source line, "[출처: … — URL]" or "[Source: … — URL]": kept exactly as the source writes it. */
const SOURCE_LINE = /\[(?:출처|Source):[^\]\n]*\]/g

/** Always an option reference. */
const KO_LETTER_ALWAYS = [/(?:보기|옵션|선택지|항목)\s*[A-E](?![A-Za-z0-9])/, /\([A-E]\)/]
const EN_LETTER_ALWAYS = [/\b(?:options?|choices?|answers?|distractors?)\s+[A-E]\b/i, /\([A-E]\)/]
/** An option reference unless the exact phrase, with the word before it, is a name in the question's own text. */
const KO_LETTER_NAMED = /(?:([가-힣A-Za-z]+) )?(?<![A-Za-z0-9_`./-])[A-E](?=(?:는|은|가|이|를|도|와|과|의|에|로|만|보다|처럼)(?:\s|[,.]|$))/g
const EN_LETTER_NAMED = /(?:([A-Za-z]+) )?\b[A-E] (?:and|or) [A-E]\b/g
const DASH_OR_ARROW = /[—→⇒⟶←↔]|->|=>/
const WRONG_REGISTER = /하세요|하십시오|습니다|입니다|합니다|해설/

/**
 * Style problems in one string a script can see (errors). `ko` selects the Korean rules. `own` is the question's
 * stem and option text in that language: a letter passes only as the exact phrase found there ("개발자 A").
 */
export function styleErrors(text: string, ko: boolean, own = ''): string[] {
  const out: string[] = []
  const t = stripCode(text)
  if (DASH_OR_ARROW.test(t.replace(SOURCE_LINE, ''))) out.push('contains an em dash or an arrow')
  const always = ko ? KO_LETTER_ALWAYS : EN_LETTER_ALWAYS
  const named = [...t.matchAll(ko ? KO_LETTER_NAMED : EN_LETTER_NAMED)].some((m) => !(m[1] && own.includes(m[0])))
  if (always.some((r) => r.test(t)) || named) out.push('refers to an option by its letter; name what the option does')
  // 합니다체 is allowed only inside quotation marks, and only when the quote is verbatim in the question's own text.
  const unquoted = t.replace(/"([^"\n]+)"|“([^”\n]+)”|'([^'\n]+)'|‘([^’\n]+)’/g, (all, a, b, c, d) => (own.includes(a ?? b ?? c ?? d) ? '' : all))
  if (ko && WRONG_REGISTER.test(unquoted)) out.push('wrong register or word (하세요, 합니다체, 해설): use 해요체')
  return out
}

/** Facts in the form "f4" (this task) or "2.1:f4" (another task of the same exam). */
export function parseFactId(id: string, task: string): { task: string; fact: string } | undefined {
  const m = /^(?:(\d+\.\d+):)?(f\d+)$/.exec(id)
  return m ? { task: m[1] ?? task, fact: m[2]! } : undefined
}

/** Pseudo task for `none.json`: the questions that have no taskId. Its refs must name another task's facts (4.3:f2). */
export const NO_TASK = 'none'

export function resolveRefs(ctx: Ctx, task: string, ids: string[], where: (m: string) => void): { refs: QuestionRef[]; untitled: string[] } {
  const refs: QuestionRef[] = []
  const untitled: string[] = []
  const seen = new Set<string>()
  for (const id of ids) {
    const p = parseFactId(id, task)
    if (!p) { where(`refs: "${id}" is not a fact id (f4 or 2.1:f4)`); continue }
    if (p.task === NO_TASK) { where(`refs: ${id} needs a task prefix (4.3:f2); questions without a task have no ledger`); continue }
    const ledger = ctx.ledger(p.task)
    const raw = ledger?.facts.get(p.fact)
    if (!ledger) { where(`refs: no ledger for task ${p.task} (${id})`); continue }
    if (!raw) { where(`refs: fact ${id} is not in the ledger of task ${p.task}`); continue }
    const url = refHref(raw.trim())
    if (!isOfficialUrl(url)) { where(`refs: ${id} points to ${url}, which is not on the official list (src/lib/refs.ts)`); continue }
    const key = urlKey(url)
    if (seen.has(key)) continue
    seen.add(key)
    const title = ledger.titles.get(key) ?? ctx.extraTitles.get(key)
    if (!title) untitled.push(url)
    refs.push({ url, title: title ?? '' })
  }
  if (refs.length > MAX_REFS) where(`refs: ${refs.length} distinct pages, at most ${MAX_REFS}`)
  return { refs, untitled }
}

/**
 * The smallest exact-text edit that turns `old` into `next`: the differing middle, widened with neighbouring text
 * until it is non-empty and occurs once in `old`. Undefined when the texts are equal or `old` is empty.
 */
export function diffEdit(old: string, next: string): { from: string; to: string } | undefined {
  if (old === next || !old) return undefined
  let p = 0
  while (p < next.length && p < old.length && old[p] === next[p]) p++
  let s = 0
  while (s < next.length - p && s < old.length - p && old[old.length - 1 - s] === next[next.length - 1 - s]) s++
  let a = p
  let b = s
  for (;;) {
    const from = old.slice(a, old.length - b)
    if (from && old.split(from).length - 1 === 1) return { from, to: next.slice(a, next.length - b) }
    if (a === 0 && b === 0) return { from: old, to: next }
    if (a > 0) a--
    if (b > 0) b--
  }
}

/** `diffEdit` for a removal only: undefined unless `next` is shorter. */
export function minimalEdit(old: string, next: string): { from: string; to: string } | undefined {
  return next.length < old.length ? diffEdit(old, next) : undefined
}

/** Validate one task's batch against the bank and ledger. Writes nothing. */
export function checkBatch(ctx: Ctx, task: string, batch: unknown, review: Record<string, PatchEntry> = {}): Checked {
  const res: Checked = { plans: [], enEdits: [], errors: [], warnings: [], untitled: [] }
  const err = (id: string, m: string) => res.errors.push(`${task} ${id}: ${m}`)
  const warn = (id: string, m: string) => res.warnings.push(`${task} ${id}: ${m}`)
  if (!isObj(batch)) { res.errors.push(`${task}: top level must be an object keyed by question id`); return res }

  const expected = [...ctx.questions.values()].filter((q) => (task === NO_TASK ? !q.taskId : q.taskId === task) && q.review.status !== 'needs-fix').map((q) => q.id)
  for (const id of expected) if (!(id in batch)) err(id, 'missing: every non-needs-fix question of the task must appear')

  for (const [id, raw] of Object.entries(batch)) {
    const q = ctx.questions.get(id)
    if (!q) { err(id, 'no question with this id'); continue }
    if (task === NO_TASK ? !!q.taskId : q.taskId !== task) { err(id, `belongs to task ${q.taskId ?? '(none)'}, not ${task}`); continue }
    if (q.review.status === 'needs-fix') { err(id, 'is needs-fix; leave it out'); continue }
    if (!isObj(raw)) { err(id, 'entry must be an object'); continue }
    for (const k of Object.keys(raw)) if (!['ko', 'en', 'refs', 'flag'].includes(k)) err(id, `unknown field "${k}"`)
    const e = raw as BatchEntry
    const n0 = res.errors.length

    const wrong = q.options.map((o) => o.id).filter((o) => !q.correctOptionIds.includes(o))
    const existingEn = new Set(Object.entries(q.optionRationales ?? {}).filter(([, t]) => t.en?.trim()).map(([k]) => k))
    const pending = new Set(Object.keys(review[reviewKey(q)]?.rationales ?? {})) // added by an earlier run of this tool
    for (const k of existingEn) if (!wrong.includes(k)) err(id, `the bank has a rationale for ${k}, which is a correct option`)

    // Korean (a missing explanation or rationale means "keep the existing Korean")
    const ko = e.ko
    let koExp: string | undefined
    const koRat: Record<string, string> = {}
    if (ko !== undefined && !isObj(ko)) err(id, 'ko must be an object')
    else {
      if (ko?.explanation !== undefined) {
        if (typeof ko.explanation !== 'string' || !ko.explanation.trim()) err(id, 'ko.explanation must be a non-empty string (or left out to keep the existing one)')
        else {
          koExp = ko.explanation.trim()
          for (const m of styleErrors(koExp, true, ownText(q, 'ko'))) err(id, `ko.explanation ${m}`)
          const enLen = q.explanation.en.length
          if (koExp.length < enLen * 0.25 || koExp.length > enLen * 1.5) warn(id, `ko.explanation has ${koExp.length} characters, the English ${enLen}`)
          for (const f of lintText(koExp)) warn(id, `ko.explanation [${f.rule}] ${f.match}`)
          for (const span of q.explanation.en.match(/`[^`\n]+`/g) ?? []) if (!koExp.includes(span)) warn(id, `ko.explanation drops ${span} from the English`)
          for (const num of new Set(q.explanation.en.replace(/`[^`\n]*`/g, '').match(/\d+(?:[.,]\d+)?/g) ?? [])) if (!koExp.includes(num)) warn(id, `ko.explanation drops the number ${num} from the English`)
        }
      }
      if (ko?.rationales !== undefined) {
        if (!isObj(ko.rationales)) err(id, 'ko.rationales must be an object')
        else {
          const keys = Object.keys(ko.rationales)
          const extra = keys.filter((k) => !wrong.includes(k))
          if (extra.length) err(id, `ko.rationales has ${extra.join(', ')}, which is not a wrong option`)
          for (const k of keys) {
            const t = (ko.rationales as Record<string, unknown>)[k]
            if (typeof t !== 'string' || !t.trim()) { err(id, `ko.rationales.${k} must be a non-empty string`); continue }
            koRat[k] = t.trim()
            if ([...t.trim()].length > MAX_KO_RATIONALE) err(id, `ko.rationales.${k} has ${[...t.trim()].length} characters, at most ${MAX_KO_RATIONALE}`)
            for (const m of styleErrors(t, true, ownText(q, 'ko'))) err(id, `ko.rationales.${k} ${m}`)
            for (const f of lintText(t)) warn(id, `ko.rationales.${k} [${f.rule}] ${f.match}`)
          }
        }
      }
    }

    // English additions
    const enAdd: Record<string, string> = {}
    const enR = e.en?.rationales
    if (enR !== undefined && !isObj(enR)) err(id, 'en.rationales must be an object')
    else {
      const given = isObj(enR) ? enR : {}
      for (const [k, t] of Object.entries(given)) {
        if (!wrong.includes(k)) { err(id, `en.rationales.${k}: not a wrong option`); continue }
        if (existingEn.has(k) && !pending.has(k)) { err(id, `en.rationales.${k}: the bank already has an English rationale; leave it out`); continue }
        if (typeof t !== 'string' || !t.trim()) { err(id, `en.rationales.${k} must be a non-empty string`); continue }
        enAdd[k] = t.trim()
        for (const m of styleErrors(t, false, ownText(q, 'en'))) err(id, `en.rationales.${k} ${m}`)
        if (t.length > 300) warn(id, `en.rationales.${k} has ${t.length} characters; keep it to one or two short sentences`)
      }
      for (const k of wrong) if (!existingEn.has(k) && !(k in enAdd)) err(id, `wrong option ${k} has no English rationale in the bank and none in en.rationales`)
    }

    // every wrong option must end up with Korean too (from the file or already in the bank)
    for (const k of wrong) if (!(k in koRat) && !q.optionRationales?.[k]?.ko?.trim()) err(id, `wrong option ${k} would have no Korean rationale: give it in ko.rationales`)

    // English explanation edit
    let enExp: Plan['enExplanation']
    if (e.en?.explanation !== undefined) {
      const t = e.en.explanation
      if (typeof t !== 'string' || !t.trim()) err(id, 'en.explanation must be a non-empty string')
      else if (e.flag === undefined) err(id, 'en.explanation is allowed only together with a flag that says why')
      else if (t.trim() !== q.explanation.en) {
        const edit = minimalEdit(q.explanation.en, t.trim())
        if (!edit) err(id, 'en.explanation must be a shorter text: it may only remove text from the English explanation')
        else {
          const prior = review[reviewKey(q)]?.edits?.some((x) => x.field === 'explanation')
          if (prior) err(id, 'the review file already holds an English explanation edit for this question; change it by hand')
          else {
            enExp = { ...edit, text: t.trim() }
            res.enEdits.push(`${id}: remove ${JSON.stringify(edit.from)}${edit.to ? ` (replace with ${JSON.stringify(edit.to)})` : ''}`)
            if (ko?.explanation === undefined) warn(id, 'en.explanation changes the English; ko.explanation was left out, so the Korean may now say more')
          }
        }
      }
    }

    // refs
    let refs: QuestionRef[] = []
    if (e.refs !== undefined && (!Array.isArray(e.refs) || e.refs.some((r) => typeof r !== 'string'))) err(id, 'refs must be a list of fact ids')
    else {
      const ids = (e.refs as string[] | undefined) ?? []
      if (ids.length > MAX_REFS) err(id, `refs has ${ids.length} fact ids, at most ${MAX_REFS}`)
      const r = resolveRefs(ctx, task, ids, (m) => err(id, m))
      refs = r.refs
      res.untitled.push(...r.untitled)
    }

    // flag
    let flag: string | undefined
    if (e.flag !== undefined) {
      if (typeof e.flag !== 'string' || !e.flag.trim()) err(id, 'flag must be a non-empty string')
      else flag = e.flag.trim()
    }

    if (res.errors.length === n0) res.plans.push({ id, ...(koExp !== undefined ? { koExplanation: koExp } : {}), koRationales: koRat, ...(enExp ? { enExplanation: enExp } : {}), enAdd, refs, ...(flag ? { flag } : {}) })
  }
  return res
}

const snap = (...v: unknown[]) => JSON.stringify(v)

/**
 * Apply one plan to the in-memory state; returns whether anything changed. Idempotent.
 * Bank: English rationales and refs (the importer cannot be re-run here, and review.json re-applies them on import).
 * Overlay: Korean explanation and a Korean rationale for every wrong option.
 */
export function applyPlan(state: State, p: Plan): boolean {
  const q = state.questions.get(p.id)!
  const ov = state.overlay[p.id]
  if (!ov) throw new Error(`${p.id}: no Korean overlay entry; translate the question first`)
  const key = reviewKey(q)
  const entry = state.review[key]
  const before = snap(q.explanation, q.optionRationales, q.refs, ov.explanation, ov.optionRationales, entry)

  if (Object.keys(p.enAdd).length) {
    const next: Record<string, { en: string; ko?: string }> = { ...(q.optionRationales ?? {}) }
    for (const [k, t] of Object.entries(p.enAdd)) next[k] = { ...(next[k] ?? {}), en: t }
    q.optionRationales = Object.fromEntries(q.options.filter((o) => next[o.id]).map((o) => [o.id, next[o.id]!])) as Question['optionRationales']
  }
  const e: PatchEntry = { ...(entry ?? {}) }
  if (Object.keys(p.enAdd).length) e.rationales = { ...(e.rationales ?? {}), ...p.enAdd }
  const refs = p.refs.map((r) => ({ url: r.url, title: r.title }))
  if (refs.some((r) => !r.title)) throw new Error(`${p.id}: a ref has no title`)
  if (refs.length) {
    q.refs = refs
    e.refs = refs
  } else {
    delete q.refs
    delete e.refs
  }
  if (Object.keys(e).length) state.review[key] = e
  else delete state.review[key]

  if (p.enExplanation && q.explanation.en !== p.enExplanation.text) {
    q.explanation.en = p.enExplanation.text
    e.edits = [...(e.edits ?? []), { field: 'explanation', from: p.enExplanation.from, to: p.enExplanation.to }]
    state.review[key] = e
  }
  if (p.koExplanation !== undefined) ov.explanation = p.koExplanation
  ov.optionRationales = Object.fromEntries(
    q.options
      .filter((o) => q.optionRationales?.[o.id])
      .map((o) => [o.id, p.koRationales[o.id] ?? ov.optionRationales?.[o.id] ?? q.optionRationales![o.id]!.ko ?? ''] as const),
  )
  for (const [k, t] of Object.entries(ov.optionRationales)) if (!t.trim()) throw new Error(`${p.id}: option ${k} has no Korean rationale`)
  return snap(q.explanation, q.optionRationales, q.refs, ov.explanation, ov.optionRationales, state.review[key]) !== before
}
