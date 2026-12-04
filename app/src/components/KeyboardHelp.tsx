import { useId } from 'react'
import { m } from '../i18n'

/** Visible list of exam shortcuts (see useExamKeyboard). */
export function KeyboardHelp({ id }: { id?: string }) {
  const uid = useId()
  return (
    <section className="keyboard-help" id={id} aria-labelledby={`${uid}-h`}>
      <h2 id={`${uid}-h`}>{m.session_keys()}</h2>
      <dl>
        <dt>
          <kbd>N</kbd>
        </dt>
        <dd>{m.session_keys_next()}</dd>
        <dt>
          <kbd>P</kbd>
        </dt>
        <dd>{m.session_keys_prev()}</dd>
        <dt>
          <kbd>F</kbd>
        </dt>
        <dd>{m.session_keys_flag()}</dd>
        <dt>
          <kbd>1</kbd>–<kbd>9</kbd>, <kbd>A</kbd>–<kbd>E</kbd>
        </dt>
        <dd>{m.session_keys_select()}</dd>
        <dt>
          <kbd>?</kbd>
        </dt>
        <dd>{m.session_keys_help()}</dd>
      </dl>
    </section>
  )
}
