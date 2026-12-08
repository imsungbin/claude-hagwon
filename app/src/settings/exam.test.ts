import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { activeExamStore } from '../exam/store'
import type { ExamSession } from '../exam/types'
import { __resetStorageForTests } from '../lib/storage'
import { installFakeWindow } from '../test/fakeStorage'
import { chooseExam } from './exam'
import { settingsStore } from './store'

let uninstall: () => void

beforeEach(() => {
  ;({ uninstall } = installFakeWindow())
  __resetStorageForTests()
  for (const s of [settingsStore, activeExamStore]) s.reload()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  uninstall()
  __resetStorageForTests()
  vi.restoreAllMocks()
})

const running = { id: 's', examCode: 'CCAR-F', questionIds: ['q1'] } as ExamSession

describe('choosing the exam', () => {
  it('switches to a registered exam and persists it', () => {
    expect(chooseExam('ccao-f')).toBe('ok')
    expect(settingsStore.get().exam).toBe('CCAO-F')
    expect(chooseExam('CCAO-F')).toBe('unchanged')
    settingsStore.reload()
    expect(settingsStore.get().exam).toBe('CCAO-F')
  })

  it('ignores unknown exams', () => {
    expect(chooseExam('CCDV-F')).toBe('unknown')
    expect(settingsStore.get().exam).toBe('CCAR-F')
  })

  it('is locked while a mock exam runs, and free again once it ends', () => {
    activeExamStore.set(running)
    expect(chooseExam('CCAO-F')).toBe('locked')
    expect(settingsStore.get().exam).toBe('CCAR-F')
    activeExamStore.set(null)
    expect(chooseExam('CCAO-F')).toBe('ok')
  })
})
