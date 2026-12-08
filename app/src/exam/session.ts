import type { ExamSession } from './types'

/**
 * Pure state transitions for an exam session. Each returns a new session object
 * (or the same object when nothing changed).
 */

export function currentQuestionId(s: ExamSession): string | undefined {
  return s.questionIds[s.currentIndex]
}

export function goTo(s: ExamSession, index: number): ExamSession {
  const i = Math.max(0, Math.min(s.questionIds.length - 1, Math.trunc(index)))
  return i === s.currentIndex ? s : { ...s, currentIndex: i }
}

export const next = (s: ExamSession) => goTo(s, s.currentIndex + 1)
export const prev = (s: ExamSession) => goTo(s, s.currentIndex - 1)

/**
 * Select an option. Single-response questions replace the choice. Multiple-response
 * questions toggle, and refuse a new selection once `selectCount` options are chosen
 * (deselect one first). Selecting a struck-out option un-strikes it.
 */
export function selectOption(s: ExamSession, questionId: string, optionId: string): ExamSession {
  const meta = s.meta[questionId]
  if (!meta) return s
  const current = s.answers[questionId] ?? []
  let nextSel: string[]
  if (meta.selectCount <= 1) {
    if (current.length === 1 && current[0] === optionId) return s
    nextSel = [optionId]
  } else if (current.includes(optionId)) {
    nextSel = current.filter((o) => o !== optionId)
  } else {
    if (current.length >= meta.selectCount) return s
    nextSel = [...current, optionId]
  }
  const struck = s.struck[questionId]
  return {
    ...s,
    answers: { ...s.answers, [questionId]: nextSel },
    struck: struck?.includes(optionId) ? { ...s.struck, [questionId]: struck.filter((o) => o !== optionId) } : s.struck,
  }
}

export function clearAnswer(s: ExamSession, questionId: string): ExamSession {
  if (!s.answers[questionId]?.length) return s
  const answers = { ...s.answers }
  delete answers[questionId]
  return { ...s, answers }
}

/** Cross out / restore an option. Striking a selected option also deselects it. */
export function toggleStrike(s: ExamSession, questionId: string, optionId: string): ExamSession {
  const struck = s.struck[questionId] ?? []
  const isStruck = struck.includes(optionId)
  const nextStruck = isStruck ? struck.filter((o) => o !== optionId) : [...struck, optionId]
  const selected = s.answers[questionId] ?? []
  return {
    ...s,
    struck: { ...s.struck, [questionId]: nextStruck },
    answers:
      !isStruck && selected.includes(optionId)
        ? { ...s.answers, [questionId]: selected.filter((o) => o !== optionId) }
        : s.answers,
  }
}

export function toggleFlag(s: ExamSession, questionId: string): ExamSession {
  const flagged = { ...s.flagged }
  if (flagged[questionId]) delete flagged[questionId]
  else flagged[questionId] = true
  return { ...s, flagged }
}

export function setNotes(s: ExamSession, notes: string): ExamSession {
  return notes === s.notes ? s : { ...s, notes }
}
