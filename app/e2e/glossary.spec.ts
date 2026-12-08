import { test, expect } from './fixtures'

test('glossary definitions work by tap and keyboard in explanations and both exams’ notes', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('glossary-seeded')) return
    sessionStorage.setItem('glossary-seeded', '1')
    localStorage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { ui: 'ko', explanation: 'ko' } }))
    localStorage.setItem('ccs.study.practice', JSON.stringify({ v: 1, data: {
      id: 'glossary-practice', examCode: 'CCAR-F', mode: 'random', questionIds: ['ccar-f-utk-0002'],
      optionOrder: null, index: 0, answers: { 'ccar-f-utk-0002': { selected: ['B'], checked: true, correct: true } },
      startedAt: Date.now(), xpEarned: 0, finished: false,
    } }))
  })
  await page.goto('/study/session')
  await page.locator('.practice-explain').click()
  const explanationTerm = page.locator('.explanation-text').getByRole('button', { name: '에이전트 뜻 보기', exact: true }).first()
  await explanationTerm.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('언어 모델이 진행 단계')
  await expect(dialog.getByRole('button', { name: '닫기' })).toBeFocused()
  await expect(explanationTerm).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(explanationTerm).toBeFocused()

  // The question and answer labels never acquire glossary controls.
  await expect(page.locator('.question-stem .glossary-term, .option-label .glossary-term')).toHaveCount(0)
  await expect(page.locator('.option-rationale .glossary-term').first()).toBeVisible()

  await page.goto('/study/notes/ccar-f/1-1')
  const noteTerm = page.locator('.note-section-body').getByRole('button', { name: '도구 결과 뜻 보기', exact: true }).first()
  await noteTerm.focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toContainText('도구 실행 결과')
  await dialog.getByRole('button', { name: '닫기' }).click()
  await expect(noteTerm).toBeFocused()
  await page.keyboard.press('Space')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(noteTerm).toBeFocused()
  await expect(page.locator('code .glossary-term, a .glossary-term')).toHaveCount(0)

  // The route's exam and actual content language win over the saved exam and Korean UI.
  await page.evaluate(() => localStorage.setItem('ccs.settings', JSON.stringify({ v: 2, data: { ui: 'ko', explanation: 'en', exam: 'CCAR-F' } })))
  await page.goto('/study/notes/ccao-f/3-3')
  await expect(page.locator('.note-sheet')).toHaveAttribute('lang', 'en')
  const project = page.locator('.note-section-body').getByRole('button', { name: 'Project 뜻 보기', exact: true }).first()
  await expect(project).toHaveAttribute('lang', 'ko')
  await expect(project.locator('span')).toHaveAttribute('lang', 'en')
  await page.evaluate(async () => { await document.fonts.ready })
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.context().setOffline(true)
  await project.click()
  await expect(dialog).toHaveAttribute('lang', 'en')
  await expect(dialog).toContainText('A workspace with its own conversations')
  await page.keyboard.press('Escape')
  await expect(project).toBeFocused()
  expect(requests).toEqual([])
  await page.context().setOffline(false)
})
