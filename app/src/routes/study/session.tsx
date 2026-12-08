import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from 'react'
import { createFileRoute, Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { examDir, getExam, getScenario } from '../../bank/exams'
import { useBank } from '../../bank/load'
import { BankStatus } from '../../components/BankStatus'
import { domainName } from '../../components/labels'
import { ExplanationView } from '../../components/ExplanationView'
import { HapticHit } from '../../components/Haptic'
import { Icon } from '../../components/Icon'
import { QuestionView } from '../../components/QuestionView'
import { SourceAttribution } from '../../components/SourceAttribution'
import { PAGE_BUBBLE, daySeed } from '../../components/study/bubble'
import { GoalRing } from '../../components/study/GoalRing'
import { buriedText, practiceModeLabel, verdictText } from '../../components/study/labels'
import { revealDelta } from '../../components/study/reveal'
import type { Question } from '../../data/types'
import { orderedOptions } from '../../exam/assemble'
import { useAttempts } from '../../exam/store'
import { formatNumber, m, useUiLocale } from '../../i18n'
import { feel } from '../../lib/feel'
import { play, streakSemitones } from '../../lib/sound'
import { useToday } from '../../lib/day'
import { useHydrated } from '../../lib/hydrated'
import { Tori, ToriSays, toriLine } from '../../mascot'
import { notedTasks } from '../../notes/load'
import { taskSlug } from '../../notes/parse'
import { useActiveExamCode } from '../../settings/exam'
import { useSettings } from '../../settings/store'
import { useStudySummary, useTaskBackfill } from '../../study/hooks'
import { acornOutcome, crossedGoal, type AcornOutcome } from '../../study/next'
import { PRACTICE_MODES, practiceStartExam, practiceTally, type PracticeMode, type PracticeSession } from '../../study/practice'
import { XP_EXPLANATION } from '../../study/progress'
import { sameResultRun, verdictCase, type VerdictCase } from '../../study/verdict'
import {
  endPractice,
  markExplanationRead,
  practiceCheck,
  practiceNext,
  practiceSelect,
  practiceStore,
  startPractice,
  studyStore,
  usePracticeSession,
  useStudyState,
} from '../../study/store'

/**
 * `?start=review|random|domain|missed|task` (with `domain=`, `attempt=` or `task=`) starts a
 * practice on arrival, so home, the result page and a concept note can begin one without
 * loading the bank themselves.
 * `exam=` names the exam it belongs to (default: the exam being prepared for; `missed` follows
 * its attempt), since domain ids repeat across exams.
 */
interface PracticeSearch {
  start?: PracticeMode
  domain?: string
  attempt?: string
  /** For `task`: the exam-guide task id ("1.1"). */
  task?: string
  exam?: string
  /** Dev only: a fixed seed, so captures and QA get the same questions and option order. */
  seed?: number
}

export const Route = createFileRoute('/study/session')({
  validateSearch: (s: Record<string, unknown>): PracticeSearch => ({
    start: PRACTICE_MODES.find((mode) => mode === s.start),
    domain: typeof s.domain === 'string' ? s.domain : undefined,
    attempt: typeof s.attempt === 'string' ? s.attempt : undefined,
    // A hand-typed `task=1.1` arrives as a number (search values are parsed as JSON).
    task: (typeof s.task === 'string' || typeof s.task === 'number') && /^\d+\.\d+$/.test(String(s.task)) ? String(s.task) : undefined,
    exam: typeof s.exam === 'string' ? getExam(s.exam)?.code : undefined,
    seed: import.meta.env.DEV && typeof s.seed === 'number' && Number.isFinite(s.seed) ? s.seed : undefined,
  }),
  head: () => ({ meta: [{ title: m.meta_practice() }] }),
  component: PracticePage,
})

function PracticePage() {
  const hydrated = useHydrated()
  const search = Route.useSearch()
  const session = usePracticeSession()
  const activeExamCode = useActiveExamCode()
  const today = useToday()
  const [settings] = useSettings()
  const attempts = useAttempts()
  // A start link names its exam; otherwise the stored practice's own exam. Nothing loads before
  // hydration, when the chosen exam and the stored practice are still the defaults.
  const examCode = search.start ? practiceStartExam({ mode: search.start, exam: search.exam, attempt: search.attempt }, attempts, activeExamCode) : session?.examCode
  const bankState = useBank(hydrated ? examCode : undefined)
  useTaskBackfill(bankState.bank)
  const navigate = useNavigate()
  const [emptyStart, setEmptyStart] = useState(false)
  const started = useRef(false)

  // Start the requested practice once the bank and today's date are known, then drop the
  // search params so a reload resumes the practice instead of starting another.
  useEffect(() => {
    if (!search.start || started.current || !today || bankState.status !== 'ready') return
    started.current = true
    const questionIds =
      search.start === 'missed'
        ? (attempts.find((a) => a.id === search.attempt)?.items.filter((i) => !i.correct).map((i) => i.questionId) ?? [])
        : undefined
    const s = startPractice({
      bank: bankState.bank,
      mode: search.start,
      today,
      domainId: search.domain,
      taskId: search.task,
      questionIds,
      shuffleOptions: settings.shuffleOptions,
      seed: search.seed,
    })
    setEmptyStart(!s)
    void navigate({ to: '/study/session', search: {}, replace: true })
  }, [search, today, bankState, attempts, settings.shuffleOptions, navigate])

  if (!hydrated || (search.start && !emptyStart))
    return (
      <PracticeNotice>
        {/* The page is prerendered without a query, so the hydration render must not read
            ?start= (it would not match the HTML); the "preparing" text follows right after. */}
        <p role="status">{hydrated && search.start ? m.practice_starting() : m.common_loading()}</p>
        {hydrated && search.start && bankState.status === 'error' && <BankStatus state={bankState} />}
      </PracticeNotice>
    )
  if (emptyStart)
    return (
      <PracticeNotice mood="sleep">
        <p>{m.practice_start_empty()}</p>
        <Link to="/study" className="cta" data-variant="primary">
          {m.practice_done_back()}
        </Link>
      </PracticeNotice>
    )
  if (!session)
    return (
      <PracticeNotice mood="think">
        <p>{m.practice_none_friendly()}</p>
        <Link to="/study" className="cta" data-variant="primary">
          {m.practice_done_back()}
        </Link>
      </PracticeNotice>
    )
  if (!bankState.bank)
    return (
      <PracticeNotice>
        <BankStatus state={bankState} />
      </PracticeNotice>
    )
  if (session.finished) return <PracticeDone session={session} />

  const q = bankState.bank.byId.get(session.questionIds[session.index] ?? '')
  return (
    <div className="page-practice" data-mode="study" data-practice-mode={session.mode}>
      <PracticeBar session={session} />
      {q ? (
        <PracticeQuestion key={q.id} q={q} session={session} />
      ) : (
        <div className="practice-desk">
          <div className="practice-sheet">
            <p>{m.result_question_unavailable({ number: session.index + 1 })}</p>
            <button type="button" className="cta" data-variant="primary" onClick={practiceNext}>
              {m.practice_next()}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** A small study-room notice (loading, nothing to practise) with Tori when there is room. */
function PracticeNotice({ children, mood }: { children: ReactNode; mood?: 'sleep' | 'think' }) {
  return (
    <div className="page page-practice-notice" data-mode="study">
      <h1 className="visually-hidden">{m.practice_title()}</h1>
      <div className="practice-notice">
        {mood && <Tori mood={mood} size={88} decorative loop={false} />}
        <div className="practice-notice-body">{children}</div>
      </div>
    </div>
  )
}

/** The bar over the page: where you are, how far along, the XP this session, and a way out. */
function PracticeBar({ session }: { session: PracticeSession }) {
  const total = session.questionIds.length
  return (
    <header className="practice-bar">
      <div className="practice-bar-inner">
        <Link to="/study" className="practice-leave">
          <Icon name="arrow-left" size={18} />
          <span>{m.practice_leave()}</span>
        </Link>
        <h1 className="practice-title">
          {practiceModeLabel(session.mode)}
          {session.domainId || session.taskId ? <span className="practice-title-domain"> · {session.domainId ?? session.taskId}</span> : null}
        </h1>
        <p className="practice-count">{m.practice_progress({ current: session.index + 1, total })}</p>
        <p className="practice-xp-live" aria-live="polite">
          {session.xpEarned > 0 && <span className="practice-xp">{m.practice_xp_gained({ xp: session.xpEarned })}</span>}
        </p>
      </div>
    </header>
  )
}

function fateText(o: AcornOutcome | null, seed: number): string | null {
  if (!o) return null
  switch (o.kind) {
    case 'buried':
      return buriedText(seed)
    case 'reburied':
      return m.practice_fate_reburied()
    case 'moved':
      return m.practice_fate_moved({ days: o.inDays })
    case 'mastered':
      return m.practice_fate_mastered()
    case 'early':
      return m.practice_fate_early({ days: o.inDays })
    default:
      return null
  }
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function PracticeQuestion({ q, session }: { q: Question; session: PracticeSession }) {
  const [settings] = useSettings()
  const today = useToday()
  const ui = useUiLocale()
  const study = useStudyState()
  const expId = useId()
  const sheetRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const expRef = useRef<HTMLDivElement>(null)
  const [outcome, setOutcome] = useState<AcornOutcome | null>(null)
  const [verdictKind, setVerdictKind] = useState<VerdictCase | null>(null)
  // Back from the concept note opened under this explanation: show it again, as it was left.
  const reopen = useRouterState({ select: (s) => s.location.state.reopenExplanation === true })
  const [showExplanation, setShowExplanation] = useState(() => reopen && session.answers[q.id]?.checked === true)
  const [toast, setToast] = useState<{ key: number; xp: number } | null>(null)
  // A new key remounts the toast, which restarts its animation.
  const showToast = (xp: number) => setToast((t) => ({ key: (t?.key ?? 0) + 1, xp }))

  const answer = session.answers[q.id]
  const selected = answer?.selected ?? []
  const checked = answer?.checked === true
  const correct = answer?.correct === true
  const isLast = session.index >= session.questionIds.length - 1
  const options = orderedOptions(q, session.optionOrder)
  const exam = getExam(q.examCode)
  const canCheck = !checked && selected.length === q.selectCount && !!today
  const explanationXpLeft = !!today && !(study.days[today]?.explanationsRead.includes(q.id) ?? false)
  const answered = Object.values(session.answers).filter((a) => a.checked).length
  const seed = session.index + daySeed(today)
  const line = checked ? toriLine(correct ? 'correct' : 'wrong', { seed }) : ''
  const fate = checked ? fateText(outcome, seed) : null
  // Without a case (the page was reloaded after checking), fall back to a plain right/missed.
  // Offset by 2 so a plain headline never repeats Tori's line under it ("맞았어요" twice).
  const verdict = checked ? verdictText(verdictKind ?? { kind: correct ? 'correct' : 'missed' }, seed + 2) : ''

  // A new question: put focus on its sheet (screen readers start reading it, keys work at
  // once) and bring the top of the page back into view after a long explanation.
  // Back from a note, focus and scroll go to the note link the learner left from instead.
  const showQuestion = useEffectEvent(() => {
    const link = showExplanation ? expRef.current?.querySelector<HTMLElement>('.note-link') : null
    if (link) {
      link.focus({ preventScroll: true })
      link.scrollIntoView({ block: 'center' })
      return
    }
    sheetRef.current?.focus({ preventScroll: true })
    if (session.index > 0) window.scrollTo({ top: 0, behavior: 'instant' })
  })
  // Mount only: this component is keyed by question id.
  useEffect(() => showQuestion(), [])

  // One press, one cue: a pick taps, the check gives only its verdict, going on taps.
  const pick = (optionId: string) => {
    feel('tap')
    practiceSelect(q, optionId)
  }
  const next = () => {
    feel('tap')
    practiceNext()
  }

  const check = () => {
    if (!canCheck || !today) return
    const before = studyStore.get().cards[q.id]
    const gained = practiceCheck(q, today) // writes stores: event handler only
    const after = studyStore.get().cards[q.id]
    const s = practiceStore.get()
    const ok = s?.answers[q.id]?.correct === true
    feel(ok ? 'correct' : 'miss')
    const o = acornOutcome(before, after, ok, today)
    const run = s ? sameResultRun(s) : 1
    // The sound rides with the verdict: a graduation outranks a streak, a streak climbs.
    if (!ok) play('miss')
    else if (o.kind === 'mastered') play('graduate')
    else play('correct', { semitones: streakSemitones(run) })
    setOutcome(o)
    setVerdictKind(
      verdictCase({
        correct: ok,
        before,
        mastered: o.kind === 'mastered',
        selected: s?.answers[q.id]?.selected ?? [],
        correctOptionIds: q.correctOptionIds,
        run,
      }),
    )
    if (gained > 0) showToast(gained)
    requestAnimationFrame(() => {
      // The dock is sticky: moving focus must not nudge the page under it.
      nextRef.current?.focus({ preventScroll: true })
      revealAnswers()
    })
  }

  // After checking, the revealed answers must be on screen above the dock (on phones the dock
  // grows to hold Tori and the verdict): scroll just enough to show the correct tile, with the
  // chosen one too when both fit. Layout never moves; only the page scrolls.
  const revealAnswers = () => {
    const sheet = sheetRef.current
    const dock = document.querySelector('.practice-dock')
    if (!sheet || !dock) return
    const header = document.querySelector('.site-header')
    const headerBottom = header && getComputedStyle(header).display !== 'none' ? header.getBoundingClientRect().bottom : 0
    // 16px clear of the chrome; the pinned result badge rides 11px above a tile's top edge.
    const band = { top: Math.max(0, headerBottom) + 16, bottom: dock.getBoundingClientRect().top - 12 }
    const boxes = (selector: string) => [...sheet.querySelectorAll(selector)].map((el) => el.getBoundingClientRect())
    const correct = boxes('.option[data-correct="true"]')
    const delta = revealDelta([...correct, ...boxes('.option[data-selected="true"]')], correct, band)
    if (Math.abs(delta) >= 1) window.scrollBy({ top: delta, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  const toggleExplanation = () => {
    const open = !showExplanation
    setShowExplanation(open)
    if (!open || !today) return
    const gained = markExplanationRead(q.id, today)
    if (gained > 0) {
      showToast(gained)
      play('xp')
    }
    requestAnimationFrame(() => expRef.current?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' }))
  }

  // Keys, like the exam but friendlier: 1–9 or A–E pick by position, Enter checks, then Enter
  // goes on. Typing in a field, modified keys and Enter on a focused control stay native.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
    const t = e.target instanceof HTMLElement ? e.target : null
    if (t?.closest('textarea, select, [contenteditable="true"], input:not([type="radio"], [type="checkbox"])')) return
    if (!checked) {
      const index = /^[1-9]$/.test(e.key) ? Number(e.key) - 1 : /^[a-e]$/i.test(e.key) ? e.key.toUpperCase().charCodeAt(0) - 65 : -1
      const option = index >= 0 ? options[index] : undefined
      if (option) {
        e.preventDefault()
        pick(option.id)
        return
      }
    }
    if (e.key !== 'Enter' || t?.closest('button, a, summary')) return
    e.preventDefault()
    if (!checked) {
      if (canCheck) check()
    } else next()
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  const scenario = exam ? getScenario(exam, q.scenarioId)?.name : undefined
  const lastKey = Math.min(9, options.length)

  return (
    <>
      <div className="practice-desk">
        <div className="practice-sheet" ref={sheetRef} tabIndex={-1} role="group" aria-label={m.practice_sheet_label({ current: session.index + 1 })}>
          <QuestionView
            question={q}
            options={options}
            locale={settings.question}
            selected={selected}
            onSelect={pick}
            tapTick
            reveal={checked}
            rationaleLocale={showExplanation ? settings.explanation : undefined}
            scenarioName={scenario}
            header={
              <p className="practice-sheet-domain">
                <span className="tag">{q.domainId}</span>
                <span>{exam ? domainName(exam, q.domainId, ui) : q.domainId}</span>
              </p>
            }
          />
          <div id={expId} ref={expRef} className="practice-explanation" hidden={!showExplanation}>
            <ExplanationView question={q} options={options} locale={settings.explanation} headingLevel={2} noteFrom={{ kind: 'practice' }} />
          </div>
          <SourceAttribution source={q.source} />
        </div>
      </div>

      <div className="practice-dock" data-surface="board" data-state={checked ? (correct ? 'correct' : 'missed') : 'answering'}>
        <div className="practice-dock-rule" aria-hidden="true">
          <span style={{ transform: `scaleX(${answered / Math.max(1, session.questionIds.length)})` }} />
        </div>
        <p className="visually-hidden" role="status">
          {checked ? [verdict, line, fate].filter(Boolean).join(' ') : ''}
        </p>
        <div className="practice-dock-inner">
          {!checked ? (
            <>
              <p className="practice-keys">
                <kbd>1</kbd>–<kbd>{lastKey}</kbd> {m.practice_keys_pick()} · <kbd>Enter</kbd> {m.practice_keys_check()}
              </p>
              <button type="button" className="cta practice-check" data-variant="primary" disabled={!canCheck} onClick={check}>
                {m.practice_check()}
                <HapticHit />
              </button>
            </>
          ) : (
            <>
              <div className="practice-feedback" data-correct={correct ? 'true' : 'false'} aria-hidden="true">
                <Tori mood={correct ? 'happy' : 'sad-soft'} size={64} replayKey={`${q.id}:${correct}`} loop={false} decorative />
                <div className="practice-feedback-text">
                  <p className="practice-verdict">
                    <Icon name={correct ? 'check-circle' : 'x-circle'} />
                    <span>{verdict}</span>
                  </p>
                  {/* Two rows in a fixed dock: the verdict, then one detail. The acorn's fate
                      when there is one (what happens next), otherwise Tori's line. The status
                      region above still speaks all three. */}
                  {fate ? (
                    <p className="practice-fate">
                      <Icon name={outcome?.kind === 'mastered' ? 'sprout' : 'acorn'} size={16} />
                      <span>{fate}</span>
                    </p>
                  ) : (
                    <p className="practice-line">{line}</p>
                  )}
                </div>
              </div>
              <div className="practice-dock-actions">
                <button type="button" className="practice-explain" aria-expanded={showExplanation} aria-controls={expId} onClick={toggleExplanation}>
                  {showExplanation ? m.practice_dock_explain_hide() : m.practice_dock_explain()}
                  {!showExplanation && explanationXpLeft && <span className="xp-chip">{m.practice_xp_gained({ xp: XP_EXPLANATION })}</span>}
                </button>
                <button type="button" ref={nextRef} className="cta practice-next" data-variant="primary" onClick={next}>
                  {isLast ? m.practice_dock_finish() : m.practice_dock_next()}
                  <Icon name="arrow-right" />
                  <HapticHit />
                </button>
              </div>
            </>
          )}
        </div>
        {toast && (
          <p key={toast.key} className="xp-toast" aria-hidden="true">
            {m.practice_xp_gained({ xp: toast.xp })}
          </p>
        )}
      </div>
    </>
  )
}

/** End of a practice: Tori, the tally, today's goal, and where to go next. */
function PracticeDone({ session }: { session: PracticeSession }) {
  const summary = useStudySummary(session.examCode)
  const study = useStudyState()
  const navigate = useNavigate()
  const today = useToday()
  const t = practiceTally(session)
  const missed = t.answered - t.correct
  // A review session only holds due acorns: every right answer was buried deeper (or, from the
  // deepest box, graduated) and every miss went back to the shallowest box.
  const review = session.mode === 'review'
  const graduated = review ? session.questionIds.filter((id) => session.answers[id]?.correct && study.cards[id]?.mastered).length : 0
  const goalJustMet = summary ? crossedGoal(summary.todayAnswered, t.answered, summary.dailyGoal) : false
  // The ring closes as the page arrives: the goal's cue lands with it, once per finished session.
  const goalFelt = useRef(false)
  useEffect(() => {
    if (!goalJustMet || goalFelt.current) return
    goalFelt.current = true
    feel('goal')
  }, [goalJustMet])
  // The page's one sound, once it knows whether the goal closed: the goal's flourish, or the run.
  const ready = summary != null
  const finishHeard = useRef(false)
  useEffect(() => {
    if (!ready || finishHeard.current) return
    finishHeard.current = true
    play(goalJustMet ? 'goal' : 'done')
  }, [ready, goalJustMet])
  const mood = goalJustMet ? 'celebrate' : missed === 0 && t.answered > 0 ? 'happy' : 'cheer'
  const line = goalJustMet
    ? toriLine('goal', { seed: daySeed(today) })
    : missed === 0 && t.answered > 0
      ? m.practice_done_line_clean()
      : m.practice_done_line_mixed()

  const back = () => {
    endPractice()
    void navigate({ to: '/study' })
  }
  const canRepeat = session.mode === 'random' || session.mode === 'domain' || session.mode === 'task'
  // Task practice ends with a way back to that task's note, for re-reading what was missed.
  const noteTask = session.mode === 'task' && session.taskId && notedTasks(session.examCode).has(session.taskId) ? session.taskId : undefined
  const facts: { label: string; value: number }[] = review
    ? [
        { label: m.practice_done_deeper_label(), value: t.correct - graduated },
        ...(graduated > 0 ? [{ label: m.practice_done_graduated_label(), value: graduated }] : []),
        { label: m.practice_done_reburied_label(), value: missed },
      ]
    : [{ label: m.practice_done_buried_label(), value: missed }]

  return (
    <div className="page page-practice-done" data-mode="study">
      <section className="done-board plate" aria-labelledby="practice-done-h">
        <div className="done-board-stage">
          <ToriSays mood={mood} size={128} placement="right" replayKey={session.id} loop={false} className="done-board-tori" style={PAGE_BUBBLE}>
            {line}
          </ToriSays>
          <div className="done-board-body">
            <h1 id="practice-done-h" className="done-board-title">
              {m.practice_done_heading()}
            </h1>
            <dl className="done-facts">
              <div>
                <dt>{m.practice_done_correct_label()}</dt>
                <dd>{m.practice_done_correct_value({ correct: formatNumber(t.correct), total: formatNumber(t.answered) })}</dd>
              </div>
              <div>
                <dt>{m.practice_done_xp_label()}</dt>
                <dd>{formatNumber(session.xpEarned)}</dd>
              </div>
              {facts.map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{formatNumber(f.value)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        {summary && (
          <p className="done-board-ledge" data-goal-met={summary.goalMet ? 'true' : 'false'}>
            <GoalRing progress={summary.goalProgress} met={summary.goalMet} celebrate={goalJustMet} />
            <span>
              {m.today_goal_label()}{' '}
              <strong>{m.today_goal_value({ done: formatNumber(summary.todayAnswered), goal: formatNumber(summary.dailyGoal) })}</strong>
              {summary.goalMet ? ` · ${m.today_goal_met()}` : ''}
            </span>
          </p>
        )}
      </section>
      <div className="actions done-actions">
        <button type="button" className="cta" data-variant="primary" onClick={back}>
          {m.practice_done_back()}
        </button>
        {canRepeat && (
          <Link
            to="/study/session"
            search={{ start: session.mode, domain: session.domainId, task: session.taskId, exam: session.examCode }}
            className="cta"
            data-variant="secondary"
          >
            <Icon name="shuffle" />
            {m.practice_done_again()}
          </Link>
        )}
        {noteTask && (
          <Link
            to="/study/notes/$exam/$task"
            params={{ exam: examDir(session.examCode), task: taskSlug(noteTask) }}
            state={{ noteFrom: { kind: 'practice' } }}
            className="cta"
            data-variant="secondary"
          >
            <Icon name="study" />
            {m.practice_done_note()}
          </Link>
        )}
      </div>
    </div>
  )
}
