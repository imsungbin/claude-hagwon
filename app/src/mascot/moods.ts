/**
 * Tori's moods. Each one is a complete pose (expression, arms, ears, tail, effects),
 * not a face swap, so the figure reads at 32px.
 *
 * - idle: default, holding an acorn
 * - happy: correct answer
 * - cheer: encouragement, streaks, "you've got this"
 * - think: hints and explanations
 * - sad-soft: wrong answer. Sympathetic, never shaming (no tears, no frown lines)
 * - sleep: nothing to do / empty states
 * - dig: review queue, digging a buried acorn back up
 * - celebrate: daily goal reached, mock exam passed
 */
export const TORI_MOODS = ['idle', 'happy', 'cheer', 'think', 'sad-soft', 'sleep', 'dig', 'celebrate'] as const

export type ToriMood = (typeof TORI_MOODS)[number]

export function isToriMood(value: unknown): value is ToriMood {
  return typeof value === 'string' && (TORI_MOODS as readonly string[]).includes(value)
}
