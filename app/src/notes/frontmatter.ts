/**
 * Concept-note frontmatter. Pure (its one import, lib/markdown.ts, is pure too): the Vite plugin (notes/plugin.ts) runs it
 * at build time to give the app every note's title and summary without its body, and the
 * note page runs it on the body it loads.
 *
 * The format (app/scripts/notes/README.md) is flat YAML with exactly these keys:
 *
 *   ---
 *   exam: CCAR-F
 *   task: "1.1"
 *   title: 에이전트 루프와 `stop_reason`
 *   summary: 루프는 `stop_reason`으로 돌고 멈춰요.
 *   refs:
 *     - url: https://platform.claude.com/docs/en/…
 *       title: Handling stop reasons
 *   ---
 *
 * Only that subset is read: `key: value` lines (values plain, "double" or 'single' quoted) and
 * one list of `url`/`title` maps under `refs`. Anything else is an error, so a malformed note
 * fails the build instead of rendering half a page.
 */

import { stripFactMarkers } from '../lib/markdown.ts'

export interface NoteRef {
  url: string
  title: string
}

export interface NoteMeta {
  exam: string
  task: string
  title: string
  summary: string
  refs: NoteRef[]
}

export interface NoteSource {
  meta: NoteMeta
  /** The Markdown after the closing `---`. */
  body: string
}

const FENCE = /^---\s*$/

function unquote(raw: string, where: string): string {
  const v = raw.trim()
  if (v.startsWith('"')) {
    if (!v.endsWith('"') || v.length < 2) throw new Error(`${where}: unterminated "string"`)
    return JSON.parse(v) as string
  }
  if (v.startsWith("'")) {
    if (!v.endsWith("'") || v.length < 2) throw new Error(`${where}: unterminated 'string'`)
    return v.slice(1, -1).replace(/''/g, "'")
  }
  return v
}

/** `key: value` → [key, value]; the value may itself contain ": ". */
function pair(line: string, where: string): [string, string] {
  const m = /^([A-Za-z_][\w-]*):(?:\s+(.*))?$/.exec(line)
  if (!m) throw new Error(`${where}: expected "key: value", got "${line}"`)
  return [m[1]!, m[2] ?? '']
}

/** Split a note file into its metadata and body. Throws with a readable message when malformed. */
export function parseNoteSource(src: string, file = 'note'): NoteSource {
  const lines = src.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  if (!FENCE.test(lines[0] ?? '')) throw new Error(`${file}: must start with a --- frontmatter line`)
  const end = lines.findIndex((l, i) => i > 0 && FENCE.test(l))
  if (end < 0) throw new Error(`${file}: frontmatter is not closed with ---`)

  const fields: Record<string, string> = {}
  const refs: NoteRef[] = []
  let inRefs = false
  let ref: Partial<NoteRef> | null = null
  const closeRef = (where: string) => {
    if (!ref) return
    if (!ref.url || !ref.title) throw new Error(`${where}: each ref needs url and title`)
    refs.push({ url: ref.url, title: ref.title })
    ref = null
  }

  for (let i = 1; i < end; i++) {
    const line = lines[i]!
    const where = `${file}:${i + 1}`
    if (!line.trim() || line.trimStart().startsWith('#')) continue
    const indented = /^\s/.test(line)
    if (!indented) {
      closeRef(where)
      const [key, value] = pair(line, where)
      inRefs = key === 'refs'
      if (inRefs) {
        if (value.trim() && value.trim() !== '[]') throw new Error(`${where}: refs must be a list on the following lines`)
        continue
      }
      if (key in fields) throw new Error(`${where}: duplicate key "${key}"`)
      fields[key] = unquote(value, where)
      continue
    }
    if (!inRefs) throw new Error(`${where}: unexpected indented line`)
    const item = /^\s*-\s+(.*)$/.exec(line)
    if (item) {
      closeRef(where)
      ref = {}
    } else if (!ref) throw new Error(`${where}: a ref must start with "- "`)
    const [key, value] = pair((item ? item[1]! : line).trim(), where)
    if (key !== 'url' && key !== 'title') throw new Error(`${where}: unknown ref key "${key}"`)
    ref![key] = unquote(value, where)
  }
  closeRef(file)

  for (const key of Object.keys(fields))
    if (!['exam', 'task', 'title', 'summary'].includes(key)) throw new Error(`${file}: unknown key "${key}"`)
  for (const key of ['exam', 'task', 'title', 'summary'] as const)
    if (!fields[key]?.trim()) throw new Error(`${file}: "${key}" is required`)
  if (!/^\d+\.\d+$/.test(fields.task!)) throw new Error(`${file}: task must look like "1.1"`)

  return {
    // The validator rejects fact markers in the title and summary; should one slip through, it
    // is still never shown (both are rendered wherever a note is listed or linked).
    meta: { exam: fields.exam!, task: fields.task!, title: stripFactMarkers(fields.title!), summary: stripFactMarkers(fields.summary!), refs },
    body: lines.slice(end + 1).join('\n'),
  }
}

/** Where a note file lives: `…/content/<exam>/notes/<task>.<locale>.md` → its parts. */
export function notePathParts(path: string): { examDir: string; task: string; locale: string } | undefined {
  const m = /(?:^|\/)content\/([^/]+)\/notes\/(\d+\.\d+)\.([a-z]{2})\.md$/.exec(path.replace(/\\/g, '/').split('?')[0]!)
  return m ? { examDir: m[1]!, task: m[2]!, locale: m[3]! } : undefined
}
