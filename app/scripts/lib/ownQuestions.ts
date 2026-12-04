/**
 * Original questions: validate a writer's per-task files and merge them into `questions.own.json` (pure logic;
 * the CLI is scripts/add-own-questions.ts). A file is `<task>.json`, an array of questions without ids; the shape
 * is the bank's `Question` minus what this module fills in (id, examCode, domainId, source, review), and `refs`
 * are ledger fact ids. Both languages are in the file, so these questions need no Korean overlay.
 *
 * Identity: a question is its normalised English stem. Re-running with the same input keeps every id and adds
 * nothing; a question whose stem is new gets the next number. Ids are never reused or renumbered.
 */
import type { ExamDefinition, Question, QuestionRef } from '../../src/data/types.ts'
import { validateQuestion } from '../../src/bank/validate.ts'
import { lintText } from '../ko-style.ts'
import { MAX_KO_RATIONALE, MAX_REFS, resolveRefs, styleErrors, type Ctx } from './explanations.ts'

export const OWN_SOURCE = {
  name: 'claude-hagwon',
  url: 'https://github.com/imsungbin/claude-hagwon',
  license: 'original',
  author: 'claude-hagwon contributors',
} as const

const FIELDS = new Set(['taskId', 'scenarioId', 'type', 'selectCount', 'stem', 'options', 'correctOptionIds', 'explanation', 'optionRationales', 'refs'])

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** Lower-case, punctuation and spacing removed: two stems that differ only there are the same stem. */
export const normStem = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export type OwnDraft = Omit<Question, 'id'>

export interface OwnCheck {
  drafts: OwnDraft[]
  errors: string[]
  warnings: string[]
  /** urls of chosen refs that have no known title */
  untitled: string[]
}

export interface OwnCtx extends Pick<Ctx, 'exam' | 'ledger' | 'extraTitles'> {
  exam: string
  examDef: ExamDefinition | undefined
  /** normStem(stem.en) -> id, of every bank question that is not one of ours */
  bankStems: Map<string, string>
}

const letterOf = (i: number) => String.fromCharCode(65 + i)

/** Validate one task's file. Writes nothing. */
export function checkOwnFile(ctx: OwnCtx, task: string, raw: unknown): OwnCheck {
  const res: OwnCheck = { drafts: [], errors: [], warnings: [], untitled: [] }
  if (!Array.isArray(raw)) {
    res.errors.push(`${task}: the file must be an array of questions`)
    return res
  }
  if (!/^\d+\.\d+$/.test(task)) res.errors.push(`${task}: file name must be a task id such as 1.1`)
  const seen = new Map<string, number>()
  raw.forEach((x, i) => {
    const at = `${task}[${i}]`
    const err = (m: string) => res.errors.push(`${at}: ${m}`)
    const warn = (m: string) => res.warnings.push(`${at}: ${m}`)
    if (!isObj(x)) return err('not an object')
    for (const k of Object.keys(x)) if (!FIELDS.has(k)) err(`unknown field "${k}" (the tool fills in id, examCode, domainId, source and review)`)
    if (x.taskId !== task) err(`taskId must be "${task}", the file's task`)
    const domainId = `D${task.split('.')[0]}`
    if (ctx.examDef && !ctx.examDef.domains.some((d) => d.id === domainId)) err(`task ${task} has no domain ${domainId} in ${ctx.examDef.code}`)
    if (x.scenarioId !== undefined && ctx.examDef) {
      if (!ctx.examDef.scenarios.length) err(`${ctx.examDef.code} has no scenarios: leave scenarioId out`)
      else if (!ctx.examDef.scenarios.some((s) => s.id === x.scenarioId)) err(`scenarioId "${String(x.scenarioId)}" is not one of: ${ctx.examDef.scenarios.map((s) => s.id).join(', ')}`)
    }

    // shape the writer controls
    const stem = isObj(x.stem) ? x.stem : {}
    const explanation = isObj(x.explanation) ? x.explanation : {}
    const options = Array.isArray(x.options) ? x.options : []
    const key = Array.isArray(x.correctOptionIds) ? x.correctOptionIds : []
    for (const [name, t] of [['stem', stem], ['explanation', explanation]] as const) {
      if (!str(t.en)) err(`${name}.en is required`)
      if (!str(t.ko)) err(`${name}.ko is required`)
    }
    if (options.length < 3 || options.length > 5) err('options must have 3 to 5 items')
    const ids: string[] = []
    options.forEach((o, j) => {
      const t = isObj(o) && isObj(o.text) ? o.text : {}
      if (!isObj(o) || o.id !== letterOf(j)) err(`option ${j + 1} must have id "${letterOf(j)}"`)
      else ids.push(o.id)
      if (!str(t.en)) err(`option ${letterOf(j)} needs text.en`)
      if (!str(t.ko)) err(`option ${letterOf(j)} needs text.ko`)
    })
    for (const lang of ['en', 'ko'] as const) {
      const texts = options.map((o) => (isObj(o) && isObj(o.text) && str(o.text[lang]) ? normStem(o.text[lang]) : '')).filter(Boolean)
      if (new Set(texts).size !== texts.length) err(`two options have the same ${lang} text`)
    }
    if (x.type !== 'single' && x.type !== 'multiple') err('type must be "single" or "multiple"')
    if (!key.length || key.some((k) => !ids.includes(k as string))) err('correctOptionIds must be option ids')
    else if (new Set(key).size !== key.length) err('correctOptionIds repeats an id')
    if (x.type === 'single' && (x.selectCount !== 1 || key.length !== 1)) err('a single-response question needs selectCount 1 and one correct option')
    if (x.type === 'multiple' && (x.selectCount !== key.length || key.length < 2)) err('selectCount must equal the number of correct options (at least 2)')
    if (x.type === 'multiple' && str(stem.ko) && !/\(\d+개 선택\)\s*$/.test(stem.ko.trim())) warn('a multiple-response Korean stem usually ends with "(N개 선택)"')

    // rationales: exactly the wrong options, both languages
    const wrong = ids.filter((id) => !key.includes(id))
    const rat = isObj(x.optionRationales) ? x.optionRationales : {}
    if (x.optionRationales !== undefined && !isObj(x.optionRationales)) err('optionRationales must be an object')
    for (const id of wrong) {
      const r = isObj(rat[id]) ? rat[id] : {}
      if (!str(r.en)) err(`wrong option ${id} needs optionRationales.${id}.en`)
      if (!str(r.ko)) err(`wrong option ${id} needs optionRationales.${id}.ko`)
    }
    for (const id of Object.keys(rat)) if (!wrong.includes(id)) err(`optionRationales.${id} is not a wrong option`)

    // refs
    let refs: QuestionRef[] = []
    if (!Array.isArray(x.refs) || x.refs.some((r) => typeof r !== 'string')) err('refs must be a list of fact ids')
    else if (!x.refs.length) err('refs: give at least one fact the question rests on')
    else if (x.refs.length > MAX_REFS) err(`refs has ${x.refs.length} fact ids, at most ${MAX_REFS}`)
    else {
      const r = resolveRefs({ ...ctx, questions: new Map() }, task, x.refs as string[], err)
      refs = r.refs
      res.untitled.push(...r.untitled)
    }

    // text rules (the same as explanation batches)
    const ownEn = [stem.en, ...options.map((o) => (isObj(o) && isObj(o.text) ? o.text.en : ''))].filter(str).join('\n')
    const ownKo = [stem.ko, ...options.map((o) => (isObj(o) && isObj(o.text) ? o.text.ko : ''))].filter(str).join('\n')
    const check = (where: string, text: unknown, ko: boolean, prose: boolean) => {
      if (!str(text)) return
      for (const m of styleErrors(text, ko, prose ? (ko ? ownKo : ownEn) : '')) {
        // the Korean register rule is for explanations and rationales; stems and options follow the bank's wording
        if (!prose && m.startsWith('wrong register')) continue
        err(`${where} ${m}`)
      }
      if (ko) for (const f of lintText(text)) warn(`${where} [${f.rule}] ${f.match}`)
    }
    check('stem.en', stem.en, false, false)
    check('stem.ko', stem.ko, true, false)
    options.forEach((o, j) => {
      const t = isObj(o) && isObj(o.text) ? o.text : {}
      check(`option ${letterOf(j)} en`, t.en, false, false)
      check(`option ${letterOf(j)} ko`, t.ko, true, false)
    })
    check('explanation.en', explanation.en, false, true)
    check('explanation.ko', explanation.ko, true, true)
    for (const id of wrong) {
      const r = isObj(rat[id]) ? rat[id] : {}
      check(`optionRationales.${id}.en`, r.en, false, true)
      check(`optionRationales.${id}.ko`, r.ko, true, true)
      if (str(r.ko) && [...r.ko.trim()].length > MAX_KO_RATIONALE) err(`optionRationales.${id}.ko has ${[...r.ko.trim()].length} characters, at most ${MAX_KO_RATIONALE}`)
      if (str(r.en) && r.en.length > 300) warn(`optionRationales.${id}.en has ${r.en.length} characters; keep it to one or two short sentences`)
    }

    // duplicates
    if (str(stem.en)) {
      const n = normStem(stem.en)
      const bank = ctx.bankStems.get(n)
      if (bank) err(`the stem repeats ${bank}`)
      const first = seen.get(n)
      if (first !== undefined) err(`the stem repeats question ${first + 1} of this file`)
      else seen.set(n, i)
    }

    const draft: OwnDraft = {
      examCode: ctx.examDef?.code ?? ctx.exam.toUpperCase(),
      domainId,
      taskId: task,
      ...(x.scenarioId !== undefined ? { scenarioId: x.scenarioId as string } : {}),
      type: x.type as Question['type'],
      selectCount: x.selectCount as number,
      stem: { en: String(stem.en ?? '').trim(), ko: String(stem.ko ?? '').trim() },
      options: options.map((o, j) => {
        const t = isObj(o) && isObj(o.text) ? o.text : {}
        return { id: letterOf(j), text: { en: String(t.en ?? '').trim(), ko: String(t.ko ?? '').trim() } }
      }),
      correctOptionIds: key as string[],
      explanation: { en: String(explanation.en ?? '').trim(), ko: String(explanation.ko ?? '').trim() },
      optionRationales: Object.fromEntries(
        wrong.map((id) => {
          const r = isObj(rat[id]) ? rat[id] : {}
          return [id, { en: String(r.en ?? '').trim(), ko: String(r.ko ?? '').trim() }]
        }),
      ),
      refs,
      source: { ...OWN_SOURCE },
      review: { status: 'verified' },
    }
    // the bank contract, with a placeholder id
    if (!res.errors.some((e) => e.startsWith(at))) for (const p of validateQuestion({ id: `${ctx.exam}-own-0000`, ...draft }, ctx.examDef)) err(`bank contract: ${p}`)
    res.drafts.push(draft)
  })
  return res
}

export interface OwnResult {
  questions: Question[]
  added: string[]
  updated: string[]
  unchanged: string[]
  removed: string[]
  /** existing questions of tasks in the input that the input no longer contains (kept unless `prune`) */
  orphans: string[]
  errors: string[]
}

const idNumber = (id: string) => Number(/-own-(\d+)$/.exec(id)?.[1] ?? 0)

/** Key order of the bank files, so the output is byte-stable. */
export function canonicalOwn(q: Question): Question {
  return {
    id: q.id,
    examCode: q.examCode,
    domainId: q.domainId,
    ...(q.taskId !== undefined ? { taskId: q.taskId } : {}),
    ...(q.scenarioId !== undefined ? { scenarioId: q.scenarioId } : {}),
    type: q.type,
    selectCount: q.selectCount,
    stem: { en: q.stem.en, ...(q.stem.ko !== undefined ? { ko: q.stem.ko } : {}) },
    options: q.options.map((o) => ({ id: o.id, text: { en: o.text.en, ...(o.text.ko !== undefined ? { ko: o.text.ko } : {}) } })),
    correctOptionIds: [...q.correctOptionIds],
    explanation: { en: q.explanation.en, ...(q.explanation.ko !== undefined ? { ko: q.explanation.ko } : {}) },
    ...(q.optionRationales
      ? { optionRationales: Object.fromEntries(Object.entries(q.optionRationales).map(([k, t]) => [k, { en: t.en, ...(t.ko !== undefined ? { ko: t.ko } : {}) }])) }
      : {}),
    ...(q.refs?.length ? { refs: q.refs.map((r) => ({ url: r.url, title: r.title })) } : {}),
    source: { name: q.source.name, url: q.source.url, license: q.source.license, author: q.source.author, ...(q.source.originalId ? { originalId: q.source.originalId } : {}) },
    review: { status: q.review.status, ...(q.review.notes ? { notes: q.review.notes } : {}) },
  }
}

/**
 * Merge checked drafts (in input order) into the existing own questions. A draft whose normalised English stem
 * matches an existing question keeps that question's id; others get the next number. With `prune`, existing
 * questions of the tasks present in the input that the input no longer contains are dropped.
 */
export function mergeOwn(exam: string, existing: Question[], drafts: OwnDraft[], prune = false): OwnResult {
  const res: OwnResult = { questions: [], added: [], updated: [], unchanged: [], removed: [], orphans: [], errors: [] }
  const byStem = new Map(existing.map((q) => [normStem(q.stem.en), q]))
  let next = Math.max(0, ...existing.map((q) => idNumber(q.id))) + 1
  const out = new Map(existing.map((q) => [q.id, q]))
  const matched = new Set<string>()
  for (const d of drafts) {
    const prior = byStem.get(normStem(d.stem.en))
    if (prior) {
      if (matched.has(prior.id)) { res.errors.push(`two questions in the input have the stem of ${prior.id}`); continue }
      matched.add(prior.id)
      const q = canonicalOwn({ id: prior.id, ...d })
      if (JSON.stringify(q) === JSON.stringify(canonicalOwn(prior))) res.unchanged.push(prior.id)
      else res.updated.push(prior.id)
      out.set(prior.id, q)
    } else {
      const id = `${exam}-own-${String(next++).padStart(4, '0')}`
      out.set(id, canonicalOwn({ id, ...d }))
      matched.add(id)
      res.added.push(id)
    }
  }
  const tasks = new Set(drafts.map((d) => d.taskId))
  for (const q of existing) {
    if (matched.has(q.id) || !q.taskId || !tasks.has(q.taskId)) continue
    if (prune) { out.delete(q.id); res.removed.push(q.id) } else res.orphans.push(q.id)
  }
  res.questions = [...out.values()].sort((a, b) => idNumber(a.id) - idNumber(b.id))
  return res
}
