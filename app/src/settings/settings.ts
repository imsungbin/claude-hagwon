import { DEFAULT_EXAM_CODE, resolveExamCode } from '../bank/exams'
import type { ContentLocale } from '../data/types'

/**
 * User settings. Pure module (no React, no storage) so it is easy to test.
 *
 * Two independent language axes:
 * - `ui`: language of buttons/labels (the i18n layer). 'auto' follows the browser.
 * - `question` / `explanation`: language of exam *content* (stems/options vs explanations).
 */

export type UiLocale = 'ko' | 'en'
export const UI_LOCALES: readonly UiLocale[] = ['ko', 'en']

/** Colour theme. 'system' follows prefers-color-scheme. */
export type ThemeSetting = 'system' | 'light' | 'dark'
export const THEME_SETTINGS: readonly ThemeSetting[] = ['system', 'light', 'dark']
export const CONTENT_LOCALES: readonly ContentLocale[] = ['en', 'ko']

export interface Settings {
  /** 'auto' = not chosen yet: follow the browser language. */
  ui: UiLocale | 'auto'
  /** Language of question stems and options in study mode. Default 'en' (like the real exam). */
  question: ContentLocale
  /** Language of explanations and option rationales. Default 'ko'. */
  explanation: ContentLocale
  /** Mock exam always shows questions in English, regardless of `question`. Default true. */
  examQuestionsInEnglish: boolean
  /**
   * Shuffle option order (mock exams and study), seeded per session so resume and result
   * review show the same order. Default true: source answer keys cluster on one letter.
   */
  shuffleOptions: boolean
  /** Questions per day for the study goal. */
  dailyGoal: number
  /** Colour theme. Default 'system'. Added without a version bump: older data gets the default. */
  theme: ThemeSetting
  /**
   * The exam being prepared for (a code from bank/exams.ts EXAMS): home, the exam and study
   * hubs and the sources page follow it. Default CCAR-F; an unknown code falls back to it.
   * Added without a version bump: older data gets the default.
   */
  exam: string
  /** Sound effects in the book (never the exam). Default off: the header control turns them on. */
  soundOn: boolean
  /** Sound effect volume, 0–100. Default 100. */
  soundVolume: number
}

export const SETTINGS_KEY = 'settings'
export const SETTINGS_VERSION = 2

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  ui: 'auto',
  question: 'en',
  explanation: 'ko',
  examQuestionsInEnglish: true,
  shuffleOptions: true,
  dailyGoal: 10,
  theme: 'system',
  exam: DEFAULT_EXAM_CODE,
  soundOn: false,
  soundVolume: 100,
})

export const DAILY_GOAL_MIN = 1
export const DAILY_GOAL_MAX = 100
export const SOUND_VOLUME_MIN = 0
export const SOUND_VOLUME_MAX = 100

// --- Presets ---------------------------------------------------------------

export type PresetId = 'exam-like' | 'all-ko' | 'all-en'

export const PRESETS: Readonly<Record<PresetId, Pick<Settings, 'question' | 'explanation'>>> = {
  /** 실전: questions English, explanations Korean (default). */
  'exam-like': { question: 'en', explanation: 'ko' },
  'all-ko': { question: 'ko', explanation: 'ko' },
  'all-en': { question: 'en', explanation: 'en' },
}

export const PRESET_IDS = Object.keys(PRESETS) as PresetId[]

export function detectPreset(s: Pick<Settings, 'question' | 'explanation'>): PresetId | 'custom' {
  for (const id of PRESET_IDS) {
    const p = PRESETS[id]
    if (p.question === s.question && p.explanation === s.explanation) return id
  }
  return 'custom'
}

export function applyPreset(s: Settings, id: PresetId): Settings {
  return { ...s, ...PRESETS[id] }
}

// --- Locale resolution -------------------------------------------------------

/**
 * saved setting → browser primary language (ko* → ko, anything else → en) → ko.
 */
export function resolveUiLocale(
  setting: Settings['ui'],
  browserLanguages: readonly string[] | undefined,
): UiLocale {
  if (setting === 'ko' || setting === 'en') return setting
  const primary = browserLanguages?.find((l) => typeof l === 'string' && l.length > 0)
  if (!primary) return 'ko'
  return primary.toLowerCase().startsWith('ko') ? 'ko' : 'en'
}

/** The language exam questions are shown in, frozen into a session at start. */
export function examQuestionLocale(s: Settings): ContentLocale {
  return s.examQuestionsInEnglish ? 'en' : s.question
}

// --- Validation / migration ---------------------------------------------------

const isContentLocale = (x: unknown): x is ContentLocale => x === 'en' || x === 'ko'

/** Accept any object and keep only valid fields; everything else falls back to defaults. */
export function sanitizeSettings(x: unknown): Settings {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>
  const d = DEFAULT_SETTINGS
  const volume = typeof o.soundVolume === 'number' && Number.isFinite(o.soundVolume) ? Math.round(o.soundVolume) : d.soundVolume
  const goal = typeof o.dailyGoal === 'number' && Number.isFinite(o.dailyGoal) ? Math.round(o.dailyGoal) : d.dailyGoal
  return {
    ui: o.ui === 'ko' || o.ui === 'en' || o.ui === 'auto' ? o.ui : d.ui,
    question: isContentLocale(o.question) ? o.question : d.question,
    explanation: isContentLocale(o.explanation) ? o.explanation : d.explanation,
    examQuestionsInEnglish:
      typeof o.examQuestionsInEnglish === 'boolean' ? o.examQuestionsInEnglish : d.examQuestionsInEnglish,
    shuffleOptions: typeof o.shuffleOptions === 'boolean' ? o.shuffleOptions : d.shuffleOptions,
    dailyGoal: Math.min(DAILY_GOAL_MAX, Math.max(DAILY_GOAL_MIN, goal)),
    theme: o.theme === 'light' || o.theme === 'dark' || o.theme === 'system' ? o.theme : d.theme,
    exam: resolveExamCode(o.exam),
    soundOn: typeof o.soundOn === 'boolean' ? o.soundOn : d.soundOn,
    soundVolume: Math.min(SOUND_VOLUME_MAX, Math.max(SOUND_VOLUME_MIN, volume)),
  }
}

/**
 * Version history:
 * - v0: a bare settings object without the `{ v, data }` envelope (hand-edited or very
 *   early data). Field names are the same as v1.
 * - v1: `shuffleOptions` defaulted to false and only applied to mock exams.
 * - v2 (current): `shuffleOptions` defaults to true and applies to study too. v1 data is
 *   moved to the new default because v1 never offered a real choice (it was saved as the
 *   old default), and unshuffled sources give away answers (keys cluster on one letter).
 * Add `if (from < 3) d = v2ToV3(d)` steps here when the shape changes.
 */
export function migrateSettings(data: unknown, from: number): Settings {
  let d: Record<string, unknown> = typeof data === 'object' && data !== null ? { ...(data as Record<string, unknown>) } : {}
  if (from < 2) d = { ...d, shuffleOptions: true }
  return sanitizeSettings(d)
}
