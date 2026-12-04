import { describe, expect, it } from 'vitest'
import { citesLetters, isReordered, letterMapping, optionsReferenceLetters } from './letters'
import { shuffleOptionOrder } from '../exam/assemble'
import { mulberry32 } from '../lib/random'
import { makeQuestion } from '../test/helpers'

describe('letter citations', () => {
  it('detects option letters in English and Korean', () => {
    expect(citesLetters('Option B is wrong because it adds latency.')).toBe(true)
    expect(citesLetters('The answer (C) handles retries.')).toBe(true)
    expect(citesLetters('보기 B는 지연을 늘립니다.')).toBe(true)
    expect(citesLetters("Subagent system prompts (B) don't affect it.")).toBe(true)
    expect(citesLetters('Use f(A) or (AB) here.')).toBe(false)
    expect(citesLetters('Use option A2 of the config.')).toBe(false)
    expect(citesLetters('A good answer explains why.')).toBe(false)
    expect(citesLetters('Choose the option. Because…')).toBe(false)
  })

  it('maps original letters to displayed letters', () => {
    const q = makeQuestion()
    const byId = new Map(q.options.map((o) => [o.id, o]))
    const shown = ['C', 'A', 'B', 'D'].map((id) => byId.get(id)!)
    expect(isReordered(q, shown)).toBe(true)
    expect(isReordered(q, q.options)).toBe(false)
    expect(letterMapping(q, shown)).toEqual([
      { from: 'A', to: 'B' },
      { from: 'B', to: 'C' },
      { from: 'C', to: 'A' },
    ])
  })
})

describe('options that reference other options', () => {
  it('are detected and keep their source order when shuffling', () => {
    const pinned = makeQuestion()
    pinned.options[1] = { id: 'B', text: { en: 'Both B and C are acceptable depending on certainty' } }
    const normal = makeQuestion()
    expect(optionsReferenceLetters(pinned)).toBe(true)
    expect(optionsReferenceLetters(normal)).toBe(false)
    expect(optionsReferenceLetters({ options: [{ id: 'A', text: { en: 'Use the A/B test harness' } }] })).toBe(false)
    const order = shuffleOptionOrder([pinned, ...Array.from({ length: 5 }, () => makeQuestion())], mulberry32(1))
    expect(order[pinned.id]).toEqual(['A', 'B', 'C', 'D'])
    expect(Object.values(order).some((o) => o.join('') !== 'ABCD')).toBe(true)
  })
})
