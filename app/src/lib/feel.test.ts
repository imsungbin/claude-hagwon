import { afterEach, describe, expect, it, vi } from 'vitest'
import { CUES, canVibrate, feel } from './feel'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('CUES', () => {
  it('keeps every cue short: under 300 ms in all, starting and ending on a buzz', () => {
    for (const [name, pattern] of Object.entries(CUES)) {
      const total = pattern.reduce((a, b) => a + b, 0)
      expect(total, name).toBeLessThanOrEqual(300)
      expect(pattern.length % 2, `${name} ends on a buzz`).toBe(1)
      expect(pattern.every((ms) => Number.isInteger(ms) && ms > 0), name).toBe(true)
    }
  })
})

describe('feel', () => {
  it('does nothing where there is no vibration API (iOS Safari, desktop Safari, Node)', () => {
    vi.stubGlobal('navigator', {})
    expect(canVibrate()).toBe(false)
    expect(() => feel('tap')).not.toThrow()
  })

  it("plays the cue's pattern once the page has been tapped", () => {
    const vibrate = vi.fn(() => true)
    vi.stubGlobal('navigator', { vibrate, userActivation: { hasBeenActive: true } })
    feel('correct')
    expect(vibrate).toHaveBeenCalledWith([8, 47, 8, 47, 24])
  })

  it('stays quiet before the first tap, when the browser would refuse anyway', () => {
    const vibrate = vi.fn(() => true)
    vi.stubGlobal('navigator', { vibrate, userActivation: { hasBeenActive: false } })
    feel('goal')
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('never lets a failing buzz break the press', () => {
    const vibrate = vi.fn(() => {
      throw new Error('blocked')
    })
    vi.stubGlobal('navigator', { vibrate })
    expect(() => feel('miss')).not.toThrow()
    expect(vibrate).toHaveBeenCalledOnce()
  })

  it('hands the browser a fresh array, never the shared cue', () => {
    const vibrate = vi.fn((p: number[]) => {
      p.push(999)
      return true
    })
    vi.stubGlobal('navigator', { vibrate })
    feel('tap')
    expect(CUES.tap).toEqual([8])
  })
})
