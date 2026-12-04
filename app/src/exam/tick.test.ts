import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { subscribeTick, tickTime } from './hooks'

// The shared exam tick (exam/hooks.ts) behind useRemaining and useExamCountdown.
describe('exam tick', () => {
  const docListeners = new Map<string, Set<() => void>>()
  beforeEach(() => {
    vi.useFakeTimers({ now: 1_000_000 })
    docListeners.clear()
    vi.stubGlobal('document', {
      addEventListener: (type: string, l: () => void) => {
        if (!docListeners.has(type)) docListeners.set(type, new Set())
        docListeners.get(type)!.add(l)
      },
      removeEventListener: (type: string, l: () => void) => docListeners.get(type)?.delete(l),
    })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('runs one 500 ms interval for all listeners and stops with the last one', () => {
    const a = vi.fn()
    const b = vi.fn()
    const offA = subscribeTick(a)
    const offB = subscribeTick(b)
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(1500)
    expect(a).toHaveBeenCalledTimes(3)
    expect(b).toHaveBeenCalledTimes(3)
    expect(tickTime()).toBe(1_001_500)
    offA()
    vi.advanceTimersByTime(500)
    expect(a).toHaveBeenCalledTimes(3)
    expect(b).toHaveBeenCalledTimes(4)
    offB()
    expect(vi.getTimerCount()).toBe(0)
    expect(docListeners.get('visibilitychange')?.size ?? 0).toBe(0)
  })

  it('ticks when the tab becomes visible', () => {
    const a = vi.fn()
    const off = subscribeTick(a)
    vi.setSystemTime(1_000_200)
    docListeners.get('visibilitychange')!.forEach((l) => l())
    expect(a).toHaveBeenCalledTimes(1)
    expect(tickTime()).toBe(1_000_200)
    off()
  })

  it('keeps a stable time while idle and takes a fresh one when ticking starts', () => {
    const idle = tickTime()
    vi.setSystemTime(1_000_300)
    expect(tickTime()).toBe(idle) // repeated reads during one render agree
    const off = subscribeTick(() => {})
    expect(tickTime()).toBe(1_000_300)
    off()
    vi.setSystemTime(1_009_000)
    expect(tickTime()).toBe(1_009_000) // stale time is dropped when ticking stops
  })
})
