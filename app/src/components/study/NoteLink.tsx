import { Link } from '@tanstack/react-router'
import type { ContentLocale, Question } from '../../data/types'
import { examDir } from '../../bank/exams'
import { m, useUiLocale } from '../../i18n'
import { findNote } from '../../notes/load'
import type { NoteFrom } from '../../notes/from'
import { taskSlug } from '../../notes/parse'
import { Icon } from '../Icon'
import { MarkdownInline } from '../Markdown'

/**
 * "영어 노트 없음, 한국어 표시": a note shown in another language than the explanation setting
 * asks for. Both locales exist for current tasks; future incomplete translations can still
 * use this marker. The content fallback marker's look, with words
 * that say it is the note. The note page, the row under an explanation and the notes index
 * (once for the list) use it.
 */
export function NoteFallbackMarker({ shown }: { shown: ContentLocale }) {
  const ui = useUiLocale()
  return (
    <small className="fallback-marker" lang={ui} data-fallback-marker="">
      {shown === 'ko' ? m.note_fallback_ko_shown() : m.note_fallback_en_shown()}
    </small>
  )
}

/**
 * The row under an explanation that opens the question's concept note: the note's title, "개념
 * 노트 · 과제 1.1" and "이 개념 보기" (an arrow alone on phones). The same `.study-way` row as the
 * study room's other ways in; the exam register repaints it through tokens on the result page.
 * Nothing renders when the question has no task id or its task has no note yet.
 */
export function NoteLink({ question: q, locale, from }: { question: Question; locale: ContentLocale; from: NoteFrom }) {
  const found = findNote(q.examCode, q.taskId, locale)
  if (!found || !q.taskId) return null
  const { note } = found
  return (
    <p className="note-link-row">
      <Link
        to="/study/notes/$exam/$task"
        params={{ exam: examDir(note.exam), task: taskSlug(note.task) }}
        state={{ noteFrom: from }}
        className="study-way note-link"
      >
        <Icon name="study" className="study-way-icon" />
        <span className="study-way-text">
          <span className="study-way-title">
            <span lang={found.locale} data-fallback={found.isFallback ? 'true' : undefined}>
              <MarkdownInline text={note.title} />
            </span>
            {found.isFallback && (
              <>
                {' '}
                <NoteFallbackMarker shown={found.locale} />
              </>
            )}
          </span>
          <span className="study-way-desc">{m.note_link_desc({ id: note.task })}</span>
        </span>
        <span className="note-link-go">
          <span className="note-link-go-label">{m.note_link_go()}</span>
          <Icon name="arrow-right" />
        </span>
      </Link>
    </p>
  )
}
