/**
 * Sound: the audible half of a moment in the book. Screens call `play(sound)` where they call
 * `feel(cue)`; the two land together. Off by default: the header's sound control turns it on
 * and sets the volume (`soundOn`, `soundVolume` in settings).
 *
 * Only the book makes sound. The exam is silent (PRODUCT.md): nothing on an exam screen calls
 * `play`, and the door into the exam is the last sound before it.
 *
 * Every sound is one short file in C major, decoded once with an OfflineAudioContext (no
 * autoplay warning before the first tap) and played through one AudioContext made on the
 * first press. A file that fails to load or decode stays silent; sound never breaks a press.
 * Imported `?no-inline` so even the smallest is a same-origin file: the CSP's `connect-src
 * 'self'` would refuse to fetch a data: URL.
 */
import correctUrl from '../sound/correct.mp3?no-inline'
import doneUrl from '../sound/done.mp3?no-inline'
import doorUrl from '../sound/door.mp3?no-inline'
import goalUrl from '../sound/goal.mp3?no-inline'
import graduateUrl from '../sound/graduate.mp3?no-inline'
import missUrl from '../sound/miss.mp3?no-inline'
import xpUrl from '../sound/xp.mp3?no-inline'
import { settingsStore } from '../settings/store'

export const SOUNDS = {
  /** 정답 확인 → right: 미-쏠, then a C major chord an octave up, with Tori's cheek pop. */
  correct: correctUrl,
  /** 정답 확인 → missed: a soft low rubber-band twang. Playful, not a penalty. */
  miss: missUrl,
  /** +2 XP for reading an explanation: an acorn drops into a wooden bowl. */
  xp: xpUrl,
  /** An acorn graduates (right from the deepest box): a sprout pops up with a kalimba sparkle. */
  graduate: graduateUrl,
  /** The finished page, goal not met: a five-note marimba run. */
  done: doneUrl,
  /** Today's goal met: kalimba and marimba rise to a sparkling chord. The biggest sound. */
  goal: goalUrl,
  /** Into the exam: one page turn, then quiet. */
  door: doorUrl,
} as const

export type Sound = keyof typeof SOUNDS

/**
 * A run of right answers raises 정답 by scale steps from the third in a row: 레, 미, 파, 쏠.
 * Each play stays a whole major chord, just higher; it stops climbing at 쏠.
 */
const STREAK_STEPS = [2, 4, 5, 7] as const
export function streakSemitones(run: number): number {
  if (run < 3) return 0
  return STREAK_STEPS[Math.min(run - 3, STREAK_STEPS.length - 1)] ?? 7
}

/** Slider position (0–100) to gain. Squared, so the lower half of the slider is usable. */
export function volumeGain(volume: number): number {
  const v = Math.min(100, Math.max(0, volume)) / 100
  return v * v
}

const hasWebAudio = (): boolean => typeof window !== 'undefined' && typeof window.AudioContext === 'function'

let ctx: AudioContext | undefined
const buffers = new Map<Sound, Promise<AudioBuffer | null>>()

function load(sound: Sound): Promise<AudioBuffer | null> {
  let p = buffers.get(sound)
  if (!p) {
    p = fetch(SOUNDS[sound])
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => new OfflineAudioContext(1, 1, 48000).decodeAudioData(data))
      .catch(() => {
        buffers.delete(sound) // try again next time
        return null
      })
    buffers.set(sound, p)
  }
  return p
}

/** Fetch and decode every sound ahead of the first press. Does nothing while sound is off. */
export function warmSounds(): void {
  if (!hasWebAudio() || !settingsStore.get().soundOn) return
  for (const s of Object.keys(SOUNDS) as Sound[]) void load(s)
}

function context(): AudioContext {
  if (!ctx) {
    // iOS: mix with other audio and follow the ring/silent switch, like a game's effects.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'ambient'
    ctx = new window.AudioContext({ latencyHint: 'interactive' })
  }
  return ctx
}

/**
 * Play a sound at the saved volume. A no-op while sound is off, before Web Audio exists, or
 * before the page's first tap (browsers refuse to start audio until then). Never throws.
 */
export function play(sound: Sound, opts: { semitones?: number; volume?: number } = {}): void {
  const { soundOn, soundVolume } = settingsStore.get()
  const volume = opts.volume ?? soundVolume
  if (!soundOn || volume <= 0 || !hasWebAudio()) return
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  try {
    const c = context()
    if (c.state === 'suspended') void c.resume()
    void load(sound).then((buffer) => {
      if (!buffer) return
      const source = c.createBufferSource()
      source.buffer = buffer
      source.playbackRate.value = 2 ** ((opts.semitones ?? 0) / 12)
      const gain = c.createGain()
      gain.gain.value = volumeGain(volume)
      source.connect(gain).connect(c.destination)
      source.start()
    })
  } catch {
    /* never let a sound break a press */
  }
}
