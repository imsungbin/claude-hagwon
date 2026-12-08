import type { CSSProperties } from 'react'
import type { DayKey } from '../../lib/day'

/**
 * Tori's speech bubble on the book's paper: a sheet-coloured shape with ink text, told apart
 * from the page by tone and a soft tan ground shadow, never an outline (the tail keeps its
 * fill). Passed inline as the mascot's public custom properties.
 */
export const PAGE_BUBBLE = {
  '--tori-bubble-bg': 'var(--color-paper)',
  '--tori-bubble-ink': 'var(--color-ink)',
  '--tori-bubble-line': 'transparent',
  '--tori-bubble-shadow': 'var(--color-ground-shadow)',
} as CSSProperties

/** A stable per-day number for picking one of Tori's line variants (same line all day). */
export function daySeed(day: DayKey | null): number {
  return day ? Number(day.replace(/-/g, '')) || 0 : 0
}
