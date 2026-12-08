import type { ContentLocale } from '../data/types'
import { NOTE_LOCALES } from './format'
import { getExam } from '../bank/exams'
import { parseNoteSource, type NoteMeta } from './frontmatter'
import { parseNoteBody, type NoteSection } from './parse'

/**
 * Concept notes: one per exam-guide task, `src/content/<exam>/notes/<task>.<locale>.md`
 * (format: app/scripts/notes/README.md). Any subset may exist; a task without a file simply
 * has no note yet.
 *
 * - Every note's frontmatter is in the bundle (`?note-meta`, see notes/plugin.ts): small, and
 *   what lists and the link under an explanation need.
 * - A body loads on demand (`?note-body`: the file with its fact markers removed at build time),
 *   for the note page's route loader.
 */

export interface NoteEntry {
  exam: string
  task: string
  locale: ContentLocale
  title: string
  summary: string
}

const metaFiles = import.meta.glob<NoteEntry>('../content/*/notes/*.md', { query: '?note-meta', import: 'default', eager: true })
const bodyFiles = import.meta.glob<string>('../content/*/notes/*.md', { query: '?note-body', import: 'default' })

const LOCALES: readonly ContentLocale[] = NOTE_LOCALES

/** examCode → task → locale → entry. */
const INDEX: ReadonlyMap<string, ReadonlyMap<string, Partial<Record<ContentLocale, NoteEntry & { path: string }>>>> = (() => {
  const index = new Map<string, Map<string, Partial<Record<ContentLocale, NoteEntry & { path: string }>>>>()
  for (const [path, entry] of Object.entries(metaFiles)) {
    const code = getExam(entry.exam)?.code
    if (!code || !LOCALES.includes(entry.locale)) continue
    const byTask = index.get(code) ?? new Map()
    index.set(code, byTask)
    byTask.set(entry.task, { ...byTask.get(entry.task), [entry.locale]: { ...entry, exam: code, path } })
  }
  return index
})()

export interface PickedNote<T> {
  note: T
  /** The language actually shown. */
  locale: ContentLocale
  /** The wanted language has no note; the other one is shown. */
  isFallback: boolean
}

function pick<T>(byLocale: Partial<Record<ContentLocale, T>>, want: ContentLocale): PickedNote<T> | undefined {
  const own = byLocale[want]
  if (own) return { note: own, locale: want, isFallback: false }
  const other = LOCALES.find((l) => l !== want && byLocale[l])
  return other ? { note: byLocale[other]!, locale: other, isFallback: true } : undefined
}

/** The note for a task in the wanted language, else in the other one (marked as a fallback). */
export function findNote(examCode: string, taskId: string | undefined, want: ContentLocale): PickedNote<NoteEntry> | undefined {
  const code = getExam(examCode)?.code
  const byLocale = code && taskId ? INDEX.get(code)?.get(taskId) : undefined
  return byLocale ? pick(byLocale, want) : undefined
}

/** Task ids that have a note, for one exam. */
export function notedTasks(examCode: string): ReadonlySet<string> {
  const code = getExam(examCode)?.code
  return new Set(code ? INDEX.get(code)?.keys() : [])
}

/** A note's source files by language (what the route loader returns; small and serializable). */
export type NoteFiles = Partial<Record<ContentLocale, string>>

/**
 * Files already fetched (or received with a prerendered page), by `<exam>/<task>`. A note page
 * re-rendered while its loader runs again (the router reloads on a UI language switch) reads
 * them here, so the note never blanks out.
 */
const filesSeen = new Map<string, NoteFiles>()

/** Remember a note's files (the page does this with what it was given), and read them back. */
export function rememberNoteFiles(examCode: string, taskId: string, files: NoteFiles): void {
  filesSeen.set(`${examCode}/${taskId}`, files)
}

export function rememberedNoteFiles(examCode: string, taskId: string): NoteFiles | undefined {
  return filesSeen.get(`${examCode}/${taskId}`)
}

/** Fetch a task's note files (every language there is). Undefined when the task has no note. */
export async function loadNoteFiles(examCode: string, taskId: string): Promise<NoteFiles | undefined> {
  const code = getExam(examCode)?.code
  const byLocale = code ? INDEX.get(code)?.get(taskId) : undefined
  if (!code || !byLocale) return undefined
  const seen = rememberedNoteFiles(code, taskId)
  if (seen) return seen
  const out: NoteFiles = {}
  await Promise.all(
    LOCALES.map(async (l) => {
      const path = byLocale[l]?.path
      const load = path ? bodyFiles[path] : undefined
      if (load) out[l] = await load()
    }),
  )
  rememberNoteFiles(code, taskId, out)
  return out
}

export interface Note {
  meta: NoteMeta
  sections: NoteSection[]
}

/** Parse one of the loaded files in the wanted language (or the other, as a fallback). */
export function readNote(files: NoteFiles, want: ContentLocale): PickedNote<Note> | undefined {
  const picked = pick(files, want)
  if (!picked) return undefined
  const { meta, body } = parseNoteSource(picked.note)
  return { ...picked, note: { meta, sections: parseNoteBody(body) } }
}
