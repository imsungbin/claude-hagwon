import { useRouter } from '@tanstack/react-router'
import { useHydrated } from './hydrated'

/**
 * The SPA shell (dist/client/_shell.html) is served for every URL without its own
 * prerendered page: unknown paths (404) and /exam/result/<id>. It is rendered once, for no
 * particular URL, so anything in the root that depends on the location (the active nav item,
 * theme-color, the exam focus layout) must be neutral in it. When a page boots from the
 * shell, the first client render must produce that same neutral markup, or React reports a
 * hydration mismatch (#418, or attributes it never patches up, e.g. a stale active nav item).
 * The root also leaves <main> empty while this is true and mounts the route right after
 * hydration: hydrating the route there would race the router's client load (see __root.tsx).
 */

/** Marker the shell puts on <html> (see RootDocument), read once on the client. */
export const SHELL_ATTR = 'data-spa-shell'

let bootedFromShell: boolean | undefined

function isShellDocument(): boolean {
  if (typeof document === 'undefined') return false
  bootedFromShell ??= document.documentElement.hasAttribute(SHELL_ATTR)
  return bootedFromShell
}

/**
 * True while the root must render location-neutral markup: when prerendering the shell, and
 * during the hydration render of a page that booted from the shell. False everywhere else,
 * including every prerendered page, so those keep their active nav item in the first paint.
 */
export function useShellRender(): boolean {
  const router = useRouter()
  const hydrated = useHydrated()
  if (router.isShell()) return true
  return !hydrated && isShellDocument()
}

/** True when this request renders the shell (server only). */
export function useIsShellPrerender(): boolean {
  return useRouter().isShell()
}
