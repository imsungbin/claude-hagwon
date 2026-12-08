import { NOTE_HEADINGS } from './format.ts'
import { parseMarkdown, inlineText, type Block, type Inline } from '../lib/markdown.ts'

/**
 * A concept note's body as sections: one per `##` heading, in file order. Pure (tested).
 * Text before the first `##` (the format has none) is kept as an untitled lead section so a
 * stray paragraph is never lost.
 */

/** Stable ids for the format's sections (anchors, contents and styling hooks). */
export type NoteSectionKind = 'asks' | 'concepts' | 'traps' | 'guide-diff' | 'other'

export interface NoteSection {
  kind: NoteSectionKind
  /** Anchor id, unique within the note: `note-asks`, `note-concepts`, … */
  id: string
  title: Inline[]
  /** Plain heading text (contents list, labels). */
  titleText: string
  blocks: Block[]
}

/** The format's section headings, Korean first; an English note may use the English names. */
const SECTION_KINDS = ['asks', 'concepts', 'traps', 'guide-diff'] as const
const KINDS: Readonly<Record<string, NoteSectionKind>> = Object.fromEntries(
  Object.values(NOTE_HEADINGS).flatMap((headings) => headings.map((heading, i) => [heading, SECTION_KINDS[i]!])),
)

export function parseNoteBody(body: string): NoteSection[] {
  const sections: NoteSection[] = []
  const used = new Set<string>()
  for (const b of parseMarkdown(body, { note: true })) {
    if (b.t === 'h' && b.level === 2) {
      const titleText = inlineText(b.c).trim()
      const kind = KINDS[titleText] ?? 'other'
      let id = kind === 'other' ? `note-section-${sections.length + 1}` : `note-${kind}`
      while (used.has(id)) id += '-2'
      used.add(id)
      sections.push({ kind, id, title: b.c, titleText, blocks: [] })
      continue
    }
    let current = sections.at(-1)
    if (!current) {
      current = { kind: 'other', id: 'note-lead', title: [], titleText: '', blocks: [] }
      used.add(current.id)
      sections.push(current)
    }
    current.blocks.push(b)
  }
  return sections
}

/** Route slug for a task id and back: "1.1" ↔ "1-1" (a dot would read as a file extension). */
export const taskSlug = (task: string) => task.replace('.', '-')
export const slugTask = (slug: string) => (/^\d+-\d+$/.test(slug) ? slug.replace('-', '.') : undefined)
