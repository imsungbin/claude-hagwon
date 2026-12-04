import type { Question, QuestionOption } from '../data/types'

/**
 * Explanations and rationales from the sources cite options by their ORIGINAL letter
 * ("Option B is wrong because…"). When options are shuffled, those letters no longer
 * match the screen, so the UI shows a note and a mapping.
 */

// English "option B", "answer (C)", "choices A"; Korean "보기 B", "선택지 C", "정답 A"; and a
// bare parenthesized letter "… system prompts (B) don't …", which 200+ bank explanations use.
const CITES =
  /\b(?:options?|answers?|choices?)\s+\(?[A-E]\)?(?![A-Za-z0-9])|(?:보기|선택지|정답|답)\s*\(?[A-E]\)?(?![A-Za-z0-9])|(?<![A-Za-z0-9])\([A-E]\)(?![A-Za-z0-9])/i

export function citesLetters(text: string): boolean {
  return CITES.test(text)
}

/** True when the display order differs from the source order. */
export function isReordered(q: Pick<Question, 'options'>, displayed: readonly QuestionOption[]): boolean {
  return displayed.some((o, i) => o.id !== q.options[i]?.id)
}

/** Original letter → letter on screen, for options whose letter changed. */
export function letterMapping(q: Pick<Question, 'options'>, displayed: readonly QuestionOption[]): { from: string; to: string }[] {
  const letter = (i: number) => String.fromCharCode(65 + i)
  return q.options
    .map((o, i) => ({ from: letter(i), to: letter(displayed.findIndex((d) => d.id === o.id)) }))
    .filter((m) => m.from !== m.to)
}

// Options that point at other options ("Both B and C", "All of the above") break when
// shuffled, so such questions keep their source order.
const OPTION_REFS =
  /\b(?:all|none|both) of the (?:above|options)\b|\b(?:options?|answers?|choices?)\s+\(?[A-E]\)?(?![A-Za-z0-9])|(?<![\w/.-])[A-E]\s+(?:and|or|&)\s+[A-E](?![\w])/i

export function optionsReferenceLetters(q: Pick<Question, 'options'>): boolean {
  return q.options.some((o) => OPTION_REFS.test(o.text.en) || (o.text.ko !== undefined && OPTION_REFS.test(o.text.ko)))
}
