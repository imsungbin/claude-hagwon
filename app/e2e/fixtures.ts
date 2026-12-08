import { test as base, expect } from '@playwright/test'

/**
 * Every test fails if the page logs a console error, throws, or violates the CSP. CSP
 * violations surface both as console errors and through the securitypolicyviolation event.
 * React hydration mismatches (#418) are errors too: every URL must hydrate cleanly.
 * One console error is expected and ignored: Chrome's "Failed to load resource … 404" for a
 * page document the server deliberately answers with 404 (unknown paths get 404.html, like
 * Cloudflare Pages). A missing script, style or font still fails the test.
 * A test may allow specific known errors with `test.use({ allowedErrors: [/.../] })`.
 * Pass ONE regex (use alternation, /a|b/, for several): Playwright reads a two-element array
 * whose second element is an object, such as [/a/, /b/], as its [value, options] fixture tuple,
 * and the test then crashes with "allowedErrors.some is not a function".
 */
export const test = base.extend<{ allowedErrors: RegExp[]; pageProblems: string[] }>({
  allowedErrors: [[], { option: true }],
  pageProblems: [
    async ({ page, allowedErrors }, use) => {
      const problems: string[] = []
      const report = (p: string) => {
        if (!allowedErrors.some((re) => re.test(p))) problems.push(p)
      }
      const notFoundDocuments = new Set<string>()
      page.on('response', (res) => {
        if (res.status() === 404 && res.request().isNavigationRequest()) notFoundDocuments.add(res.url())
      })
      page.on('console', (msg) => {
        if (msg.type() !== 'error') return
        if (msg.text().startsWith('Failed to load resource') && notFoundDocuments.has(msg.location().url)) return
        report(`console: ${msg.text()}`)
      })
      page.on('pageerror', (err) => report(`pageerror: ${err.message}`))
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (e) => {
          console.error(`CSP violation: ${e.violatedDirective} blocked ${e.blockedURI || 'inline'} (${e.sourceFile}:${e.lineNumber})`)
        })
      })
      await use(problems)
      expect(problems, 'console errors, page errors or CSP violations').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
