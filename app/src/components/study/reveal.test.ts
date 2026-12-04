import { describe, expect, it } from 'vitest'
import { revealDelta } from './reveal'

const band = { top: 12, bottom: 680 } // e.g. 390×844 phone: no header, the feedback dock from ~692

describe('revealDelta', () => {
  it('does nothing when the correct and chosen tiles are already visible', () => {
    expect(revealDelta([{ top: 300, bottom: 400 }, { top: 420, bottom: 520 }], [{ top: 300, bottom: 400 }], band)).toBe(0)
  })

  it('scrolls down just enough to lift a covered correct tile above the dock', () => {
    expect(revealDelta([{ top: 620, bottom: 760 }], [{ top: 620, bottom: 760 }], band)).toBe(80)
  })

  it('keeps the chosen tile in view too when both fit', () => {
    const chosen = { top: 200, bottom: 330 }
    const correct = { top: 600, bottom: 730 }
    expect(revealDelta([correct, chosen], [correct], band)).toBe(50)
  })

  it('falls back to the correct tile when both cannot fit', () => {
    const chosen = { top: -500, bottom: -380 }
    const correct = { top: 600, bottom: 730 }
    expect(revealDelta([correct, chosen], [correct], band)).toBe(50)
  })

  it('scrolls up when the correct tile is above the band', () => {
    expect(revealDelta([{ top: -100, bottom: 20 }], [{ top: -100, bottom: 20 }], band)).toBe(-112)
  })

  it('aligns a correct tile taller than the band to its top', () => {
    expect(revealDelta([{ top: 400, bottom: 1400 }], [{ top: 400, bottom: 1400 }], band)).toBe(388)
  })

  it('is zero with nothing to reveal', () => {
    expect(revealDelta([], [], band)).toBe(0)
  })
})
