import { useSyncExternalStore } from 'react'

/** Local calendar day as "YYYY-MM-DD" (the user's timezone, not UTC). */
export type DayKey = string

export function dayKey(date: Date): DayKey {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function keyToUtc(key: DayKey): number {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)
}

/** Whole days from `a` to `b` (b − a). DST-safe because it works on calendar dates. */
export function daysBetween(a: DayKey, b: DayKey): number {
  return Math.round((keyToUtc(b) - keyToUtc(a)) / 86_400_000)
}

export function addDays(key: DayKey, n: number): DayKey {
  const t = new Date(keyToUtc(key) + n * 86_400_000)
  const y = t.getUTCFullYear()
  const m = String(t.getUTCMonth() + 1).padStart(2, '0')
  const d = String(t.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isDayKey(x: unknown): x is DayKey {
  return typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
}

// --- React: today's key, updating at local midnight ------------------------

function subscribeMidnight(cb: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>
  const schedule = () => {
    const now = new Date()
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1)
    timer = setTimeout(() => {
      cb()
      schedule()
    }, next.getTime() - now.getTime())
  }
  schedule()
  const onVisible = () => cb()
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisible)
  }
}

/** Today's local day key on the client; `null` during prerender and hydration. */
export function useToday(): DayKey | null {
  return useSyncExternalStore(
    subscribeMidnight,
    () => dayKey(new Date()),
    () => null,
  )
}
