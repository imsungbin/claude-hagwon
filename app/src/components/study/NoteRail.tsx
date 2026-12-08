import type { CSSProperties } from 'react'
import { Link } from '@tanstack/react-router'
import type { ContentLocale, ExamDefinition } from '../../data/types'
import { bankStats } from '../../bank/stats'
import { formatNumber, formatPercent, m } from '../../i18n'
import type { NoteSection } from '../../notes/parse'
import { PRACTICE_SIZE } from '../../study/practice'
import type { TaskAccuracy } from '../../study/taskRecord'
import { WEAK_DOMAIN_MIN_ANSWERS, targetAccuracy } from '../../study/next'
import { Icon } from '../Icon'

/**
 * Beside a note from 64rem (sticky), under it on narrower screens: the note's contents (wide
 * screens only), the learner's record on this task on the domain meters' scale, and the one
 * persimmon action, practising this task. `record` is null until hydrated (stored progress is
 * client-only), and the record's box keeps its height meanwhile so nothing below it moves.
 */
export function NoteRail({
  exam,
  taskId,
  sections,
  locale,
  refsId,
  record,
}: {
  exam: ExamDefinition
  taskId: string
  sections: readonly NoteSection[]
  /** Language of the note's headings; surrounding controls follow the UI language. */
  locale: ContentLocale
  /** Anchor of the note's "공식 문서" section, the contents' last entry. */
  refsId?: string
  record: TaskAccuracy | undefined | null
}) {
  const target = targetAccuracy(exam)
  const count = bankStats(exam.code)?.tasks[taskId] ?? 0
  return (
    <aside className="note-rail">
      <nav className="note-toc" aria-labelledby="note-toc-h">
        <h2 id="note-toc-h">{m.note_toc_heading()}</h2>
        <ol>
          {sections
            .filter((s) => s.titleText)
            .map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} lang={locale}>{s.titleText}</a>
              </li>
            ))}
          {refsId && (
            <li>
              <a href={`#${refsId}`}>{m.note_refs_heading()}</a>
            </li>
          )}
        </ol>
      </nav>
      <section className="note-practice" aria-labelledby="note-practice-h">
        <h2 id="note-practice-h">{m.note_record_heading()}</h2>
        <NoteRecord record={record} target={target} />
        {count > 0 ? (
          <>
            <Link to="/study/session" search={{ start: 'task', task: taskId, exam: exam.code }} className="cta" data-variant="primary">
              {m.note_practice_cta({ id: taskId })}
              <Icon name="arrow-right" />
            </Link>
            <p className="note-practice-desc">
              {count > PRACTICE_SIZE
                ? m.note_practice_desc({ count: formatNumber(count), size: formatNumber(PRACTICE_SIZE) })
                : m.note_practice_desc_all({ count: formatNumber(count) })}
            </p>
          </>
        ) : (
          <p className="note-practice-desc">{m.note_practice_none()}</p>
        )}
      </section>
    </aside>
  )
}

function NoteRecord({ record, target }: { record: TaskAccuracy | undefined | null; target: number }) {
  if (record === null) return <div className="note-record" aria-busy="true" />
  if (!record || record.accuracy === null)
    return (
      <div className="note-record" data-has-data="false">
        <p className="note-record-empty">{m.note_record_empty()}</p>
      </div>
    )
  const below = record.answered >= WEAK_DOMAIN_MIN_ANSWERS && record.accuracy < target
  return (
    <div className="note-record" data-has-data="true" data-below={below ? 'true' : 'false'} style={{ '--target': `${target * 100}%` } as CSSProperties}>
      <p className="note-record-figure">
        <span className="domain-meter-pct">{formatPercent(record.accuracy)}</span>
        <span className="domain-meter-count">{m.note_record_count({ answered: formatNumber(record.answered), correct: formatNumber(record.correct) })}</span>
        {below && (
          <span className="tag domain-meter-below">
            <Icon name="alert" size={14} />
            {m.study_domain_below()}
          </span>
        )}
      </p>
      <span className="domain-meter-track" aria-hidden="true">
        <span className="domain-meter-fill" style={{ width: `${record.accuracy * 100}%` }} />
      </span>
    </div>
  )
}
