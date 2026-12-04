import type { ExamDefinition, ExamDomain, ExamScenario } from '../data/types'
import { ccaoF } from '../data/exams/ccao-f'
import { ccarF } from '../data/exams/ccar-f'

/**
 * All exams the app knows, in the order the exam switcher lists them. Add a definition here
 * (data only) to support a new exam.
 */
export const EXAMS: readonly ExamDefinition[] = [ccarF, ccaoF]

/** The exam a new visitor starts with, and the one prerendered pages show. */
export const DEFAULT_EXAM_CODE = ccarF.code

export function getExam(code: string): ExamDefinition | undefined {
  const c = code.toUpperCase()
  return EXAMS.find((e) => e.code.toUpperCase() === c)
}

/** A registered exam's canonical code for any input (case-insensitive); anything else is the default. */
export function resolveExamCode(code: unknown): string {
  return (typeof code === 'string' && getExam(code)?.code) || DEFAULT_EXAM_CODE
}

export function getDomain(exam: ExamDefinition, domainId: string): ExamDomain | undefined {
  return exam.domains.find((d) => d.id === domainId)
}

/** Content directory name for an exam: `src/content/<code lower>/`. */
export function examDir(code: string): string {
  return code.toLowerCase()
}

export function getScenario(exam: ExamDefinition, scenarioId: string | undefined): ExamScenario | undefined {
  return scenarioId ? exam.scenarios.find((s) => s.id === scenarioId) : undefined
}

/**
 * How many scenarios one exam draws. Not part of ExamDefinition (the content contract is
 * frozen), so it lives here. CCAR-F: community sources citing the exam guide say each exam
 * draws 4 of the 6 scenarios (not confirmed by Anthropic). Default: all scenarios.
 */
const SCENARIOS_PER_EXAM: Readonly<Record<string, number>> = { 'CCAR-F': 4 }

export function scenariosPerExam(exam: ExamDefinition): number {
  return Math.min(exam.scenarios.length, SCENARIOS_PER_EXAM[exam.code] ?? exam.scenarios.length)
}

/** Items that count toward the score (`scoredCount`, default every item), within 1..questionCount. */
export function scoredCountOf(exam: Pick<ExamDefinition, 'questionCount' | 'scoredCount'>): number {
  const n = exam.scoredCount
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n < exam.questionCount ? n : exam.questionCount
}

/**
 * The exam's short name for the switcher ("Architect", "Associate"): a proper noun, shown
 * untranslated with its code. Not part of ExamDefinition (frozen contract): listed here, with a
 * fallback that takes the role out of "Claude Certified <Role> – <Level>".
 */
const SHORT_NAMES: Readonly<Record<string, string>> = { 'CCAR-F': 'Architect', 'CCAO-F': 'Associate' }

export function examShortName(exam: Pick<ExamDefinition, 'code' | 'name'>): string {
  return SHORT_NAMES[exam.code] ?? (exam.name.replace(/^Claude Certified\s+/i, '').replace(/\s+[–-]\s+.*$/, '') || exam.code)
}
