/**
 * The URL path the app is served under: "/" by default, or a sub-path such as "/claude-hagwon/"
 * when the build sets BASE_PATH (vite.config.ts `base`). TanStack Start derives the router's
 * basepath from the same value, so <Link> and navigation already include it; only plain URLs
 * written by hand (head links, plain <a> elements) need this helper.
 */
const BASE = import.meta.env.BASE_URL

/** Prefixes a root-relative app path ("/exam", "/favicon.svg") with the base path. */
export function withBase(path: `/${string}`): string {
  return BASE.replace(/\/$/, '') + path
}
