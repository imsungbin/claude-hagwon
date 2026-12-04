import type { ExamSession } from './types'

/** Countdown derived from the stored start time: reloads and sleeps never pause or reset it. */

export function deadline(s: Pick<ExamSession, 'startedAt' | 'durationMs'>): number {
  return s.startedAt + s.durationMs
}

export function remainingMs(s: Pick<ExamSession, 'startedAt' | 'durationMs'>, now: number): number {
  return Math.max(0, deadline(s) - now)
}

export function isExpired(s: Pick<ExamSession, 'startedAt' | 'durationMs'>, now: number): boolean {
  return now >= deadline(s)
}

/** Elapsed time, capped at the duration (a session reopened after expiry used exactly all of it). */
export function elapsedMs(s: Pick<ExamSession, 'startedAt' | 'durationMs'>, now: number): number {
  return Math.min(s.durationMs, Math.max(0, now - s.startedAt))
}

/** Submit timestamp: never later than the deadline (expired sessions are scored at the deadline). */
export function submitTime(s: Pick<ExamSession, 'startedAt' | 'durationMs'>, now: number): number {
  return Math.min(now, deadline(s))
}

/**
 * Minutes-remaining thresholds. The session screen shows a calm time notice at each one
 * (and the same text goes to screen readers), like an exam hall announcing "15 minutes left".
 */
export const ANNOUNCE_AT_MINUTES = [15, 5, 1] as const

/** The threshold just crossed between two ticks, if any. */
export function crossedThreshold(prevRemainingMs: number, nextRemainingMs: number): number | undefined {
  return ANNOUNCE_AT_MINUTES.find((m) => prevRemainingMs > m * 60_000 && nextRemainingMs <= m * 60_000)
}
