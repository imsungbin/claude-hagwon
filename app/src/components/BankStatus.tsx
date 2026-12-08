import { useEffect, useRef } from 'react'
import type { BankState } from '../bank/load'
import { m } from '../i18n'
import { focusNonControl, focusPageStart } from '../lib/focus'

/**
 * Loading / error / empty / dev-fixture notices for a question bank. Renders nothing when fine.
 * The error notice (the bank could not be fetched or parsed) offers a retry; an empty bank
 * (loaded fine, no valid questions) keeps its own message.
 *
 * Retry removes the button that was pressed, so focus follows the load: onto the notice while
 * it says "loading" (screen readers read it), back to the button if it fails again, and to the
 * start of the page content once the bank is in (or when the page drops the notice).
 */
export function BankStatus({ state }: { state: BankState }) {
  const notice = useRef<HTMLParagraphElement>(null)
  const retryButton = useRef<HTMLButtonElement>(null)
  const retrying = useRef(false)
  const status = state.status

  useEffect(() => {
    if (!retrying.current) return
    if (status === 'loading') {
      if (notice.current) focusNonControl(notice.current)
      return
    }
    retrying.current = false
    if (status === 'error') retryButton.current?.focus()
    else focusPageStart()
  }, [status])

  // Some pages show the notice only while it has something to say: when it goes mid-retry,
  // focus goes to the content that replaced it.
  useEffect(() => {
    const pending = retrying
    return () => {
      if (pending.current) requestAnimationFrame(focusPageStart)
    }
  }, [])

  const retry = (r: () => void) => () => {
    retrying.current = true
    r()
  }

  if (state.status === 'loading')
    return (
      <p ref={notice} className="bank-status" data-status="loading" role="status">
        {m.common_loading()}
      </p>
    )
  if (state.status === 'error')
    return (
      <p ref={notice} className="bank-status" data-status="error" role="alert">
        <span>{m.bank_error()}</span>
        <button type="button" ref={retryButton} className="bank-status-retry" data-variant="quiet" onClick={retry(state.retry)}>
          {m.bank_retry()}
        </button>
      </p>
    )
  if (state.bank.origin === 'empty') return <p className="bank-status" data-status="empty">{m.bank_empty()}</p>
  if (state.bank.origin === 'fixture') return <p className="bank-status" data-status="fixture" role="note">{m.bank_fixture_notice()}</p>
  return null
}
