/**
 * Safe, namespaced, versioned localStorage access.
 *
 * - Every key is prefixed with `ccs.` so export/import and reset only touch our data.
 * - Every value is wrapped in an envelope `{ v, data }` so stored shapes can migrate.
 * - Every access is wrapped in try/catch. When localStorage is unavailable (SSR/prerender,
 *   private mode, blocked storage, quota exceeded) values live in an in-memory Map and the
 *   app keeps working for the current tab. `storageMode()` reports which one is active.
 * - A value that failed to persist (quota exceeded) lives in memory and wins over the older
 *   copy in localStorage until a later write succeeds.
 * - `storageStatus()` / `subscribeStorageStatus()` let the UI show a warning when storage
 *   falls back to memory or a corrupt store had to be reset (see routes/__root.tsx).
 */

export const STORAGE_PREFIX = 'ccs.'

export interface Envelope<T = unknown> {
  v: number
  data: T
}

type Mode = 'persistent' | 'memory'

export interface StorageStatus {
  mode: Mode
  /** Store keys (without prefix) whose saved data was unreadable and was reset this session. */
  recovered: readonly string[]
}

const memory = new Map<string, string>()
let probed: Storage | null | undefined
let mode: Mode = 'memory'
let recovered: readonly string[] = []
let status: StorageStatus = { mode, recovered }
const statusListeners = new Set<() => void>()

/**
 * Publish a status change. Listeners run in a microtask: stores load lazily during a React
 * render, and notifying another component synchronously from inside a render is not allowed.
 */
function publishStatus(): void {
  if (status.mode === mode && status.recovered === recovered) return
  status = { mode, recovered }
  queueMicrotask(() => statusListeners.forEach((l) => l()))
}

export const SERVER_STORAGE_STATUS: StorageStatus = Object.freeze({ mode: 'persistent', recovered: [] })

/** Stable snapshot for useSyncExternalStore. */
export function storageStatus(): StorageStatus {
  backend()
  return status
}

export function subscribeStorageStatus(listener: () => void): () => void {
  statusListeners.add(listener)
  return () => statusListeners.delete(listener)
}

/** Record that a store's saved data could not be read and was reset to its defaults. */
export function markRecovered(key: string): void {
  if (recovered.includes(key)) return
  recovered = [...recovered, key]
  publishStatus()
}

/** True for the DOMException browsers throw when a write exceeds the storage quota. */
export function isQuotaError(e: unknown): boolean {
  if (typeof e !== 'object' || e === null) return false
  const { name, code } = e as { name?: unknown; code?: unknown }
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014
}

function backend(): Storage | null {
  if (probed !== undefined) return probed
  if (typeof window === 'undefined') return null // do not cache: SSR/prerender
  try {
    const s = window.localStorage
    const probe = `${STORAGE_PREFIX}__probe`
    s.setItem(probe, '1')
    s.removeItem(probe)
    probed = s
    mode = 'persistent'
  } catch {
    probed = null
    mode = 'memory'
  }
  publishStatus()
  return probed
}

/** 'persistent' when localStorage works, 'memory' when progress will be lost on reload. */
export function storageMode(): Mode {
  backend()
  return mode
}

export function fullKey(key: string): string {
  return key.startsWith(STORAGE_PREFIX) ? key : STORAGE_PREFIX + key
}

export function readRaw(key: string): string | null {
  const k = fullKey(key)
  const s = backend()
  // Memory holds only values that could not be persisted, so it is newer than localStorage.
  const pending = memory.get(k)
  if (pending !== undefined) return pending
  if (s) {
    try {
      return s.getItem(k)
    } catch {
      /* storage revoked: nothing readable */
    }
  }
  return null
}

export function writeRaw(key: string, value: string): boolean {
  const k = fullKey(key)
  const s = backend()
  if (s) {
    try {
      s.setItem(k, value)
      memory.delete(k)
      // Everything held back in memory has now been written: storage is persistent again.
      if (mode === 'memory' && memory.size === 0) {
        mode = 'persistent'
        publishStatus()
      }
      return true
    } catch (e) {
      // Quota exceeded or storage revoked: keep the value for this tab and warn.
      console.warn(isQuotaError(e) ? '[storage] quota exceeded; keeping data in memory' : '[storage] write failed; keeping data in memory', k)
      mode = 'memory'
      publishStatus()
    }
  }
  memory.set(k, value)
  return false
}

export function removeRaw(key: string): void {
  const k = fullKey(key)
  memory.delete(k)
  const s = backend()
  if (!s) return
  try {
    s.removeItem(k)
  } catch {
    /* ignore */
  }
}

/** All our keys (with prefix), from both backends. */
export function listKeys(): string[] {
  const keys = new Set<string>(memory.keys())
  const s = backend()
  if (s) {
    try {
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i)
        if (k && k.startsWith(STORAGE_PREFIX) && !k.endsWith('__probe')) keys.add(k)
      }
    } catch {
      /* ignore */
    }
  }
  return [...keys].sort()
}

export interface VersionedSpec<T> {
  /** Current schema version. Bump it and extend `migrate` when the shape changes. */
  version: number
  /**
   * Turn stored data of `fromVersion` (0 = legacy value without an envelope) into the
   * current shape. Must never throw on garbage; return something sane instead.
   */
  migrate: (data: unknown, fromVersion: number) => T
  fallback: () => T
  /**
   * Optional shape check on the stored data before `migrate`. Returning false marks the value
   * corrupt (the store resets to `fallback` and the UI is told), instead of silently migrating
   * garbage. Also used to reject bad entries on import.
   */
  validate?: (data: unknown, fromVersion: number) => boolean
}

export function isEnvelope(x: unknown): x is Envelope {
  return (
    typeof x === 'object' &&
    x !== null &&
    'v' in x &&
    'data' in x &&
    typeof (x as { v: unknown }).v === 'number'
  )
}

/**
 * - `empty`: nothing stored (defaults).
 * - `ok`: decoded and migrated.
 * - `newer`: written by a newer app version; defaults are used and the stored value is left alone.
 * - `corrupt`: not JSON, rejected by `spec.validate`, or migration threw; defaults are used.
 */
export type DecodeStatus = 'empty' | 'ok' | 'newer' | 'corrupt'

/** Decode a raw JSON string with migration, and say how it went. */
export function decodeVersionedResult<T>(raw: string | null, spec: VersionedSpec<T>): { value: T; status: DecodeStatus } {
  if (raw === null) return { value: spec.fallback(), status: 'empty' }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    console.warn('[storage] stored value is not JSON; using defaults')
    return { value: spec.fallback(), status: 'corrupt' }
  }
  try {
    const [data, from] = isEnvelope(parsed) ? [parsed.data, parsed.v] : [parsed, 0]
    if (from > spec.version) {
      console.warn(`[storage] data from a newer app version (v${from}); using defaults`)
      return { value: spec.fallback(), status: 'newer' }
    }
    if (!Number.isInteger(from) || from < 0 || (spec.validate && !spec.validate(data, from))) {
      console.warn('[storage] stored value has an unexpected shape; using defaults')
      return { value: spec.fallback(), status: 'corrupt' }
    }
    return { value: spec.migrate(data, from), status: 'ok' }
  } catch (e) {
    console.warn('[storage] migration failed; using defaults', e)
    return { value: spec.fallback(), status: 'corrupt' }
  }
}

/** Decode a raw JSON string with migration. Exported for tests and import. */
export function decodeVersioned<T>(raw: string | null, spec: VersionedSpec<T>): T {
  return decodeVersionedResult(raw, spec).value
}

export function readVersioned<T>(key: string, spec: VersionedSpec<T>): T {
  return decodeVersioned(readRaw(key), spec)
}

/**
 * Read a store's key. Corrupt data resets that key only: the unreadable value is kept once
 * under `<key>.unreadable` (best effort, for manual recovery), the key is removed, and the
 * status reports it so the UI can say so.
 */
export function readVersionedOrReset<T>(key: string, spec: VersionedSpec<T>): T {
  const raw = readRaw(key)
  const { value, status } = decodeVersionedResult(raw, spec)
  if (status === 'corrupt' && raw !== null) {
    const s = backend()
    try {
      s?.setItem(fullKey(`${key}.unreadable`), raw)
    } catch {
      /* no room for the copy: drop it */
    }
    memory.delete(fullKey(key))
    removeRaw(key)
    markRecovered(key)
  }
  return value
}

/** Returns false when the value only lives in memory (or could not be serialized). */
export function writeVersioned<T>(key: string, version: number, data: T): boolean {
  let json: string
  try {
    json = JSON.stringify({ v: version, data } satisfies Envelope<T>)
  } catch (e) {
    console.warn('[storage] could not serialize', key, e)
    return false
  }
  return writeRaw(key, json)
}

/** Test helper: forget the probed backend, memory and status. */
export function __resetStorageForTests(): void {
  memory.clear()
  probed = undefined
  mode = 'memory'
  recovered = []
  status = { mode, recovered }
  statusListeners.clear()
}
