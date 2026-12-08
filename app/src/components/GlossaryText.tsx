import { Fragment, useId, useRef, useState } from 'react'
import type { ContentLocale } from '../data/types'
import { glossaryParts } from '../glossary/load'
import type { GlossaryEntry } from '../glossary/parse'
import { m, useUiLocale } from '../i18n'

export interface GlossaryContext {
  examCode: string
  locale: ContentLocale
}

/** Plain text only: the Markdown renderer keeps code and links outside this component. */
export function GlossaryText({ text, glossary }: { text: string; glossary: GlossaryContext }) {
  return glossaryParts(glossary.examCode, text).map((part, i) => part.entry
    ? <GlossaryTerm key={i} text={part.text} entry={part.entry} locale={glossary.locale} />
    : <Fragment key={i}>{part.text}</Fragment>)
}

function GlossaryTerm({ text, entry, locale }: { text: string; entry: GlossaryEntry; locale: ContentLocale }) {
  const id = useId()
  const close = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const ui = useUiLocale()
  return (
    <>
      <button type="button" className="glossary-term" lang={ui} popoverTarget={id} aria-haspopup="dialog" aria-expanded={open} aria-controls={id} aria-label={m.glossary_define({ term: text })}>
        <span lang={locale}>{text}</span>
      </button>
      <span
        id={id}
        className="glossary-definition"
        popover="auto"
        role="dialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-definition`}
        lang={locale}
        onToggle={(event) => {
          const shown = event.newState === 'open'
          setOpen(shown)
          if (shown) close.current?.focus({ preventScroll: true })
        }}
      >
        <span className="glossary-definition-title" id={`${id}-title`}>{entry.terms[locale][0]}</span>
        <span className="glossary-definition-text" id={`${id}-definition`}>{entry.definition[locale]}</span>
        <button type="button" ref={close} className="glossary-close" popoverTarget={id} popoverTargetAction="hide" lang={ui}>
          {m.glossary_close()}
        </button>
      </span>
    </>
  )
}
