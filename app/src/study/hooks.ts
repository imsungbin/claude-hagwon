import { useEffect, useMemo } from 'react'
import { getExam } from '../bank/exams'
import { useBank, type Bank } from '../bank/load'
import { attemptsStore, useAttempts } from '../exam/store'
import { useToday } from '../lib/day'
import { useHydrated } from '../lib/hydrated'
import { useSettings } from '../settings/store'
import { summarize, type StudySummary } from './progress'
import { backfillTasks, useStudyState, useTaskRecordState } from './store'
import { needsTaskBackfill, taskAccuracy, type TaskAccuracy } from './taskRecord'

/**
 * Dashboard/mascot numbers for one exam: due today, streak, today's progress vs goal,
 * XP, queue size and per-domain accuracy. `null` during prerender/hydration (no "today").
 */
export function useStudySummary(examCode: string): StudySummary | null {
  const state = useStudyState()
  const [settings] = useSettings()
  const today = useToday()
  return useMemo(() => {
    const exam = getExam(examCode)
    if (!exam || !today) return null
    return summarize(state, exam, today, settings.dailyGoal)
  }, [state, examCode, today, settings.dailyGoal])
}

/**
 * Count the stored mock exams of a loaded bank's exam that the per-task record does not hold
 * yet (submitted before it existed, or in another tab). For pages that load the bank anyway
 * (practice, results). The attempt list only triggers it: the backfill reads the list and the
 * record from storage itself, so a tab whose copies are behind never writes from them.
 */
export function useTaskBackfill(bank: Bank | undefined): void {
  const attempts = useAttempts()
  useEffect(() => {
    if (bank && bank.origin !== 'empty') backfillTasks(bank, () => attemptsStore.read())
  }, [bank, attempts])
}

/**
 * One exam's record per task (`null` during prerender and hydration). When some stored mock
 * exam is not counted yet, the exam's bank is loaded once to count it; otherwise nothing loads.
 */
export function useTaskRecord(examCode: string): Readonly<Record<string, TaskAccuracy>> | null {
  const hydrated = useHydrated()
  const taskRecord = useTaskRecordState()
  const attempts = useAttempts()
  const pending = hydrated && needsTaskBackfill(taskRecord, attempts, examCode)
  const bankState = useBank(pending ? examCode : undefined)
  useTaskBackfill(pending && bankState.status === 'ready' ? bankState.bank : undefined)
  const record = useMemo(() => taskAccuracy(taskRecord, examCode), [taskRecord, examCode])
  return hydrated ? record : null
}
