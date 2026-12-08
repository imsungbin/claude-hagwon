import { lazy, Suspense } from 'react'
import { createFileRoute, notFound } from '@tanstack/react-router'
import type { SheetView } from '../../mascot/dev/MascotSheet'

/*
 * Dev-only designer sheet for Tori (`pnpm dev` → /dev/mascot).
 * - Prerender: vite.config.ts filters out /dev/* (TanStack Start auto-discovers static
 *   routes even when nothing links to them).
 * - Production: `beforeLoad` answers 404, and the sheet is only imported behind
 *   `import.meta.env.DEV`, so it is not in the production bundle.
 * Search params: ?view=moods|large|motion|bubbles|copy (default all), ?still=1 (motion off),
 * ?loops=0 (entrances only, no idle loops: lets motion captures reach rest).
 */
const MascotSheet = import.meta.env.DEV ? lazy(() => import('../../mascot/dev/MascotSheet')) : null

const VIEWS: readonly SheetView[] = ['all', 'moods', 'large', 'motion', 'bubbles', 'copy']

/**
 * Reads a boolean search flag. Accepts `1`/`0` from a typed URL (TanStack parses them as
 * numbers) and `true`/`false` from its own re-serialized output, so validation is idempotent.
 */
const flag = (value: unknown): boolean | undefined =>
  value === true || String(value) === '1' ? true : value === false || String(value) === '0' ? false : undefined

export const Route = createFileRoute('/dev/mascot')({
  validateSearch: (search: Record<string, unknown>): { view?: SheetView; still?: boolean; loops?: boolean } => ({
    view: VIEWS.find((v) => v === search.view),
    still: flag(search.still) || undefined,
    loops: flag(search.loops) === false ? false : undefined,
  }),
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  head: () => ({ meta: [{ title: 'Tori · mascot sheet (dev)' }, { name: 'robots', content: 'noindex' }] }),
  component: DevMascotSheet,
})

function DevMascotSheet() {
  const { view, still, loops } = Route.useSearch()
  if (!MascotSheet) return null
  return (
    <Suspense fallback={null}>
      <MascotSheet view={view} still={still} noLoops={loops === false} />
    </Suspense>
  )
}
