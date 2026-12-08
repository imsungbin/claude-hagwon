import { getLocale } from '../paraglide/runtime.js'

/**
 * Locale-aware formatting with Intl. Every function takes an optional locale and
 * defaults to the active UI locale. Never format numbers/dates by hand in components.
 */

type Loc = string

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>()
function nf(locale: Loc, opts: Intl.NumberFormatOptions): Intl.NumberFormat {
  const k = `n|${locale}|${JSON.stringify(opts)}`
  let f = cache.get(k) as Intl.NumberFormat | undefined
  if (!f) cache.set(k, (f = new Intl.NumberFormat(locale, opts)))
  return f
}
function df(locale: Loc, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const k = `d|${locale}|${JSON.stringify(opts)}`
  let f = cache.get(k) as Intl.DateTimeFormat | undefined
  if (!f) cache.set(k, (f = new Intl.DateTimeFormat(locale, opts)))
  return f
}

export function formatNumber(n: number, locale: Loc = getLocale()): string {
  return nf(locale, {}).format(n)
}

/** 0.734 → "73%" */
export function formatPercent(ratio: number, locale: Loc = getLocale()): string {
  return nf(locale, { style: 'percent', maximumFractionDigits: 0 }).format(ratio)
}

export function formatDateTime(epochMs: number, locale: Loc = getLocale()): string {
  return df(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(epochMs)
}

export function formatDate(epochMs: number, locale: Loc = getLocale()): string {
  return df(locale, { dateStyle: 'medium' }).format(epochMs)
}

function parts(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  return { hours: Math.floor(total / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 }
}

/** Countdown clock "1:59:07" / "59:07". */
export function formatClock(ms: number, locale: Loc = getLocale()): string {
  const { hours, minutes, seconds } = parts(ms)
  const two = nf(locale, { minimumIntegerDigits: 2, useGrouping: false })
  const mm = two.format(minutes)
  const ss = two.format(seconds)
  return hours > 0 ? `${nf(locale, { useGrouping: false }).format(hours)}:${mm}:${ss}` : `${mm}:${ss}`
}

type DurationParts = { hours?: number; minutes?: number; seconds?: number }
type DurationFormatCtor = new (locale: string, opts: { style: 'long' | 'short' | 'narrow' }) => {
  format(d: DurationParts): string
}

/** Human duration, e.g. "1시간 5분" / "1 hr, 5 min". Seconds shown only under a minute. */
export function formatDuration(ms: number, locale: Loc = getLocale(), style: 'long' | 'short' = 'short'): string {
  const { hours, minutes, seconds } = parts(ms)
  const d: DurationParts = hours === 0 && minutes === 0 ? { seconds } : hours === 0 ? { minutes } : { hours, minutes }
  const DF = (Intl as unknown as { DurationFormat?: DurationFormatCtor }).DurationFormat
  if (DF) return new DF(locale, { style }).format(d)
  // Fallback for engines without Intl.DurationFormat.
  const unit = (value: number, u: 'hour' | 'minute' | 'second') =>
    nf(locale, { style: 'unit', unit: u, unitDisplay: style }).format(value)
  const out: string[] = []
  if (d.hours !== undefined) out.push(unit(d.hours, 'hour'))
  if (d.minutes !== undefined) out.push(unit(d.minutes, 'minute'))
  if (d.seconds !== undefined) out.push(unit(d.seconds, 'second'))
  return out.join(' ')
}
