import type { ReactNode } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { bankStats } from '../bank/stats'
import { ExamSwitch } from '../components/ExamSwitch'
import { Icon } from '../components/Icon'
import { KeepTogether } from '../components/KeepTogether'
import { domainName, langName } from '../components/labels'
import { AcornPath } from '../components/study/AcornPath'
import { PAGE_BUBBLE } from '../components/study/bubble'
import { ExamDoorLink } from '../components/study/ExamDoor'
import { TodayBoard } from '../components/study/TodayBoard'
import type { ExamDefinition } from '../data/types'
import { useNow } from '../exam/hooks'
import { useActiveExam, useAttempts } from '../exam/store'
import { ANNOUNCE_AT_MINUTES, remainingMs } from '../exam/timer'
import type { Attempt, ExamSession } from '../exam/types'
import { formatClock, formatDate, formatNumber, formatPercent, m, useUiLocale } from '../i18n'
import { ToriSays, toriLine } from '../mascot'
import { useActiveExamDefinition } from '../settings/exam'
import { useSettings } from '../settings/store'
import { useStudySummary } from '../study/hooks'
import { isNewLearner, recommendNext, targetAccuracy, weakestDomain, type NextAction } from '../study/next'
import { PRACTICE_SIZE } from '../study/practice'
import type { StudySummary } from '../study/progress'
import { usePracticeSession } from '../study/store'

export const Route = createFileRoute('/')({
  head: () => ({ meta: [{ title: m.meta_home() }] }),
  component: Home,
})

/**
 * Home is two front doors. A first-time visitor meets the exam hall and the study room side
 * by side (the test sheet and Tori's warm plate); a returning learner meets today's plate,
 * where Tori has picked the one next thing, with the hall's status beside it.
 */
function Home() {
  const exam = useActiveExamDefinition()
  const summary = useStudySummary(exam.code)
  const active = useActiveExam()
  const attempts = useAttempts().filter((a) => a.examCode === exam.code)
  const practice = usePracticeSession()

  // A running mock exam leads whichever exam it belongs to: its clock does not stop, and it is
  // the only exam session there can be (the exam switch stays locked until it ends).
  const examActive = !!active
  const practiceOpen = !!practice && !practice.finished && practice.examCode === exam.code
  // Until the stored progress is read (hydration), render the frame only: a returning
  // learner must not see the first-visit pitch flash before their board.
  if (!summary) return <div className="page page-home" aria-busy="true" />
  if (isNewLearner(summary, attempts.length) && !examActive && !practiceOpen) return <HomeFresh exam={exam} />

  const target = targetAccuracy(exam)
  const weights = Object.fromEntries(exam.domains.map((d) => [d.id, d.weight]))
  const next = recommendNext({ summary, examCode: exam.code, examActive, practice, attempts: attempts.length, target, weights })
  return <HomeHub exam={exam} summary={summary} next={next} active={active} last={attempts[0]} target={target} weights={weights} />
}

// ── First visit ────────────────────────────────────────────────────────────────

function HomeFresh({ exam }: { exam: ExamDefinition }) {
  const [settings] = useSettings()
  const stats = bankStats(exam.code)
  return (
    <div className="page page-home" data-exam-view data-state="fresh">
      <header className="home-head">
        <h1>{m.home_fresh_title()}</h1>
        <p className="lead">{m.home_fresh_lede({ exam: exam.name, code: exam.code })}</p>
        <ExamSwitch />
      </header>

      {/* Tori's plate leads (left on wide screens, first on phones, where his action must
          land in the first screen); the test sheet stands beside it, as on the hub. */}
      <div className="home-doors">
        <RoomBoard exam={exam} />
        <HallBoard exam={exam}>
          <HallFigures exam={exam} />
          <p className="hall-desc">{m.home_hall_desc()}</p>
          <Timetable minutes={exam.durationMinutes} />
        </HallBoard>
      </div>

      <section className="home-facts" aria-labelledby="home-facts-h">
        <h2 id="home-facts-h" className="visually-hidden">
          {m.home_facts_heading()}
        </h2>
        <dl className="facts">
          {stats && (
            <div>
              <dt>{m.home_fact_bank()}</dt>
              <dd>{formatNumber(stats.verified)}</dd>
            </div>
          )}
          <div>
            <dt>{m.home_fact_domains()}</dt>
            <dd>{formatNumber(exam.domains.length)}</dd>
          </div>
          {exam.scenarios.length > 0 && (
            <div>
              <dt>{m.home_fact_scenarios()}</dt>
              <dd>{formatNumber(exam.scenarios.length)}</dd>
            </div>
          )}
        </dl>
        <ul className="home-notes">
          <li>
            <Icon name="globe" />
            <span>
              {settings.question === 'en'
                ? m.home_language_default({ explanation: langName(settings.explanation) })
                : m.home_language_custom({ question: langName(settings.question), explanation: langName(settings.explanation) })}{' '}
              <Link to="/settings" hash="settings-content">
                {m.home_language_change()}
              </Link>
            </span>
          </li>
          <li>
            <Icon name="info" />
            <span>
              {m.home_storage_note()}{' '}
              <Link to="/sources">{m.home_sources_link()}</Link>
            </span>
          </li>
        </ul>
      </section>

      <section className="home-path" data-mode="study" aria-labelledby="home-path-h">
        <div className="home-path-text">
          <h2 id="home-path-h">{m.home_path_heading()}</h2>
          <p>{m.home_path_desc()}</p>
        </div>
        <AcornPath label={m.acorn_path_label()} />
      </section>
    </div>
  )
}

/** The study room's door on a first visit: Tori reading on his books, his one action, then
 * what happens in the room. */
function RoomBoard({ exam }: { exam: ExamDefinition }) {
  return (
    <section className="room-board plate" data-mode="study" aria-labelledby="home-room-h">
      <h2 id="home-room-h" className="room-board-title">
        {m.home_room_heading()}
      </h2>
      {/* Beside the pitch people read for a while: the entrance plays, then Tori holds still. */}
      <ToriSays mood="idle" size={136} placement="right" loop={false} className="room-board-tori" style={PAGE_BUBBLE}>
        {toriLine('welcome', { seed: 0 })}
      </ToriSays>
      <Link to="/study/session" search={{ start: 'random', exam: exam.code }} className="cta room-board-cta" data-variant="primary">
        {m.home_room_cta({ count: PRACTICE_SIZE })}
        <Icon name="arrow-right" />
      </Link>
      <ul className="room-points">
        <li>
          <Icon name="check-circle" />
          <span>{m.home_room_point_feedback()}</span>
        </li>
        <li>
          <Icon name="acorn" />
          <span>{m.home_room_point_acorns()}</span>
        </li>
        <li>
          <Icon name="calendar-check" />
          <span>{m.home_room_point_goal()}</span>
        </li>
      </ul>
    </section>
  )
}

// ── Returning learner ──────────────────────────────────────────────────────────

function HomeHub({
  exam,
  summary,
  next,
  active,
  last,
  target,
  weights,
}: {
  exam: ExamDefinition
  summary: StudySummary
  next: NextAction
  active: ExamSession | null
  last: Attempt | undefined
  target: number
  weights: Record<string, number>
}) {
  const ui = useUiLocale()
  // The weakest domain appears once: on the board when it is the recommendation, else here.
  const weak = next.kind === 'weak-domain' ? null : weakestDomain(summary.domains, target, weights)
  return (
    <div className="page page-home" data-exam-view data-state="hub">
      <h1 className="visually-hidden">{m.home_hub_title()}</h1>
      <ExamSwitch className="page-exam-switch" />
      <div className="home-hub">
        <TodayBoard exam={exam} summary={summary} next={next} />
        <HallBoard exam={exam} hideCta={next.kind === 'resume-exam'}>
          {active ? (
            <HallRunning session={active} examCode={exam.code} />
          ) : last ? (
            <HallLast attempt={last} />
          ) : (
            <>
              <p className="hall-status">{m.home_hall_none()}</p>
              <HallFigures exam={exam} />
            </>
          )}
          {weak && weak.accuracy !== null && (
            <p className="hall-weak">
              <span className="hall-weak-label">{m.home_hall_weak()}</span>
              <span>
                <span className="hall-weak-id">{weak.domainId}</span> {domainName(exam, weak.domainId, ui)} · {formatPercent(weak.accuracy)}
              </span>
            </p>
          )}
        </HallBoard>
      </div>
    </div>
  )
}

// ── The exam hall's door: the test sheet ──────────────────────────────────────

function HallBoard({ exam, children, hideCta = false }: { exam: ExamDefinition; children: ReactNode; hideCta?: boolean }) {
  return (
    <section className="hall-board" data-mode="exam" aria-labelledby="home-hall-h">
      <div className="hall-board-head">
        <h2 id="home-hall-h">{m.home_hall_heading()}</h2>
        <span className="hall-code" lang="en">
          {exam.code}
        </span>
      </div>
      {children}
      {!hideCta && (
        <ExamDoorLink to="/exam" className="cta hall-cta" variant="primary">
          {m.home_hall_cta()}
          <Icon name="arrow-right" />
        </ExamDoorLink>
      )}
    </section>
  )
}

function HallFigures({ exam }: { exam: ExamDefinition }) {
  return (
    <ul className="hall-figures">
      <li>
        <span className="hall-figure-value">{formatNumber(exam.questionCount)}</span>
        <span className="hall-figure-label">{m.home_hall_questions()}</span>
      </li>
      <li>
        <span className="hall-figure-value">{formatNumber(exam.durationMinutes)}</span>
        <span className="hall-figure-label">{m.home_hall_minutes()}</span>
      </li>
      <li>
        <span className="hall-figure-value">{formatNumber(exam.passingScore)}</span>
        <span className="hall-figure-label">{m.home_hall_passing({ max: formatNumber(exam.scaleMax) })}</span>
      </li>
    </ul>
  )
}

/** The exam's timetable rule (its full duration) with the announcement marks, as on the exam bar. Decorative. */
function Timetable({ minutes }: { minutes: number }) {
  return (
    <div className="hall-timetable" aria-hidden="true">
      <span className="hall-timetable-rule" />
      {ANNOUNCE_AT_MINUTES.map((left) => (
        <span key={left} className="hall-timetable-mark" style={{ left: `${((minutes - left) / minutes) * 100}%` }} data-left={left}>
          <span>{formatNumber(left)}</span>
        </span>
      ))}
    </div>
  )
}

function HallRunning({ session, examCode }: { session: ExamSession; examCode: string }) {
  const now = useNow(1000)
  const answered = Object.values(session.answers).filter((a) => a.length > 0).length
  return (
    <div className="hall-running">
      <p className="hall-status">
        {session.examCode === examCode ? m.home_hall_running() : <KeepTogether text={m.home_hall_running_other({ code: session.examCode })} keep={session.examCode} />}
      </p>
      <p className="hall-clock" role="timer" aria-label={m.session_time_remaining()}>
        {now === null ? '--:--' : formatClock(remainingMs(session, now))}
      </p>
      <p className="hall-answered">{m.home_hall_answered({ answered: formatNumber(answered), total: formatNumber(session.questionIds.length) })}</p>
    </div>
  )
}

function HallLast({ attempt: a }: { attempt: Attempt }) {
  const gap = a.passingScore - a.scaledScore
  return (
    <div className="hall-last">
      <p className="hall-status">
        {m.home_hall_last()} <span className="hall-date">{formatDate(a.submittedAt)}</span>
      </p>
      <p className="hall-score">
        <span className="hall-score-value">{formatNumber(a.scaledScore)}</span>
        <span className="hall-score-max">{m.home_hall_score_max({ max: formatNumber(a.scaleMax) })}</span>
      </p>
      <p className="hall-verdict" data-passed={a.passed ? 'true' : 'false'}>
        <Icon name={a.passed ? 'check-circle' : 'info'} size={18} />
        <span>{a.passed ? m.home_hall_passed() : m.home_hall_below({ points: formatNumber(gap) })}</span>
      </p>
      <Link to="/exam/result/$attemptId" params={{ attemptId: a.id }} className="hall-link">
        {m.home_hall_result_link()}
      </Link>
    </div>
  )
}
