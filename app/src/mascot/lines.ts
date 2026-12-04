import { m } from '../i18n'
import type { UiLocale } from '../settings/settings'
import type { ToriMood } from './moods'

/**
 * Tori's copy deck: 3–5 short lines per study-mode moment, Korean in 해요체 and English.
 * Wrong-answer and not-yet lines are encouraging only; they never joke about the miss.
 *
 * Situations:
 * - welcome: study home / first visit of the day
 * - correct, wrong: per-question feedback in study mode
 * - streak: consecutive study days (`count`)
 * - goal: daily goal reached
 * - review_due: missed questions due for review (`count`), "도토리 N개를 묻어뒀어요"
 * - review_empty: nothing due
 * - exam_start: send-off right before a mock exam; Tori leaves the screen after this
 * - exam_exit: back in study mode after leaving an exam without submitting
 * - exam_pass, exam_not_yet: result screen after submitting (Tori comes back)
 */
export const TORI_SITUATIONS = [
  'welcome',
  'correct',
  'wrong',
  'streak',
  'goal',
  'review_due',
  'review_empty',
  'exam_start',
  'exam_exit',
  'exam_pass',
  'exam_not_yet',
] as const

export type ToriSituation = (typeof TORI_SITUATIONS)[number]
/** Situations whose lines include a number. */
export type ToriCountSituation = 'streak' | 'review_due'

type Opts = { locale?: UiLocale } | undefined
type Line = (count: number, o: Opts) => string

const LINES: Record<ToriSituation, readonly Line[]> = {
  welcome: [(_, o) => m.mascot_welcome_1({}, o), (_, o) => m.mascot_welcome_2({}, o), (_, o) => m.mascot_welcome_3({}, o), (_, o) => m.mascot_welcome_4({}, o)],
  correct: [(_, o) => m.mascot_correct_1({}, o), (_, o) => m.mascot_correct_2({}, o), (_, o) => m.mascot_correct_3({}, o), (_, o) => m.mascot_correct_4({}, o)],
  wrong: [
    (_, o) => m.mascot_wrong_1({}, o),
    (_, o) => m.mascot_wrong_2({}, o),
    (_, o) => m.mascot_wrong_3({}, o),
    (_, o) => m.mascot_wrong_4({}, o),
    (_, o) => m.mascot_wrong_5({}, o),
  ],
  streak: [(count, o) => m.mascot_streak_1({ count }, o), (count, o) => m.mascot_streak_2({ count }, o), (count, o) => m.mascot_streak_3({ count }, o)],
  goal: [(_, o) => m.mascot_goal_1({}, o), (_, o) => m.mascot_goal_2({}, o), (_, o) => m.mascot_goal_3({}, o), (_, o) => m.mascot_goal_4({}, o)],
  review_due: [
    (count, o) => m.mascot_review_due_1({ count }, o),
    (count, o) => m.mascot_review_due_2({ count }, o),
    (count, o) => m.mascot_review_due_3({ count }, o),
  ],
  review_empty: [(_, o) => m.mascot_review_empty_1({}, o), (_, o) => m.mascot_review_empty_2({}, o), (_, o) => m.mascot_review_empty_3({}, o)],
  exam_start: [
    (_, o) => m.mascot_exam_start_1({}, o),
    (_, o) => m.mascot_exam_start_2({}, o),
    (_, o) => m.mascot_exam_start_3({}, o),
    (_, o) => m.mascot_exam_start_4({}, o),
  ],
  exam_exit: [(_, o) => m.mascot_exam_exit_1({}, o), (_, o) => m.mascot_exam_exit_2({}, o), (_, o) => m.mascot_exam_exit_3({}, o)],
  exam_pass: [(_, o) => m.mascot_exam_pass_1({}, o), (_, o) => m.mascot_exam_pass_2({}, o), (_, o) => m.mascot_exam_pass_3({}, o), (_, o) => m.mascot_exam_pass_4({}, o)],
  exam_not_yet: [
    (_, o) => m.mascot_exam_not_yet_1({}, o),
    (_, o) => m.mascot_exam_not_yet_2({}, o),
    (_, o) => m.mascot_exam_not_yet_3({}, o),
    (_, o) => m.mascot_exam_not_yet_4({}, o),
  ],
}

/** The mood that fits each situation. Pair with `toriLine` for `<ToriSays>`. */
export const TORI_SITUATION_MOOD: Readonly<Record<ToriSituation, ToriMood>> = {
  welcome: 'idle',
  correct: 'happy',
  wrong: 'sad-soft',
  streak: 'cheer',
  goal: 'celebrate',
  review_due: 'dig',
  review_empty: 'sleep',
  exam_start: 'cheer',
  exam_exit: 'idle',
  exam_pass: 'celebrate',
  exam_not_yet: 'sad-soft',
}

export interface ToriLineOptions {
  /**
   * Picks the variant deterministically (index = seed mod line count), so a line stays
   * stable across re-renders and prerender/hydration. Use e.g. the question index or the
   * day number. Default 0 (the first, canonical line).
   */
  seed?: number
}

/** Number of variants for a situation. */
export function toriLineCount(situation: ToriSituation): number {
  return LINES[situation].length
}

/** One localized line for a situation, in the active UI locale. */
export function toriLine(situation: ToriCountSituation, options: ToriLineOptions & { count: number }): string
export function toriLine(situation: Exclude<ToriSituation, ToriCountSituation>, options?: ToriLineOptions): string
export function toriLine(situation: ToriSituation, options: ToriLineOptions & { count?: number } = {}): string {
  const lines = LINES[situation]
  const seed = Math.trunc(options.seed ?? 0)
  const index = ((seed % lines.length) + lines.length) % lines.length
  const line = lines[index] ?? lines[0]
  return line ? line(options.count ?? 0, undefined) : ''
}

/** Every line for a situation (previews and tests). Defaults to the active UI locale. */
export function toriLines(situation: ToriSituation, options: { count?: number; locale?: UiLocale } = {}): string[] {
  const o = options.locale ? { locale: options.locale } : undefined
  return LINES[situation].map((line) => line(options.count ?? 0, o))
}
