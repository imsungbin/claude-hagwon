import type { ReactNode } from 'react'
import { createFileRoute, Link, notFound, useRouterState } from '@tanstack/react-router'
import { examDir, getExam } from '../../../bank/exams'
import { examTasks, getTask } from '../../../bank/tasks'
import { Icon } from '../../../components/Icon'
import { domainName } from '../../../components/labels'
import { Blocks, InlineNodes, MarkdownInline, type NoteLinkRenderer } from '../../../components/Markdown'
import { NoteFallbackMarker } from '../../../components/study/NoteLink'
import { NoteRail } from '../../../components/study/NoteRail'
import type { ContentLocale, ExamDefinition } from '../../../data/types'
import { localeStore, m, useUiLocale } from '../../../i18n'
import { useHydrated } from '../../../lib/hydrated'
import { officialHref, refHost } from '../../../lib/refs'
import type { NoteFrom } from '../../../notes/from'
import { findNote, loadNoteFiles, notedTasks, readNote, rememberNoteFiles, rememberedNoteFiles, type NoteFiles } from '../../../notes/load'
import { slugTask, taskSlug, type NoteSection } from '../../../notes/parse'
import { useSettings } from '../../../settings/store'
import { useTaskRecord } from '../../../study/hooks'

/**
 * One concept note: `/study/notes/ccar-f/1-1`. Every note that exists is prerendered; the loader
 * fetches its source (every language there is), so the prerendered page carries the text and
 * hydration reuses it. A task without a note, or an unknown exam, is not found.
 */
export const Route = createFileRoute('/study/notes/$exam/$task')({
  loader: async ({ params }) => {
    const exam = getExam(params.exam)
    const taskId = slugTask(params.task)
    if (!exam || !taskId || params.exam !== examDir(exam.code)) throw notFound()
    const files = await loadNoteFiles(exam.code, taskId)
    if (!files) throw notFound()
    return { examCode: exam.code, taskId, files }
  },
  head: ({ params }) => {
    const exam = getExam(params.exam)
    const note = exam && findNote(exam.code, slugTask(params.task), localeStore.get())?.note
    if (!note) return { meta: [{ title: m.meta_notes() }] }
    const title = m.meta_note({ title: note.title.replace(/`/g, '') })
    return {
      meta: [
        { title },
        { property: 'og:title', content: title },
        { name: 'twitter:title', content: title },
        { name: 'description', content: note.summary },
        { property: 'og:description', content: note.summary },
        { name: 'twitter:description', content: note.summary },
      ],
    }
  },
  component: NotePage,
})

/** The note sheet's own sections, then the one the page adds: its official pages. */
const REFS_ID = 'note-refs'

function NotePage() {
  const params = Route.useParams()
  // The loader's data comes with the prerendered page (hydration) or from the loader itself. It
  // is briefly absent while the router runs the loader again (a UI language switch right after
  // hydration does that), so the page keeps its own copy of what it was given.
  const loaded = Route.useLoaderData() as { examCode: string; taskId: string; files: NoteFiles } | undefined
  const exam = getExam(params.exam)!
  const taskId = slugTask(params.task)!
  if (loaded) rememberNoteFiles(exam.code, taskId, loaded.files)
  const files = loaded?.files ?? rememberedNoteFiles(exam.code, taskId)
  const task = getTask(exam.code, taskId)
  const ui = useUiLocale()
  const [settings] = useSettings()
  const record = useTaskRecord(exam.code)
  // Notes follow the explanation language. Settings read as defaults until hydrated, like the
  // prerendered page, so the hydration render matches it.
  const picked = files ? readNote(files, settings.explanation) : undefined
  if (!picked) return null
  const { note, locale, isFallback } = picked
  // Only https links to official sites become anchors; any other ref is not shown.
  const refs = note.meta.refs.flatMap((r) => {
    const href = officialHref(r.url)
    return href ? [{ ...r, href }] : []
  })

  return (
    <div className="page page-note" data-mode="study">
      <div className="note-top">
        <BackLink />
      </div>
      <div className="note-layout">
        <article className="note-sheet" aria-labelledby="note-title" lang={locale}>
          <header className="note-head">
            <p className="practice-sheet-domain note-meta" lang={ui}>
              <span className="tag">{task?.domainId ?? taskId.split('.')[0]}</span>
              {task && <span>{domainName(exam, task.domainId, ui)}</span>}
              <span className="note-task">· {m.notes_task_id({ id: taskId })}</span>
            </p>
            <h1 className="note-title" id="note-title">
              <MarkdownInline text={note.meta.title} />
            </h1>
            {task && (
              <p className="note-statement" lang="en">
                {task.statement}
              </p>
            )}
            <p className="note-summary">
              <MarkdownInline text={note.meta.summary} glossary={{ examCode: exam.code, locale }} />
            </p>
            {isFallback && (
              <p className="fallback-note">
                <NoteFallbackMarker shown={locale} />
              </p>
            )}
          </header>
          <NoteSections exam={exam} sections={note.sections} locale={locale} />
          {refs.length > 0 && (
            <section className="note-section note-refs-section" aria-labelledby={REFS_ID}>
              <h2 id={REFS_ID} lang={ui}>
                {m.note_refs_heading()}
              </h2>
              <ul className="note-refs">
                {refs.map((r) => (
                  <li key={r.url}>
                    <a href={r.href} target="_blank" rel="noopener noreferrer">
                      <span lang="en">{r.title}</span>
                      <Icon name="external" size={16} />
                      <span className="visually-hidden" lang={ui}>
                        {' '}
                        ({m.common_opens_new_tab()})
                      </span>
                    </a>
                    <span className="ref-host">{refHost(r.url)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>
        <NoteRail exam={exam} taskId={taskId} sections={note.sections} locale={locale} refsId={refs.length > 0 ? REFS_ID : undefined} record={record ? (record[taskId] ?? undefined) : null} />
      </div>
      <Pager exam={exam} taskId={taskId} locale={settings.explanation} />
    </div>
  )
}

/**
 * The way back: to the practice or the result question the note was opened from (history
 * state, read only after hydration: the prerendered page has none), else to the index.
 */
function BackLink() {
  const hydrated = useHydrated()
  const from: NoteFrom | undefined = useRouterState({ select: (s) => s.location.state.noteFrom })
  const via = hydrated ? from : undefined
  if (via?.kind === 'practice')
    return (
      <Link to="/study/session" state={{ reopenExplanation: true }} className="note-back">
        <Icon name="arrow-left" size={18} />
        {m.note_back_practice()}
      </Link>
    )
  if (via?.kind === 'result')
    return (
      <Link to="/exam/result/$attemptId" params={{ attemptId: via.attemptId }} hash={`result-q-${via.number}`} className="note-back">
        <Icon name="arrow-left" size={18} />
        {m.note_back_result({ number: via.number })}
      </Link>
    )
  return (
    <Link to="/study/notes" className="note-back">
      <Icon name="arrow-left" size={18} />
      {m.note_back_index()}
    </Link>
  )
}

function NoteSections({ exam, sections, locale }: { exam: ExamDefinition; sections: readonly NoteSection[]; locale: ContentLocale }) {
  const noted = notedTasks(exam.code)
  // `[과제 1.4](note:1.4)`: a link when that note exists, plain words until it does.
  const noteLink: NoteLinkRenderer = (task, children, key) =>
    noted.has(task) ? (
      <Link key={key} to="/study/notes/$exam/$task" params={{ exam: examDir(exam.code), task: taskSlug(task) }}>
        {children}
      </Link>
    ) : (
      <span key={key}>{children}</span>
    )
  return (
    <>
      {sections.map((s) => (
        <section key={s.id} className="note-section" data-section={s.kind} aria-labelledby={s.titleText ? s.id : undefined}>
          {s.titleText && <SectionHeading section={s} noteLink={noteLink} />}
          <div className="note-section-body">
            <Blocks blocks={s.blocks} noteLink={noteLink} glossary={{ examCode: exam.code, locale }} />
          </div>
        </section>
      ))}
    </>
  )
}

function SectionHeading({ section: s, noteLink }: { section: NoteSection; noteLink: NoteLinkRenderer }): ReactNode {
  return (
    <h2 id={s.id}>
      {s.kind === 'guide-diff' && <Icon name="info" className="note-section-icon" />}
      <InlineNodes nodes={s.title} noteLink={noteLink} />
    </h2>
  )
}

/** The previous and next notes of the same exam, in guide order (tasks without a note skipped). */
function Pager({ exam, taskId, locale }: { exam: ExamDefinition; taskId: string; locale: ContentLocale }) {
  const noted = notedTasks(exam.code)
  const ids = examTasks(exam.code)
    .map((t) => t.id)
    .filter((id) => noted.has(id))
  const at = ids.indexOf(taskId)
  const prev = at > 0 ? ids[at - 1] : undefined
  const next = at >= 0 ? ids[at + 1] : undefined
  if (!prev && !next) return null
  const item = (id: string, dir: 'prev' | 'next') => {
    const found = findNote(exam.code, id, locale)
    const n = found?.note
    return (
      <Link to="/study/notes/$exam/$task" params={{ exam: examDir(exam.code), task: taskSlug(id) }} data-dir={dir}>
        <span className="note-pager-dir">{dir === 'prev' ? m.note_pager_prev() : m.note_pager_next()}</span>
        <span className="note-pager-title" lang={found?.locale}>
          {id} · {n ? <MarkdownInline text={n.title} /> : null}
        </span>
      </Link>
    )
  }
  return (
    <nav className="note-pager" aria-label={m.note_pager_label()}>
      {prev && item(prev, 'prev')}
      {next && item(next, 'next')}
    </nav>
  )
}
