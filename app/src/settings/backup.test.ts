import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetStorageForTests } from '../lib/storage'
import { activeExamStore, attemptsStore } from '../exam/store'
import { installFakeWindow, type FakeStorage } from '../test/fakeStorage'
import { BACKUP_FORMAT, MAX_BACKUP_CHARS, exportProgress, importProgress } from './backup'
import { DEFAULT_SETTINGS } from './settings'
import { settingsStore } from './store'

let storage: FakeStorage
let uninstall: () => void

const backup = (entries: Record<string, unknown>, version = 1) => JSON.stringify({ format: BACKUP_FORMAT, version, exportedAt: '2026-12-01T00:00:00.000Z', entries })

beforeEach(() => {
  ;({ storage, uninstall } = installFakeWindow())
  __resetStorageForTests()
  for (const s of [settingsStore, activeExamStore, attemptsStore]) s.reload()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  uninstall()
  __resetStorageForTests()
  vi.restoreAllMocks()
})

describe('importProgress validation', () => {
  it('rejects files that are not JSON, not a backup, too large or empty', () => {
    expect(importProgress('not json')).toEqual({ ok: false, error: 'invalid-json' })
    expect(importProgress('[]')).toEqual({ ok: false, error: 'not-a-backup' })
    expect(importProgress('{"format":"something-else"}')).toEqual({ ok: false, error: 'not-a-backup' })
    expect(importProgress(JSON.stringify({ format: BACKUP_FORMAT, version: 1, entries: [] }))).toEqual({ ok: false, error: 'not-a-backup' })
    expect(importProgress(' '.repeat(MAX_BACKUP_CHARS + 1))).toEqual({ ok: false, error: 'not-a-backup' })
    expect(importProgress(backup({ unknown: { v: 1, data: {} } }))).toEqual({ ok: false, error: 'empty' })
  })

  it('rejects a backup or an entry from a newer app version', () => {
    expect(importProgress(backup({ settings: { v: 2, data: {} } }, 2))).toEqual({ ok: false, error: 'newer-version' })
    expect(importProgress(backup({ settings: { v: 99, data: {} } }))).toEqual({ ok: false, error: 'newer-version' })
  })

  it('rejects malformed entries and writes nothing (all or nothing)', () => {
    storage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { ...DEFAULT_SETTINGS, dailyGoal: 33 } }))
    settingsStore.reload()
    const before = storage.getItem('ccs.settings')
    const cases = [
      { settings: { v: 2, data: { ...DEFAULT_SETTINGS, dailyGoal: 5 } }, 'exam.attempts': { v: 1, data: 'not a list' } },
      { settings: { v: 2, data: { dailyGoal: 5 } }, 'exam.active': { v: 1, data: { id: 'x' } } },
      { settings: 'bare value, no envelope' },
      { study: { v: 1, data: [1, 2, 3] } },
      { 'study.practice': { v: 1, data: { id: 'p', questionIds: [], index: 0, answers: {} } } },
    ]
    for (const entries of cases) expect(importProgress(backup(entries))).toEqual({ ok: false, error: 'invalid-data' })
    expect(storage.getItem('ccs.settings')).toBe(before)
    expect(storage.getItem('ccs.exam.attempts')).toBeNull()
    expect(settingsStore.get().dailyGoal).toBe(33)
  })

  it('carries the chosen exam, and reads an unknown one as the default', () => {
    settingsStore.set({ ...DEFAULT_SETTINGS, exam: 'CCAO-F' })
    const file = exportProgress(new Date('2026-12-01T00:00:00Z'))
    storage.clear()
    settingsStore.reload()
    expect(settingsStore.get().exam).toBe('CCAR-F')
    expect(importProgress(file)).toEqual({ ok: true, keys: ['settings'] })
    expect(settingsStore.get().exam).toBe('CCAO-F')

    expect(importProgress(backup({ settings: { v: 2, data: { ...DEFAULT_SETTINGS, exam: 'CCZZ-Q' } } }))).toEqual({ ok: true, keys: ['settings'] })
    expect(settingsStore.get().exam).toBe('CCAR-F')
  })

  it('round-trips an export, ignoring unknown keys', () => {
    settingsStore.set({ ...DEFAULT_SETTINGS, dailyGoal: 42, theme: 'dark' })
    attemptsStore.set([])
    const file = exportProgress(new Date('2026-12-01T00:00:00Z'))
    storage.clear()
    for (const s of [settingsStore, attemptsStore]) s.reload()
    expect(settingsStore.get().dailyGoal).toBe(DEFAULT_SETTINGS.dailyGoal)

    const withExtra = JSON.parse(file)
    withExtra.entries['from.the.future'] = { v: 1, data: 1 }
    const res = importProgress(JSON.stringify(withExtra))
    expect(res).toEqual({ ok: true, keys: ['settings', 'exam.attempts'] })
    expect(settingsStore.get()).toMatchObject({ dailyGoal: 42, theme: 'dark' })
    expect(storage.getItem('ccs.from.the.future')).toBeNull()
  })
})
