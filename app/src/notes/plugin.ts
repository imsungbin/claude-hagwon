import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { stripFactMarkersFromSource } from '../lib/markdown.ts'
import { NOTE_HEADINGS, NOTE_LOCALES } from './format.ts'
import { notePathParts, parseNoteSource } from './frontmatter.ts'
import { parseNoteBody } from './parse.ts'

/**
 * Build-time data for concept notes (Vite plugin; Node only, never in the browser bundle).
 *
 * - `<note>.md?note-meta` is the note's frontmatter alone (exam, task, locale, title, summary),
 *   so lists and the link under an explanation know every note without downloading bodies.
 *   `notes/load.ts` imports it eagerly with `import.meta.glob`; bodies load lazily as `?note-body`.
 *   A malformed note, or one whose frontmatter disagrees with its path, fails the build.
 * - `<note>.md?note-body` is the whole file with its fact markers removed (reviewer tooling; they
 *   never leave the build). `notes/load.ts` loads it lazily for the note page.
 * - `virtual:exam-tasks` is the exam guides' task lists, read from the one source of truth,
 *   `scripts/notes/tasks.json`, trimmed to what the app shows (id, domain, title, statement).
 */
export const EXAM_TASKS_ID = 'virtual:exam-tasks'
const RESOLVED_TASKS_ID = '\0' + EXAM_TASKS_ID
export const TASKS_FILE = 'scripts/notes/tasks.json'

export interface ExamTaskData {
  id: string
  domainId: string
  title: string
  statement: string
}

/** tasks.json → { examCode: tasks } with only the fields the app uses. Exported for tests. */
export function slimTasks(raw: unknown): Record<string, ExamTaskData[]> {
  if (!raw || typeof raw !== 'object') throw new Error(`${TASKS_FILE}: expected an object`)
  const out: Record<string, ExamTaskData[]> = {}
  for (const [code, list] of Object.entries(raw as Record<string, unknown>)) {
    if (code.startsWith('_')) continue
    if (!Array.isArray(list)) throw new Error(`${TASKS_FILE}: "${code}" must be a list`)
    out[code] = list.map((t: Record<string, unknown>, i) => {
      const { id, domainId, title, statement } = t ?? {}
      if (typeof id !== 'string' || typeof domainId !== 'string' || typeof title !== 'string' || typeof statement !== 'string')
        throw new Error(`${TASKS_FILE}: ${code}[${i}] needs id, domainId, title and statement`)
      return { id, domainId, title, statement }
    })
  }
  return out
}

/** The module a `?note-body` import gets: the note file, fact markers removed. Exported for tests. */
export function noteBodyModule(src: string): string {
  return `export default ${JSON.stringify(stripFactMarkersFromSource(src.replace(/\r\n?/g, '\n')))}`
}

/** Validate the locale, metadata and section contract for either build import. */
export function parseNoteFile(src: string, file: string) {
  const parts = notePathParts(file)
  if (!parts) throw new Error(`${file}: a note lives at content/<exam>/notes/<task>.<locale>.md`)
  const locale = NOTE_LOCALES.find((l) => l === parts.locale)
  if (!locale) throw new Error(`${file}: unsupported note locale ${parts.locale}`)
  const { meta, body } = parseNoteSource(src, file)
  // Reuse the renderer's parser so heading-like text inside code is not a section.
  const headings = parseNoteBody(body).map((section) => section.titleText)
  const expected = NOTE_HEADINGS[locale]
  if (headings.length < 3 || headings.length > 4 || headings.some((h, i) => h !== expected[i]))
    throw new Error(`${file}: expected ${locale} section headings in order: ${expected.join(', ')}`)
  if (meta.exam.toLowerCase() !== parts.examDir) throw new Error(`${file}: exam ${meta.exam} does not match its folder ${parts.examDir}`)
  if (meta.task !== parts.task) throw new Error(`${file}: task ${meta.task} does not match its file name ${parts.task}`)
  return { meta, locale }
}

export function notesPlugin(): Plugin {
  let root = process.cwd()
  return {
    name: 'concept-notes',
    enforce: 'pre',
    configResolved(config) {
      root = config.root
    },
    resolveId(id) {
      return id === EXAM_TASKS_ID ? RESOLVED_TASKS_ID : undefined
    },
    load(id) {
      if (id === RESOLVED_TASKS_ID) {
        const file = resolve(root, TASKS_FILE)
        this.addWatchFile(file)
        return `export default ${JSON.stringify(slimTasks(JSON.parse(readFileSync(file, 'utf8'))))}`
      }
      const [file, query] = id.split('?')
      if ((query !== 'note-meta' && query !== 'note-body') || !file?.endsWith('.md')) return undefined
      this.addWatchFile(file)
      const src = readFileSync(file, 'utf8')
      const { meta, locale } = parseNoteFile(src, file)
      if (query === 'note-body') return noteBodyModule(src)
      const { exam, task, title, summary } = meta
      return `export default ${JSON.stringify({ exam, task, locale, title, summary })}`
    },
  }
}
