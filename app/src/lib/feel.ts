/**
 * Feel: the haptic half of a press. Screens call `feel(cue)` at the moment a press means
 * something; there is no setting. Its audible half is `lib/sound.ts` (off by default), called at
 * the same moment, so a pattern here follows the rhythm of its sound.
 *
 * Only the book gives cues. The exam register never calls `feel`: a CBT is silent in the hand
 * as it is on screen (PRODUCT.md). Reduced motion turns off animation, not haptics.
 *
 * Android Chrome has `navigator.vibrate`. iOS Safari has none; what it has (17.4+) is the
 * system tick a native `<input type="checkbox" switch>` plays when a real finger toggles it.
 * `components/Haptic.tsx` places one hidden switch and a clear `<label for>` over each target
 * that should tick, so on iPhone a tap gives one tick and nothing else (no patterns). Never
 * toggle that switch from script: since iOS 26.5 it is silent, and next to the label it would
 * toggle twice.
 */

/** `navigator.vibrate` patterns in ms: buzz, pause, buzz… Each cue stays under 300 ms. */
export const CUES = {
  /** Finger down on an answer tile; 다음 문제 / 마치기. */
  tap: [8],
  /** A settings switch flips. */
  toggle: [10],
  /** 정답 확인 → right: three beats on the sound's notes (0, 55, 110 ms), the landing fuller. */
  correct: [8, 47, 8, 47, 24],
  /** 정답 확인 → missed: one soft buzz. A miss is not a penalty. */
  miss: [28],
  /** Today's goal is met: the ring closes. */
  goal: [14, 70, 14, 70, 44],
} as const satisfies Record<string, readonly number[]>

export type Cue = keyof typeof CUES

/** Can this browser buzz at all? False on iOS Safari, desktop Safari and outside a browser. */
export function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
}

let iosHaptic: boolean | undefined

/**
 * No vibration API, but a native switch to tick and a finger to tick it (iOS Safari 17.4+).
 * Feature-detected, not sniffed: desktop Safari has the switch too, but a fine pointer.
 */
export function iosHapticAvailable(): boolean {
  iosHaptic ??=
    typeof document !== 'undefined' &&
    !canVibrate() &&
    'switch' in document.createElement('input') &&
    typeof matchMedia === 'function' &&
    matchMedia('(pointer: coarse)').matches
  return iosHaptic
}

/** Play a cue's pattern. A no-op where nothing can buzz; never throws. */
export function feel(cue: Cue): void {
  if (!canVibrate()) return
  // Before the first tap the browser refuses (and logs a warning); skip quietly instead.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  try {
    navigator.vibrate([...CUES[cue]])
  } catch {
    /* never let a buzz break a tap */
  }
}
