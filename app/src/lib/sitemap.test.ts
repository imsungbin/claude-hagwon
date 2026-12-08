import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { writeSitemap } from '../../scripts/sitemap'

const robots = 'User-agent: *\nAllow: /\n'
let dist: string

beforeEach(() => {
  dist = mkdtempSync(join(tmpdir(), 'hagwon-sitemap-'))
  writeFileSync(join(dist, 'robots.txt'), robots)
})
afterEach(() => rmSync(dist, { recursive: true, force: true }))

it('leaves local builds alone when SITE_URL is absent', () => {
  writeSitemap(dist, undefined)
  expect(existsSync(join(dist, 'sitemap.xml'))).toBe(false)
  expect(readFileSync(join(dist, 'robots.txt'), 'utf8')).toBe(robots)
})

it.each(['https://example.org', 'https://example.org/claude-hagwon///'])('publishes only public Pages URLs under %s', (siteUrl) => {
  const base = siteUrl.replace(/\/+$/, '')
  const publicPaths = ['', 'exam', 'study', 'study/notes', 'study/notes/ccao-f/2-3', 'study/notes/ccar-f/1-1', 'sources']
  for (const path of [...publicPaths, 'settings', 'exam/session', 'exam/result/123', 'study/session']) {
    mkdirSync(join(dist, path), { recursive: true })
    writeFileSync(join(dist, path, 'index.html'), '')
  }
  for (const file of ['404.html', '_shell.html']) writeFileSync(join(dist, file), '')

  writeSitemap(dist, siteUrl)
  writeSitemap(dist, siteUrl)
  const xml = readFileSync(join(dist, 'sitemap.xml'), 'utf8')
  const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
  expect(locations).toEqual(publicPaths.map((path) => path ? `${base}/${path}/` : `${base}/`))
  expect(readFileSync(join(dist, 'robots.txt'), 'utf8')).toBe(`${robots}Sitemap: ${base}/sitemap.xml\n`)
})
