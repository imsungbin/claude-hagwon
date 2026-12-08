import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { m } from '../i18n'
import { ErrorRecovery } from './ErrorRecovery'

describe('ErrorRecovery', () => {
  it('offers reload, home and export, with copy from the message files', () => {
    const html = renderToStaticMarkup(createElement(ErrorRecovery, { error: new Error('boom') }))
    expect(html).toContain(m.error_title())
    expect(html).toContain(m.error_desc())
    expect(html).toContain(`>${m.error_reload()}</button>`)
    expect(html).toContain(`href="/"`)
    expect(html).toContain(`>${m.error_export()}</button>`)
    // Reuses the not-found layout; no technical details on screen.
    expect(html).toContain('class="page page-not-found page-error"')
    expect(html).not.toContain('boom')
  })
})
