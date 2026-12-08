import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

/**
 * Press feel (DESIGN.md, Press and Feel): the book answers a press in the hand, one cue per
 * press; the exam is silent and nothing there moves under the finger. A stub records every
 * navigator.vibrate pattern, since headless Chromium has no motor.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __buzz: number[][] }
    w.__buzz = []
    navigator.vibrate = (p: number | Iterable<number>) => {
      w.__buzz.push(typeof p === 'number' ? [p] : [...p])
      return true
    }
  })
})

const buzzes = (page: Page) => page.evaluate(() => (window as unknown as { __buzz: number[][] }).__buzz)
const travel = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => getComputedStyle(el).getPropertyValue('--press-travel').trim())

test('practice: a pick taps once, the check gives only its verdict, going on taps', async ({ page }) => {
  await page.goto('/study/session?start=random')
  const tile = page.locator('.option-label').first()
  await expect(tile).toBeVisible()
  await tile.click()
  await expect(page.locator('.option-label input').first()).toBeChecked()
  // A click on a label echoes to its input; the pick must still be one cue.
  expect(await buzzes(page)).toEqual([[8]])

  await page.locator('.practice-check').click()
  await expect(page.locator('.practice-verdict')).toBeVisible()
  const verdict = (await buzzes(page)).slice(1)
  expect([[[8, 47, 8, 47, 24]], [[28]]]).toContainEqual(verdict)

  await page.locator('.practice-next').click()
  expect((await buzzes(page)).slice(2)).toEqual([[8]])
  expect(await travel(page, '.cta')).toBe('2px')
})

test('the exam is silent in the hand and still under the finger', async ({ page }) => {
  await page.goto('/exam')
  await page.getByRole('button', { name: '시험 시작' }).click()
  await page.waitForURL('**/exam/session')
  await page.locator('.option-label').first().click()
  await page.locator('.exam-flag').click()
  await expect(page.locator('.exam-flag')).toHaveAttribute('aria-pressed', 'true')
  expect(await buzzes(page)).toEqual([])
  expect(await travel(page, '.exam-flag')).toBe('0px')
})

test('settings: a switch clicks', async ({ page }) => {
  await page.goto('/settings')
  const sw = page.getByRole('switch').first()
  await expect(sw).toBeVisible()
  await sw.click()
  expect(await buzzes(page)).toEqual([[10]])
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('keeps the haptics and drops the press travel', async ({ page }) => {
    await page.goto('/study/session?start=random')
    await page.locator('.option-label').first().click()
    expect(await buzzes(page)).toEqual([[8]])
    expect(await travel(page, '.cta')).toBe('0px')
  })
})
