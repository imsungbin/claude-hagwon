import { getDomain } from '../bank/exams'
import type { ContentLocale, ExamDefinition } from '../data/types'
import { m } from '../i18n'
import { pickText } from '../settings/pickText'
import type { UiLocale } from '../settings/settings'

/** Name of a content language in the UI language ("영어" / "English"). */
export const langName = (l: ContentLocale) => (l === 'ko' ? m.lang_name_ko() : m.lang_name_en())

/** Domain name in the UI language (domain names are content, but they label UI). */
export function domainName(exam: ExamDefinition, domainId: string, ui: UiLocale): string {
  const d = getDomain(exam, domainId)
  return d ? pickText(d.name, ui).text : domainId
}

/** Letter shown for the option at `index` in display order (A, B, C…). */
export const positionLetter = (index: number) => String.fromCharCode(65 + index)
