import { useSyncExternalStore } from 'react'
import { fullKey, readVersioned, readVersionedOrReset, writeVersioned, type VersionedSpec } from './storage'

/**
 * Minimal external store. React reads it through `useStore`, which uses
 * `useSyncExternalStore` with a server snapshot equal to the defaults. That keeps
 * prerendered HTML and the first client (hydration) render identical; React then
 * re-renders with the real stored value right after hydration.
 */
export interface Store<T> {
  get(): T
  set(next: T | ((prev: T) => T)): void
  subscribe(listener: () => void): () => void
  /** Value used for prerender and hydration. */
  readonly serverSnapshot: T
  /** Re-read from storage (after import / reset). */
  reload(): void
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    serverSnapshot: initial,
    get: () => value,
    set(next) {
      const v = typeof next === 'function' ? (next as (p: T) => T)(value) : next
      if (Object.is(v, value)) return
      value = v
      listeners.forEach((l) => l())
    },
    subscribe(l) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    reload() {},
  }
}

export interface PersistentStoreSpec<T> extends VersionedSpec<T> {
  key: string
}

export interface PersistentStore<T> extends Store<T> {
  /** The storage contract (key, version, validate, migrate), e.g. for checking an import. */
  readonly spec: PersistentStoreSpec<T>
  /**
   * Read-modify-write against storage: re-read the key (another tab may have written it since
   * this tab's last storage event), apply `fn`, write the result. For values more than one tab
   * may add to, so an update never starts from this tab's stale copy.
   */
  update(fn: (fresh: T) => T): void
  /** The value in storage right now, without changing this store or notifying anyone. */
  read(): T
}

/**
 * Store backed by a versioned storage key. Loads lazily on first client read,
 * writes through on every set, and follows changes made in other tabs.
 * Unreadable stored data resets this store only (see readVersionedOrReset); a failed write
 * (quota exceeded) keeps the value in memory for this tab and the UI shows the storage warning.
 */
export function createPersistentStore<T>(spec: PersistentStoreSpec<T>): PersistentStore<T> {
  const defaults = spec.fallback()
  let value: T = defaults
  let loaded = false
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())

  const load = () => {
    value = readVersionedOrReset(spec.key, spec)
    loaded = true
  }

  const ensure = () => {
    if (!loaded && typeof window !== 'undefined') load()
  }

  let listeningToTabs = false
  const listenToOtherTabs = () => {
    if (listeningToTabs || typeof window === 'undefined') return
    listeningToTabs = true
    try {
      window.addEventListener('storage', (e) => {
        if (e.key === fullKey(spec.key)) {
          load()
          emit()
        }
      })
    } catch {
      /* ignore */
    }
  }

  return {
    spec,
    serverSnapshot: defaults,
    get() {
      ensure()
      return value
    },
    set(next) {
      ensure()
      const v = typeof next === 'function' ? (next as (p: T) => T)(value) : next
      if (Object.is(v, value)) return
      value = v
      writeVersioned(spec.key, spec.version, v)
      emit()
    },
    subscribe(l) {
      listenToOtherTabs()
      listeners.add(l)
      return () => listeners.delete(l)
    },
    reload() {
      load()
      emit()
    },
    update(fn) {
      if (typeof window === 'undefined') {
        this.set(fn)
        return
      }
      const before = JSON.stringify(value)
      load()
      const v = fn(value)
      if (!Object.is(v, value)) {
        value = v
        writeVersioned(spec.key, spec.version, v)
      }
      if (JSON.stringify(value) !== before) emit()
    },
    read() {
      return typeof window === 'undefined' ? value : readVersioned(spec.key, spec)
    },
  }
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, () => store.serverSnapshot)
}
