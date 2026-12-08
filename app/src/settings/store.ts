import { useCallback } from 'react'
import { isObj } from '../lib/guards'
import { createPersistentStore, useStore } from '../lib/store'
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  SETTINGS_VERSION,
  migrateSettings,
  type Settings,
} from './settings'

export const settingsStore = createPersistentStore<Settings>({
  key: SETTINGS_KEY,
  version: SETTINGS_VERSION,
  validate: (d) => isObj(d),
  migrate: migrateSettings,
  fallback: () => ({ ...DEFAULT_SETTINGS }),
})

export function updateSettings(patch: Partial<Settings>): void {
  settingsStore.set((s) => ({ ...s, ...patch }))
}

/** `[settings, update]`. During prerender/hydration this returns the defaults. */
export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const s = useStore(settingsStore)
  const update = useCallback((patch: Partial<Settings>) => updateSettings(patch), [])
  return [s, update]
}
