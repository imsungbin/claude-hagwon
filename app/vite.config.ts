import { readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { notesPlugin } from './src/notes/plugin.ts'

/**
 * Every concept note's address (`/study/notes/ccar-f/1-1`), so each one is prerendered even when
 * no prerendered page links to it (the index lists the default exam's notes only).
 */
function notePages(): { path: string }[] {
  const content = new URL('./src/content/', import.meta.url)
  return readdirSync(content, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => {
      let files: string[]
      try {
        files = readdirSync(new URL(`${d.name}/notes/`, content))
      } catch {
        return [] // an exam without notes yet
      }
      const tasks = new Set(files.map((f) => /^(\d+)\.(\d+)\.[a-z]{2}\.md$/.exec(f)).flatMap((m) => (m ? [`${m[1]}-${m[2]}`] : [])))
      return [...tasks].map((t) => ({ path: `/study/notes/${d.name}/${t}` }))
    })
}

export default defineConfig({
  // Path the site is served under. "/" for a domain root (Cloudflare Pages, local serve, e2e);
  // the GitHub Pages workflow sets BASE_PATH=/<repo>/. TanStack Start derives the router's
  // basepath from it; hand-written URLs go through withBase() (src/lib/base.ts).
  base: process.env.BASE_PATH || '/',
  define: { 'import.meta.env.SITE_URL': JSON.stringify(process.env.SITE_URL || '') },
  server: {
    port: 3000,
  },
  build: {
    // Never inline font files into CSS: the self-hosted fonts (@fontsource) ship as
    // unicode-range subsets that browsers fetch only when a page uses those characters.
    // Inlining the small ones (and their .woff fallbacks) bloats the render-blocking CSS.
    assetsInlineLimit: (filePath) => (/\.(woff2?|ttf|otf)$/.test(filePath) ? false : undefined),
  },
  css: {
    postcss: {
      plugins: [
        // @fontsource lists a .woff fallback after each .woff2 in every @font-face `src`.
        // Every browser this app supports takes the woff2, so the fallback only adds ~19 KB
        // to the render-blocking stylesheet (277 faces) and 277 unused files to the build.
        {
          postcssPlugin: 'drop-woff-fallback',
          AtRule: {
            'font-face': (rule) => {
              rule.walkDecls('src', (decl) => {
                const kept = decl.value.split(/,(?![^(]*\))/).filter((part) => !/format\(\s*["']?woff["']?\s*\)/.test(part))
                if (kept.length > 0) decl.value = kept.map((p) => p.trim()).join(', ')
              })
            },
          },
        },
      ],
    },
  },
  plugins: [
    // Concept notes: each note's frontmatter (`?note-meta`) and the exam guides' task lists
    // (`virtual:exam-tasks`) at build time. See src/notes/plugin.ts.
    notesPlugin(),
    // Compiles messages/{ko,en}.json into typed message functions in src/paraglide/
    // (generated, gitignored). Locale is resolved by src/i18n/runtime.ts, which overrides
    // getLocale(); the strategy below only matters if that override is removed.
    paraglideVitePlugin({
      project: './project.inlang',
      outdir: './src/paraglide',
      strategy: ['globalVariable', 'baseLocale'],
    }),
    tanstackStart({
      // SPA mode: static output with a prerendered shell for paths without their own file.
      // No server functions or server routes; data lives in localStorage.
      // The shell is its own file, /_shell.html, rendered with location-neutral markup
      // (src/lib/shell.ts), so a page that boots from it hydrates without mismatches.
      // On Cloudflare Pages, scripts/spa-fallback.ts copies it to /404.html (served, status
      // 404, for unknown paths) and public/_redirects rewrites /exam/result/* to it (200).
      // maskPath must not be "/": prerender dedupes pages by path, and the shell would take
      // the home page's place. "/?spa-shell" still matches the home route (a neutral title)
      // but leaves "/" to be prerendered as the real home page (index.html).
      spa: {
        enabled: true,
        maskPath: '/?spa-shell',
        prerender: { outputPath: '/_shell' },
      },
      // Pages to prerender besides the static routes (found on their own) and the pages their
      // links reach: every concept note. Listing pages replaces the default ["/"], so it is here.
      pages: [{ path: '/' }, ...notePages()],
      // Also prerender pages reachable by links (/, /exam, /study → <path>/index.html).
      prerender: {
        enabled: true,
        crawlLinks: true,
        filter: ({ path }) => !/^\/dev(\/|$)/.test(path), // dev-only routes (/dev/mascot) are never prerendered
      },
    }),
    // react's vite plugin must come after start's vite plugin
    viteReact(),
  ],
})
