import { useState, type CSSProperties } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { examDir } from '../../../bank/exams'
import { tasksByDomain, type ExamTask } from '../../../bank/tasks'
import { ExamSwitch } from '../../../components/ExamSwitch'
import { Icon } from '../../../components/Icon'
import { domainName } from '../../../components/labels'
import { MarkdownInline } from '../../../components/Markdown'
import { NoteFallbackMarker } from '../../../components/study/NoteLink'
import type { ExamDefinition } from '../../../data/types'
import { formatNumber, formatPercent, m, useUiLocale } from '../../../i18n'
import { findNote, type NoteEntry, type PickedNote } from '../../../notes/load'
import { taskSlug } from '../../../notes/parse'
import { useActiveExamDefinition } from '../../../settings/exam'
import { useSettings } from '../../../settings/store'
import { useTaskRecord } from '../../../study/hooks'
import { WEAK_DOMAIN_MIN_ANSWERS, targetAccuracy } from '../../../study/next'
import { weakestFirst, type TaskAccuracy } from '../../../study/taskRecord'

export const Route = createFileRoute('/study/notes/')({
  head: () => ({ meta: [{ title: m.meta_notes() }] }),
  component: NotesIndex,
})

type Order = 'guide' | 'weak'

/**
 * Every task of the chosen exam, one sheet per domain, on the domain meters' scale. A task with a
 * note is a row that opens it; a task without one says it is still to come. "약한 과제 먼저"
 * lists every task in one run, weakest first. Records exist only after hydration, so the
 * prerendered page (and the hydration render) shows guide order without figures.
 */
function NotesIndex() {
  const exam = useActiveExamDefinition()
  const ui = useUiLocale()
  const [settings] = useSettings()
  const record = useTaskRecord(exam.code)
  const [order, setOrder] = useState<Order>('guide')
  const target = targetAccuracy(exam)
  const groups = tasksByDomain(exam)
  // Notes shown in another language than asked for: said once for the whole list, not per row.
  const fallback = groups.flatMap((g) => g.tasks).map((t) => findNote(exam.code, t.id, settings.explanation)).find((n) => n?.isFallback)
  const row = (t: ExamTask, showDomain: boolean) => (
    <TaskRow
      key={t.id}
      exam={exam}
      task={t}
      note={findNote(exam.code, t.id, settings.explanation)}
      record={record ? (record[t.id] ?? { answered: 0, correct: 0, accuracy: null }) : null}
      target={target}
      domain={showDomain ? domainName(exam, t.domainId, ui) : undefined}
    />
  )

  return (
    <div className="page page-notes" data-mode="study" data-exam-view>
      <Link to="/study" className="note-back">
        <Icon name="arrow-left" size={18} />
        {m.notes_back_study()}
      </Link>
      <h1>{m.notes_title()}</h1>
      <p className="lead">{m.notes_lead()}</p>
      <ExamSwitch className="page-exam-switch" />

      <div className="notes-tools">
        <p className="domain-meters-key">
          <span className="domain-meters-key-line" aria-hidden="true" />
          {m.study_domains_key({ percent: formatPercent(target) })}
        </p>
        <div className="segmented" role="group" aria-label={m.notes_sort_label()}>
          {(['guide', 'weak'] as const).map((o) => (
            <button key={o} type="button" aria-pressed={order === o} onClick={() => setOrder(o)}>
              {o === 'guide' ? m.notes_sort_guide() : m.notes_sort_weak()}
            </button>
          ))}
        </div>
      </div>

      {fallback && (
        <p className="fallback-note notes-fallback">
          <NoteFallbackMarker shown={fallback.locale} />
        </p>
      )}
      <div className="notes-sheet" style={{ '--target': `${target * 100}%` } as CSSProperties}>
        {order === 'weak' && record ? (
          <section className="notes-domain" aria-labelledby="notes-weak-h">
            <h2 id="notes-weak-h">{m.notes_weak_heading()}</h2>
            <ul className="domain-meter-list">
              {weakestFirst(
                groups.flatMap((g) => g.tasks.map((t) => t.id)),
                record,
              ).map((id) => {
                const t = groups.flatMap((g) => g.tasks).find((x) => x.id === id)!
                return row(t, true)
              })}
            </ul>
          </section>
        ) : (
          groups.map((g) => {
            const d = exam.domains.find((x) => x.id === g.domainId)
            return (
              <section key={g.domainId} className="notes-domain" aria-labelledby={`notes-${g.domainId}`}>
                <h2 id={`notes-${g.domainId}`}>
                  <span className="domain-id">{g.domainId}</span> {domainName(exam, g.domainId, ui)}{' '}
                  {d && <span className="notes-weight">{formatPercent(d.weight / 100)}</span>}
                </h2>
                <ul className="domain-meter-list">{g.tasks.map((t) => row(t, false))}</ul>
              </section>
            )
          })
        )}
      </div>
    </div>
  )
}

function TaskRow({
  exam,
  task,
  note,
  record,
  target,
  domain,
}: {
  exam: ExamDefinition
  task: ExamTask
  note: PickedNote<NoteEntry> | undefined
  /** null until hydrated. */
  record: TaskAccuracy | null
  target: number
  /** The domain's name, when rows of every domain share one list. */
  domain?: string
}) {
  const has = !!record && record.accuracy !== null
  const below = has && record.answered >= WEAK_DOMAIN_MIN_ANSWERS && (record.accuracy ?? 0) < target
  const figure = has ? formatPercent(record.accuracy ?? 0) : m.study_domain_no_data()
  const titleText = note ? note.note.title.replace(/`/g, '') : task.title
  const body = (
    <>
      <span className="domain-meter-name">
        <span className="domain-meter-label">
          <span className="domain-id">{task.id}</span>{' '}
          {note ? (
            <span className="note-row-title" lang={note.locale} data-fallback={note.isFallback ? 'true' : undefined}>
              <MarkdownInline text={note.note.title} />
            </span>
          ) : (
            <span className="note-row-title" lang="en" data-coming="">
              {task.title}
            </span>
          )}
        </span>
        {!note && <span className="tag note-row-coming">{m.notes_row_coming()}</span>}
        {below && (
          <span className="tag domain-meter-below">
            <Icon name="alert" size={14} />
            {m.study_domain_below()}
          </span>
        )}
        {note && (
          <span className="note-row-summary" lang={note.locale} data-fallback={note.isFallback ? 'true' : undefined}>
            <MarkdownInline text={note.note.summary} />
          </span>
        )}
        {domain && <span className="note-row-summary note-row-domain">{domain}</span>}
      </span>
      <span className="domain-meter-figure">
        {record && (
          <>
            <span className="domain-meter-pct">{figure}</span>
            {has && <span className="domain-meter-count">{m.study_domain_count({ correct: record.correct, answered: record.answered })}</span>}
          </>
        )}
      </span>
      {/* Kept (unseen) on rows without a note, so every track ends at the same place. */}
      <span className="domain-meter-go" aria-hidden="true" data-hidden={note ? undefined : ''}>
        {m.notes_row_go()}
        <Icon name="arrow-right" size={16} />
      </span>
      <span className="domain-meter-track" aria-hidden="true">
        {has && <span className="domain-meter-fill" style={{ width: `${(record.accuracy ?? 0) * 100}%` }} />}
      </span>
    </>
  )
  return (
    <li data-task={task.id} data-has-data={has ? 'true' : 'false'} data-below={below ? 'true' : 'false'} data-available={note ? 'true' : 'false'}>
      {note ? (
        <Link
          to="/study/notes/$exam/$task"
          params={{ exam: examDir(exam.code), task: taskSlug(task.id) }}
          className="domain-meter note-row"
          aria-label={
            has
              ? m.notes_row_label({
                  id: task.id,
                  title: titleText,
                  percent: figure,
                  correct: formatNumber(record.correct),
                  answered: formatNumber(record.answered),
                })
              : m.notes_row_label_empty({ id: task.id, title: titleText })
          }
        >
          {body}
        </Link>
      ) : (
        <div className="domain-meter note-row">{body}</div>
      )}
    </li>
  )
}
