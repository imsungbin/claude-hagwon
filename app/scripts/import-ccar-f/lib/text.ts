/** Text helpers shared by the source parsers. */

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rarr: '→', larr: '←', harr: '↔', rArr: '⇒', mdash: '—', ndash: '–', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', times: '×', le: '≤', ge: '≥', ne: '≠',
  middot: '·', bull: '•', check: '✓', cross: '✗', minus: '−', deg: '°', asymp: '≈',
}

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[A-Za-z]+);/g, (m, e: string) => {
    if (e.startsWith('#x')) return String.fromCodePoint(parseInt(e.slice(2), 16))
    if (e.startsWith('#')) return String.fromCodePoint(parseInt(e.slice(1), 10))
    return ENTITIES[e] ?? m
  })
}

/**
 * Convert the small inline-HTML subset used in the sources to the Markdown subset
 * used across the bank (`code`, **bold**, *italic*, line breaks). Wording is unchanged.
 * Unknown tags are reported so the caller can flag them.
 */
export function htmlToMd(s: string, unknownTags?: Set<string>): string {
  let out = s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(?:strong|b)>/gi, '**')
    .replace(/<\/?(?:em|i)>/gi, '*')
    .replace(/<code>([\s\S]*?)<\/code>/gi, (_m, c: string) => '`' + c + '`')
    .replace(/<\/?p>/gi, '\n')
  out = out.replace(/<\/?([a-zA-Z][\w-]*)(?:\s[^>]*)?>/g, (_m, tag: string) => {
    unknownTags?.add(tag.toLowerCase())
    return ''
  })
  out = decodeEntities(out)
  return tidy(out)
}

/** Collapse runs of blank lines and trim; keep single line breaks. */
export function tidy(s: string): string {
  return s
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Join Markdown soft-wrapped lines (source line breaks inside a paragraph) with spaces. */
export function unwrapMd(lines: string[]): string {
  const paras: string[] = []
  let cur: string[] = []
  let inFence = false
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '')
    if (line.trim().startsWith('```')) {
      inFence = !inFence
      cur.push(line)
      continue
    }
    if (inFence) { cur.push(line); continue }
    if (line.trim() === '') {
      if (cur.length) paras.push(joinPara(cur))
      cur = []
      continue
    }
    cur.push(line)
  }
  if (cur.length) paras.push(joinPara(cur))
  return paras.join('\n\n').trim()
}

function joinPara(lines: string[]): string {
  if (lines.some((l) => l.trim().startsWith('```'))) return lines.join('\n')
  // Keep list items / quotes on their own lines.
  const out: string[] = []
  for (const l of lines) {
    const t = l.trim()
    if (out.length && !/^([-*+] |\d+[.)] |> |\|)/.test(t)) out[out.length - 1] += ' ' + t
    else out.push(t)
  }
  return out.join('\n')
}

/** Normalization used for duplicate detection only. */
export function normForDedupe(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[`*_~"'“”‘’()[\]{}<>]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const STOP = new Set('a an the of to and or in on for is are be with that this it its as at by from what which your you'.split(' '))

export function tokens(s: string): Set<string> {
  return new Set(normForDedupe(s).split(' ').filter((t) => t && !STOP.has(t)))
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0
  let inter = 0
  for (const t of a) if (b.has(t)) inter++
  return inter / (a.size + b.size - inter)
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
