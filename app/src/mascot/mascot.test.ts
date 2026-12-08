import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

// Messages resolve to their key (+ inputs) so these tests don't depend on compiled Paraglide
// output; the copy itself is checked against messages/*.json below.
vi.mock('../i18n', () => {
  const m = new Proxy(
    {},
    {
      get:
        (_target, key) =>
        (inputs?: Record<string, unknown>) =>
          inputs && Object.keys(inputs).length ? `${String(key)}${JSON.stringify(inputs)}` : String(key),
    },
  )
  return { m, formatNumber: (n: number) => n.toLocaleString('en-US') }
})

import { TORI_MOODS, TORI_SITUATIONS, TORI_SITUATION_MOOD, Tori, ToriSays, isToriMood, toriLine, toriLineCount } from './index'

type Message = string | { match: Record<string, string> }[]
const load = (locale: string): Record<string, Message> =>
  JSON.parse(readFileSync(new URL(`../../messages/${locale}.json`, import.meta.url), 'utf8'))
const ko = load('ko')
const en = load('en')
const mascotKeys = (msgs: Record<string, Message>) => Object.keys(msgs).filter((k) => k.startsWith('mascot_'))
const variants = (msg: Message | undefined): string[] =>
  msg === undefined ? [] : typeof msg === 'string' ? [msg] : msg.flatMap((v) => Object.values(v.match))
const situationKeys = (situation: string) =>
  mascotKeys(ko).filter((k) => new RegExp(`^mascot_${situation}_\\d+$`).test(k))

const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)

describe('copy deck', () => {
  it('has the same mascot keys in ko and en', () => {
    expect(mascotKeys(ko).length).toBeGreaterThan(0)
    expect(mascotKeys(en).sort()).toEqual(mascotKeys(ko).sort())
  })

  it('has 3–5 lines per situation, all wired into toriLine', () => {
    for (const s of TORI_SITUATIONS) {
      const keys = situationKeys(s)
      expect(keys.length, s).toBeGreaterThanOrEqual(3)
      expect(keys.length, s).toBeLessThanOrEqual(5)
      expect(toriLineCount(s), s).toBe(keys.length)
    }
  })

  it('puts the number in every count line', () => {
    for (const s of ['streak', 'review_due'] as const) {
      for (const k of situationKeys(s)) {
        for (const line of [...variants(ko[k]), ...variants(en[k])]) expect(line, k).toContain('{count}')
      }
    }
    expect(ko.mascot_review_due_1).toBe('도토리 {count}개를 묻어뒀어요. 지금 꺼내 볼까요?')
  })

  it('speaks Korean in 해요체', () => {
    for (const s of TORI_SITUATIONS) {
      for (const k of situationKeys(s)) {
        const line = ko[k] as string
        expect(line, k).toMatch(/요[.!?]/)
        expect(line, k).not.toMatch(/(다|니다)\.$/)
      }
    }
  })

  it('never uses failure or blame language after a miss', () => {
    const gentle = ['wrong', 'exam_not_yet', 'exam_exit']
    for (const s of gentle) {
      for (const k of situationKeys(s)) {
        expect(ko[k] as string, k).not.toMatch(/실패|바보|또 틀|왜 틀|실망/)
        for (const line of variants(en[k])) expect(line, k).not.toMatch(/\bfail|oops|again\?|seriously|disappoint/i)
      }
    }
  })
})

describe('toriLine', () => {
  it('picks lines deterministically by seed and wraps around', () => {
    expect(toriLine('correct')).toBe('mascot_correct_1')
    expect(toriLine('correct', { seed: 1 })).toBe('mascot_correct_2')
    expect(toriLine('correct', { seed: toriLineCount('correct') })).toBe('mascot_correct_1')
    expect(toriLine('correct', { seed: -1 })).toBe(`mascot_correct_${toriLineCount('correct')}`)
    expect(toriLine('wrong', { seed: 7 })).toBe(toriLine('wrong', { seed: 7 }))
  })

  it('passes the count through', () => {
    expect(toriLine('review_due', { count: 3 })).toBe('mascot_review_due_1{"count":3}')
    expect(toriLine('streak', { count: 5, seed: 1 })).toBe('mascot_streak_2{"count":5}')
  })

  it('maps every situation to a mood', () => {
    for (const s of TORI_SITUATIONS) expect(isToriMood(TORI_SITUATION_MOOD[s]), s).toBe(true)
  })
})

describe('Tori', () => {
  it('renders every mood as a labelled image', () => {
    for (const mood of TORI_MOODS) {
      const html = render(createElement(Tori, { mood }))
      expect(html, mood).toContain('role="img"')
      expect(html, mood).toContain(`aria-label="mascot_label_${mood.replace('-', '_')}"`)
      expect(html, mood).toContain(`data-mood="${mood}"`)
      expect(html, mood).toContain('viewBox="0 0 200 200"')
    }
  })

  it('uses a custom title as the accessible name', () => {
    expect(render(createElement(Tori, { title: 'Tori waves' }))).toContain('aria-label="Tori waves"')
  })

  it('hides decorative instances from assistive tech', () => {
    const html = render(createElement(Tori, { decorative: true }))
    expect(html).toContain('aria-hidden="true"')
    expect(html).not.toContain('role="img"')
    expect(html).not.toContain('aria-label')
  })

  it('shows the acorn badge and includes the count in the name', () => {
    const html = render(createElement(Tori, { acornCount: 1234 }))
    expect(html).toContain('class="tori-badge"')
    expect(html).toContain('1,234')
    expect(html).toContain('aria-label="mascot_label_with_acorns{&quot;label&quot;:&quot;mascot_label_idle&quot;,&quot;count&quot;:1234}"')
    expect(render(createElement(Tori, { acornCount: -1 }))).not.toContain('tori-badge')
  })

  it('scales detail with size and falls back to 96px for bad sizes', () => {
    expect(render(createElement(Tori, { size: 32 }))).toContain('data-detail="low"')
    expect(render(createElement(Tori, { size: 64 }))).toContain('data-detail="mid"')
    expect(render(createElement(Tori, { size: 96 }))).toContain('data-detail="high"')
    for (const size of [Number.NaN, 0, -5]) expect(render(createElement(Tori, { size }))).toContain('--tori-size:96px')
  })

  it('prints riso grain by size: none at icon sizes, then faint, soft and full', () => {
    const at = (size: number) => render(createElement(Tori, { size }))
    expect(at(32)).toContain('data-grain="off"')
    expect(at(32)).not.toContain('<pattern')
    expect(at(32)).not.toContain('class="t-grain"')
    expect(at(48)).toContain('data-grain="faint"')
    expect(at(64)).toContain('data-grain="soft"')
    expect(at(128)).toContain('data-grain="full"')
    expect(at(128)).toContain('<pattern')
  })

  it('bakes the grain into each form so it moves with that part, never onto the ground', () => {
    const html = render(createElement(Tori, { size: 128, mood: 'celebrate' }))
    // no filter anywhere: the grain is a static pattern laid inside the clipped forms
    expect(html).not.toContain('filter=')
    const overlays = html.match(/class="t-grain" fill="url\(#[^)]+\)"/g) ?? []
    expect(overlays.length).toBeGreaterThan(8)
    const shadow = html.match(/<ellipse class="t-shadow"[^>]*>/)?.[0] ?? ''
    expect(shadow).not.toBe('')
    expect(shadow).not.toContain('url(')
  })

  it('can render still', () => {
    expect(render(createElement(Tori, { animate: false }))).toContain('data-motion="off"')
  })

  it('keeps clip-path ids unique and resolvable across instances', () => {
    const html = render(
      createElement('div', null, ...TORI_MOODS.map((mood) => createElement(Tori, { mood, key: mood }))),
    )
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((x) => x[1])
    expect(ids.length).toBeGreaterThan(TORI_MOODS.length)
    expect(new Set(ids).size).toBe(ids.length)
    for (const [, ref] of html.matchAll(/url\(#([^)]+)\)/g)) expect(ids, ref).toContain(ref)
  })
})

describe('ToriSays', () => {
  it('renders the line beside a decorative Tori', () => {
    const html = render(createElement(ToriSays, { mood: 'happy', placement: 'left', children: '정답이에요!' }))
    expect(html).toContain('data-placement="left"')
    expect(html).toContain('정답이에요!')
    expect(html).toContain('aria-hidden="true"')
    expect(html).not.toContain('role="img"')
    expect(html).not.toContain('role="status"')
  })

  it('announces politely when live', () => {
    expect(render(createElement(ToriSays, { live: true, children: 'hi' }))).toContain('role="status"')
  })
})
