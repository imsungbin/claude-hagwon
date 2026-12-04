import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseRedirects, resolveRequest, type Resolution } from '../../scripts/serve-dist'

/**
 * scripts/serve-dist.ts must serve a build the way Cloudflare Pages does, so e2e results hold
 * in production. Layout mirrors dist/client after `pnpm build`.
 */
let root: string
const files = ['index.html', '_shell.html', '404.html', 'exam/index.html', 'study/session/index.html', 'assets/app.js', 'robots.txt', '_headers', '_redirects']
const redirects = parseRedirects('# comment\n/exam/result/* /_shell 200\n/old /exam 301\n')

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'pages-'))
  for (const f of files) {
    mkdirSync(dirname(join(root, f)), { recursive: true })
    writeFileSync(join(root, f), f)
  }
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

const served = (path: string): string => {
  const r: Resolution = resolveRequest(root, redirects, path)
  return r.kind === 'redirect' ? `${r.status} → ${r.location}` : `${r.status} ${r.file.slice(root.length + 1)}`
}

describe('Pages-like serving', () => {
  it('serves prerendered pages at their trailing-slash URL and redirects the other spellings', () => {
    expect(served('/')).toBe('200 index.html')
    expect(served('/exam/')).toBe('200 exam/index.html')
    expect(served('/exam')).toBe('308 → /exam/')
    expect(served('/exam/index.html')).toBe('308 → /exam/')
    expect(served('/study/session')).toBe('308 → /study/session/')
  })

  it('serves .html files without the extension', () => {
    expect(served('/_shell')).toBe('200 _shell.html')
    expect(served('/_shell.html')).toBe('308 → /_shell')
  })

  it('serves static assets as they are, and never the config files', () => {
    expect(served('/assets/app.js')).toBe('200 assets/app.js')
    expect(served('/robots.txt')).toBe('200 robots.txt')
    expect(served('/_headers')).toBe('404 404.html')
    expect(served('/_redirects')).toBe('404 404.html')
  })

  it('applies _redirects first: the result rewrite (200) and redirects', () => {
    expect(served('/exam/result/abc-123')).toBe('200 _shell.html')
    expect(served('/old')).toBe('301 → /exam')
  })

  it('answers unknown paths and missing assets with the closest 404.html and status 404', () => {
    expect(served('/no-such-page')).toBe('404 404.html')
    expect(served('/deep/unknown/path')).toBe('404 404.html')
    expect(served('/assets/missing.js')).toBe('404 404.html')
  })

  it('falls back to index.html (200) only when there is no 404.html at all', () => {
    rmSync(join(root, '404.html'))
    try {
      expect(served('/no-such-page')).toBe('200 index.html')
    } finally {
      writeFileSync(join(root, '404.html'), '404.html')
    }
  })
})
