/**
 * Serve a production build the way Cloudflare Pages does, for e2e tests and local checks.
 * Mirrors https://developers.cloudflare.com/pages/configuration/serving-pages/ and
 * .../redirects/ (the parts this app uses), in Pages' order:
 *
 * 1. `_redirects`: the first matching rule wins and applies whether or not a file exists.
 *    `200` rules rewrite internally (the URL stays); 301/302/303/307/308 redirect.
 *    Sources may end in a `*` splat (`:splat` in the destination).
 * 2. Static files with Pages' HTML route matching ("auto trailing slash"):
 *    `/x.html` → serves at `/x`, `/x/index.html` → serves at `/x/`; the other spellings redirect
 *    there (`/x.html` → `/x`, `/x/index.html` and `/x` → `/x/`, `/x/` → `/x` for x.html).
 * 3. Not found: the closest `404.html` up the directory tree, with status 404. Only when there
 *    is none at all, the root `index.html` with status 200 (Pages' SPA fallback).
 * Response headers come from `_headers` (path patterns with `*`, same-name values joined,
 * `! Name` detaching a header an earlier rule set), matched against the requested path. `_headers` and `_redirects` are never served.
 *
 *   node scripts/serve-dist.ts [--dir dist/client] [--port 4173] [--no-headers]
 *
 * Not a production server: no compression, no range requests, no caching logic. Pages
 * answers trailing-slash redirects with 308 (Workers static assets use 307).
 */
import { createServer } from 'node:http'
import { readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}

const CONFIG_FILES = new Set(['/_headers', '/_redirects'])

export interface HeaderRule {
  pattern: RegExp
  headers: [string, string][]
  /** `! Name` lines: headers removed from what earlier matching rules set. */
  detach?: string[]
}

const globToRegExp = (path: string) =>
  new RegExp('^' + path.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('(.*)') + '$')

/** Parse a Pages `_headers` file (comments, URL lines, indented `Name: value` lines). */
export function parseHeaders(text: string): HeaderRule[] {
  const rules: HeaderRule[] = []
  let current: HeaderRule | undefined
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    if (!/^\s/.test(line)) {
      current = { pattern: globToRegExp(line.trim()), headers: [] }
      rules.push(current)
      continue
    }
    const detach = /^\s*!\s+(\S+)\s*$/.exec(line)
    if (current && detach) {
      ;(current.detach ??= []).push(detach[1]!.toLowerCase())
      continue
    }
    const i = line.indexOf(':')
    if (!current || i < 0) continue
    current.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()])
  }
  return rules
}

export function headersFor(rules: readonly HeaderRule[], path: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of rules) {
    if (!r.pattern.test(path)) continue
    for (const k of r.detach ?? []) delete out[k]
    for (const [k, v] of r.headers) {
      const key = k.toLowerCase()
      out[key] = out[key] ? `${out[key]}, ${v}` : v
    }
  }
  return out
}

export interface RedirectRule {
  from: RegExp
  to: string
  status: number
}

/** Parse a Pages `_redirects` file: `source destination [status]` per line, `#` comments. */
export function parseRedirects(text: string): RedirectRule[] {
  const rules: RedirectRule[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const [from, to, code] = line.split(/\s+/)
    if (!from || !to) continue
    rules.push({ from: globToRegExp(from), to, status: code ? Number(code) : 302 })
  }
  return rules
}

/** The first rule matching `path`, with `:splat` filled in. */
export function matchRedirect(rules: readonly RedirectRule[], path: string): { to: string; status: number } | undefined {
  for (const r of rules) {
    const m = r.from.exec(path)
    if (m) return { to: r.to.replace(':splat', m[1] ?? ''), status: r.status }
  }
  return undefined
}

export type Resolution = { kind: 'file'; file: string; status: number } | { kind: 'redirect'; location: string; status: number }

/** Pages answers its own trailing-slash / .html redirects with 308. */
const ROUTE_REDIRECT = 308

function isFile(p: string): boolean {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

/** Pages' static route matching for one path (no _redirects). */
export function resolveAsset(root: string, path: string): Resolution {
  const file = (p: string) => {
    const full = normalize(join(root, p))
    return (full === root || full.startsWith(root + sep)) && !CONFIG_FILES.has(p) && isFile(full) ? full : undefined
  }
  if (path.endsWith('/index.html')) {
    if (file(path)) return { kind: 'redirect', location: path.slice(0, -'index.html'.length), status: ROUTE_REDIRECT }
  } else if (path.endsWith('.html')) {
    const base = path.slice(0, -'.html'.length)
    if (file(path)) return { kind: 'redirect', location: base, status: ROUTE_REDIRECT }
  } else if (path.endsWith('/')) {
    const index = file(path + 'index.html')
    if (index) return { kind: 'file', file: index, status: 200 }
    if (path !== '/' && file(path.slice(0, -1) + '.html')) return { kind: 'redirect', location: path.slice(0, -1), status: ROUTE_REDIRECT }
  } else {
    const exact = extname(path) ? file(path) : undefined
    if (exact) return { kind: 'file', file: exact, status: 200 }
    const html = file(path + '.html')
    if (html) return { kind: 'file', file: html, status: 200 }
    if (file(path + '/index.html')) return { kind: 'redirect', location: path + '/', status: ROUTE_REDIRECT }
    const plain = file(path)
    if (plain) return { kind: 'file', file: plain, status: 200 }
  }
  // Not found: closest 404.html up the tree, else the SPA fallback.
  const dirs = path.split('/').slice(0, -1)
  for (let i = dirs.length; i > 0; i--) {
    const notFound = file(dirs.slice(0, i).join('/') + '/404.html')
    if (notFound) return { kind: 'file', file: notFound, status: 404 }
  }
  const index = file('/index.html')
  return index ? { kind: 'file', file: index, status: 200 } : { kind: 'file', file: '', status: 404 }
}

/** Full Pages resolution: _redirects first (always), then static route matching. */
export function resolveRequest(root: string, redirects: readonly RedirectRule[], path: string): Resolution {
  const rule = matchRedirect(redirects, path)
  if (rule && rule.status !== 200) return { kind: 'redirect', location: rule.to, status: rule.status }
  // A 200 rule serves the destination's asset under the requested URL; rules do not chain.
  if (rule) return resolveAsset(root, new URL(rule.to, 'http://x').pathname)
  return resolveAsset(root, path)
}

export function startServer(opts: { dir: string; port: number; headers: boolean }) {
  const root = resolve(opts.dir)
  const read = (name: string) => (isFile(join(root, name)) ? readFileSync(join(root, name), 'utf8') : '')
  const headerRules = opts.headers ? parseHeaders(read('_headers')) : []
  const redirects = parseRedirects(read('_redirects'))
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    let path: string
    try {
      path = decodeURIComponent(url.pathname)
    } catch {
      path = '/'
    }
    const r = resolveRequest(root, redirects, path)
    const headers = headersFor(headerRules, url.pathname)
    if (r.kind === 'redirect') {
      res.writeHead(r.status, { ...headers, location: r.location + url.search })
      res.end()
      return
    }
    if (!r.file) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', ...headers })
      res.end('Not found')
      return
    }
    res.writeHead(r.status, { 'content-type': TYPES[extname(r.file)] ?? 'application/octet-stream', 'cache-control': 'no-store', ...headers })
    res.end(req.method === 'HEAD' ? undefined : readFileSync(r.file))
  })
  server.listen(opts.port, '127.0.0.1')
  return server
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const arg = (name: string, d: string) => {
    const i = args.indexOf(name)
    return i >= 0 && args[i + 1] ? args[i + 1]! : d
  }
  const dir = arg('--dir', join(import.meta.dirname, '../dist/client'))
  const port = Number(arg('--port', '4173'))
  startServer({ dir, port, headers: !args.includes('--no-headers') })
  console.log(`serving ${resolve(dir)} on http://127.0.0.1:${port}${args.includes('--no-headers') ? ' (no _headers)' : ''}`)
}
