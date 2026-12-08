import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

/**
 * The exam switch: choosing Associate (CCAO-F) moves home, the exam and study hubs, sources and
 * settings to it, and the choice survives a reload. A running mock exam locks the switch, and a
 * hub for the other exam names the running one and offers to resume it.
 * Works whether or not the CCAO-F question bank has content yet (production shows it empty).
 */

const switchRadio = (page: Page, name: RegExp) => page.locator('[data-exam-switch]').getByRole('radio', { name })
/** The segments' radios are visually hidden inside their labels: press the label, as a person does. */
const pick = (page: Page, code: string) => page.locator(`.exam-switch label[data-exam="${code}"]`).click()
const savedExam = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem('ccs.settings') ?? 'null') as { data?: { exam?: string } } | null)?.data?.exam ?? null)

test('switching to Associate on home moves the hubs to CCAO-F, and a reload keeps it', async ({ page }) => {
  await page.goto('/')
  await expect(switchRadio(page, /Architect/)).toBeChecked()
  await expect(page.locator('.home-head .lead')).toContainText('CCAR-F')

  await pick(page, 'CCAO-F')
  await expect(switchRadio(page, /Associate/)).toBeChecked()
  await expect(page.locator('.home-head .lead')).toContainText('Claude Certified Associate – Foundations(CCAO-F)')
  await expect(page.locator('.hall-code')).toHaveText('CCAO-F')
  expect(await savedExam(page)).toBe('CCAO-F')

  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '모의고사' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CCAO-F')
  await expect(page.locator('.setup-head .exam-name')).toHaveText('Claude Certified Associate – Foundations')
  await expect(page.locator('.exam-facts')).toContainText('70문항')
  await expect(page.locator('.domain-weights > li')).toHaveCount(6)
  await expect(page.locator('.exam-rules')).toContainText('70문항 중 60문항만 채점합니다')
  await expect(page.locator('.exam-rules')).not.toContainText('시나리오')
  await expect(switchRadio(page, /Associate/)).toBeChecked()

  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '학습' }).click()
  await expect(page.locator('.domain-meter-list > li')).toHaveCount(6)
  await expect(page.locator('.domain-meter-list > li').first()).toContainText('작업 정의와 프롬프팅')
  await expect(switchRadio(page, /Associate/)).toBeChecked()

  await page.reload()
  await expect(page.locator('.domain-meter-list > li')).toHaveCount(6)
  await expect(switchRadio(page, /Associate/)).toBeChecked()
  await page.goto('/exam')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CCAO-F')
  await page.goto('/settings')
  await expect(page.locator('#settings-cert').getByRole('radio', { name: /Associate/ })).toBeChecked()
  await page.goto('/sources')
  await expect(switchRadio(page, /Associate/)).toBeChecked()

  // And back, from settings.
  await page.goto('/settings')
  await page.locator('#settings-cert').getByRole('radio', { name: /Architect/ }).check()
  expect(await savedExam(page)).toBe('CCAR-F')
  await page.goto('/exam')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CCAR-F')
  await expect(page.locator('.domain-weights > li')).toHaveCount(5)
})

test('a running CCAR-F mock exam locks the switch, and the CCAO-F hub names it and offers to resume it', async ({ page }) => {
  await page.goto('/exam')
  await page.getByRole('button', { name: '시험 시작' }).click()
  await page.waitForURL('**/exam/session')
  await page.locator('.option-label input').first().check()

  // Locked everywhere it is shown, with the reason.
  await page.goto('/')
  await expect(page.locator('.page-home[data-state="hub"]')).toBeVisible()
  await expect(switchRadio(page, /Associate/)).toBeDisabled()
  await expect(switchRadio(page, /Architect/)).toBeDisabled()
  await expect(page.locator('.exam-switch-note')).toContainText('CCAR-F 모의고사가 진행 중이에요. 시험을 마치거나 포기한 뒤에 다른 시험을 고를 수 있어요.')
  await page.goto('/settings')
  await expect(page.locator('#settings-cert').getByRole('radio', { name: /Associate/ })).toBeDisabled()
  expect(await savedExam(page)).not.toBe('CCAO-F')

  // Another tab or an imported backup can still choose CCAO-F meanwhile.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('ccs.settings') ?? '{"v":2,"data":{}}') as { v: number; data: Record<string, unknown> }
    localStorage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { ...saved.data, exam: 'CCAO-F' } }))
  })

  await page.goto('/exam')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CCAO-F')
  const panel = page.locator('.exam-active')
  await expect(panel.getByRole('heading', { name: '진행 중인 CCAR-F 시험이 있습니다' })).toBeVisible()
  await expect(panel).toContainText('이 시험을 마치거나 포기하면 CCAO-F 시험을 시작할 수 있습니다')
  await expect(panel).toContainText('1 / 60')
  await expect(page.getByRole('button', { name: '시험 시작' })).toHaveCount(0)

  // Home and the study room point at the running exam by its code.
  await page.goto('/')
  await expect(page.locator('.today-board-title')).toHaveText('진행 중인 CCAR-F 모의고사')
  await expect(page.locator('.hall-status')).toHaveText('진행 중인 CCAR-F 시험')
  await page.goto('/study')
  await expect(page.locator('.today-board-title')).toHaveText('진행 중인 CCAR-F 모의고사')

  // Resuming opens the CCAR-F session itself.
  await page.goto('/exam')
  await page.locator('.exam-active').getByRole('link', { name: '이어서 풀기' }).click()
  await page.waitForURL('**/exam/session')
  await expect(page.locator('.exam-bar .exam-code')).toHaveText('CCAR-F')
  await expect(page.locator('.option-label input').first()).toBeChecked()

  // Abandoning it frees the switch again.
  await page.goto('/exam')
  await page.locator('.exam-active').getByRole('button', { name: '시험 포기' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '포기하기' }).click()
  await expect(page.locator('.exam-active')).toHaveCount(0)
  await expect(switchRadio(page, /Architect/)).toBeEnabled()
  await pick(page, 'CCAR-F')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CCAR-F')
})

test('an Associate mock exam serves 70 questions and only the result reveals its 10 unscored ones', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { exam: 'CCAO-F' } }))
  })
  await page.goto('/exam')
  const start = page.getByRole('button', { name: '시험 시작' })
  test.skip((await page.locator('.bank-count').innerText()).startsWith('출제 가능한 문항 0'), 'no CCAO-F questions in this build')
  await start.click()
  await page.waitForURL('**/exam/session')
  await expect(page.locator('.exam-progress')).toHaveText('문항 1 / 70')
  await page.locator('.option-label input').first().check()
  await page.locator('.exam-review-toggle').click()
  await expect(page.locator('.review-list > li')).toHaveCount(70)
  // The exam never tells unscored items apart.
  await expect(page.locator('[data-scored]')).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText('채점 제외')

  await page.locator('.exam-submit').click()
  await page.getByRole('button', { name: '제출하기' }).click()
  await page.waitForURL('**/exam/result/**')
  await expect(page.locator('.result-sheet .review-list > li')).toHaveCount(70)
  await expect(page.locator('.result-sheet .review-list > li[data-scored="false"]')).toHaveCount(10)
  await expect(page.locator('.result-estimate-note')).toContainText('70문항 중 10문항은 채점 제외 문항입니다')
  await expect(page.locator('.result-facts > div').first()).toContainText(/\/ 60$/)
  await expect(page.locator('.result-question[data-scored="false"]')).toHaveCount(10)
  await expect(page.locator('.result-question[data-scored="false"] .result-unscored-tag').first()).toHaveText('채점 제외')
  const attempt = await page.evaluate(
    () => (JSON.parse(localStorage.getItem('ccs.exam.attempts') ?? '{"data":[]}') as { data: { total: number; unscoredIds: string[]; items: unknown[] }[] }).data[0],
  )
  expect(attempt).toMatchObject({ total: 60 })
  expect(attempt?.unscoredIds).toHaveLength(10)
  expect(attempt?.items).toHaveLength(70)
})

// Before hydration: the app's scripts are held back (aborted), so only the inline boot script runs.
test.describe('before hydration', () => {
  test.use({ allowedErrors: [/Failed to load resource: net::ERR_FAILED/] })

  test('a saved Associate choice never shows the prerendered Architect page before hydration', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { exam: 'CCAO-F' } })))

    // The prerendered CCAR-F setup is there but invisible.
    await page.route('**/assets/*.js', (route) => route.abort())
    await page.goto('/exam/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('html')).toHaveAttribute('data-exam-pending', '')
    await expect(page.locator('.page-exam-setup h1')).toContainText('CCAR-F')
    await expect(page.locator('.page-exam-setup')).toHaveCSS('visibility', 'hidden')
    // If the app never hydrates, the page comes back rather than staying blank.
    await expect(page.locator('.page-exam-setup')).toHaveCSS('visibility', 'visible', { timeout: 8000 })

    // Hydrated: the saved exam shows and the marker is gone.
    await page.unroute('**/assets/*.js')
    await page.goto('/exam/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('CCAO-F')
    await expect(page.locator('html')).not.toHaveAttribute('data-exam-pending')
    await expect(page.locator('.page-exam-setup')).toHaveCSS('visibility', 'visible')
  })

  test('the default exam gets no pending marker, so its first paint is unchanged', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { exam: 'CCAR-F', theme: 'dark' } })))
    await page.route('**/assets/*.js', (route) => route.abort())
    await page.goto('/exam/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('html')).not.toHaveAttribute('data-exam-pending')
    await expect(page.locator('.page-exam-setup')).toHaveCSS('visibility', 'visible')
  })
})
