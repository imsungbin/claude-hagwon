/**
 * Content contract shared by the app and the question bank.
 * Exam definitions and questions are data, so new exams need no code changes.
 *
 * Language model:
 * - UI strings (buttons, labels) are handled by the i18n layer, not here.
 * - Exam content (stem, options, explanations) carries its own translations.
 *   English is the source of truth and always present (the real exam is English-only).
 *   Korean is optional per field; when missing, the app falls back to English and says so.
 */

export type ContentLocale = 'en' | 'ko'

/** English is required; other locales are optional translations. */
export type LocalizedText = { en: string } & Partial<Record<Exclude<ContentLocale, 'en'>, string>>

export interface ExamDomain {
  /** e.g. "D1" */
  id: string
  name: LocalizedText
  /** Percentage weight of the exam (all domains sum to 100). */
  weight: number
}

export interface ExamScenario {
  id: string
  name: LocalizedText
}

export interface ExamDefinition {
  /** Official exam code, e.g. "CCAR-F". */
  code: string
  name: string
  /** Items served in one exam, scored and unscored. */
  questionCount: number
  /**
   * Items that count toward the score; the rest (`questionCount - scoredCount`) are unscored
   * items the candidate cannot tell apart, as on the real exam (CCAO-F: 60 of 70).
   * Optional: absent means every item is scored.
   */
  scoredCount?: number
  durationMinutes: number
  /** Scaled passing score, e.g. 720. */
  passingScore: number
  scaleMin: number
  scaleMax: number
  domains: ExamDomain[]
  scenarios: ExamScenario[]
}

export interface QuestionOption {
  /** "A", "B", ... in display order of the source. */
  id: string
  text: LocalizedText
}

export interface QuestionSource {
  /** Short source name, e.g. "utkarsh1agarwal/claude-architect-exam-guide". */
  name: string
  /** Permalink to the file (or repo) the question came from. */
  url: string
  /** SPDX id: "MIT", "CC-BY-4.0", or "original" for questions written for this app. */
  license: 'MIT' | 'CC-BY-4.0' | 'original'
  /** Copyright holder as written in the source LICENSE. */
  author: string
  /** The question's id or number in the source, for traceability. */
  originalId?: string
}

/** An official documentation page a question rests on (docs, help centre, Anthropic pages). */
export interface QuestionRef {
  /** https URL on an official host (see scripts/validate-content.ts for the list). */
  url: string
  /** The page's own title, in English, as the page shows it. */
  title: string
}

export type ReviewStatus =
  /** Normalized from the source, answer not yet independently checked. */
  | 'imported'
  /** Answer checked against official docs / exam guide; explanation reviewed. */
  | 'verified'
  /** Answer or wording looks wrong; excluded from exams until fixed. */
  | 'needs-fix'

export interface Question {
  /** Stable id: `${examCode}-${sourceSlug}-${n}`, e.g. "ccar-f-utk-0042". */
  id: string
  examCode: string
  domainId: string
  /** Exam guide task statement, e.g. "1.3", when the source provides it. */
  taskId?: string
  scenarioId?: string
  type: 'single' | 'multiple'
  /** Number of options to select ("Select 2"); 1 for single. */
  selectCount: number
  stem: LocalizedText
  options: QuestionOption[]
  correctOptionIds: string[]
  /** Why the correct answer is correct. */
  explanation: LocalizedText
  /** Optional per-option rationale, keyed by option id (why a distractor is wrong). */
  optionRationales?: Record<string, LocalizedText>
  /**
   * Optional official pages to read after the explanation, at most 3, most relevant first.
   * Shown under the explanation as "공식 문서"; nothing is shown when absent.
   */
  refs?: QuestionRef[]
  source: QuestionSource
  review: {
    status: ReviewStatus
    notes?: string
  }
}
