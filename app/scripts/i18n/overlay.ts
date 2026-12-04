/**
 * Korean translation overlays for the question banks.
 *
 * Translators never edit questions.*.json. Each translator writes one overlay file,
 * src/content/<exam>/i18n/ko/chunk-<k>.json, and merge-translations.ts folds the overlays in as `ko` fields.
 * Every script takes `--exam <code-lower>` (e.g. `ccao-f`); the default is `ccar-f`.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ExamDefinition, Question } from '../../src/data/types.ts'

/** One translated question. Every key in `options` must be one of the question's option ids (all of them). */
export interface KoOverlayEntry {
  stem: string
  options: Record<string, string>
  explanation: string
  /** Required exactly when the question has optionRationales: one entry per rationale key. */
  optionRationales?: Record<string, string>
  /**
   * Optional reviewer corrections of the question's domain / task mapping. `domainId` must be a domain of the exam;
   * `taskId` ("n.m") must belong to the resulting domain. Changing the domain of a question that has a taskId
   * requires a new taskId too.
   */
  domainId?: string
  taskId?: string
  review: {
    status: 'verified' | 'needs-fix'
    notes?: string
  }
}

/** File format of i18n/ko/chunk-<k>.json: question id → translation. */
export type KoOverlay = Record<string, KoOverlayEntry>

export const APP = resolve(import.meta.dirname, '../..')
export const CONTENT = join(APP, 'src/content')
export const EXAMS_DIR = join(APP, 'src/data/exams')
export const DEFAULT_EXAM = 'ccar-f'

export interface ExamPaths {
  /** Lower-case exam code, e.g. "ccar-f"; also the content directory name. */
  exam: string
  bank: string
  workDir: string
  koDir: string
}

export function examPaths(exam: string = DEFAULT_EXAM): ExamPaths {
  const bank = join(CONTENT, exam)
  return { exam, bank, workDir: join(bank, 'i18n/work'), koDir: join(bank, 'i18n/ko') }
}

/** The CCAR-F paths (the default exam), kept for existing importers of this module. */
export const BANK = examPaths().bank
export const WORK_DIR = examPaths().workDir
export const KO_DIR = examPaths().koDir

/** Validate an `--exam` argument: a lower-case exam code with a content directory. Exits on error. */
export function examArg(value: string | undefined): string {
  const exam = value ?? DEFAULT_EXAM
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(exam) || !existsSync(join(CONTENT, exam))) {
    const known = readdirSync(CONTENT).filter((d) => /^[a-z0-9-]+$/.test(d)).sort()
    console.error(`--exam must be the lower-case code of an exam with content (one of: ${known.join(', ')}); got ${JSON.stringify(exam)}`)
    process.exit(2)
  }
  return exam
}

/** Load the exam definition whose code matches `exam` (case-insensitive) from src/data/exams/*.ts. */
export async function loadExamDefinition(exam: string): Promise<ExamDefinition | undefined> {
  for (const f of readdirSync(EXAMS_DIR).filter((x) => /\.ts$/.test(x) && !x.endsWith('.d.ts')).sort()) {
    const mod = (await import(pathToFileURL(join(EXAMS_DIR, f)).href)) as Record<string, unknown>
    for (const v of Object.values(mod)) {
      const e = v as ExamDefinition
      if (e && typeof e === 'object' && typeof e.code === 'string' && Array.isArray(e.domains) && e.code.toLowerCase() === exam) return e
    }
  }
  return undefined
}

export interface QuestionFile { path: string; slug: string; questions: Question[] }

/**
 * Slug of the questions we write ourselves (`questions.own.json`, scripts/add-own-questions.ts). They carry their
 * Korean in the file, have no overlay and no importer, and are never rewritten by merge-translations.ts.
 */
export const OWN_SLUG = 'own'

/**
 * Question files of an exam's bank, ordered by slug; questions keep their file order. The `own` file is left out
 * unless `includeOwn` is set: translation, overlay and batch tools work on imported questions only.
 */
export function loadQuestionFiles(exam: string = DEFAULT_EXAM, includeOwn = false): QuestionFile[] {
  const { bank } = examPaths(exam)
  return readdirSync(bank)
    .filter((f) => /^questions\.[a-z0-9-]+\.json$/.test(f) && (includeOwn || f !== `questions.${OWN_SLUG}.json`))
    .sort()
    .map((f) => ({
      path: join(bank, f),
      slug: f.replace(/^questions\.|\.json$/g, ''),
      questions: JSON.parse(readFileSync(join(bank, f), 'utf8')) as Question[],
    }))
}

export interface LoadedOverlay { path: string; data: KoOverlay }

export function loadOverlays(only?: string[], exam: string = DEFAULT_EXAM): { overlays: LoadedOverlay[]; errors: string[] } {
  const { koDir } = examPaths(exam)
  const errors: string[] = []
  const overlays: LoadedOverlay[] = []
  if (!existsSync(koDir)) return { overlays, errors }
  const files = readdirSync(koDir).filter((f) => /^chunk-\d+\.json$/.test(f)).sort((a, b) => num(a) - num(b))
  for (const f of files) {
    if (only && !only.includes(f)) continue
    const path = join(koDir, f)
    try {
      const data = JSON.parse(readFileSync(path, 'utf8')) as unknown
      if (!data || typeof data !== 'object' || Array.isArray(data)) errors.push(`${rel(path)}: top level must be an object keyed by question id`)
      else overlays.push({ path, data: data as KoOverlay })
    } catch (e) {
      errors.push(`${rel(path)}: invalid JSON: ${(e as Error).message}`)
    }
  }
  return { overlays, errors }
}

const ENTRY_KEYS = new Set(['stem', 'options', 'explanation', 'optionRationales', 'domainId', 'taskId', 'review'])
const REVIEW_STATUSES = new Set(['verified', 'needs-fix'])

/**
 * Validate overlays against the question bank. Returns readable errors (empty = valid).
 * `exam` (the exam definition) is needed only to check `domainId` overrides.
 */
export function validateOverlays(overlays: LoadedOverlay[], byId: Map<string, Question>, exam?: ExamDefinition): string[] {
  const errors: string[] = []
  const seen = new Map<string, string>()
  for (const { path, data } of overlays) {
    const where = rel(path)
    for (const [id, e] of Object.entries(data)) {
      const err = (m: string) => errors.push(`${where} ${id}: ${m}`)
      const q = byId.get(id)
      if (!q) { err('no question with this id'); continue }
      const prev = seen.get(id)
      if (prev) err(`also translated in ${prev}`)
      seen.set(id, where)
      if (!e || typeof e !== 'object' || Array.isArray(e)) { err('entry must be an object'); continue }
      for (const k of Object.keys(e)) if (!ENTRY_KEYS.has(k)) err(`unknown field "${k}"`)

      text(e.stem, 'stem', err)
      text(e.explanation, 'explanation', err, !q.explanation.en.trim())
      keyed(e.options, 'options', q.options.map((o) => o.id), err)
      const ratKeys = Object.keys(q.optionRationales ?? {})
      if (ratKeys.length) keyed(e.optionRationales, 'optionRationales', ratKeys, err)
      else if (e.optionRationales !== undefined && Object.keys(e.optionRationales).length)
        err('optionRationales given but the question has none')

      mapping(e, q, exam, err)

      if (!e.review || typeof e.review !== 'object') err('review is required')
      else {
        for (const k of Object.keys(e.review)) if (k !== 'status' && k !== 'notes') err(`review: unknown field "${k}"`)
        if (!REVIEW_STATUSES.has(e.review.status)) err(`review.status must be "verified" or "needs-fix", got ${JSON.stringify(e.review.status)}`)
        if (e.review.notes !== undefined && typeof e.review.notes !== 'string') err('review.notes must be a string')
        if (e.review.status === 'needs-fix' && !e.review.notes?.trim()) err('review.notes is required when status is "needs-fix"')
      }
    }
  }
  return errors
}

/** Check the optional domainId / taskId overrides of an entry. */
function mapping(e: KoOverlayEntry, q: Question, exam: ExamDefinition | undefined, err: (m: string) => void): void {
  if (e.domainId === undefined && e.taskId === undefined) return
  if (e.domainId !== undefined) {
    if (typeof e.domainId !== 'string') return err('domainId must be a string')
    if (!exam) return err('domainId given but the exam definition could not be loaded')
    if (!exam.domains.some((d) => d.id === e.domainId)) return err(`domainId "${e.domainId}" is not a domain of ${exam.code} (${exam.domains.map((d) => d.id).join(', ')})`)
  }
  const domainId = e.domainId ?? q.domainId
  if (e.taskId !== undefined) {
    if (typeof e.taskId !== 'string' || !/^\d+\.\d+$/.test(e.taskId)) return err('taskId must look like "1.3"')
    if (/^D\d+$/.test(domainId) && e.taskId.split('.')[0] !== domainId.slice(1)) err(`taskId ${e.taskId} does not belong to domain ${domainId}`)
  } else if (q.taskId !== undefined && /^D\d+$/.test(domainId) && q.taskId.split('.')[0] !== domainId.slice(1)) {
    err(`domainId ${domainId} leaves the question's taskId ${q.taskId} in another domain; give a taskId in ${domainId} too`)
  }
}

function text(v: unknown, field: string, err: (m: string) => void, allowEmpty = false): void {
  if (typeof v !== 'string') err(`${field} must be a string`)
  else if (!allowEmpty && !v.trim()) err(`${field} is empty`)
}

function keyed(v: unknown, field: string, expected: string[], err: (m: string) => void): void {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return err(`${field} must be an object keyed by option id (${expected.join(', ')})`)
  const got = Object.keys(v)
  const missing = expected.filter((k) => !got.includes(k))
  const extra = got.filter((k) => !expected.includes(k))
  if (missing.length) err(`${field} missing ${missing.join(', ')}`)
  if (extra.length) err(`${field} has unknown option id(s) ${extra.join(', ')}`)
  for (const k of got) text((v as Record<string, unknown>)[k], `${field}.${k}`, err)
}

function num(f: string): number {
  return Number(/\d+/.exec(f)?.[0] ?? 0)
}

export function rel(p: string): string {
  return relative(process.cwd(), p)
}
