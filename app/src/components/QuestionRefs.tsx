import { useId } from 'react'
import type { QuestionRef } from '../data/types'
import { m } from '../i18n'
import { officialHref, refHost } from '../lib/refs'
import { Icon } from './Icon'

/** A question shows at most this many official pages. */
export const MAX_QUESTION_REFS = 3

/**
 * "공식 문서": the official pages a question rests on, under its explanation (and its concept
 * note's link). Each opens in a new tab and says so to assistive tech; the host is a caption.
 * Renders nothing when the question has none.
 */
export function QuestionRefs({ refs }: { refs: readonly QuestionRef[] | undefined }) {
  const id = useId()
  // Only https links to official sites are shown (the validator already requires it).
  const shown = (refs ?? []).flatMap((r) => {
    const href = officialHref(r.url)
    return href ? [{ ...r, href }] : []
  }).slice(0, MAX_QUESTION_REFS)
  if (shown.length === 0) return null
  return (
    <div className="question-refs">
      <p className="question-refs-title" id={id}>
        {m.note_refs_heading()}
      </p>
      <ul aria-labelledby={id}>
        {shown.map((r) => (
          <li key={r.url}>
            <a href={r.href} target="_blank" rel="noopener noreferrer">
              <span lang="en">{r.title}</span>
              <Icon name="external" size={16} />
              <span className="visually-hidden"> ({m.common_opens_new_tab()})</span>
            </a>
            <span className="ref-host">{refHost(r.url)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
