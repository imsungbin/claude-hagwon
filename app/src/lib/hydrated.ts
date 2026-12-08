import { useSyncExternalStore } from 'react'

const noop = () => () => {}

/** False during prerender and the hydration render, true afterwards. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  )
}
