import { m } from '../../i18n'
import type { PracticeMode } from '../../study/practice'

/** Name of a practice mode in the UI language ("복습", "도메인 연습"…). */
export function practiceModeLabel(mode: PracticeMode): string {
  switch (mode) {
    case 'review':
      return m.practice_mode_review()
    case 'domain':
      return m.practice_mode_domain()
    case 'missed':
      return m.practice_mode_missed()
    default:
      return m.practice_mode_random()
  }
}
