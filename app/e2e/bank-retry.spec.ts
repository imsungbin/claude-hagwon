import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

/**
 * A question bank that fails to download is an error the user can retry in place, never an
 * "empty bank". These tests fail the bank's chunk requests (Playwright routing also turns
 * off the HTTP cache, so a retry really goes back to the network), then let them through.
 */

// Aborted chunk requests log as failed loads; that is the scenario under test.
// (One pattern: a two-element array would be read as Playwright's [value, options] tuple.)
test.use({ allowedErrors: [/Failed to load resource|Failed to fetch dynamically imported module/] })

/** Fail the bank chunks whose file name matches `which` until `restore()` is called. */
async function breakBank(page: Page, which = /questions\.[^/]+\.js$/) {
  let broken = true
  await page.route(/\/assets\/questions\.[^/]+\.js$/, (route) => (broken && which.test(route.request().url()) ? route.abort() : route.continue()))
  return { restore: () => (broken = false) }
}

const errorNotice = (page: Page) => page.locator('.bank-status[data-status="error"]')
const retryButton = (page: Page) => errorNotice(page).getByRole('button', { name: '다시 시도' })

async function expectError(page: Page) {
  await expect(errorNotice(page)).toContainText('문제를 불러오지 못했습니다.')
  await expect(errorNotice(page)).toHaveAttribute('role', 'alert')
  await expect(page.locator('.bank-status[data-status="empty"]')).toHaveCount(0)
}

test('/sources: a failed download shows the error, and retry loads the bank in place', async ({ page }) => {
  const bank = await breakBank(page)
  await page.goto('/sources')
  await expectError(page)
  await expect(page.locator('.sources-table tbody tr')).toHaveCount(0)

  bank.restore()
  const url = page.url()
  await retryButton(page).click()
  await expect(errorNotice(page)).toHaveCount(0)
  await expect(page.locator('.sources-table tbody tr').first()).toBeVisible()
  expect(page.url()).toBe(url) // no reload or navigation
})

test('/sources: one of the four files failing is an error, not a partial bank', async ({ page }) => {
  await breakBank(page, /questions\.aid-[^/]+\.js$/)
  await page.goto('/sources')
  await expectError(page)
  await expect(page.locator('.sources-table tbody tr')).toHaveCount(0)
})

test('/exam: an early start click leaves its waiting state on failure, and retry makes it work', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>((r) => (release = r))
  let broken = true
  await page.route(/\/assets\/questions\.[^/]+\.js$/, async (route) => {
    if (!broken) return route.continue()
    await held
    return route.abort()
  })
  await page.goto('/exam')
  const start = page.getByRole('button', { name: '시험 시작' })
  await start.click()
  await expect(start).toHaveAttribute('aria-disabled', 'true')

  release()
  await expectError(page)
  await expect(start).toBeDisabled()
  await expect(start).not.toHaveAttribute('aria-disabled', 'true')

  broken = false
  await retryButton(page).click()
  await expect(errorNotice(page)).toHaveCount(0)
  await expect(start).toBeEnabled()
  await start.click()
  await page.waitForURL('**/exam/session')
  await expect(page.locator('article.question')).toBeVisible()
})

test('/exam/session: a failed download shows the error, and retry resumes the exam', async ({ page }) => {
  await page.goto('/exam')
  await page.getByRole('button', { name: '시험 시작' }).click()
  await page.waitForURL('**/exam/session')
  const questionId = await page.locator('article.question').getAttribute('data-question-id')

  const bank = await breakBank(page)
  await page.reload()
  await expectError(page)
  await expect(page.locator('article.question')).toHaveCount(0)

  bank.restore()
  await retryButton(page).click()
  await expect(page.locator('article.question')).toHaveAttribute('data-question-id', questionId!)
})

test.describe('practice from a link', () => {
  test.use({ allowedErrors: [/Failed to load resource|Failed to fetch dynamically imported module/] })

  test('/study/session: a practice started from a link survives a failed download after retry', async ({ page }) => {
  const bank = await breakBank(page)
  await page.goto('/study/session?start=random')
  await expectError(page)

  bank.restore()
  await retryButton(page).click()
  await expect(page.locator('.page-practice .question')).toBeVisible()
  await expect(page).toHaveURL(/\/study\/session\/?$/) // the start params are dropped once it starts
  })
})

test('a real empty bank keeps the empty message (no retry offered)', async ({ page }) => {
  // Every file arrives, but none holds a valid question.
  await page.route(/\/assets\/questions\.[^/]+\.js$/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: 'export default [];' }),
  )
  await page.goto('/sources')
  await expect(page.locator('.bank-status[data-status="empty"]')).toHaveText('아직 문제 은행이 비어 있습니다.')
  await expect(errorNotice(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: '다시 시도' })).toHaveCount(0)
})
