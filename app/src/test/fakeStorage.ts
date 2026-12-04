/** In-memory localStorage with a size quota, installed as `window.localStorage` for tests. */
export class FakeStorage implements Storage {
  private map = new Map<string, string>()
  /** Max total characters (keys + values); writes beyond it throw QuotaExceededError. */
  quota = Infinity
  get length() {
    return this.map.size
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null
  }
  getItem(k: string) {
    return this.map.get(k) ?? null
  }
  setItem(k: string, v: string) {
    const used = [...this.map].reduce((n, [kk, vv]) => (kk === k ? n : n + kk.length + vv.length), 0)
    if (used + k.length + v.length > this.quota) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    this.map.set(k, String(v))
  }
  removeItem(k: string) {
    this.map.delete(k)
  }
  clear() {
    this.map.clear()
  }
}

/** Install a fresh FakeStorage as window.localStorage; returns it and an uninstall function. */
export function installFakeWindow(): { storage: FakeStorage; uninstall: () => void } {
  const storage = new FakeStorage()
  const g = globalThis as { window?: unknown }
  const prev = g.window
  g.window = { localStorage: storage, addEventListener() {}, removeEventListener() {} }
  return {
    storage,
    uninstall: () => {
      g.window = prev
    },
  }
}

/** Let queued status notifications (microtasks) run. */
export const flushMicrotasks = () => new Promise<void>((r) => queueMicrotask(r))
