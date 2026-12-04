import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

/**
 * Concept notes: from a missed question's explanation to the task's note, back to the same
 * explanation, and on to practising just that task. CCAR-F task 1.1 has a note; task practice
 * draws only its questions, so every question here links to it.
 */

/**
 * Choose options from the top until the answer can be checked. Practice draws at random, and a
 * multiple-response question needs as many options as it asks for before "check" is enabled.
 */
async function pick(page: Page) {
  const check = page.locator('.practice-check')
  await expect(page.locator('.option-label').first()).toBeVisible()
  await expect(check).toBeDisabled()
  for (const option of await page.locator('.option-label').all()) {
    if (await check.isEnabled()) return
    await option.click()
  }
}

/** Answer from the top until a question is missed (practice draws at random). */
async function missOne(page: Page) {
  for (let i = 0; i < 10; i++) {
    await pick(page)
    await page.locator('.practice-check').click()
    const dock = page.locator('.practice-dock')
    await expect(dock).not.toHaveAttribute('data-state', 'answering')
    if ((await dock.getAttribute('data-state')) === 'missed') return
    await page.locator('.practice-next').click()
  }
  throw new Error('no miss in ten questions')
}

test('a miss leads to its concept note, back to the explanation, and on to task practice', async ({ page }) => {
  await page.goto('/study/session?start=task&task=1.1&exam=CCAR-F')
  await expect(page.locator('.practice-title')).toHaveText('과제 연습 · 1.1')
  await missOne(page)

  await page.locator('.practice-explain').click()
  const noteLink = page.getByRole('link', { name: /이 개념 보기/ })
  await expect(noteLink).toContainText('과제 1.1')
  await noteLink.click()

  await page.waitForURL('**/study/notes/ccar-f/1-1')
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toContainText('stop_reason')
  await expect(title).toBeFocused()
  await expect(page.locator('.site-nav a[aria-current="page"]')).toHaveAttribute('href', '/study')
  // Fact markers are for reviewers only.
  await expect(page.locator('.note-sheet')).not.toContainText(/\{f\d/)

  // Back to the same question, its explanation open and focus on the link left from.
  await page.getByRole('link', { name: '연습으로 돌아가기' }).click()
  await page.waitForURL('**/study/session')
  await expect(page.locator('.practice-dock')).toHaveAttribute('data-state', 'missed')
  await expect(page.locator('.practice-explain')).toHaveAttribute('aria-expanded', 'true')
  await expect(noteLink).toBeFocused()

  // And from the note, practise the task.
  await noteLink.click()
  await page.getByRole('link', { name: '과제 1.1 연습하기' }).click()
  await page.waitForURL('**/study/session')
  await expect(page.locator('.practice-title')).toHaveText('과제 연습 · 1.1')
  await expect(page.locator('.practice-count')).toContainText('1 / ')
  await expect(page.locator('.practice-dock')).toHaveAttribute('data-state', 'answering')

  // Finishing the task practice offers the note again, beside going again.
  for (let i = 0; i < 20 && !(await page.locator('.done-board').isVisible()); i++) {
    await pick(page)
    await page.locator('.practice-check').click()
    await page.locator('.practice-next').click()
  }
  await expect(page.getByRole('heading', { level: 1, name: '연습 끝!' })).toBeVisible()
  await expect(page.getByRole('link', { name: '같은 연습 한 번 더' })).toBeVisible()
  await page.getByRole('link', { name: '개념 노트 보기' }).click()
  await page.waitForURL('**/study/notes/ccar-f/1-1')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('stop_reason')
})

test('only task practice with a note ends with a way to the note', async ({ page }) => {
  await page.goto('/study/session?start=random&exam=CCAR-F')
  for (let i = 0; i < 20 && !(await page.locator('.done-board').isVisible()); i++) {
    await pick(page)
    await page.locator('.practice-check').click()
    await page.locator('.practice-next').click()
  }
  await expect(page.locator('.done-board')).toBeVisible()
  await expect(page.getByRole('link', { name: '같은 연습 한 번 더' })).toBeVisible()
  await expect(page.getByRole('link', { name: '개념 노트 보기' })).toHaveCount(0)
})

test('a note page as served carries no fact marker outside code', async ({ request }) => {
  const res = await request.get('/study/notes/ccar-f/1-1/')
  expect(res.status()).toBe(200)
  const html = (await res.text()).replace(/<code\b[\s\S]*?<\/code>/g, '').replace(/`[^`\n]*`/g, '')
  expect(html).toContain('stop_reason')
  expect(html).not.toMatch(/\{(?:\d+\.\d+:)?f\d/)
})

test('the index lists every task of the exam and opens the notes that exist', async ({ page }) => {
  await page.goto('/study')
  await page.getByRole('link', { name: /개념 노트/ }).click()
  await page.waitForURL('**/study/notes')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('개념 노트')
  await expect(page.locator('.notes-sheet li[data-task]')).toHaveCount(30)
  await expect(page.locator('li[data-task="1.1"][data-available="true"] a')).toBeVisible()

  await page.getByRole('button', { name: '약한 과제 먼저' }).click()
  await expect(page.getByRole('button', { name: '약한 과제 먼저' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { level: 2, name: '모든 과제, 약한 순' })).toBeVisible()

  await page.locator('li[data-task="1.1"] a').click()
  await page.waitForURL('**/study/notes/ccar-f/1-1')
  await expect(page.getByRole('link', { name: '개념 노트' }).first()).toBeVisible()
})

test('a mock exam result links a question to its note and the note leads back to it', async ({ page }) => {
  await page.goto('/exam')
  await page.getByRole('button', { name: '시험 시작' }).click()
  await page.waitForURL('**/exam/session')
  for (let i = 0; i < 60; i++) {
    await page.locator('.option-label input').first().check()
    if (i < 59) await page.keyboard.press('n')
  }
  await page.locator('.exam-review-toggle').click()
  await page.locator('.exam-submit').click()
  await page.getByRole('button', { name: '제출하기' }).click()
  await page.waitForURL('**/exam/result/**')

  const question = page.locator('.result-question', { has: page.locator('.note-link') }).first()
  const link = question.locator('.note-link')
  const id = await question.getAttribute('id')
  const number = Number(id?.replace('result-q-', ''))
  await link.click()
  await page.waitForURL('**/study/notes/**')
  await page.getByRole('link', { name: `결과로 돌아가기 · 문항 ${number}` }).click()
  await page.waitForURL(`**/exam/result/**#${id}`)
  await expect(page.locator(`#${id}`)).toBeFocused()
  await expect(page.locator(`#${id}`)).toBeInViewport()
})

test('with English explanations, Korean notes say so once, the same way everywhere', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { explanation: 'en' } }))
  })
  const marker = '영어 노트 없음, 한국어 표시'

  // The index: one marker for the list, the rows only marked as fallback text.
  await page.goto('/study/notes', { waitUntil: 'networkidle' })
  await expect(page.locator('main [data-fallback-marker]')).toHaveCount(1)
  await expect(page.locator('main [data-fallback-marker]')).toHaveText(marker)
  await expect(page.locator('li[data-task="1.1"] .note-row-title')).toHaveAttribute('data-fallback', 'true')

  // The note page: its own marker.
  await page.goto('/study/notes/ccar-f/1-1', { waitUntil: 'networkidle' })
  await expect(page.locator('.note-head [data-fallback-marker]')).toHaveText(marker)

  // The row under an explanation: the same marker beside the title.
  await page.goto('/study/session?start=task&task=1.1&exam=CCAR-F')
  await pick(page)
  await page.locator('.practice-check').click()
  await page.locator('.practice-explain').click()
  const row = page.locator('.note-link')
  await expect(row.locator('[data-fallback-marker]')).toHaveText(marker)
  await expect(row.locator('[lang="ko"][data-fallback="true"]')).toContainText('stop_reason')
})
