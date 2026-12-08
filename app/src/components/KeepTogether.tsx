import { Fragment } from 'react'

/**
 * `text` with every occurrence of `keep` set unbreakable, so a line never wraps inside an exam
 * code at its hyphen ("CCAR-" / "F"). Messages stay plain strings; the code is marked here.
 */
export function KeepTogether({ text, keep }: { text: string; keep: string }) {
  return (
    <>
      {text.split(keep).map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="nobr">{keep}</span>}
          {part}
        </Fragment>
      ))}
    </>
  )
}
