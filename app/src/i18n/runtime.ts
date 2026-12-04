import { useEffect } from 'react'
import { useRouter } from '@tanstack/react-router'
import { baseLocale, overwriteGetLocale } from '../paraglide/runtime.js'
import { createStore, useStore } from '../lib/store'
import { resolveUiLocale, type UiLocale } from '../settings/settings'
import { useSettings } from '../settings/store'

/**
 * UI locale runtime on top of Paraglide.
 *
 * Paraglide message functions (`m.key()`) call `getLocale()`. We point that at our own
 * store instead of Paraglide's URL/cookie strategies because this is a static SPA:
 * - prerender and the first (hydration) render always use the base locale `ko`, so the
 *   prerendered HTML and hydration match;
 * - right after hydration `useUiLocaleSync()` resolves the real locale
 *   (saved setting → browser language → ko) and switches without a reload.
 * Adding URL prefixes later means replacing this override with Paraglide's `url` strategy.
 */
export const localeStore = createStore<UiLocale>(baseLocale as UiLocale)

overwriteGetLocale(() => localeStore.get())

/** The active UI locale (for Intl formatting, `lang` attributes, keys). */
export function useUiLocale(): UiLocale {
  return useStore(localeStore)
}

function browserLanguages(): readonly string[] {
  try {
    return navigator.languages?.length ? navigator.languages : [navigator.language]
  } catch {
    return []
  }
}

/**
 * Mount once in the root. Keeps the active locale in sync with settings, re-runs route
 * `head()` (titles), and updates `<html lang>` (the root also renders it from the store).
 */
export function useUiLocaleSync(): void {
  const [settings] = useSettings()
  const router = useRouter()
  useEffect(() => {
    const next = resolveUiLocale(settings.ui, browserLanguages())
    if (next !== localeStore.get()) {
      localeStore.set(next)
      void router.invalidate()
    }
    document.documentElement.lang = next
  }, [settings.ui, router])
}
