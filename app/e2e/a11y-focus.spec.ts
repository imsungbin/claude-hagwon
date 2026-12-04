import { test, expect } from './fixtures'

/**
 * Focus management for keyboard and screen-reader users: when the control just pressed goes
 * away (a route change, a view switch, a remount, a retry), focus lands somewhere meaningful
 * instead of falling back to <body>.
 */

test('an in-app navigation moves focus to the new page heading', async ({ page }) => {
  await page.goto('/settings')
  await page.locator('.site-nav').getByRole('link', { name: '모의시험' }).click()
  await page.waitForURL('**/exam')
  await expect(page.locator('main h1')).toBeFocused()
})

test('switching the language keeps focus on the language switch', async ({ page }) => {
  await page.goto('/settings')
  await page.locator('.lang-switch button[lang="en"]').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('.lang-switch button[lang="en"]')).toBeFocused()
})

test('the exam review sheet and the question take focus when switched to', async ({ page }) => {
  await page.goto('/exam')
  await page.getByRole('button', { name: '시험 시작' }).click()
  await page.waitForURL('**/exam/session')
  await page.locator('.exam-review-toggle').click()
  await expect(page.locator('#exam-review-h')).toBeFocused()
  await expect(page.locator('.review-list button[aria-current="true"]')).toHaveCount(1)
  await page.locator('.review-list button').nth(2).click()
  await expect(page.locator('.question-number')).toBeFocused()
  await expect(page.locator('.question-number')).toContainText('3')
})

test.describe('bank retry', () => {
  test.use({ allowedErrors: [/Failed to load resource|Failed to fetch dynamically imported module/] })

  test('focus follows a retry: the loading notice, then the page heading', async ({ page }) => {
    let release!: () => void
    const held = new Promise<void>((r) => (release = r))
    let mode: 'fail' | 'hold' = 'fail'
    await page.route(/\/assets\/questions\.[^/]+\.js$/, async (route) => {
      if (mode === 'fail') return route.abort()
      await held
      return route.continue()
    })
    await page.goto('/sources')
    const notice = page.locator('.bank-status')
    await expect(notice).toHaveAttribute('data-status', 'error')

    mode = 'hold'
    await notice.getByRole('button', { name: '다시 시도' }).click()
    await expect(notice).toHaveAttribute('data-status', 'loading')
    await expect(notice).toBeFocused()

    release()
    await expect(page.locator('.sources-table tbody tr').first()).toBeVisible()
    await expect(page.locator('main h1')).toBeFocused()
  })

  test('a retry that fails again puts focus back on the retry button', async ({ page }) => {
    await page.route(/\/assets\/questions\.[^/]+\.js$/, (route) => route.abort())
    await page.goto('/sources')
    const retry = page.locator('.bank-status').getByRole('button', { name: '다시 시도' })
    await retry.click()
    await expect(retry).toBeFocused()
  })
})
