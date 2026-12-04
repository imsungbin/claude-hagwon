import { useEffect, useRef, useState } from 'react'
import { m } from '../i18n'
import { downloadBackup } from '../settings/download'
import { withBase } from '../lib/base'

/**
 * Shown only when a screen throws while rendering (router errorComponent). Calm and plain:
 * say that saved progress is untouched, then offer reload, home and a backup download.
 * Uses plain <a>/<button> and full reloads so it works even if the router itself is unwell.
 * Styled by the not-found page's layout (.page-not-found), so it needs no CSS of its own.
 */
export function ErrorRecovery({ error }: { error?: unknown }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [exportFailed, setExportFailed] = useState(false)

  useEffect(() => {
    if (error) console.error('[app] screen failed to render', error)
    heading.current?.focus()
  }, [error])

  return (
    <section className="page page-not-found page-error" aria-labelledby="error-h">
      <h1 id="error-h" ref={heading} tabIndex={-1}>
        {m.error_title()}
      </h1>
      <p className="lead">{m.error_desc()}</p>
      <div className="actions">
        <button type="button" className="cta" data-variant="primary" onClick={() => window.location.reload()}>
          {m.error_reload()}
        </button>
        <a href={withBase('/')} className="cta" data-variant="secondary">
          {m.common_back_home()}
        </a>
        <button type="button" className="cta" data-variant="secondary" onClick={() => setExportFailed(!downloadBackup())}>
          {m.error_export()}
        </button>
      </div>
      <p role="status">{exportFailed ? m.error_export_failed() : ''}</p>
    </section>
  )
}
