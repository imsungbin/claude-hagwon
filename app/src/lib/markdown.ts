/**
 * Tiny, safe Markdown subset for question-bank text. Pure: it builds a small AST, and
 * React renders it (components/Markdown.tsx), so nothing is ever injected as HTML.
 *
 * Supported: `code` spans, **strong**, *em*, fenced ``` code blocks, "- " / "* " and
 * "1. " lists (2+ consecutive lines), paragraphs (blank line) and line breaks.
 * Not supported on purpose: raw HTML, links, images, headings, tables, `_` emphasis.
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

export type Block =
  | { t: 'p'; lines: Inline[][] }
  | { t: 'ul'; items: Inline[][] }
  | { t: 'ol'; start: number; items: Inline[][] }
  | { t: 'pre'; lang: string; v: string }

const PH = '\u0000' // placeholder delimiter for code spans (never in content)

// Opening: preceded by start or a non-word char (not "/", "*", "\"); followed by non-space,
// and not "/" + non-word (rejects "**/ " but allows "**/compact").
// Closing: preceded by a char that is not space, "*" or "/"; followed by end or a char that
// is not ASCII word, "*" or "/".
const STRONG = /(?<=^|[^A-Za-z0-9_*/\\])\*\*(?=[^\s*])(?!\/(?:[^A-Za-z0-9_]|$))(.+?)(?<=[^\s*/])\*\*(?=$|[^A-Za-z0-9_*/])/g
// eslint-disable-next-line no-control-regex -- \u0000 is PH: an emphasis may open on a masked code span
const EM = /(?<=^|[^A-Za-z0-9_*/\\])\*(?=[A-Za-z0-9`\u0000À-￿])([^*\n]+?)(?<=[^\s*/])\*(?=$|[^A-Za-z0-9_*/])/g

export function parseInline(text: string): Inline[] {
  const codes: string[] = []
  const masked = text.replace(/`([^`\n]+)`/g, (_, c: string) => `${PH}${codes.push(c) - 1}${PH}`)
  return spans(masked, codes, true)
}

function spans(s: string, codes: string[], allowStrong: boolean): Inline[] {
  const re = allowStrong ? STRONG : EM
  const out: Inline[] = []
  let last = 0
  re.lastIndex = 0
  for (const m of s.matchAll(re)) {
    const i = m.index ?? 0
    if (i > last) out.push(...afterStrong(s.slice(last, i), codes, allowStrong))
    const inner = m[1] ?? ''
    out.push(allowStrong ? { t: 'strong', c: spans(inner, codes, false) } : { t: 'em', c: restore(inner, codes) })
    last = i + m[0].length
  }
  if (last < s.length) out.push(...afterStrong(s.slice(last), codes, allowStrong))
  return merge(out)
}

/** Text between strong spans still gets em parsing; text between em spans is plain. */
function afterStrong(s: string, codes: string[], strongPass: boolean): Inline[] {
  return strongPass ? spans(s, codes, false) : restore(s, codes)
}

function restore(s: string, codes: string[]): Inline[] {
  const out: Inline[] = []
  const parts = s.split(PH)
  // parts alternate: text, codeIndex, text, codeIndex, ...
  parts.forEach((p, i) => {
    if (i % 2 === 1) out.push({ t: 'code', v: codes[Number(p)] ?? '' })
    else if (p) out.push({ t: 'text', v: p })
  })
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

export function parseMarkdown(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let para: string[] = []
  const flush = () => {
    if (para.length) blocks.push({ t: 'p', lines: para.map(parseInline) })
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
    const list = matchList(lines, i)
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

/** A run of 2+ list lines starting at `i` (so a lone sentence starting with "* " stays text). */
function matchList(lines: string[], i: number): { block: Block; end: number } | undefined {
  for (const re of [UL, OL]) {
    let j = i
    while (j < lines.length && re.test(lines[j]!)) j++
    if (j - i < 2) continue
    const matches = lines.slice(i, j).map((l) => re.exec(l)!)
    if (re === UL) return { block: { t: 'ul', items: matches.map((m) => parseInline(m[1]!)) }, end: j }
    return { block: { t: 'ol', start: Number(matches[0]![1]), items: matches.map((m) => parseInline(m[2]!)) }, end: j }
  }
  return undefined
}

/** Plain text of inline nodes (for detection and tests). */
export function inlineText(nodes: Inline[]): string {
  return nodes.map((n) => (n.t === 'text' || n.t === 'code' ? n.v : inlineText(n.c))).join('')
}
