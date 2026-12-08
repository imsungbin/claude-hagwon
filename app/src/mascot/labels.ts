import { m } from '../i18n'
import type { ToriMood } from './moods'

const LABELS: Record<ToriMood, () => string> = {
  idle: () => m.mascot_label_idle(),
  happy: () => m.mascot_label_happy(),
  cheer: () => m.mascot_label_cheer(),
  think: () => m.mascot_label_think(),
  'sad-soft': () => m.mascot_label_sad_soft(),
  sleep: () => m.mascot_label_sleep(),
  dig: () => m.mascot_label_dig(),
  celebrate: () => m.mascot_label_celebrate(),
}

/** Localized accessible description of a mood ("기뻐하는 토리" / "Tori, happy"). */
export function toriLabel(mood: ToriMood): string {
  return LABELS[mood]()
}
