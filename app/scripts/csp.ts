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
 *   node scripts/csp.ts [--dist dist/client]
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

export const PLACEHOLDER = "'inline-script-hashes'"
/** Cloudflare Pages limit per header line in _headers. */
export const MAX_HEADER_LINE = 2000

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
  const hashes = scriptHashes(files.map((f) => readFileSync(f, 'utf8')))
  try {
    writeFileSync(join(dist, '_headers'), fillTemplate(readFileSync(join(app, 'public/_headers'), 'utf8'), hashes))
  } catch (e) {
    console.error(`[csp] ${(e as Error).message}`)
    process.exit(1)
  }
  console.log(`[csp] ${hashes.length} inline script hashes from ${files.length} pages → ${relative(app, join(dist, '_headers'))}`)
}
