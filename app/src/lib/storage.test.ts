import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushMicrotasks, installFakeWindow, type FakeStorage } from '../test/fakeStorage'
import {
  __resetStorageForTests,
  decodeVersionedResult,
  isQuotaError,
  readRaw,
  readVersionedOrReset,
  storageMode,
  storageStatus,
  subscribeStorageStatus,
  writeRaw,
  writeVersioned,
  type VersionedSpec,
} from './storage'
import { createPersistentStore } from './store'

const spec: VersionedSpec<{ n: number }> = {
  version: 2,
  validate: (d) => typeof d === 'object' && d !== null && !Array.isArray(d),
  migrate: (d) => ({ n: typeof (d as { n?: unknown }).n === 'number' ? (d as { n: number }).n : 0 }),
  fallback: () => ({ n: -1 }),
}

let storage: FakeStorage
let uninstall: () => void

beforeEach(() => {
  ;({ storage, uninstall } = installFakeWindow())
  __resetStorageForTests()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  uninstall()
  __resetStorageForTests()
  vi.restoreAllMocks()
})

describe('decodeVersionedResult', () => {
  it('reports empty, ok, newer and corrupt', () => {
    expect(decodeVersionedResult(null, spec)).toEqual({ value: { n: -1 }, status: 'empty' })
    expect(decodeVersionedResult('{"v":2,"data":{"n":5}}', spec)).toEqual({ value: { n: 5 }, status: 'ok' })
    expect(decodeVersionedResult('{"v":3,"data":{"n":5}}', spec).status).toBe('newer')
    expect(decodeVersionedResult('{not json', spec).status).toBe('corrupt')
    expect(decodeVersionedResult('{"v":2,"data":[1,2]}', spec).status).toBe('corrupt')
    expect(decodeVersionedResult('{"v":-1,"data":{}}', spec).status).toBe('corrupt')
    expect(decodeVersionedResult('"just a string"', spec).status).toBe('corrupt')
  })

  it('treats a migration that throws as corrupt', () => {
    const throwing = { ...spec, migrate: () => { throw new Error('boom') } }
    expect(decodeVersionedResult('{"v":1,"data":{}}', throwing)).toEqual({ value: { n: -1 }, status: 'corrupt' })
  })
})

describe('corrupt data resets only its own key', () => {
  it('removes the bad key, keeps a copy, reports it, and leaves other keys alone', async () => {
    storage.setItem('ccs.a', '{broken')
    storage.setItem('ccs.b', '{"v":2,"data":{"n":7}}')
    const seen = vi.fn()
    subscribeStorageStatus(seen)

    expect(readVersionedOrReset('a', spec)).toEqual({ n: -1 })
    expect(storage.getItem('ccs.a')).toBeNull()
    expect(storage.getItem('ccs.a.unreadable')).toBe('{broken')
    expect(readVersionedOrReset('b', spec)).toEqual({ n: 7 })
    expect(storageStatus().recovered).toEqual(['a'])
    expect(storageStatus().mode).toBe('persistent')
    await flushMicrotasks()
    expect(seen).toHaveBeenCalled()
  })

  it('leaves data from a newer app version in place and does not report it', () => {
    storage.setItem('ccs.a', '{"v":9,"data":{"n":1}}')
    expect(readVersionedOrReset('a', spec)).toEqual({ n: -1 })
    expect(storage.getItem('ccs.a')).toBe('{"v":9,"data":{"n":1}}')
    expect(storageStatus().recovered).toEqual([])
  })

  it('a persistent store over corrupt data starts from defaults and saves cleanly', () => {
    storage.setItem('ccs.s', '[[[')
    const store = createPersistentStore({ key: 's', ...spec })
    expect(store.get()).toEqual({ n: -1 })
    store.set({ n: 3 })
    expect(JSON.parse(storage.getItem('ccs.s')!)).toEqual({ v: 2, data: { n: 3 } })
  })
})

describe('quota exceeded', () => {
  it('recognises quota errors from different browsers', () => {
    expect(isQuotaError(new DOMException('x', 'QuotaExceededError'))).toBe(true)
    expect(isQuotaError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' })).toBe(true)
    expect(isQuotaError({ code: 22 })).toBe(true)
    expect(isQuotaError(new Error('other'))).toBe(false)
    expect(isQuotaError(null)).toBe(false)
  })

  it('keeps the newer value in memory, switches to memory mode, and recovers when a write fits', async () => {
    expect(writeRaw('k', 'old')).toBe(true)
    expect(storageMode()).toBe('persistent')
    await flushMicrotasks()
    const seen = vi.fn()
    subscribeStorageStatus(seen)

    storage.quota = 10
    expect(writeRaw('k', 'a much longer value')).toBe(false)
    expect(storageMode()).toBe('memory')
    expect(readRaw('k')).toBe('a much longer value') // not the stale 'old' in localStorage
    await flushMicrotasks()
    expect(seen).toHaveBeenCalledTimes(1)

    storage.quota = Infinity
    expect(writeRaw('k', 'fits now')).toBe(true)
    expect(storageMode()).toBe('persistent')
    expect(readRaw('k')).toBe('fits now')
  })

  it('a store write over quota does not throw and the app keeps the value', () => {
    const store = createPersistentStore({ key: 'q', ...spec })
    storage.quota = 5
    expect(() => store.set({ n: 42 })).not.toThrow()
    expect(store.get()).toEqual({ n: 42 })
    expect(storageMode()).toBe('memory')
  })

  it('writeVersioned reports values that cannot be serialized', () => {
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    expect(writeVersioned('c', 1, cyclic)).toBe(false)
    expect(readRaw('c')).toBeNull()
  })
})

describe('storage that throws on access', () => {
  it('falls back to memory without throwing', () => {
    const g = globalThis as { window?: unknown }
    g.window = {
      get localStorage(): Storage {
        throw new DOMException('denied', 'SecurityError')
      },
    }
    __resetStorageForTests()
    expect(storageMode()).toBe('memory')
    expect(writeRaw('x', '1')).toBe(false)
    expect(readRaw('x')).toBe('1')
  })
})
