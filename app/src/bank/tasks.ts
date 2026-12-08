import taskData from 'virtual:exam-tasks'
import type { ExamDefinition } from '../data/types'

/**
 * The exam guides' tasks ("Task Statement 1.1 …"), per exam. Not part of ExamDefinition (the
 * content contract is frozen), so they sit beside it here, like the other exam facts in
 * `bank/exams.ts`. The one source is `scripts/notes/tasks.json`; the build reads it through
 * `virtual:exam-tasks` (notes/plugin.ts), keeping only these fields.
 *
 * CCAR-F ids and statements are the guide's own. The CCAO-F guide names its skills without
 * numbers: the n.m ids are this project's, in the guide's order, and `title` is the skill name.
 */
export interface ExamTask {
  /** "1.1": the first number is the domain's. */
  id: string
  domainId: string
  /** The guide's name for the task (CCAR-F: the statement itself; CCAO-F: the skill name). */
  title: string
  /** The guide's wording, in English. */
  statement: string
}

export function examTasks(code: string): readonly ExamTask[] {
  return taskData[code.toUpperCase()] ?? []
}

export function getTask(code: string, taskId: string | undefined): ExamTask | undefined {
  return taskId ? examTasks(code).find((t) => t.id === taskId) : undefined
}

/** The exam's tasks grouped under its domains, in guide order. */
export function tasksByDomain(exam: ExamDefinition): { domainId: string; tasks: ExamTask[] }[] {
  const all = examTasks(exam.code)
  return exam.domains.map((d) => ({ domainId: d.id, tasks: all.filter((t) => t.domainId === d.id) }))
}
