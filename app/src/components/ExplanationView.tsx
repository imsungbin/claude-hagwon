import { useId } from 'react'
import type { ContentLocale, Question, QuestionOption } from '../data/types'
import { citesLetters, isReordered, letterMapping } from '../bank/letters'
import { m } from '../i18n'
import { pickText } from '../settings/pickText'
import { Localized } from './Localized'

/**
 * The explanation, in the explanation language. Per-option rationales are NOT listed here:
 * QuestionView shows each one under its own option (pass `rationaleLocale`), so they stay
 * right when options are shuffled. When the text cites option letters ("Option B …") and
 * the options on screen are reordered, a note and an original → on-screen letter map appear.
 */
export function ExplanationView({
  question: q,
  options = q.options,
  locale,
  id,
  headingLevel = 3,
}: {
  question: Question
  /** Options in display order. */
  options?: readonly QuestionOption[]
  locale: ContentLocale
  id?: string
  /** Outline level of the "Explanation" heading (drawn as an h3 either way). Practice has no h2 above it. */
  headingLevel?: 2 | 3
}) {
  const uid = useId()
  const headingId = `${uid}-h`
  const shownTexts = [q.explanation, ...Object.values(q.optionRationales ?? {})].map((t) => pickText(t, locale).text)
  const mapping = isReordered(q, options) && shownTexts.some(citesLetters) ? letterMapping(q, options) : []
  return (
    // Not a named region: the result page shows one per question, and sixty landmarks all
    // called "Explanation" only crowd the landmark list. The heading still marks it.
    <section className="explanation" id={id}>
      <h3 id={headingId} aria-level={headingLevel === 3 ? undefined : headingLevel}>
        {m.explanation_heading()}
      </h3>
      <Localized block className="explanation-text" text={q.explanation} locale={locale} />
      {mapping.length > 0 && (
        <aside className="letters-note" role="note">
          <p>{m.explanation_letters_note()}</p>
          <ul aria-label={m.explanation_letters_map_label()}>
            {mapping.map((x) => (
              <li key={x.from}>{m.explanation_letters_map_item(x)}</li>
            ))}
          </ul>
        </aside>
      )}
    </section>
  )
}
