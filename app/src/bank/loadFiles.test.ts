import { describe, expect, it, vi } from 'vitest'
import type { Question } from '../data/types'
import { ccarFFixture } from '../fixtures/ccar-f'
import { getExam } from './exams'
import { loadFiles, memoizeLoad, type BankFile } from './load'

const exam = getExam('CCAR-F')!
const [q1, q2, q3, q4] = ccarFFixture as [Question, Question, Question, Question, ...Question[]]

/** A file that resolves after `ms`, so tests can make files arrive out of order. */
const file = (path: string, data: unknown, ms = 0): BankFile => [path, () => new Promise((r) => setTimeout(() => r(data), ms))]

describe('loadFiles', () => {
  it('merges files in the given order, whichever arrives first', async () => {
    const dup = { ...q1, stem: { en: 'later copy' } }
    const bank = await loadFiles(exam, [file('a.json', [q1, q2], 30), file('b.json', [dup, q3], 0)])
    expect(bank.origin).toBe('content')
    expect(bank.questions.map((q) => q.id)).toEqual([q1.id, q2.id, q3.id])
    // the first file's copy of a duplicate id wins, as with one-by-one loading
    expect(bank.byId.get(q1.id)?.stem).toEqual(q1.stem)
    expect(bank.files).toEqual(['a.json', 'b.json'])
  })

  it('drops invalid items with an issue but keeps the rest', async () => {
    const bank = await loadFiles(exam, [file('a.json', [q1, { id: 'broken' }])])
    expect(bank.questions.map((q) => q.id)).toEqual([q1.id])
    expect(bank.issues).toHaveLength(1)
    expect(bank.issues[0]!.file).toBe('a.json')
  })

  it('rejects when the fetch is rejected, so screens show the load error', async () => {
    const failing: BankFile = ['a.json', () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'))]
    await expect(loadFiles(exam, [failing])).rejects.toThrow(/failed to load a\.json/)
  })

  it('rejects when one of four files fails, rather than returning a partial bank', async () => {
    const failing: BankFile = ['c.json', () => Promise.reject(new SyntaxError('Unexpected token'))] // a chunk that does not parse
    const load = loadFiles(exam, [file('a.json', [q1]), file('b.json', [q2], 5), failing, file('d.json', [q3, q4], 10)])
    await expect(load).rejects.toThrow(/failed to load c\.json/)
  })

  it('keeps an empty bank (all files loaded, nothing valid) distinct from a failed load', async () => {
    const bank = await loadFiles(exam, [file('a.json', []), file('b.json', [{ id: 'broken' }])])
    expect(bank.origin).toBe('empty')
  })

  it('falls back to the fixture only when there is no valid content', async () => {
    const bank = await loadFiles(exam, [file('a.json', [])], async () => [q1])
    expect(bank.origin).toBe('fixture')
    const empty = await loadFiles(exam, [file('a.json', [])])
    expect(empty.origin).toBe('empty')
  })
})

describe('memoizeLoad (the loadBank cache)', () => {
  it('shares one load per key while it succeeds', async () => {
    const load = vi.fn(async (key: string) => `bank ${key}`)
    const get = memoizeLoad(load)
    expect(await get('CCAR-F')).toBe('bank CCAR-F')
    expect(await get('CCAR-F')).toBe('bank CCAR-F')
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('forgets a failed load, so a retry fetches again and can succeed', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('bank')
    const get = memoizeLoad(load as (key: string) => Promise<string>)
    await expect(get('CCAR-F')).rejects.toThrow('offline')
    await expect(get('CCAR-F')).resolves.toBe('bank') // the retry
    await expect(get('CCAR-F')).resolves.toBe('bank') // and now it is cached
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('callers waiting on the failed load all see the error, then the retry is shared', async () => {
    let fail!: (e: Error) => void
    const load = vi.fn().mockReturnValueOnce(new Promise((_, reject) => (fail = reject))).mockResolvedValue('bank')
    const get = memoizeLoad(load as (key: string) => Promise<string>)
    const a = get('CCAR-F')
    const b = get('CCAR-F')
    fail(new Error('offline'))
    await expect(a).rejects.toThrow('offline')
    await expect(b).rejects.toThrow('offline')
    const [c, d] = [get('CCAR-F'), get('CCAR-F')]
    expect(await c).toBe('bank')
    expect(await d).toBe('bank')
    expect(load).toHaveBeenCalledTimes(2)
  })
})
