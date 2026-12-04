import { test, expect } from './fixtures'

test('home loads with the site shell and security headers', async ({ page }) => {
  const res = await page.goto('/')
  expect(res?.status()).toBe(200)
  const headers = res!.headers()
  expect(headers['content-security-policy']).toMatch(/script-src 'self' 'sha256-/)
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  await expect(page).toHaveTitle('Claude 자격증 모의시험')
  await expect(page.locator('h1').first()).toBeVisible()
  await expect(page.locator('.site-header')).toBeVisible()
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /비공식/)
})

test('mock exam: answer, flag, reload to resume, submit, see the result', async ({ page }) => {
  await page.goto('/exam')
  const start = page.getByRole('button', { name: '시험 시작' })
  await expect(start).toBeEnabled()
  await start.click()
  await page.waitForURL('**/exam/session')

  const firstOption = page.locator('.option-label input').first()
  await firstOption.check()
  await expect(firstOption).toBeChecked()
  const flag = page.locator('.exam-flag')
  await flag.click()
  await expect(flag).toHaveAttribute('aria-pressed', 'true')
  const questionId = await page.locator('article.question').getAttribute('data-question-id')

  await page.reload()
  await expect(page.locator('.option-label input').first()).toBeChecked()
  await expect(page.locator('.exam-flag')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('article.question')).toHaveAttribute('data-question-id', questionId!)

  await page.locator('.exam-review-toggle').click()
  await page.locator('.exam-submit').click()
  await page.getByRole('button', { name: '제출하기' }).click()
  await page.waitForURL('**/exam/result/**')
  await expect(page.locator('#result-score')).toBeVisible()
  await expect(page.getByText('정답 수')).toBeVisible()
})

test.describe('pages served for another URL hydrate cleanly', () => {
  test('study practice: answer with the keyboard and get feedback', async ({ page }) => {
    await page.goto('/study/session?start=random')
    const options = page.locator('.option-label input')
    await expect(options.first()).toBeVisible()
    await page.locator('body').press('1')
    await expect(options.first()).toBeChecked()
    await page.locator('body').press('Enter')
    await expect(page.locator('.practice-verdict')).toBeVisible()
    await expect(page.locator('.practice-verdict')).toHaveText(/정답이에요|이번엔 놓쳤어요/)
  })

  test('unknown paths show the 404 page with status 404', async ({ page }) => {
    const res = await page.goto('/no-such-page')
    expect(res?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1, name: '페이지를 찾을 수 없습니다.' })).toBeVisible()
    await expect(page).toHaveTitle(/페이지 없음/)
  })
})

test('settings: a language preset persists across reloads', async ({ page }) => {
  await page.goto('/settings')
  const allKo = page.locator('label[data-preset="all-ko"] input')
  await expect(allKo).not.toBeChecked()
  await allKo.check()
  await expect(allKo).toBeChecked()
  await page.reload()
  await expect(page.locator('label[data-preset="all-ko"] input')).toBeChecked()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ccs.settings') ?? 'null'))
  expect(saved).toMatchObject({ v: 2, data: { question: 'ko', explanation: 'ko' } })
})

test('corrupt saved data resets only that store and shows the storage notice', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('ccs.exam.attempts', '{not json')
    localStorage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { theme: 'system', dailyGoal: 25 } }))
  })
  await page.goto('/exam')
  await expect(page.locator('.storage-warning')).toContainText('저장된 기록 일부를 읽을 수 없어')
  await expect(page.getByRole('button', { name: '시험 시작' })).toBeEnabled()
  const stored = await page.evaluate(() => ({ attempts: localStorage.getItem('ccs.exam.attempts'), settings: localStorage.getItem('ccs.settings') }))
  expect(stored.attempts).toBeNull()
  expect(JSON.parse(stored.settings!).data.dailyGoal).toBe(25)
})
