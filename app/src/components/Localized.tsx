import type { ContentLocale, LocalizedText } from '../data/types'
import { m, useUiLocale } from '../i18n'
import { pickText } from '../settings/pickText'
import { MarkdownBlocks, MarkdownInline } from './Markdown'

/** Small "번역 없음, 원문 표시" marker, in the UI language. */
export function FallbackMarker() {
  const ui = useUiLocale()
  return (
    <small className="fallback-marker" lang={ui} data-fallback-marker="">
      {m.content_fallback_marker()}
    </small>
  )
}

/**
 * Exam content in the requested content language, with English fallback.
 * Text is rendered through the safe Markdown subset (lib/markdown.ts).
 * - `block`: renders a <div> with <p>/<ul>/<ol>/<pre> (stems, explanations, rationales).
 * - default: phrasing content in a <span> (options, labels), valid inside <label>.
 * Sets `lang` to the language actually shown and `data-fallback` when it fell back.
 */
export function Localized({
  text,
  locale,
  block = false,
  className,
  id,
  glossaryExam,
}: {
  text: LocalizedText
  locale: ContentLocale
  block?: boolean
  className?: string
  id?: string
  /** Opt in only for explanations and option rationales, never answer labels. */
  glossaryExam?: string
}) {
  const picked = pickText(text, locale)
  const props = {
    id,
    className: className ? `content-text ${className}` : 'content-text',
    lang: picked.locale,
    'data-fallback': picked.isFallback ? 'true' : undefined,
  }
  if (block)
    return (
      <div {...props}>
        <MarkdownBlocks text={picked.text} glossary={glossaryExam ? { examCode: glossaryExam, locale: picked.locale } : undefined} />
        {picked.isFallback && (
          <p className="fallback-note">
            <FallbackMarker />
          </p>
        )}
      </div>
    )
  return (
    <span {...props}>
      <MarkdownInline text={picked.text} />
      {picked.isFallback && (
        <>
          {' '}
          <FallbackMarker />
        </>
      )}
    </span>
  )
}
