import { useEffect, useId, useRef, type ReactNode } from 'react'
import { m } from '../i18n'
import { Icon } from './Icon'

/**
 * In-page confirmation (no window.confirm). Rendered inline as an alertdialog region;
 * focus moves to Cancel on open and returns to the opener on close. Escape cancels.
 * `modal`: shown centred over a scrim. The caller must make the rest of the page `inert`
 * while it is open (the exam session does), so focus cannot leave the panel.
 */
export function ConfirmPanel({
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
  tone = 'default',
  modal = false,
}: {
  title: ReactNode
  description: ReactNode
  confirmLabel: ReactNode
  onConfirm: () => void
  onCancel: () => void
  tone?: 'default' | 'danger'
  modal?: boolean
}) {
  const uid = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    cancelRef.current?.focus()
    return () => {
      if (opener && document.contains(opener)) opener.focus()
    }
  }, [])
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- an alertdialog closes on Escape from any of its controls (APG dialog pattern)
    <section
      className="confirm-panel"
      data-tone={tone}
      data-modal={modal ? 'true' : undefined}
      role="alertdialog"
      aria-modal={modal}
      aria-labelledby={`${uid}-t`}
      aria-describedby={`${uid}-d`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onCancel()
        }
      }}
    >
      <h2 id={`${uid}-t`}>
        {tone === 'danger' && <Icon name="alert" />}
        {title}
      </h2>
      <p id={`${uid}-d`}>{description}</p>
      <div className="confirm-actions">
        <button type="button" ref={cancelRef} onClick={onCancel} data-variant="secondary">
          {m.common_cancel()}
        </button>
        <button type="button" onClick={onConfirm} data-variant={tone === 'danger' ? 'danger' : 'primary'}>
          {confirmLabel}
        </button>
      </div>
    </section>
  )
}
