import type { ContentLocale, LocalizedText } from '../data/types'

export interface PickedText {
  text: string
  /** The locale `text` is actually in (use it for the element's `lang`). */
  locale: ContentLocale
  /** True when the requested translation was missing and English was used instead. */
  isFallback: boolean
}

/**
 * Pick a translation. English is the source of truth and always present;
 * a missing or blank Korean translation falls back to English with `isFallback: true`
 * so the UI can show the "번역 없음, 원문 표시" marker.
 */
export function pickText(localized: LocalizedText, locale: ContentLocale): PickedText {
  if (locale !== 'en') {
    const t = localized[locale]
    if (typeof t === 'string' && t.trim().length > 0) return { text: t, locale, isFallback: false }
    return { text: localized.en, locale: 'en', isFallback: true }
  }
  return { text: localized.en, locale: 'en', isFallback: false }
}
