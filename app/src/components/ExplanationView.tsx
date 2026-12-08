import { useId } from 'react'
import type { ContentLocale, Question, QuestionOption } from '../data/types'
import { citesLetters, isReordered, letterMapping } from '../bank/letters'
import { m } from '../i18n'
import type { NoteFrom } from '../notes/from'
import { findNote } from '../notes/load'
import { pickText } from '../settings/pickText'
import { Localized } from './Localized'
import { QuestionRefs } from './QuestionRefs'
import { NoteLink } from './study/NoteLink'

/**
 * The explanation, in the explanation language. Per-option rationales are NOT listed here:
 * QuestionView shows each one under its own option (pass `rationaleLocale`), so they stay
 * right when options are shuffled. When the text cites option letters ("Option B …") and
 * the options on screen are reordered, a note and an original → on-screen letter map appear.
 *
 * Then the next steps, in this order: the question's concept note ("이 개념 보기", when its task
 * has one and `noteFrom` says where the way back leads) and its official pages ("공식 문서", at
 * most 3). The caller puts the source attribution after it. Never used in a running exam.
 */
export function ExplanationView({
  question: q,
  options = q.options,
  locale,
  id,
  headingLevel = 3,
  noteFrom,
}: {
  question: Question
  /** Options in display order. */
  options?: readonly QuestionOption[]
  locale: ContentLocale
  id?: string
  /** Outline level of the "Explanation" heading (drawn as an h3 either way). Practice has no h2 above it. */
  headingLevel?: 2 | 3
  /** Where the note's way back leads; without it no note link is shown. */
  noteFrom?: NoteFrom
}) {
  const uid = useId()
  const headingId = `${uid}-h`
  const shownTexts = [q.explanation, ...Object.values(q.optionRationales ?? {})].map((t) => pickText(t, locale).text)
  const mapping = isReordered(q, options) && shownTexts.some(citesLetters) ? letterMapping(q, options) : []
  const hasNote = !!noteFrom && !!findNote(q.examCode, q.taskId, locale)
  const hasRefs = (q.refs?.length ?? 0) > 0
  return (
    // Not a named region: the result page shows one per question, and sixty landmarks all
    // called "Explanation" only crowd the landmark list. The heading still marks it.
    <section className="explanation" id={id}>
      <h3 id={headingId} aria-level={headingLevel === 3 ? undefined : headingLevel}>
        {m.explanation_heading()}
      </h3>
      <Localized block className="explanation-text" text={q.explanation} locale={locale} glossaryExam={q.examCode} />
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
      {(hasNote || hasRefs) && (
        <div className="explanation-next">
          {hasNote && noteFrom && <NoteLink question={q} locale={locale} from={noteFrom} />}
          <QuestionRefs refs={q.refs} />
        </div>
      )}
    </section>
  )
}
