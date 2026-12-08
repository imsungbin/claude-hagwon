import { DEFAULT_EXAM_CODE, getExam } from '../bank/exams'
import type { ExamDefinition } from '../data/types'
import { activeExamStore, useActiveExam } from '../exam/store'
import type { ExamSession } from '../exam/types'
import { useStore } from '../lib/store'
import { settingsStore } from './store'

/**
 * The exam being prepared for (Settings → exam): which exam home, the exam and study hubs and
 * the sources page show. There is one mock exam session and one practice session app-wide, and
 * each carries its own exam code, so both keep working whichever exam is chosen.
 *
 * Prerender and the hydration render use the default (CCAR-F), like every stored setting; a
 * different saved choice takes over right after hydration.
 */
export function useActiveExamCode(): string {
  return useStore(settingsStore).exam
}

/** The chosen exam's definition (always a registered exam). */
export function useActiveExamDefinition(): ExamDefinition {
  const code = useActiveExamCode()
  return getExam(code) ?? getExam(DEFAULT_EXAM_CODE)!
}

export type ChooseExamResult = 'ok' | 'unchanged' | 'unknown' | 'locked'

/**
 * Choose the exam to prepare for. Refused for unknown codes, and while a mock exam is running:
 * its clock does not stop and it is the only exam session there can be, so the choice waits
 * until it is submitted or abandoned.
 */
export function chooseExam(code: string): ChooseExamResult {
  const exam = getExam(code)
  if (!exam) return 'unknown'
  if (activeExamStore.get()) return 'locked'
  if (settingsStore.get().exam === exam.code) return 'unchanged'
  settingsStore.set((s) => ({ ...s, exam: exam.code }))
  return 'ok'
}

/** The switch's state: the chosen code, and the running mock exam that locks it (or null). */
export function useExamSwitch(): { code: string; lockedBy: ExamSession | null } {
  return { code: useActiveExamCode(), lockedBy: useActiveExam() }
}
