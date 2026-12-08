import type { Browser, Page } from '@playwright/test'
import { test, expect } from './fixtures'

/**
 * Direct loads (a reload, a bookmark, a link from outside) of every kind of URL must hydrate
 * without React errors (the fixture fails on any console error, including #418), and the
 * header must mark the right page as current. The server mirrors Cloudflare Pages
 * (scripts/serve-dist.ts): prerendered pages, the SPA shell for /exam/result/* (200) and for
 * unknown paths (404.html, status 404), trailing-slash redirects.
 */

type Saved = Record<string, string>

/** Real saved state: one submitted mock exam (so result and missed-practice URLs exist). */
async function makeSavedState(browser: Browser, baseURL: string | undefined): Promise<{ saved: Saved; attemptId: string }> {
  const context = await browser.newContext({ locale: 'ko-KR', baseURL })
  const page = await context.newPage()
  await page.goto('/exam')
  await page.getByRole('button', { name: '시험 시작' }).click()
  await page.waitForURL('**/exam/session')
  await page.locator('.option-label input').first().check()
  await page.locator('.exam-review-toggle').click()
  await page.locator('.exam-submit').click()
  await page.getByRole('button', { name: '제출하기' }).click()
  await page.waitForURL('**/exam/result/**')
  const attemptId = new URL(page.url()).pathname.split('/').pop()!
  const saved = await page.evaluate(() =>
    Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('ccs.')).map((k) => [k, localStorage.getItem(k)!])),
  )
  await context.close()
  return { saved, attemptId }
}

/** Every URL class, with the nav item that must be current (null: none; 'focus': no header). */
function urlClasses(attemptId: string): [url: string, current: string | null | 'focus', status: number][] {
  return [
    ['/', '/', 200],
    ['/exam', '/exam', 200],
    ['/exam/', '/exam', 200],
    ['/study', '/study', 200],
    ['/settings', '/settings', 200],
    ['/settings#settings-data', '/settings', 200],
    ['/sources', null, 200],
    ['/exam/session', 'focus', 200],
    ['/study/session', '/study', 200],
    ['/study/session?start=random', '/study', 200],
    ['/study/session?start=review', '/study', 200],
    ['/study/session?start=domain&domain=D1', '/study', 200],
    [`/study/session?start=missed&attempt=${attemptId}`, '/study', 200],
    ['/study/session?start=task&task=1.1&exam=CCAR-F', '/study', 200],
    ['/study/notes', '/study', 200],
    ['/study/notes/', '/study', 200],
    ['/study/notes/ccar-f/1-1', '/study', 200],
    // No such task: not prerendered, so the host serves the 404 page (still under 학습).
    ['/study/notes/ccar-f/9-9', '/study', 404],
    [`/exam/result/${attemptId}`, '/exam', 200],
    ['/exam/result/not-a-real-id', '/exam', 200],
    ['/no-such-page', null, 404],
    ['/deep/unknown/path', null, 404],
    ['/dev/mascot', null, 404],
  ]
}

async function currentNav(page: Page): Promise<string[]> {
  return page
    .locator('.site-header a[aria-current="page"]')
    .evaluateAll((links) => links.map((a) => (a.classList.contains('site-title') ? 'logo' : a.getAttribute('href')!)))
}

async function sweep(page: Page, attemptId: string) {
  for (const [url, current, status] of urlClasses(attemptId)) {
    await test.step(url, async () => {
      const res = await page.goto(url, { waitUntil: 'networkidle' })
      expect(res?.status(), `${url} status`).toBe(status)
      await expect(page.locator('main#main')).toBeVisible()
      if (current === 'focus') await expect(page.locator('.site-header')).toHaveCount(0)
      else expect(await currentNav(page), `${url} current nav item`).toEqual(current === '/' ? ['logo', '/'] : current ? [current] : [])
    })
  }
}

let state: { saved: Saved; attemptId: string }

test.beforeAll(async ({ browser }, testInfo) => {
  state = await makeSavedState(browser, testInfo.project.use.baseURL)
})

for (const locale of ['ko-KR', 'en-US']) {
  test.describe(`direct loads, ${locale} browser`, () => {
    test.use({ locale })

    test('fresh state', async ({ page }) => {
      await sweep(page, state.attemptId)
    })

    test('saved progress and a saved dark theme', async ({ page }) => {
      await page.addInitScript((saved: Saved) => {
        if (sessionStorage.getItem('seeded')) return
        sessionStorage.setItem('seeded', '1')
        for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, v)
        const s = JSON.parse(localStorage.getItem('ccs.settings') ?? '{"v":2,"data":{}}')
        localStorage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { ...s.data, theme: 'dark' } }))
      }, state.saved)
      await sweep(page, state.attemptId)
    })

    // Pages prerender (and hydrate) with the default exam, CCAR-F; a saved Associate choice
    // takes over right after hydration and must not cause a mismatch on any URL.
    test('saved progress with the Associate exam chosen', async ({ page }) => {
      await page.addInitScript((saved: Saved) => {
        if (sessionStorage.getItem('seeded')) return
        sessionStorage.setItem('seeded', '1')
        for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, v)
        const s = JSON.parse(localStorage.getItem('ccs.settings') ?? '{"v":2,"data":{}}')
        localStorage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { ...s.data, exam: 'CCAO-F' } }))
      }, state.saved)
      await sweep(page, state.attemptId)
      await page.goto('/exam', { waitUntil: 'networkidle' })
      await expect(page.getByRole('heading', { level: 1 })).toContainText('CCAO-F')
    })
  })
}

test('reloading a result page keeps 모의고사 as the current nav item', async ({ page }) => {
  await page.goto('/exam')
  await page.getByRole('button', { name: '시험 시작' }).click()
  await page.waitForURL('**/exam/session')
  await page.locator('.exam-review-toggle').click()
  await page.locator('.exam-submit').click()
  await page.getByRole('button', { name: '제출하기' }).click()
  await page.waitForURL('**/exam/result/**')
  await expect(page.locator('#result-score')).toBeVisible()
  expect(await currentNav(page)).toEqual(['/exam'])

  const res = await page.reload({ waitUntil: 'networkidle' })
  expect(res?.status()).toBe(200)
  await expect(page.locator('#result-score')).toBeVisible()
  expect(await currentNav(page)).toEqual(['/exam'])
  await expect(page.locator('.site-title')).not.toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.site-nav a[href="/"]')).not.toHaveAttribute('aria-current', 'page')
})
