import { m } from '../../i18n'
import type { PracticeMode } from '../../study/practice'
import type { VerdictCase } from '../../study/verdict'

/** Name of a practice mode in the UI language ("복습", "도메인 연습"…). */
export function practiceModeLabel(mode: PracticeMode): string {
  switch (mode) {
    case 'review':
      return m.practice_mode_review()
    case 'domain':
      return m.practice_mode_domain()
    case 'missed':
      return m.practice_mode_missed()
    case 'task':
      return m.practice_mode_task()
    default:
      return m.practice_mode_random()
  }
}

const pick = <T,>(variants: readonly T[], seed: number): T => variants[((Math.trunc(seed) % variants.length) + variants.length) % variants.length]!

/**
 * The dock's headline for a verdict case. Plain right/missed answers rotate through a few
 * variants by `seed` (stable per question and day), so the same words do not repeat each time.
 */
export function verdictText(c: VerdictCase, seed: number): string {
  switch (c.kind) {
    case 'mastered':
      return m.practice_verdict_mastered()
    case 'recovered':
      return m.practice_verdict_recovered()
    case 'streak':
      return m.practice_verdict_streak({ count: c.count })
    case 'correct':
      return pick([m.practice_verdict_correct, m.practice_verdict_correct_2, m.practice_verdict_correct_3, m.practice_verdict_correct_4], seed)()
    case 'rough-patch':
      return m.practice_verdict_rough_patch()
    case 'partial':
      return m.practice_verdict_partial({ right: c.right, of: c.of })
    case 'slipped':
      return m.practice_verdict_slipped()
    case 'again':
      return m.practice_verdict_again()
    default:
      return pick([m.practice_verdict_missed, m.practice_verdict_missed_2, m.practice_verdict_missed_3, m.practice_verdict_missed_4], seed)()
  }
}

/** The "buried after a first miss" note, rotated by `seed` like the headline. */
export function buriedText(seed: number): string {
  return pick([m.practice_fate_buried, m.practice_fate_buried_2, m.practice_fate_buried_3], seed)()
}
