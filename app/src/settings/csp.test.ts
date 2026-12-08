import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MAX_HEADER_LINE, PLACEHOLDER, buildHeaders, fillTemplate, inlineScripts, scriptHashes, servedRoute, sha256Source } from '../../scripts/csp'
import { headersFor, parseHeaders } from '../../scripts/serve-dist'
import { BOOT_SCRIPT } from './boot'

describe('CSP inline script hashes', () => {
  it('hashes the boot script exactly as React renders it into the head', () => {
    const html = renderToStaticMarkup(createElement('script', { dangerouslySetInnerHTML: { __html: BOOT_SCRIPT } }))
    expect(inlineScripts(html)).toEqual([BOOT_SCRIPT])
    expect(scriptHashes([html])).toEqual([sha256Source(BOOT_SCRIPT)])
    expect(BOOT_SCRIPT).not.toMatch(/<\/script/i)
  })

  it('matches the standard sha256 base64 form', () => {
    // echo -n 'alert(1)' | openssl dgst -sha256 -binary | base64
    expect(sha256Source('alert(1)')).toBe("'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='")
  })

  it('skips external and data scripts, keeps inline classic and module scripts', () => {
    const html = [
      '<script src="/a.js"></script>',
      '<script type="module" async="" src="/b.js"></script>',
      '<script type="application/json">{"x":1}</script>',
      '<script data-tsr-stream-part="">self.a=1</script>',
      '<script type="module">import "/c.js"</script>',
    ].join('')
    expect(inlineScripts(html)).toEqual(['self.a=1', 'import "/c.js"'])
  })

  it('dedupes hashes across pages', () => {
    expect(scriptHashes(['<script>x()</script>', '<script>x()</script><script>y()</script>'])).toHaveLength(2)
  })

  it('fills the placeholder once and refuses a template without it', () => {
    expect(fillTemplate(`/*\n  CSP: script-src 'self' ${PLACEHOLDER}\n`, ["'sha256-a'", "'sha256-b'"])).toContain("script-src 'self' 'sha256-a' 'sha256-b'")
    expect(() => fillTemplate('/*\n  CSP: script-src self\n', [])).toThrow(/exactly once/)
    expect(() => fillTemplate(`/*\n  CSP: ${PLACEHOLDER}\n`, Array.from({ length: 60 }, (_, i) => `'sha256-${'x'.repeat(44)}${i}'`))).toThrow(/2000/)
  })

  it('ships a policy template with the placeholder and the agreed directives', () => {
    const headers = readFileSync(join(import.meta.dirname, '../../public/_headers'), 'utf8')
    const csp = headers.split('\n').find((l) => l.trim().startsWith('Content-Security-Policy:'))
    expect(csp).toBeDefined()
    expect(csp).toContain(`script-src 'self' ${PLACEHOLDER};`)
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/)
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
    expect(headers).toMatch(/Strict-Transport-Security: max-age=\d+/)
  })

  it('knows where a host serves each built page', () => {
    expect(servedRoute('index.html')).toBe('/')
    expect(servedRoute('study/notes/ccar-f/1-1/index.html')).toBe('/study/notes/ccar-f/1-1/')
    expect(servedRoute('404.html')).toBeNull()
    expect(servedRoute('_shell.html')).toBeNull()
  })

  it('gives pages that overflow the shared policy one of their own, detaching the shared one', () => {
    const template = `/*\n  X-Frame-Options: DENY\n  Content-Security-Policy: script-src 'self' ${PLACEHOLDER}; object-src 'none'\n`
    const h = (i: number) => `'sha256-${String(i).padStart(44, 'x')}'`
    const common = [h(0), h(1)]
    const pages = [
      { route: null, hashes: [...common, h(2)] },
      { route: '/', hashes: [...common, h(3)] },
      ...Array.from({ length: 60 }, (_, i) => ({ route: `/study/notes/ccar-f/${i}/`, hashes: [...common, h(100 + i)] })),
    ]
    const out = buildHeaders(template, pages)
    expect(out.split('\n').every((l) => l.length <= MAX_HEADER_LINE)).toBe(true)
    const rules = parseHeaders(out)
    const policy = (path: string) => headersFor(rules, path)['content-security-policy']!
    // Fallbacks and shallow pages stay in the shared policy; a page left over gets exactly its own.
    expect(policy('/no/such/page')).toContain(h(2))
    expect(policy('/')).toContain(h(3))
    const last = policy('/study/notes/ccar-f/59/')
    expect(last).toBe(`script-src 'self' ${[...common, h(159)].sort().join(' ')}; object-src 'none'`)
    expect(headersFor(rules, '/study/notes/ccar-f/59/')['x-frame-options']).toBe('DENY')
    expect(policy('/study/notes/ccar-f/0/')).toContain(h(100))
  })

  it('stays one shared policy while it fits', () => {
    const out = buildHeaders(`/*\n  CSP: ${PLACEHOLDER}\n`, [{ route: '/', hashes: ["'sha256-a'"] }, { route: '/x/', hashes: ["'sha256-b'"] }])
    expect(out).toBe(`/*\n  CSP: 'sha256-a' 'sha256-b'\n`)
  })
})
