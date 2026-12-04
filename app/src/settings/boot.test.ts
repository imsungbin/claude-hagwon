import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { BOOT_SCRIPT, EXAM_PENDING_ATTR } from './boot'

/** Runs the boot script against a stored settings value; returns the attributes it set on <html>. */
function boot(stored: string | null): Record<string, string> {
  const attrs: Record<string, string> = {}
  runInNewContext(BOOT_SCRIPT, {
    localStorage: { getItem: (k: string) => (k === 'ccs.settings' ? stored : null) },
    document: { documentElement: { setAttribute: (n: string, v: string) => (attrs[n] = v) } },
  })
  return attrs
}

const envelope = (data: unknown) => JSON.stringify({ v: 2, data })

describe('boot script', () => {
  it('marks a saved non-default exam as pending (envelope, bare v0 object, any case)', () => {
    expect(boot(envelope({ exam: 'CCAO-F' }))).toEqual({ [EXAM_PENDING_ATTR]: '' })
    expect(boot(JSON.stringify({ exam: 'ccao-f' }))).toEqual({ [EXAM_PENDING_ATTR]: '' })
  })

  it('leaves the default exam, unknown codes and missing data unmarked', () => {
    expect(boot(envelope({ exam: 'CCAR-F' }))).toEqual({})
    expect(boot(envelope({ exam: 'NOPE-X' }))).toEqual({})
    expect(boot(envelope({ exam: 42 }))).toEqual({})
    expect(boot(null)).toEqual({})
  })

  it('applies a manual theme alongside the exam marker, and never throws on bad data', () => {
    expect(boot(envelope({ theme: 'dark', exam: 'CCAO-F' }))).toEqual({ 'data-theme': 'dark', [EXAM_PENDING_ATTR]: '' })
    expect(boot(envelope({ theme: 'system' }))).toEqual({})
    expect(boot('{not json')).toEqual({})
    expect(boot('null')).toEqual({})
    expect(boot(envelope(null))).toEqual({})
  })
})
