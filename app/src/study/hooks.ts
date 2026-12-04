import { useMemo } from 'react'
import { getExam } from '../bank/exams'
import { useToday } from '../lib/day'
import { useSettings } from '../settings/store'
import { summarize, type StudySummary } from './progress'
import { useStudyState } from './store'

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
