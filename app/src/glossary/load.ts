import architect from '../content/ccar-f/i18n/glossary.md?raw'
import associate from '../content/ccao-f/i18n/glossary.md?raw'
import { glossaryMatcher, parseGlossary } from './parse'

/** Bundled with the app. The question/note's exam selects the glossary, never saved settings. */
const matchers = Object.fromEntries(
  Object.entries({ 'CCAR-F': architect, 'CCAO-F': associate }).map(([exam, source]) => [exam, glossaryMatcher(parseGlossary(source))]),
)

export function glossaryParts(examCode: string, text: string) {
  return matchers[examCode]?.(text) ?? [{ text }]
}
