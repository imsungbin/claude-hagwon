/**
 * Post-build step (part of `pnpm build`, before scripts/csp.ts): set up the SPA fallback for
 * Cloudflare Pages.
 *
 * TanStack Start writes the SPA shell to dist/client/_shell.html (spa.prerender.outputPath in
 * vite.config.ts). The shell is rendered for no particular URL, so its markup is neutral (no
 * active nav item); see src/lib/shell.ts. Pages serves it in two ways:
 *   - 404.html (this copy): Pages serves the closest 404.html, with status 404, for any path
 *     without a file. A top-level 404.html also turns off Pages' own SPA fallback, which
 *     would otherwise serve index.html (the prerendered home page) for unknown paths.
 *   - public/_redirects rewrites /exam/result/* to /_shell with status 200 (results exist
 *     only in the browser, so they cannot be prerendered).
 * The step fails the build if the shell is missing or if index.html is the shell (the home
 * page must be prerendered with its own content).
 *
 *   node scripts/spa-fallback.ts [--dist dist/client]
 */
import { copyFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const SHELL_MARKER = 'data-spa-shell'

const isShell = (html: string) => new RegExp(`<html[^>]*\\s${SHELL_MARKER}[\\s=>]`).test(html)

if (import.meta.main) {
  const i = process.argv.indexOf('--dist')
  const dist = i > 0 && process.argv[i + 1] ? process.argv[i + 1]! : join(import.meta.dirname, '../dist/client')
  const fail = (msg: string) => {
    console.error(`[spa-fallback] ${msg}`)
    process.exit(1)
  }
  let shell: string
  let home: string
  try {
    shell = readFileSync(join(dist, '_shell.html'), 'utf8')
    home = readFileSync(join(dist, 'index.html'), 'utf8')
  } catch (e) {
    fail(`missing build output: ${(e as Error).message}`)
  }
  if (!isShell(shell!)) fail(`_shell.html has no ${SHELL_MARKER} marker on <html>`)
  if (isShell(home!)) fail('index.html is the SPA shell; the home page must be prerendered on its own')
  copyFileSync(join(dist, '_shell.html'), join(dist, '404.html'))
  console.log('[spa-fallback] _shell.html → 404.html (unknown paths); /exam/result/* → /_shell via _redirects')
}
