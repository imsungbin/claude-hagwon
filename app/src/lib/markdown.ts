/**
 * Tiny, safe Markdown subset for question-bank text. Pure: it builds a small AST, and
 * React renders it (components/Markdown.tsx), so nothing is ever injected as HTML.
 *
 * Supported: `code` spans, **strong**, *em*, fenced ``` code blocks, "- " / "* " and
 * "1. " lists (2+ consecutive lines), paragraphs (blank line) and line breaks.
 * Not supported on purpose: raw HTML, links, images, headings, tables, `_` emphasis.
 *
 * Concept notes opt in to three more things with `{ note: true }` (question text never does):
 * `##` / `###` headings, links to other notes (`[과제 1.4](note:1.4)`, no other scheme; inside
 * `**…**` too, never inside a code span), single-line lists, and fact markers (`{f3 f7}`,
 * `{2.1:f4}`) where the format puts them, after a sentence or at the end of a paragraph or
 * item and outside code, are dropped: they are for reviewers, never shown.
 *
 * Why not a CommonMark library: the bank is full of literal asterisks (globs such as
 * `**∕db∕**∕*.sql` outside backticks, "a single * matches…"). CommonMark would turn those
 * into emphasis. These rules are stricter: a delimiter only opens after start/space/
 * punctuation and before a non-space, and only closes before end/space/punctuation, never
 * next to "/" or another "*". Korean particles right after a closing delimiter are allowed.
 */

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'code'; v: string }
  | { t: 'strong'; c: Inline[] }
  | { t: 'em'; c: Inline[] }
  /** Notes only: a link to another note of the same exam. */
  | { t: 'link'; task: string; c: Inline[] }

export type Block =
  | { t: 'p'; lines: Inline[][] }
  | { t: 'ul'; items: Inline[][] }
  | { t: 'ol'; start: number; items: Inline[][] }
  | { t: 'pre'; lang: string; v: string }
  /** Notes only. */
  | { t: 'h'; level: 2 | 3; c: Inline[] }

export interface MarkdownOptions {
  /** Concept-note extensions: headings, `note:` links, one-line lists, fact markers dropped. */
  note?: boolean
}

const PH = '\u0000' // placeholder delimiter for code spans (never in content)
const LINK_PH = '\u0001' // placeholder delimiter for note links (notes only; never in content)

// Opening: preceded by start or a non-word char (not "/", "*", "\"); followed by non-space,
// and not "/" + non-word (rejects "**/ " but allows "**/compact").
// Closing: preceded by a char that is not space, "*" or "/"; followed by end or a char that
// is not ASCII word, "*" or "/".
const STRONG = /(?<=^|[^A-Za-z0-9_*/\\])\*\*(?=[^\s*])(?!\/(?:[^A-Za-z0-9_]|$))(.+?)(?<=[^\s*/])\*\*(?=$|[^A-Za-z0-9_*/])/g
// eslint-disable-next-line no-control-regex -- \u0000 is PH: an emphasis may open on a masked code span
const EM = /(?<=^|[^A-Za-z0-9_*/\\])\*(?=[A-Za-z0-9`\u0000\u0001À-￿])([^*\n]+?)(?<=[^\s*/])\*(?=$|[^A-Za-z0-9_*/])/g

const NOTE_LINK = /\[([^\]\n]+)\]\(note:(\d+\.\d+)\)/g
const FACT = String.raw`(?:\d+\.\d+:)?f\d+`
/**
 * A fact marker where the note format puts one: after a space, and followed by a space (the
 * next sentence) or the end of the paragraph or item. Matched on text whose code spans are
 * masked, so braces inside code always stay.
 */
const FACT_MARKER = new RegExp(String.raw`[ \t]+\{[ \t]*${FACT}(?:[ \t,]+${FACT})*[ \t]*\}(?=[ \t]|$)`, 'g')

interface Masked {
  s: string
  codes: string[]
  links: { task: string; text: string }[]
}

const maskCode = (text: string, codes: string[]) => text.replace(/`([^`\n]+)`/g, (_, c: string) => `${PH}${codes.push(c) - 1}${PH}`)
// eslint-disable-next-line no-control-regex -- PH delimits masked code spans
const unmaskCode = (s: string, codes: readonly string[]) => s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => `\`${codes[Number(i)] ?? ''}\``)

/** Text without its fact markers (outside code spans, in a legal position only). */
export function stripFactMarkers(text: string): string {
  const codes: string[] = []
  return unmaskCode(maskCode(text, codes).replace(FACT_MARKER, '').replace(/[ \t]+$/, ''), codes)
}

/**
 * A whole note file without its fact markers: `stripFactMarkers` on every line outside fenced
 * code (fences are left exactly as written). The notes build step serves note text through this,
 * so markers never reach a bundle or a prerendered page.
 */
export function stripFactMarkersFromSource(src: string): string {
  let fenced = false
  return src
    .split('\n')
    .map((line) => {
      if (FENCE.test(line)) {
        fenced = !fenced
        return line
      }
      return fenced ? line : stripFactMarkers(line)
    })
    .join('\n')
}

export function parseInline(text: string, opts: MarkdownOptions = {}): Inline[] {
  const m: Masked = { s: '', codes: [], links: [] }
  m.s = maskCode(text, m.codes)
  if (opts.note) {
    // Code is masked first: a marker or a link inside a code span is code, shown as written.
    m.s = m.s
      .replace(FACT_MARKER, '')
      .replace(/[ \t]+$/, '')
      .replace(NOTE_LINK, (_, label: string, task: string) => `${LINK_PH}${m.links.push({ task, text: label }) - 1}${LINK_PH}`)
  }
  return spans(m.s, m, true)
}

function spans(s: string, m: Masked, allowStrong: boolean): Inline[] {
  const re = allowStrong ? STRONG : EM
  const out: Inline[] = []
  let last = 0
  re.lastIndex = 0
  for (const x of s.matchAll(re)) {
    const i = x.index ?? 0
    if (i > last) out.push(...afterStrong(s.slice(last, i), m, allowStrong))
    const inner = x[1] ?? ''
    out.push(allowStrong ? { t: 'strong', c: spans(inner, m, false) } : { t: 'em', c: restore(inner, m) })
    last = i + x[0].length
  }
  if (last < s.length) out.push(...afterStrong(s.slice(last), m, allowStrong))
  return merge(out)
}

/** Text between strong spans still gets em parsing; text between em spans is plain. */
function afterStrong(s: string, m: Masked, strongPass: boolean): Inline[] {
  return strongPass ? spans(s, m, false) : restore(s, m)
}

/** Masked text back to nodes: code spans, note links (their label parsed in turn), plain text. */
function restore(s: string, m: Masked): Inline[] {
  const out: Inline[] = []
  // eslint-disable-next-line no-control-regex -- PH and LINK_PH delimit masked code spans and links
  for (const part of s.split(/(\u0000\d+\u0000|\u0001\d+\u0001)/)) {
    if (!part) continue
    const n = Number(part.slice(1, -1))
    if (part[0] === PH) out.push({ t: 'code', v: m.codes[n] ?? '' })
    else if (part[0] === LINK_PH) {
      const link = m.links[n]
      if (link) out.push({ t: 'link', task: link.task, c: spans(link.text, { ...m, links: [] }, true) })
    } else out.push({ t: 'text', v: part })
  }
  return out
}

function merge(list: Inline[]): Inline[] {
  const out: Inline[] = []
  for (const n of list) {
    const prev = out[out.length - 1]
    if (n.t === 'text' && prev?.t === 'text') prev.v += n.v
    else out.push(n)
  }
  return out
}

const FENCE = /^\s*```\s*([\w+-]*)\s*$/
const UL = /^\s*[-*+]\s+(.*)$/
const OL = /^\s*(\d{1,3})[.)]\s+(.*)$/

const HEADING = /^(#{2,3})\s+(.+?)\s*#*\s*$/

export function parseMarkdown(text: string, opts: MarkdownOptions = {}): Block[] {
  const note = opts.note === true
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let para: string[] = []
  const inline = (l: string) => parseInline(l, opts)
  const flush = () => {
    const kept = para.map((l) => (note ? stripFactMarkers(l) : l)).filter((l) => l.trim() !== '')
    if (kept.length) blocks.push({ t: 'p', lines: kept.map((l) => parseInline(l, opts)) })
    para = []
  }
  let i = 0
  while (i < lines.length) {
    const line = lines[i]!
    const fence = FENCE.exec(line)
    if (fence) {
      const body: string[] = []
      let j = i + 1
      while (j < lines.length && !FENCE.test(lines[j]!)) body.push(lines[j++]!)
      if (j < lines.length) {
        flush()
        blocks.push({ t: 'pre', lang: fence[1] ?? '', v: body.join('\n') })
        i = j + 1
        continue
      }
      // Unclosed fence: treat as text.
    }
    if (line.trim() === '') {
      flush()
      i++
      continue
    }
    const heading = note ? HEADING.exec(line) : null
    if (heading) {
      flush()
      blocks.push({ t: 'h', level: heading[1]!.length === 2 ? 2 : 3, c: inline(heading[2]!) })
      i++
      continue
    }
    const list = matchList(lines, i, note ? 1 : 2, inline)
    if (list) {
      flush()
      blocks.push(list.block)
      i = list.end
      continue
    }
    para.push(line)
    i++
  }
  flush()
  return blocks
}

/**
 * A run of list lines starting at `i`: at least 2 in question text (so a lone sentence starting
 * with "* " stays text), 1 in notes, whose bullets are always lists.
 */
function matchList(lines: string[], i: number, min: number, inline: (l: string) => Inline[]): { block: Block; end: number } | undefined {
  for (const re of [UL, OL]) {
    let j = i
    while (j < lines.length && re.test(lines[j]!)) j++
    if (j - i < min) continue
    const matches = lines.slice(i, j).map((l) => re.exec(l)!)
    if (re === UL) return { block: { t: 'ul', items: matches.map((m) => inline(m[1]!)) }, end: j }
    return { block: { t: 'ol', start: Number(matches[0]![1]), items: matches.map((m) => inline(m[2]!)) }, end: j }
  }
  return undefined
}

/** Plain text of inline nodes (for detection and tests). */
export function inlineText(nodes: Inline[]): string {
  return nodes.map((n) => (n.t === 'text' || n.t === 'code' ? n.v : inlineText(n.c))).join('')
}
