import { useCallback, useEffect, useState } from 'react'
import type { ExamDefinition, Question } from '../data/types'
import { examDir, getExam } from './exams'
import { isEligible, validateQuestions, type ValidationIssue } from './validate'

/**
 * Question bank loading.
 *
 * Files: `src/content/<exam code lower>/questions.*.json`, each a JSON array of `Question`.
 * They are imported lazily per exam with `import.meta.glob`, validated at runtime, and
 * invalid items are dropped with a console warning. If an exam has no valid questions,
 * dev/test builds fall back to a clearly fake fixture (src/fixtures/).
 */

const contentFiles = import.meta.glob<unknown>('../content/*/questions.*.json', { import: 'default' })

const USE_FIXTURES = import.meta.env.DEV || import.meta.env.MODE === 'test'

/** Dev/test only: production builds never include fixture questions. */
const fixtures: Record<string, () => Promise<Question[]>> = USE_FIXTURES
  ? {
      'ccar-f': () => import('../fixtures/ccar-f').then((m) => m.ccarFFixture),
      'ccao-f': () => import('../fixtures/ccao-f').then((m) => m.ccaoFFixture),
    }
  : {}

export interface Bank {
  exam: ExamDefinition
  /** All valid questions, including `needs-fix` ones (e.g. to show old attempt results). */
  questions: Question[]
  byId: ReadonlyMap<string, Question>
  /** Questions allowed in exams and practice (excludes `review.status === 'needs-fix'`). */
  eligible: Question[]
  origin: 'content' | 'fixture' | 'empty'
  files: string[]
  issues: ValidationIssue[]
}

function dirOf(path: string): string | undefined {
  // "../content/ccar-f/questions.utk.json" → "ccar-f"
  return path.split('/').at(-2)
}

export function buildBank(exam: ExamDefinition, questions: Question[], origin: Bank['origin'], files: string[] = [], issues: ValidationIssue[] = []): Bank {
  const byId = new Map<string, Question>()
  for (const q of questions) {
    if (byId.has(q.id)) {
      console.warn(`[bank] duplicate question id ${q.id}; keeping the first`)
      continue
    }
    byId.set(q.id, q)
  }
  const unique = [...byId.values()]
  return { exam, questions: unique, byId, eligible: unique.filter(isEligible), origin, files, issues }
}

/** One question file: its path (for messages and ordering) and how to fetch it. */
export type BankFile = readonly [path: string, load: () => Promise<unknown>]

/**
 * Load, validate and merge an exam's question files. Exported for tests.
 *
 * Every file is fetched at once (not one after another) and validated as it arrives, so the
 * work is spread over several short tasks; results are merged in the order given, so the bank
 * (and which duplicate id wins) does not depend on which file arrived first.
 *
 * A file that cannot be fetched (network error, missing chunk) rejects the whole load: a bank
 * missing one source would quietly skew every exam, so screens show the load error instead.
 * Invalid items inside a file are dropped with a warning, as before.
 */
export async function loadFiles(exam: ExamDefinition, files: readonly BankFile[], fixture?: () => Promise<Question[]>): Promise<Bank> {
  const loaded = await Promise.all(
    files.map(async ([path, fetchFile]) => {
      let raw: unknown
      try {
        raw = await fetchFile()
      } catch (e) {
        throw new Error(`[bank] ${exam.code}: failed to load ${path}: ${String(e)}`, { cause: e })
      }
      return validateQuestions(raw, exam, path)
    }),
  )
  const paths = files.map(([path]) => path)
  const all: Question[] = []
  const issues: ValidationIssue[] = []
  for (const res of loaded) {
    all.push(...res.valid)
    issues.push(...res.issues)
  }
  if (issues.length) {
    console.warn(`[bank] ${exam.code}: dropped ${issues.length} invalid item(s)`, issues)
  }
  if (all.length > 0) return buildBank(exam, all, 'content', paths, issues)
  if (fixture) return buildBank(exam, await fixture(), 'fixture', [], issues)
  return buildBank(exam, [], 'empty', paths, issues)
}

function load(exam: ExamDefinition): Promise<Bank> {
  const dir = examDir(exam.code)
  const files = Object.keys(contentFiles)
    .filter((p) => dirOf(p) === dir)
    .sort()
    .map((p): BankFile => [p, contentFiles[p]!])
  return loadFiles(exam, files, fixtures[dir])
}

/**
 * Run `load` once per key and share the promise. A rejected load is forgotten, so the next
 * call (a retry, a remount, a later page) starts a fresh one. Exported for tests.
 */
export function memoizeLoad<T>(load: (key: string) => Promise<T>): (key: string) => Promise<T> {
  const cache = new Map<string, Promise<T>>()
  return (key) => {
    let p = cache.get(key)
    if (!p) {
      const pending = load(key)
      cache.set(key, pending)
      pending.catch(() => {
        if (cache.get(key) === pending) cache.delete(key)
      })
      p = pending
    }
    return p
  }
}

const loadCached = memoizeLoad((code) => load(getExam(code)!))

/** The exam's bank, loaded once and shared by every caller; a failed load is retried on the next call. */
export function loadBank(examCode: string): Promise<Bank> {
  const exam = getExam(examCode)
  if (!exam) return Promise.reject(new Error(`Unknown exam ${examCode}`))
  return loadCached(exam.code)
}

export type BankState =
  | { status: 'loading'; bank?: undefined; error?: undefined }
  | { status: 'ready'; bank: Bank; error?: undefined }
  /** The bank could not be fetched or parsed. `retry` loads it again (no page reload needed). */
  | { status: 'error'; bank?: undefined; error: Error; retry: () => void }

const LOADING: BankState = { status: 'loading' }

/**
 * Load an exam's question bank. Always 'loading' during prerender/hydration. On failure the
 * state carries `retry`, which loads again in place (the failed load is not cached).
 * With no exam code it keeps the last settled state.
 */
export function useBank(examCode: string | undefined): BankState {
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  // The last settled load and the request it answers; any other request is still loading.
  const [settled, setSettled] = useState<{ examCode: string; attempt: number; state: BankState } | null>(null)
  useEffect(() => {
    if (!examCode) return
    let alive = true
    const settle = (state: BankState) => alive && setSettled({ examCode, attempt, state })
    loadBank(examCode).then(
      (bank) => settle({ status: 'ready', bank }),
      (error: unknown) => settle({ status: 'error', error: error instanceof Error ? error : new Error(String(error)), retry }),
    )
    return () => {
      alive = false
    }
  }, [examCode, attempt, retry])
  if (!settled) return LOADING
  if (!examCode || (settled.examCode === examCode && settled.attempt === attempt)) return settled.state
  return LOADING
}
