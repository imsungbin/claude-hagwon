import { STORAGE_PREFIX, decodeVersionedResult, isEnvelope, listKeys, readRaw, removeRaw, writeRaw } from '../lib/storage'
import type { PersistentStore } from '../lib/store'
import { activeExamStore, attemptsStore } from '../exam/store'
import { practiceStore, studyStore, taskRecordStore } from '../study/store'
import { settingsStore } from './store'

/** Export / import / reset of everything the app keeps in localStorage. */

export const BACKUP_FORMAT = 'claude-cert-study-backup'
export const BACKUP_VERSION = 1

/** Stored keys (without prefix) and the store that owns each. */
const STORES: Record<string, PersistentStore<unknown>> = {
  settings: settingsStore as PersistentStore<unknown>,
  study: studyStore as PersistentStore<unknown>,
  'study.practice': practiceStore as PersistentStore<unknown>,
  'study.tasks': taskRecordStore as PersistentStore<unknown>,
  'exam.active': activeExamStore as PersistentStore<unknown>,
  'exam.attempts': attemptsStore as PersistentStore<unknown>,
}

/** Larger than any real backup (localStorage itself holds about 5 MB); refuse before parsing. */
export const MAX_BACKUP_CHARS = 5_000_000

export interface Backup {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: string
  entries: Record<string, unknown>
}

export function exportProgress(now = new Date()): string {
  const entries: Record<string, unknown> = {}
  for (const key of Object.keys(STORES)) {
    const raw = readRaw(key)
    if (raw === null) continue
    try {
      entries[key] = JSON.parse(raw)
    } catch {
      /* skip corrupt */
    }
  }
  const backup: Backup = { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), entries }
  return JSON.stringify(backup, null, 2)
}

export type ImportError = 'invalid-json' | 'not-a-backup' | 'newer-version' | 'empty' | 'invalid-data'
export type ImportResult = { ok: true; keys: string[] } | { ok: false; error: ImportError }

/**
 * Replace stored data with a backup, all or nothing. Unknown keys are ignored. Every known
 * entry must be a `{ v, data }` envelope that its store accepts (same check as on load); if
 * any is newer than this app or malformed, nothing is written.
 */
export function importProgress(text: string): ImportResult {
  if (text.length > MAX_BACKUP_CHARS) return { ok: false, error: 'not-a-backup' }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'invalid-json' }
  }
  if (typeof parsed !== 'object' || parsed === null || (parsed as Backup).format !== BACKUP_FORMAT) {
    return { ok: false, error: 'not-a-backup' }
  }
  const b = parsed as Backup
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) return { ok: false, error: 'newer-version' }
  if (typeof b.entries !== 'object' || b.entries === null || Array.isArray(b.entries)) return { ok: false, error: 'not-a-backup' }
  const keys = Object.keys(b.entries).filter((k) => Object.hasOwn(STORES, k))
  if (keys.length === 0) return { ok: false, error: 'empty' }
  for (const k of keys) {
    const entry = b.entries[k]
    if (!isEnvelope(entry)) return { ok: false, error: 'invalid-data' }
    const { status } = decodeVersionedResult(JSON.stringify(entry), STORES[k]!.spec)
    if (status === 'newer') return { ok: false, error: 'newer-version' }
    if (status !== 'ok') return { ok: false, error: 'invalid-data' }
  }
  for (const k of keys) writeRaw(k, JSON.stringify(b.entries[k]))
  // A backup from before the per-task record replaces the history it counted: start it over,
  // and the stored attempts are counted again on the next backfill.
  if (keys.includes('exam.attempts') && !keys.includes('study.tasks')) removeRaw('study.tasks')
  for (const k of Object.keys(STORES)) if (keys.includes(k) || k === 'study.tasks') STORES[k]!.reload()
  return { ok: true, keys }
}

/** Delete all app data (every `ccs.` key) and reset stores to defaults. */
export function resetAllProgress(): void {
  for (const k of listKeys()) if (k.startsWith(STORAGE_PREFIX)) removeRaw(k)
  for (const s of Object.values(STORES)) s.reload()
}
