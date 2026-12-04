/**
 * Post-build step (part of `pnpm build`): put the hashes of every inline <script> in the
 * prerendered HTML into the Content-Security-Policy in dist/client/_headers.
 *
 * Why generated: the prerendered pages carry inline scripts whose text changes with the build:
 *   - the boot script that applies saved settings before first paint (BOOT_SCRIPT, src/settings/boot.ts);
 *   - TanStack Start's scroll-restoration script and stream-boundary script;
 *   - the router dehydration script ($_TSR), which embeds hashed chunk file names and differs
 *     per page.
 * A static host cannot add a nonce, so the policy allows exactly these texts by sha256.
 * The template is public/_headers, whose script-src holds the placeholder
 * 'inline-script-hashes'. This script reads the template, replaces the placeholder, and writes
 * dist/client/_headers. It is idempotent (always starts from the template) and fails the
 * build if the placeholder is missing, no HTML was found, or a header line gets too long for
 * Cloudflare Pages (2,000 characters).
 *
 * One policy for every page holds about 30 hashes before its line passes that limit, and each
 * prerendered concept note adds its own (its dehydration script carries the note). So pages
 * join the shared policy in a fixed order (the fallback documents 404.html and _shell.html
 * first, since they answer other URLs, then shallow paths first) while it fits; each page left
 * over gets its own rule at its served path (`/x/index.html` → `/x/`) that detaches the shared
 * policy (`! Content-Security-Policy`) and sets the same policy with only its own hashes.
 * Pages allows 100 rules; more fails the build.
 *
 *   node scripts/csp.ts [--dist dist/client]
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

export const PLACEHOLDER = "'inline-script-hashes'"
/** Cloudflare Pages limit per header line in _headers. */
export const MAX_HEADER_LINE = 2000
/** Cloudflare Pages limit on rules (URL blocks) in _headers. */
export const MAX_HEADER_RULES = 100

const SCRIPT_TYPES = new Set(['', 'module', 'text/javascript', 'application/javascript'])

/** Text of every inline script that a browser would execute (data blocks and src= scripts skipped). */
export function inlineScripts(html: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = m[1] ?? ''
    if (/\ssrc\s*=/i.test(` ${attrs}`)) continue
    const type = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1]?.toLowerCase() ?? ''
    if (!SCRIPT_TYPES.has(type)) continue
    out.push(m[2] ?? '')
  }
  return out
}

/** CSP source expression for a script text: 'sha256-<base64>' over its UTF-8 bytes. */
export function sha256Source(text: string): string {
  return `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`
}

/** Unique, sorted hash sources for all inline scripts in the given documents. */
export function scriptHashes(htmls: readonly string[]): string[] {
  return [...new Set(htmls.flatMap(inlineScripts).map(sha256Source))].sort()
}

/** Replace the placeholder in a _headers template. Throws unless it appears exactly once. */
export function fillTemplate(template: string, hashes: readonly string[]): string {
  const lines = template.split('\n')
  const isRule = (l: string) => !l.trim().startsWith('#')
  const count = lines.filter(isRule).reduce((n, l) => n + l.split(PLACEHOLDER).length - 1, 0)
  if (count !== 1) throw new Error(`expected ${PLACEHOLDER} exactly once in _headers rules, found ${count}`)
  const out = lines.map((l) => (isRule(l) ? l.replace(PLACEHOLDER, hashes.join(' ')) : l)).join('\n')
  const long = out.split('\n').find((l) => l.length > MAX_HEADER_LINE)
  if (long) throw new Error(`a _headers line is ${long.length} characters (Pages allows ${MAX_HEADER_LINE}): ${long.slice(0, 80)}…`)
  return out
}

/** One prerendered document: where it is served (null: served for other URLs) and its hashes. */
export interface PageScripts {
  route: string | null
  hashes: readonly string[]
}

/** The path a host serves a built HTML file at; null for the fallback documents. */
export function servedRoute(relPath: string): string | null {
  const p = relPath.replace(/\\/g, '/').replace(/^\/+/, '')
  if (p === '404.html' || p === '_shell.html' || p.endsWith('/404.html')) return null
  if (p === 'index.html') return '/'
  if (p.endsWith('/index.html')) return `/${p.slice(0, -'index.html'.length)}`
  return `/${p.replace(/\.html$/, '')}`
}

const depth = (r: string | null) => (r === null ? -1 : r.split('/').filter(Boolean).length)

/**
 * The shared policy's hashes, and the pages that need a policy of their own because the shared
 * line would grow past MAX_HEADER_LINE. `fits(hashes)` says whether a shared line with them fits.
 */
export function splitPolicy(pages: readonly PageScripts[], fits: (hashes: readonly string[]) => boolean): { shared: string[]; own: { route: string; hashes: string[] }[] } {
  const order = [...pages].sort((a, b) => depth(a.route) - depth(b.route) || (a.route ?? '').localeCompare(b.route ?? ''))
  const shared = new Set<string>()
  const own: { route: string; hashes: string[] }[] = []
  for (const page of order) {
    const next = new Set([...shared, ...page.hashes])
    if (fits([...next].sort())) {
      for (const h of page.hashes) shared.add(h)
    } else if (page.route === null) {
      throw new Error('the fallback documents alone do not fit in one Content-Security-Policy line')
    } else {
      own.push({ route: page.route, hashes: [...new Set(page.hashes)].sort() })
    }
  }
  return { shared: [...shared].sort(), own }
}

/**
 * dist/client/_headers from the template and every page's scripts: one shared policy while it
 * fits, then a rule per remaining page (see the file comment).
 */
export function buildHeaders(template: string, pages: readonly PageScripts[]): string {
  const policyLine = template.split('\n').find((l) => !l.trim().startsWith('#') && l.includes(PLACEHOLDER))
  if (!policyLine) throw new Error(`expected ${PLACEHOLDER} exactly once in _headers rules, found 0`)
  const name = policyLine.trim().split(':')[0]!
  const fits = (hashes: readonly string[]) => policyLine.replace(PLACEHOLDER, hashes.join(' ')).length <= MAX_HEADER_LINE
  const { shared, own } = splitPolicy(pages, fits)
  const extra = own.map((p) => `\n${p.route}\n  ! ${name}\n  ${policyLine.trim().replace(PLACEHOLDER, p.hashes.join(' '))}\n`).join('')
  const out = fillTemplate(template, shared) + (own.length ? `\n# Pages whose scripts do not fit in the shared policy (generated by scripts/csp.ts).${extra}` : '')
  const rules = out.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#') && !/^\s/.test(l)).length
  if (rules > MAX_HEADER_RULES) throw new Error(`_headers has ${rules} rules (Pages allows ${MAX_HEADER_RULES})`)
  const long = out.split('\n').find((l) => l.length > MAX_HEADER_LINE)
  if (long) throw new Error(`a _headers line is ${long.length} characters (Pages allows ${MAX_HEADER_LINE}): ${long.slice(0, 80)}…`)
  return out
}

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => join(e.parentPath, e.name))
}

if (import.meta.main) {
  const app = join(import.meta.dirname, '..')
  const i = process.argv.indexOf('--dist')
  const dist = i > 0 && process.argv[i + 1] ? process.argv[i + 1]! : join(app, 'dist/client')
  const files = htmlFiles(dist)
  if (files.length === 0) {
    console.error(`[csp] no HTML in ${dist}; run vite build first`)
    process.exit(1)
  }
  const pages = files.map((f) => ({ route: servedRoute(relative(dist, f)), hashes: scriptHashes([readFileSync(f, 'utf8')]) }))
  const hashes = new Set(pages.flatMap((p) => p.hashes))
  let own = 0
  try {
    const out = buildHeaders(readFileSync(join(app, 'public/_headers'), 'utf8'), pages)
    own = out.split('\n').filter((l) => l.trim().startsWith('! ')).length
    writeFileSync(join(dist, '_headers'), out)
  } catch (e) {
    console.error(`[csp] ${(e as Error).message}`)
    process.exit(1)
  }
  console.log(`[csp] ${hashes.size} inline script hashes from ${files.length} pages (${own} with a policy of their own) → ${relative(app, join(dist, '_headers'))}`)
}
