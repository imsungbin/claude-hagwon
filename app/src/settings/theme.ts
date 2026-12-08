import { useEffect, useSyncExternalStore } from 'react'
import type { ThemeSetting } from './settings'
import { useSettings } from './store'

/**
 * Colour theme plumbing. CSS (styles/tokens.css) follows prefers-color-scheme by default;
 * `data-theme="light" | "dark"` on <html> pins a manual choice ('system' removes it).
 */

export type ResolvedTheme = 'light' | 'dark'

export function applyTheme(theme: ThemeSetting): void {
  const root = document.documentElement
  if (theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', theme)
}

/** Mount once in the root: keeps <html data-theme> in sync with the saved setting. */
export function useThemeSync(): void {
  const [settings] = useSettings()
  useEffect(() => applyTheme(settings.theme), [settings.theme])
}

const DARK_QUERY = '(prefers-color-scheme: dark)'

function subscribeScheme(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mq = window.matchMedia(DARK_QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

const systemPrefersDark = () => typeof window !== 'undefined' && !!window.matchMedia?.(DARK_QUERY).matches

/** The theme actually on screen. 'light' during prerender and hydration. */
export function useResolvedTheme(): ResolvedTheme {
  const [settings] = useSettings()
  const systemDark = useSyncExternalStore(subscribeScheme, systemPrefersDark, () => false)
  if (settings.theme === 'system') return systemDark ? 'dark' : 'light'
  return settings.theme
}
