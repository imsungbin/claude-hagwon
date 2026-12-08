import type { ContentLocale } from '../data/types'

export interface GlossaryEntry {
  terms: Record<ContentLocale, readonly string[]>
  definition: Record<ContentLocale, string>
  evidence: string
}

/** Only the learner-facing table is data; the surrounding translation guide is not. */
export function parseGlossary(source: string): GlossaryEntry[] {
  const section = source.split('## 학습 용어 정의\n')[1]?.split(/\n## /)[0]
  if (!section) throw new Error('Glossary needs a 학습 용어 정의 section')
  const rows = section.split('\n').filter((line) => line.startsWith('|')).slice(2)
  const seen = new Set<string>()
  const entries = rows.map((line) => {
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim())
    if (cells.length !== 5 || cells.some((cell) => !cell)) throw new Error('Glossary rows need terms, bilingual definitions and evidence')
    const [en, ko, enDefinition, koDefinition, evidence] = cells as [string, string, string, string, string]
    const terms = { en: en.split(' / '), ko: ko.split(' / ') }
    for (const term of new Set([...terms.en, ...terms.ko].map((term) => term.toLocaleLowerCase('en')))) {
      if (seen.has(term)) throw new Error(`Duplicate glossary term: ${term}`)
      seen.add(term)
    }
    return { terms, definition: { en: enDefinition, ko: koDefinition }, evidence }
  })
  if (!entries.length) throw new Error('Glossary definitions must not be empty')
  return entries
}

export interface GlossaryPart {
  text: string
  entry?: GlossaryEntry
}

const escapePattern = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// These feature names also have ordinary English meanings. Preserve their glossary casing.
const FEATURE_NAMES = new Set(['Project', 'Projects', 'Artifact', 'Artifacts', 'Skill', 'Skills', 'Research'])

/** Longest term first, English word boundaries, Korean particles, and original text intact. */
export function glossaryMatcher(entries: readonly GlossaryEntry[]) {
  const byTerm = new Map(entries.flatMap((entry) => [...entry.terms.en, ...entry.terms.ko].map((term) => [term.toLocaleLowerCase('en'), { term, entry }] as const)))
  const aliases = [...byTerm.keys()].sort((a, b) => b.length - a.length).map(escapePattern)
  const pattern = new RegExp(`https?://\\S+|(?<![\\p{L}\\p{N}_])(?:${aliases.join('|')})(?![A-Za-z0-9_])`, 'giu')
  return (text: string): GlossaryPart[] => {
    const parts: GlossaryPart[] = []
    let last = 0
    for (const match of text.matchAll(pattern)) {
      if (match.index > last) parts.push({ text: text.slice(last, match.index) })
      const word = match[0]
      const found = byTerm.get(word.toLocaleLowerCase('en'))
      const entry = found && (!FEATURE_NAMES.has(found.term) || found.term === word) ? found.entry : undefined
      parts.push({ text: word, entry })
      last = match.index + word.length
    }
    if (last < text.length) parts.push({ text: text.slice(last) })
    return parts
  }
}
