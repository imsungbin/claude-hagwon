/** Small runtime type guards for data read back from storage or an imported backup. */

export const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

export const isFiniteNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

export const isStringArray = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === 'string')

/** Keep only the entries whose value passes `ok` (drops corrupt entries instead of the whole map). */
export function filterRecord<V>(x: unknown, ok: (v: unknown) => v is V): Record<string, V> {
  const out: Record<string, V> = {}
  if (!isObj(x)) return out
  for (const [k, v] of Object.entries(x)) if (ok(v)) out[k] = v
  return out
}

/** Round and clamp to [min, max]; non-numbers become `min`. */
export function clampInt(x: unknown, min: number, max: number): number {
  const n = isFiniteNumber(x) ? Math.round(x) : min
  return Math.min(max, Math.max(min, n))
}
