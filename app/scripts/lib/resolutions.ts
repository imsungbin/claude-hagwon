/**
 * Resolutions: a resolver's decisions on questions the writers flagged (pure logic; the CLI is
 * scripts/apply-explanations.ts --resolutions). One JSON file per exam:
 *
 *   { "<question id>": {
 *       "en": { "explanation": "<full text>", "rationales": { "<wrong option>": "<full text>" } },
 *       "ko": { "explanation": "…", "rationales": { "<wrong option>": "…" } },
 *       "refs": ["f2", "2.1:f4"],
 *       "status": "needs-fix", "note": "<reason and fact id>",
 *       "reason": "<why English changes; required whenever `en` is present>" } }
 *
 * Unlike a batch, a resolution may replace existing English text. It can never change a stem, an option or a key.
 * English changes become exact-text edits in the exam's data/review.json (appended, so they compose with earlier
 * ones); Korean text and status go to the overlay.
 */
import type { Question, QuestionRef } from '../../src/data/types.ts'
import { lintText } from '../ko-style.ts'
import { MAX_KO_RATIONALE, MAX_REFS, diffEdit, ownText, resolveRefs, reviewKey, styleErrors, type Ctx, type State } from './explanations.ts'
import type { PatchEntry } from './review-patch.ts'

export interface ResPlan {
  id: string
  task: string
  koExplanation?: string
  koRationales: Record<string, string>
  enExplanation?: string
  enRationales: Record<string, string>
  /** undefined: leave refs as they are; []: clear them */
  refs?: QuestionRef[]
  needsFix?: string
  reason?: string
}

export interface ResChecked {
  plans: ResPlan[]
  errors: string[]
  warnings: string[]
  untitled: string[]
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const FIELDS = ['en', 'ko', 'refs', 'status', 'note', 'reason']

export function checkResolutions(ctx: Ctx, file: unknown, review: Record<string, PatchEntry> = {}): ResChecked {
  const res: ResChecked = { plans: [], errors: [], warnings: [], untitled: [] }
  if (!isObj(file)) { res.errors.push('top level must be an object keyed by question id'); return res }
  for (const [id, raw] of Object.entries(file)) {
    const err = (m: string) => res.errors.push(`${id}: ${m}`)
    const warn = (m: string) => res.warnings.push(`${id}: ${m}`)
    const q = ctx.questions.get(id)
    if (!q) { err('no question with this id'); continue }
    if (!isObj(raw)) { err('entry must be an object'); continue }
    for (const k of Object.keys(raw)) if (!FIELDS.includes(k)) err(`unknown field "${k}" (stems, options and keys cannot be changed)`)
    const n0 = res.errors.length
    const task = q.taskId ?? ''
    const wrong = q.options.map((o) => o.id).filter((o) => !q.correctOptionIds.includes(o))
    const en = raw.en
    const ko = raw.ko
    const str = (v: unknown, what: string): string | undefined => {
      if (typeof v !== 'string' || !v.trim()) { err(`${what} must be a non-empty string`); return undefined }
      return v.trim()
    }

    // English
    let enExp: string | undefined
    const enRat: Record<string, string> = {}
    if (en !== undefined) {
      if (!isObj(en)) err('en must be an object')
      else {
        for (const k of Object.keys(en)) if (k !== 'explanation' && k !== 'rationales') err(`en.${k}: only explanation and rationales`)
        if (en.explanation !== undefined) {
          enExp = str(en.explanation, 'en.explanation')
          if (enExp) for (const m of styleErrors(enExp, false, ownText(q, 'en'))) err(`en.explanation ${m}`)
        }
        if (en.rationales !== undefined) {
          if (!isObj(en.rationales)) err('en.rationales must be an object')
          else
            for (const [k, v] of Object.entries(en.rationales)) {
              if (!wrong.includes(k)) { err(`en.rationales.${k}: not a wrong option`); continue }
              const t = str(v, `en.rationales.${k}`)
              if (!t) continue
              enRat[k] = t
              for (const m of styleErrors(t, false, ownText(q, 'en'))) err(`en.rationales.${k} ${m}`)
              if (t.length > 300) warn(`en.rationales.${k} has ${t.length} characters; keep it short`)
            }
        }
        if (!Object.keys(en).length) err('en is empty')
      }
    }
    const reason = raw.reason === undefined ? undefined : str(raw.reason, 'reason')
    if (en !== undefined && !reason) err('reason is required on an entry that changes English')

    // Korean
    let koExp: string | undefined
    const koRat: Record<string, string> = {}
    if (ko !== undefined) {
      if (!isObj(ko)) err('ko must be an object')
      else {
        for (const k of Object.keys(ko)) if (k !== 'explanation' && k !== 'rationales') err(`ko.${k}: only explanation and rationales`)
        if (ko.explanation !== undefined) {
          koExp = str(ko.explanation, 'ko.explanation')
          if (koExp) {
            for (const m of styleErrors(koExp, true, ownText(q, 'ko'))) err(`ko.explanation ${m}`)
            for (const f of lintText(koExp)) warn(`ko.explanation [${f.rule}] ${f.match}`)
          }
        }
        if (ko.rationales !== undefined) {
          if (!isObj(ko.rationales)) err('ko.rationales must be an object')
          else
            for (const [k, v] of Object.entries(ko.rationales)) {
              if (!wrong.includes(k)) { err(`ko.rationales.${k}: not a wrong option`); continue }
              const t = str(v, `ko.rationales.${k}`)
              if (!t) continue
              koRat[k] = t
              if ([...t].length > MAX_KO_RATIONALE) err(`ko.rationales.${k} has ${[...t].length} characters, at most ${MAX_KO_RATIONALE}`)
              for (const m of styleErrors(t, true, ownText(q, 'ko'))) err(`ko.rationales.${k} ${m}`)
              for (const f of lintText(t)) warn(`ko.rationales.${k} [${f.rule}] ${f.match}`)
            }
        }
      }
    }
    // both languages must be present after applying
    for (const k of wrong) {
      const hasEn = k in enRat || !!q.optionRationales?.[k]?.en?.trim() || !!review[reviewKey(q)]?.rationales?.[k]
      const hasKo = k in koRat || !!q.optionRationales?.[k]?.ko?.trim()
      if (!hasEn) err(`wrong option ${k} would have no English rationale: give it in en.rationales`)
      if (!hasKo) err(`wrong option ${k} would have no Korean rationale: give it in ko.rationales`)
    }
    if (enExp !== undefined && enExp !== q.explanation.en && koExp === undefined) warn('en.explanation changes the English and ko.explanation was left out')

    // status
    let needsFix: string | undefined
    if (raw.status !== undefined) {
      if (raw.status !== 'needs-fix') err('status may only be "needs-fix"')
      else {
        needsFix = raw.note === undefined ? undefined : str(raw.note, 'note')
        if (!needsFix) err('status needs-fix requires a note with the reason and the fact id')
      }
    } else if (raw.note !== undefined) err('note is only used with status needs-fix')

    // refs
    let refs: QuestionRef[] | undefined
    if (raw.refs !== undefined) {
      if (!Array.isArray(raw.refs) || raw.refs.some((r) => typeof r !== 'string')) err('refs must be a list of fact ids')
      else {
        if (raw.refs.length > MAX_REFS) err(`refs has ${raw.refs.length} fact ids, at most ${MAX_REFS}`)
        const r = resolveRefs(ctx, task, raw.refs as string[], err)
        refs = r.refs
        res.untitled.push(...r.untitled)
      }
    }

    if (!Object.keys(raw).some((k) => k !== 'reason')) warn('nothing to change')
    if (res.errors.length === n0)
      res.plans.push({ id, task, koRationales: koRat, enRationales: enRat, ...(koExp !== undefined ? { koExplanation: koExp } : {}), ...(enExp !== undefined ? { enExplanation: enExp } : {}), ...(refs ? { refs } : {}), ...(needsFix ? { needsFix } : {}), ...(reason ? { reason } : {}) })
  }
  return res
}

const snap = (...v: unknown[]) => JSON.stringify(v)

/** Apply one resolution in memory. Returns whether anything changed and every English change, in full. */
export function applyResolution(state: State, p: ResPlan): { changed: boolean; english: string[] } {
  const q = state.questions.get(p.id)!
  const ov = state.overlay[p.id]
  if (!ov) throw new Error(`${p.id}: no Korean overlay entry`)
  const key = reviewKey(q)
  const before = snap(q.explanation, q.optionRationales, q.refs, ov, state.review[key])
  const english: string[] = []
  const e: PatchEntry = { ...(state.review[key] ?? {}) }
  const addEdit = (field: string, old: string, next: string) => {
    const d = diffEdit(old, next)
    if (!d) throw new Error(`${p.id}: cannot express the change to ${field} as an edit`)
    e.edits = [...(e.edits ?? []), { field, from: d.from, to: d.to }]
  }

  if (p.enExplanation !== undefined && p.enExplanation !== q.explanation.en) {
    english.push(`${p.id} explanation [${p.reason}]\n  was: ${q.explanation.en}\n  now: ${p.enExplanation}`)
    addEdit('explanation', q.explanation.en, p.enExplanation)
    q.explanation.en = p.enExplanation
  }
  const rats: Record<string, { en: string; ko?: string }> = { ...(q.optionRationales ?? {}) }
  for (const [k, t] of Object.entries(p.enRationales)) {
    const cur = rats[k]?.en
    if (cur === t) continue
    if (cur) {
      english.push(`${p.id} rationale ${k} [${p.reason}]\n  was: ${cur}\n  now: ${t}`)
      addEdit(`optionRationales.${k}`, cur, t)
    } else {
      english.push(`${p.id} rationale ${k} added [${p.reason}]\n  now: ${t}`)
      e.rationales = { ...(e.rationales ?? {}), [k]: t }
    }
    rats[k] = { ...(rats[k] ?? {}), en: t }
  }
  if (english.some((x) => x.includes(' rationale '))) q.optionRationales = Object.fromEntries(q.options.filter((o) => rats[o.id]).map((o) => [o.id, rats[o.id]!])) as Question['optionRationales']

  if (p.refs) {
    if (p.refs.length) { q.refs = p.refs; e.refs = p.refs } else { delete q.refs; delete e.refs }
  }
  if (Object.keys(e).length) state.review[key] = e
  else delete state.review[key]

  if (p.koExplanation !== undefined) ov.explanation = p.koExplanation
  ov.optionRationales = Object.fromEntries(
    q.options.filter((o) => q.optionRationales?.[o.id]).map((o) => [o.id, p.koRationales[o.id] ?? ov.optionRationales?.[o.id] ?? q.optionRationales![o.id]!.ko ?? ''] as const),
  )
  for (const [k, t] of Object.entries(ov.optionRationales)) if (!t.trim()) throw new Error(`${p.id}: option ${k} has no Korean rationale`)
  if (p.needsFix) {
    ov.review = { ...ov.review, status: 'needs-fix', notes: p.needsFix }
  }
  return { changed: snap(q.explanation, q.optionRationales, q.refs, ov, state.review[key]) !== before, english }
}
