import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

/**
 * /exam renders without the question bank (its size is precounted), so the start button
 * works before the bank has arrived. These tests hold the bank's chunks back to cover that
 * early click: one start only, and the wait announced.
 */

/** Hold every question-bank chunk until the returned function is called. */
async function holdBank(page: Page) {
  let settle!: () => void
  const gate = new Promise<void>((r) => (settle = r))
  await page.route(/\/assets\/questions\.[^/]+\.js$/, async (route) => {
    await gate
    await route.continue()
  })
  return settle
}

const activeSessionId = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem('ccs.exam.active') ?? 'null') as { data?: { id: string } } | null)?.data?.id ?? null)

test('a start clicked before the bank arrives waits, is announced, and starts exactly one exam', async ({ page }) => {
  const release = await holdBank(page)
  await page.goto('/exam')
  const start = page.getByRole('button', { name: '시험 시작' })
  await expect(start).toBeEnabled() // usable before the bank: nothing to wait for on screen
  await expect(page.locator('.bank-status')).toHaveCount(0) // no loading notice to shift the page

  await start.click()
  await expect(start).toHaveAttribute('aria-disabled', 'true')
  await expect(start).toBeFocused() // aria-disabled, not disabled: focus stays on the button
  await expect(page.getByRole('status').filter({ hasText: '불러오는 중' })).toHaveCount(1)
  await start.click({ force: true }) // a real second click (Playwright won't click aria-disabled otherwise): ignored
  await page.keyboard.press('Enter') // ignored too
  expect(page.url()).toMatch(/\/exam\/?$/)
  expect(await activeSessionId(page)).toBeNull()

  release()
  await page.waitForURL('**/exam/session')
  await expect(page.locator('article.question')).toBeVisible()
  const id = await activeSessionId(page)
  expect(id).not.toBeNull()
  await page.waitForTimeout(500) // a stray second start would replace or duplicate the session
  expect(await activeSessionId(page)).toBe(id)
  expect(await page.evaluate(() => localStorage.getItem('ccs.exam.attempts'))).toBeNull()
})

// A bank that fails to load after an early click (error notice, button out of its waiting
// state, retry) is covered in bank-retry.spec.ts.
