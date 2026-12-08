import { GENERATED_BANK_STATS } from './stats.generated'

/**
 * Question bank size per exam, counted from the content files ahead of time, so pages that
 * only state the size (home) never download the bank (~0.9 MB gzipped).
 * `bank/stats.test.ts` recounts the real bank with the runtime validator and fails when the
 * numbers drift; refresh them with `UPDATE_BANK_STATS=1 pnpm test src/bank/stats.test.ts`.
 */
export interface BankStats {
  /** Valid questions, including `needs-fix`. */
  total: number
  /** Questions mock exams and practice draw from (excludes `needs-fix`). */
  eligible: number
  /** Questions whose answer was checked against official docs (`review.status: verified`). */
  verified: number
  /** Eligible questions per exam-guide task id (questions without one are not counted). */
  tasks: Readonly<Record<string, number>>
}

export function bankStats(examCode: string): BankStats | undefined {
  return GENERATED_BANK_STATS[examCode.toUpperCase()]
}
