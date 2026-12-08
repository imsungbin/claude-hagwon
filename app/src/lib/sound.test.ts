import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../settings/settings'
import { settingsStore, updateSettings } from '../settings/store'
import { SOUNDS, play, streakSemitones, volumeGain } from './sound'

/** A stand-in Web Audio: records what each started source was set to. */
function stubAudio({ fetchOk = true }: { fetchOk?: boolean } = {}) {
  const started: { rate: number; gain: number }[] = []
  const fetch = vi.fn(async () => ({ ok: fetchOk, status: fetchOk ? 200 : 404, arrayBuffer: async () => new ArrayBuffer(8) }))
  class OfflineAudioContext {
    decodeAudioData = async () => ({ duration: 0.5 })
  }
  class AudioContext {
    state = 'running'
    destination = {}
    resume = vi.fn(async () => undefined)
    createGain() {
      const node = { gain: { value: 1 }, connect: (next: unknown) => next }
      return node
    }
    createBufferSource() {
      const src = {
        buffer: null as unknown,
        playbackRate: { value: 1 },
        gainNode: null as null | { gain: { value: number } },
        connect(g: { gain: { value: number } }) {
          src.gainNode = g
          return g
        },
        start() {
          started.push({ rate: src.playbackRate.value, gain: src.gainNode?.gain.value ?? 1 })
        },
      }
      return src
    }
  }
  vi.stubGlobal('window', { AudioContext })
  vi.stubGlobal('OfflineAudioContext', OfflineAudioContext)
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('navigator', { userActivation: { hasBeenActive: true } })
  return { started, fetch }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => settingsStore.set(() => ({ ...DEFAULT_SETTINGS })))
afterEach(() => vi.unstubAllGlobals())

describe('sounds', () => {
  it('has a file for every moment, and none for the exam', () => {
    expect(Object.keys(SOUNDS).sort()).toEqual(['correct', 'done', 'door', 'goal', 'graduate', 'miss', 'xp'])
  })

  it('climbs a streak by scale steps from the third right answer, then holds at 쏠', () => {
    expect([1, 2, 3, 4, 5, 6, 12].map(streakSemitones)).toEqual([0, 0, 2, 4, 5, 7, 7])
  })

  it('maps the slider to gain on a squared curve, clamped', () => {
    expect(volumeGain(100)).toBe(1)
    expect(volumeGain(50)).toBe(0.25)
    expect(volumeGain(0)).toBe(0)
    expect(volumeGain(150)).toBe(1)
    expect(volumeGain(-5)).toBe(0)
  })
})

describe('play', () => {
  it('is silent by default: sound starts off', async () => {
    const { started, fetch } = stubAudio()
    expect(DEFAULT_SETTINGS.soundOn).toBe(false)
    play('correct')
    await flush()
    expect(fetch).not.toHaveBeenCalled()
    expect(started).toEqual([])
  })

  it('plays at the saved volume once sound is on, raised for a streak', async () => {
    const { started } = stubAudio()
    updateSettings({ soundOn: true, soundVolume: 50 })
    play('correct', { semitones: 12 })
    await flush()
    await flush()
    expect(started).toEqual([{ rate: 2, gain: 0.25 }])
  })

  it('stays quiet at volume 0 and before the first tap', async () => {
    const { started } = stubAudio()
    updateSettings({ soundOn: true, soundVolume: 0 })
    play('miss')
    updateSettings({ soundVolume: 80 })
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: false } })
    play('miss')
    await flush()
    expect(started).toEqual([])
  })

  it('never lets a missing file or a missing Web Audio break the press', async () => {
    updateSettings({ soundOn: true })
    const { started } = stubAudio({ fetchOk: false })
    expect(() => play('goal')).not.toThrow()
    await flush()
    expect(started).toEqual([])
    vi.stubGlobal('window', {})
    expect(() => play('goal')).not.toThrow()
  })
})
