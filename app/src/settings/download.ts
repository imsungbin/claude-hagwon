import { exportProgress } from './backup'

/**
 * Save every stored key as a JSON backup file. Reads raw storage, not the React stores, so it
 * also works from the error screen when a store or screen is broken. Returns false on failure.
 */
export function downloadBackup(now = new Date()): boolean {
  try {
    const blob = new Blob([exportProgress(now)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `claude-cert-study-${now.toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    return true
  } catch (e) {
    console.warn('[backup] export failed', e)
    return false
  }
}
