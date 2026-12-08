import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { getScenario } from '../../bank/exams'
import { useBank } from '../../bank/load'
import { BankStatus } from '../../components/BankStatus'
import { ConfirmPanel } from '../../components/ConfirmPanel'
import { Icon } from '../../components/Icon'
import { KeyboardHelp } from '../../components/KeyboardHelp'
import { positionLetter } from '../../components/labels'
import { QuestionView } from '../../components/QuestionView'
import { orderedOptions } from '../../exam/assemble'
import { useExamKeyboard, useExamSession, useRemaining, type ExamController } from '../../exam/hooks'
import { filterReview } from '../../exam/review'
import { abandonActiveExam, useActiveExam } from '../../exam/store'
import { ANNOUNCE_AT_MINUTES } from '../../exam/timer'
import type { ExamSession, ReviewFilter, ReviewItem } from '../../exam/types'
import { formatClock, m } from '../../i18n'
import { useHydrated } from '../../lib/hydrated'

export const Route = createFileRoute('/exam/session')({
  head: () => ({ meta: [{ title: m.meta_session() }] }),
  component: ExamSessionPage,
})

function ExamSessionPage() {
  const hydrated = useHydrated()
  const view = useSessionView()

  if (!hydrated)
    return (
      <div className="page page-exam-session" data-mode="exam">
        <p role="status">{m.common_loading()}</p>
      </div>
    )

  if (view.state.status === 'none')
    return (
      <div className="page page-exam-session" data-mode="exam">
        <h1>{m.session_none()}</h1>
        <Link to="/exam" className="cta" data-variant="primary">
          {m.session_go_setup()}
        </Link>
      </div>
    )

  if (view.state.status === 'loading')
    return (
      <div className="page page-exam-session" data-mode="exam">
        <BankStatus state={view.bankState} />
      </div>
    )

  if (view.state.status === 'broken')
    return (
      <div className="page page-exam-session" data-mode="exam">
        <p className="notice" data-tone="danger" role="alert">
          <Icon name="alert" />
          <span>{m.session_broken()}</span>
        </p>
        <button type="button" data-variant="danger" onClick={abandonActiveExam}>
          {m.exam_abandon()}
        </button>
      </div>
    )

  return <ActiveExam c={view.state.controller} />
}

function useSessionView() {
  const navigate = useNavigate()
  const running = useRunningExamCode()
  const bankState = useBank(running)
  const state = useExamSession(bankState.bank, (a) => {
    void navigate({ to: '/exam/result/$attemptId', params: { attemptId: a.id }, replace: true })
  })
  return { state, bankState }
}

/** The bank to load is the running exam's, whichever exam is chosen (none when no exam runs). */
function useRunningExamCode() {
  return useActiveExam()?.examCode
}

type Mode = 'question' | 'review'
type Urgency = 'normal' | 'low' | 'critical' | 'final'

const MINUTE = 60_000

function urgencyOf(remainingMs: number): Urgency {
  if (remainingMs <= 1 * MINUTE) return 'final'
  if (remainingMs <= 5 * MINUTE) return 'critical'
  if (remainingMs <= 15 * MINUTE) return 'low'
  return 'normal'
}

function noticeText(minutes: number): string {
  if (minutes === 15) return m.session_notice_15()
  if (minutes === 5) return m.session_notice_5()
  if (minutes === 1) return m.session_notice_1()
  return m.session_time_announce({ minutes })
}

/** How long a time notice stays up before it folds away on its own. */
const NOTICE_MS = 20_000

function ActiveExam({ c }: { c: ExamController }) {
  const [mode, setMode] = useState<Mode>('question')
  const [notesOpen, setNotesOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  // The last time notice folded away (timed out or dismissed); a newer one shows again.
  const [foldedNotice, setFoldedNotice] = useState<number | undefined>()
  const { countdown, session } = c
  // Re-renders the page only when the band changes; the clock and the timeline tick on their own.
  const urgency = useRemaining(session, urgencyOf)
  const fullscreen = useFullscreen()
  const mainRef = useRef<HTMLDivElement>(null)
  const notesButton = useRef<HTMLButtonElement>(null)
  const keysButton = useRef<HTMLButtonElement>(null)
  const clockLabelId = useId()

  const answered = c.counts.all - c.counts.unanswered
  const isLast = c.index === c.total - 1

  // The time notice: shown when a 15/5/1-minute mark is crossed, then folds away.
  const announced = countdown.announceMinutes
  const notice = announced !== undefined && announced !== foldedNotice ? announced : null
  useEffect(() => {
    if (announced === undefined) return
    const id = window.setTimeout(() => setFoldedNotice(announced), NOTICE_MS)
    return () => window.clearTimeout(id)
  }, [announced])

  // A new question (or the review sheet) starts at the top of the paper.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 })
  }, [c.index, mode])

  // Switching between the question and the review sheet replaces the button that was pressed,
  // so focus goes to the new view's heading (screen readers announce where they landed).
  const shownMode = useRef(mode)
  useEffect(() => {
    if (shownMode.current === mode) return
    shownMode.current = mode
    mainRef.current?.querySelector<HTMLElement>('[data-focus-target]')?.focus({ preventScroll: true })
  }, [mode])

  // The shortcut sheet opens from anywhere (the ? key), so Escape closes it from anywhere.
  useEffect(() => {
    if (!helpOpen) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      setHelpOpen(false)
      keysButton.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [helpOpen])

  useExamKeyboard(
    {
      next: () => (isLast ? setMode('review') : c.next()),
      prev: c.prev,
      flag: c.toggleFlag,
      selectPosition: (i) => {
        const o = c.options[i]
        if (o) c.select(o.id)
      },
      toggleHelp: () => setHelpOpen((v) => !v),
    },
    mode === 'question' && !confirmSubmit,
  )

  const lettersFor = useMemo(() => {
    const map = new Map<string, string>()
    for (const qid of session.questionIds) {
      const chosen = session.answers[qid]
      const q = c.bank.byId.get(qid)
      if (!chosen?.length || !q) continue
      const order = orderedOptions(q, session.optionOrder)
      const letters = chosen
        .map((id) => order.findIndex((o) => o.id === id))
        .filter((i) => i >= 0)
        .sort((a, b) => a - b)
        .map(positionLetter)
      map.set(qid, letters.join(''))
    }
    return map
  }, [session.questionIds, session.answers, session.optionOrder, c.bank])

  const closeNotes = () => {
    setNotesOpen(false)
    notesButton.current?.focus()
  }
  const closeKeys = () => {
    setHelpOpen(false)
    keysButton.current?.focus()
  }
  const onNotesKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      closeNotes()
    }
  }

  return (
    <div
      className="exam-session"
      data-mode="exam"
      data-view={mode}
      data-notes={notesOpen ? 'open' : 'closed'}
      data-urgency={urgency}
    >
      <h1 className="visually-hidden">
        {m.session_heading()} {session.examCode}
      </h1>

      <div className="exam-frame" inert={confirmSubmit}>
        <header className="exam-bar" data-surface="board">
          <div className="exam-bar-id">
            <span className="exam-code">{session.examCode}</span>
            <span className="exam-name" lang="en">
              {c.bank.exam.name}
            </span>
          </div>

          <p className="exam-progress" aria-live="polite">
            {m.session_question_of({ current: c.index + 1, total: c.total })}
          </p>

          <div className="exam-bar-end">
            <div className="exam-clock" data-urgency={urgency}>
              <span className="exam-clock-label" id={clockLabelId}>
                {m.session_time_remaining()}
              </span>
              <span className="exam-timer" role="timer" aria-labelledby={clockLabelId} data-urgency={urgency}>
                <ClockText session={session} />
              </span>
            </div>
            <div className="exam-toolbar" role="group" aria-label={m.session_tools_label()}>
              <button
                type="button"
                ref={notesButton}
                className="exam-tool"
                aria-expanded={notesOpen}
                aria-controls="exam-notes"
                onClick={() => setNotesOpen((v) => !v)}
              >
                <Icon name="notes" />
                <span className="exam-tool-label">{m.session_notes()}</span>
              </button>
              <button
                type="button"
                ref={keysButton}
                className="exam-tool exam-keys-toggle"
                aria-expanded={helpOpen}
                aria-controls="exam-keys"
                onClick={() => setHelpOpen((v) => !v)}
              >
                <Icon name="keyboard" />
                <span className="exam-tool-label">{m.session_keys()}</span>
              </button>
              {fullscreen.supported && (
                <button type="button" className="exam-tool" aria-pressed={fullscreen.active} onClick={fullscreen.toggle}>
                  <Icon name={fullscreen.active ? 'collapse' : 'expand'} />
                  <span className="exam-tool-label">
                    {fullscreen.active ? m.session_fullscreen_exit() : m.session_fullscreen_enter()}
                  </span>
                </button>
              )}
            </div>
          </div>

          <Timeline session={session} />
        </header>

        <div className="exam-body">
          <div className="exam-main" ref={mainRef}>
            {mode === 'question' ? (
              <div className="exam-sheet">
                <QuestionView
                  key={c.question.id}
                  question={c.question}
                  options={c.options}
                  locale={session.questionLocale}
                  selected={c.selected}
                  onSelect={c.select}
                  struck={c.struck}
                  onToggleStrike={c.toggleStrike}
                  scenarioName={getScenario(c.bank.exam, c.question.scenarioId)?.name}
                  header={
                    <h2 className="question-number visually-hidden" data-flagged={c.flagged ? 'true' : 'false'} tabIndex={-1} data-focus-target="">
                      {m.review_item({ number: c.index + 1 })}
                      {c.flagged && <> · {m.session_flagged()}</>}
                    </h2>
                  }
                />
              </div>
            ) : (
              <ReviewPanel
                items={c.items}
                counts={c.counts}
                current={c.index}
                lettersFor={lettersFor}
                onJump={(i) => {
                  c.goTo(i)
                  setMode('question')
                }}
              />
            )}
          </div>

          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape from the panel's own controls bubbles here to close it; the aside itself takes no focus or clicks */}
          <aside className="exam-notes" id="exam-notes" hidden={!notesOpen} aria-labelledby="exam-notes-h" onKeyDown={onNotesKey}>
            <div className="exam-panel-head">
              <h2 id="exam-notes-h">{m.session_notes()}</h2>
              <button type="button" data-variant="quiet" className="exam-panel-close" aria-label={m.session_close_panel()} onClick={closeNotes}>
                <Icon name="x" />
              </button>
            </div>
            <label htmlFor="exam-notes-text" className="visually-hidden">
              {m.session_notes()}
            </label>
            <p id="exam-notes-hint" className="field-hint">
              {m.session_notes_hint()}
            </p>
            <textarea
              id="exam-notes-text"
              aria-describedby="exam-notes-hint"
              value={session.notes}
              onChange={(e) => c.setNotes(e.target.value)}
              spellCheck={false}
            />
          </aside>
        </div>

        <div className="exam-notice" data-surface="board" data-open={notice !== null ? 'true' : 'false'}>
          {/* A clock, not a loudspeaker: the rules promise the exam makes no sound. */}
          <Icon name="clock" className="exam-notice-icon" />
          <p className="exam-notice-text" aria-live="polite">
            {notice !== null ? noticeText(notice) : ''}
          </p>
          {notice !== null && (
            <button type="button" className="exam-notice-dismiss" onClick={() => setFoldedNotice(announced)}>
              {m.session_notice_dismiss()}
            </button>
          )}
        </div>

        <nav className="exam-nav" aria-label={m.session_nav_label()} data-surface="board">
          {mode === 'question' ? (
            <>
              <div className="exam-nav-start">
                <button type="button" className="exam-nav-button" onClick={c.prev} disabled={c.index === 0}>
                  <Icon name="arrow-left" />
                  <span>{m.session_prev()}</span>
                </button>
                <button type="button" className="exam-nav-button exam-flag" aria-pressed={c.flagged} onClick={c.toggleFlag}>
                  <Icon name={c.flagged ? 'flag-filled' : 'flag'} />
                  <span>{m.session_flag()}</span>
                </button>
              </div>
              <button type="button" className="exam-nav-button exam-review-toggle" onClick={() => setMode('review')}>
                <Icon name="grid" />
                <span>{m.session_review()}</span>
                <span className="exam-nav-count">
                  <span className="exam-nav-answered">{m.session_answered_count({ answered, total: c.total })}</span>
                  {c.counts.flagged > 0 && (
                    <span className="exam-nav-flagged">
                      <Icon name="flag-filled" size={14} />
                      <span className="visually-hidden">{m.session_flagged()}</span> {c.counts.flagged}
                    </span>
                  )}
                </span>
              </button>
              <div className="exam-nav-end">
                <button type="button" className="exam-nav-button exam-nav-next" data-variant="primary" onClick={isLast ? () => setMode('review') : c.next}>
                  <span>{isLast ? m.session_review_last() : m.session_next()}</span>
                  <Icon name="arrow-right" />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="exam-nav-start">
                <button type="button" className="exam-nav-button exam-nav-back" onClick={() => setMode('question')}>
                  <Icon name="arrow-left" />
                  <span>{m.session_back_to_question()}</span>
                </button>
              </div>
              <div className="exam-nav-end">
                <button type="button" className="exam-nav-button exam-submit" data-variant="primary" onClick={() => setConfirmSubmit(true)}>
                  <span>{m.session_submit()}</span>
                </button>
              </div>
            </>
          )}
        </nav>

        <div id="exam-keys" className="exam-keys" hidden={!helpOpen}>
          <KeyboardHelp />
          <button type="button" data-variant="quiet" className="exam-panel-close" aria-label={m.session_close_panel()} onClick={closeKeys}>
            <Icon name="x" />
          </button>
        </div>
      </div>

      {confirmSubmit && (
        <>
          <div className="scrim" aria-hidden="true" onClick={() => setConfirmSubmit(false)} />
          <ConfirmPanel
            modal
            title={m.session_submit_title()}
            description={m.session_submit_desc({ unanswered: c.counts.unanswered, flagged: c.counts.flagged })}
            confirmLabel={m.session_submit_confirm()}
            onCancel={() => setConfirmSubmit(false)}
            onConfirm={() => {
              setConfirmSubmit(false)
              c.submit()
            }}
          />
        </>
      )}
    </div>
  )
}

/** The remaining time as text; the only part of the page that re-renders every second. */
function ClockText({ session }: { session: ExamSession }) {
  return <>{useRemaining(session, formatClock)}</>
}

/** The exam's timetable rule along the bottom of the top bar (its full duration), marked at each notice. */
function Timeline({ session }: { session: ExamSession }) {
  const { durationMs } = session
  const elapsed = useRemaining(session, (remaining) => Math.min(1, Math.max(0, 1 - remaining / durationMs)))
  return (
    <div className="exam-timeline" aria-hidden="true">
      <span className="exam-timeline-fill" style={{ transform: `scaleX(${elapsed})` }} />
      {ANNOUNCE_AT_MINUTES.map((min) => {
        const at = 1 - (min * MINUTE) / durationMs
        if (at <= 0) return null
        return <span key={min} className="exam-timeline-mark" data-passed={elapsed >= at ? 'true' : 'false'} style={{ left: `${at * 100}%` }} />
      })}
    </div>
  )
}

const subscribeFullscreen = (onChange: () => void) => {
  document.addEventListener('fullscreenchange', onChange)
  return () => document.removeEventListener('fullscreenchange', onChange)
}
const noSubscription = () => () => {}

function useFullscreen() {
  // Off in the prerendered markup; the browser's real values once hydrated.
  const supported = useSyncExternalStore(noSubscription, () => !!document.fullscreenEnabled, () => false)
  const active = useSyncExternalStore(subscribeFullscreen, () => !!document.fullscreenElement, () => false)
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void document.documentElement.requestFullscreen?.().catch(() => {})
  }
  return { supported, active, toggle }
}

const FILTERS: ReviewFilter[] = ['all', 'unanswered', 'flagged']

function ReviewPanel({
  items,
  counts,
  current,
  lettersFor,
  onJump,
}: {
  items: ReviewItem[]
  counts: { all: number; unanswered: number; flagged: number }
  current: number
  lettersFor: ReadonlyMap<string, string>
  onJump: (index: number) => void
}) {
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const matching = new Set(filterReview(items, filter).map((it) => it.questionId))
  const label = (f: ReviewFilter) =>
    f === 'all'
      ? m.review_filter_all({ count: counts.all })
      : f === 'unanswered'
        ? m.review_filter_unanswered({ count: counts.unanswered })
        : m.review_filter_flagged({ count: counts.flagged })
  const status = (it: ReviewItem) =>
    it.status === 'answered'
      ? m.review_status_answered()
      : it.status === 'unanswered'
        ? m.review_status_unanswered()
        : m.review_status_incomplete({ selected: it.selectedCount, count: it.selectCount })

  return (
    <section className="exam-review exam-sheet" aria-labelledby="exam-review-h">
      <div className="review-head">
        <h2 id="exam-review-h" tabIndex={-1} data-focus-target="">
          {m.review_heading()}
        </h2>
        <div className="review-filters segmented" role="group" aria-label={m.review_filter_label()}>
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} data-filter={f} onClick={() => setFilter(f)}>
              {label(f)}
            </button>
          ))}
        </div>
      </div>

      {/* Every cell stays in place when filtering: non-matching ones dim and leave the tab order. */}
      <ol className="review-list" data-filter={filter}>
        {items.map((it) => {
          const match = matching.has(it.questionId)
          const letters = lettersFor.get(it.questionId)
          return (
            <li
              key={it.questionId}
              data-status={it.status}
              data-flagged={it.flagged ? 'true' : 'false'}
              data-current={it.index === current ? 'true' : undefined}
              data-match={match ? 'true' : 'false'}
              inert={!match}
            >
              <button type="button" aria-current={it.index === current ? 'true' : undefined} onClick={() => onJump(it.index)}>
                <span className="visually-hidden">
                  {m.review_item({ number: it.index + 1 })}: {status(it)}
                  {letters ? ` (${letters})` : ''}
                  {it.flagged ? `, ${m.session_flagged()}` : ''}
                </span>
                <span className="review-cell-number" aria-hidden="true">
                  {it.index + 1}
                </span>
                <span className="review-cell-answer" aria-hidden="true">
                  <span className="review-cell-letters">{letters ?? '-'}</span>
                  {it.status === 'incomplete' && (
                    <span className="review-cell-partial">
                      {it.selectedCount}/{it.selectCount}
                    </span>
                  )}
                </span>
                {it.flagged && (
                  <span className="review-cell-flag" aria-hidden="true">
                    <Icon name="flag-filled" size={14} />
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ol>
      {matching.size === 0 && <p className="review-empty">{m.review_empty()}</p>}

      <ul className="review-legend" aria-label={m.review_legend_label()}>
        <li data-sample="answered">
          <span className="review-sample" aria-hidden="true">A</span>
          {m.review_status_answered()}
        </li>
        <li data-sample="incomplete">
          <span className="review-sample" aria-hidden="true">1/2</span>
          {m.review_legend_incomplete()}
        </li>
        <li data-sample="unanswered">
          <span className="review-sample" aria-hidden="true">-</span>
          {m.review_status_unanswered()}
        </li>
        <li data-sample="flagged">
          <Icon name="flag-filled" size={14} />
          {m.session_flagged()}
        </li>
        <li data-sample="current">
          <span className="review-sample" aria-hidden="true" />
          {m.review_legend_current()}
        </li>
      </ul>

      <p className="review-leave">
        <Link to="/exam">{m.session_leave()}</Link>
        <span>{m.session_leave_note()}</span>
      </p>
    </section>
  )
}
