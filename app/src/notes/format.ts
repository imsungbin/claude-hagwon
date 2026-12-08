/** Shared section names for the validator, build plugin and rendered note anchors. */
export const NOTE_LOCALES = ['ko', 'en'] as const
export type NoteLocale = (typeof NOTE_LOCALES)[number]

export const NOTE_HEADINGS = {
  ko: ['시험이 묻는 것', '핵심 개념', '자주 나오는 함정', '시험 가이드와 지금 문서'],
  en: ['What the exam asks', 'Key concepts', 'Common traps', 'Exam guide and current docs'],
} as const
