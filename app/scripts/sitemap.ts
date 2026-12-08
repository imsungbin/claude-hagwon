import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'
import { pageHref, siteHref } from '../src/lib/site-url.ts'

/** Run after prerender so both language versions of a note share one published URL. */
export function writeSitemap(dist: string, siteUrl: string | undefined): void {
  if (!siteUrl) return
  const notes = globSync('study/notes/*/*/index.html', { cwd: dist })
    .map((file) => dirname(file).split(sep).join('/'))
    .sort()
  const paths = ['/', '/exam', '/study', '/study/notes', ...notes, '/sources']
  const urls = paths.map((path) => {
    const href = pageHref(siteUrl, path).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    return `  <url><loc>${href}</loc></url>`
  })
  const sitemap = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join('\n')
  writeFileSync(join(dist, 'sitemap.xml'), sitemap)

  const robotsPath = join(dist, 'robots.txt')
  const robots = readFileSync(robotsPath, 'utf8').trimEnd()
  const directive = `Sitemap: ${siteHref(siteUrl, '/sitemap.xml')}`
  if (!robots.split(/\r?\n/).includes(directive)) writeFileSync(robotsPath, `${robots}\n${directive}\n`)
}

if (import.meta.main) writeSitemap(join(import.meta.dirname, '../dist/client'), process.env.SITE_URL)
