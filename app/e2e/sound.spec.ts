import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

/**
 * Sound (DESIGN.md, Feel and sound): off until the header control turns it on; then the book
 * plays one sound per moment and the exam stays silent. A wrapper records every buffer the page
 * starts (its length and pitch), since headless Chromium plays to nowhere.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __sounds: { ms: number; rate: number }[] }
    w.__sounds = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args: Parameters<typeof start>) {
      w.__sounds.push({ ms: Math.round((this.buffer?.duration ?? 0) * 1000), rate: this.playbackRate.value })
      return start.apply(this, args)
    }
  })
})

const sounds = (page: Page) => page.evaluate(() => (window as unknown as { __sounds: { ms: number; rate: number }[] }).__sounds)

async function checkFirstAnswer(page: Page) {
  await page.goto('/study/session?start=random')
  await page.locator('.option-label').first().click()
  await page.locator('.practice-check').click()
  await expect(page.locator('.practice-verdict')).toBeVisible()
}

test('sound starts off: a checked answer makes no sound', async ({ page }) => {
  await checkFirstAnswer(page)
  await expect(page.getByRole('button', { name: '효과음 설정' })).toBeVisible()
  // Give a late decode the chance to start, then confirm nothing did.
  await page.waitForTimeout(300)
  expect(await sounds(page)).toEqual([])
})

test('the header panel turns sound on, previews it, and remembers', async ({ page }) => {
  await page.goto('/study')
  const speaker = page.getByRole('button', { name: '효과음 설정' })
  await speaker.click()
  const panel = page.getByRole('dialog', { name: '효과음' })
  await expect(panel).toBeVisible()
  const sw = panel.getByRole('switch', { name: '효과음 켜기' })
  await expect(sw).toBeFocused()
  await expect(sw).not.toBeChecked()

  // The panel hangs under the speaker and stays inside the window.
  const b = (await speaker.boundingBox())!
  const p = (await panel.boundingBox())!
  expect(p.y).toBeGreaterThan(b.y + b.height)
  expect(p.x + p.width).toBeLessThanOrEqual(page.viewportSize()!.width)

  await sw.press('Space')
  await expect(sw).toBeChecked()
  await expect.poll(() => sounds(page)).toHaveLength(1)

  const volume = panel.getByRole('slider', { name: '음량' })
  await expect(volume).toHaveValue('100')
  await volume.fill('40')
  await expect(volume).toHaveAttribute('aria-valuetext', '40%')

  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(speaker).toBeFocused()

  await page.reload()
  await page.getByRole('button', { name: '효과음 설정' }).click()
  await expect(page.getByRole('switch', { name: '효과음 켜기' })).toBeChecked()
  await expect(page.getByRole('slider', { name: '음량' })).toHaveValue('40')
})

test('with sound on, a check plays exactly one sound, and the exam stays silent', async ({ page }) => {
  const loaded = new Set<string>()
  page.on('response', (r) => {
    if (r.url().endsWith('.mp3') && r.ok()) loaded.add(new URL(r.url()).pathname)
  })
  await page.goto('/study')
  await page.evaluate(() => localStorage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { soundOn: true } })))
  await checkFirstAnswer(page)
  // Every sound is fetched ahead of its moment, same-origin, past the CSP.
  await expect.poll(() => loaded.size).toBe(7)
  await expect.poll(() => sounds(page)).toHaveLength(1)

  await page.goto('/exam')
  // The exam promises no sound: its header has no speaker.
  await expect(page.getByRole('button', { name: '시험 시작' })).toBeVisible()
  await expect(page.getByRole('button', { name: '효과음 설정' })).toBeHidden()
  await page.getByRole('button', { name: '시험 시작' }).click()
  await page.waitForURL('**/exam/session')
  await page.locator('.option-label').first().click()
  await page.waitForTimeout(300)
  expect(await sounds(page)).toEqual([])
})
