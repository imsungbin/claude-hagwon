import { createFileRoute } from '@tanstack/react-router'
import { NotFound } from '../components/NotFound'
import { m } from '../i18n'

/**
 * Every path without a route of its own. A normal child route rather than the root's
 * notFoundComponent, so a page booting from the SPA shell (unknown paths are served
 * 404.html, the shell) hydrates the same tree shape as the shell and React finds no
 * mismatch. The root's notFoundComponent still handles notFound() thrown by a route.
 */
export const Route = createFileRoute('/$')({
  head: () => ({ meta: [{ title: m.meta_not_found() }] }),
  component: NotFound,
})
