import { useId, useSyncExternalStore, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import type { ExamDefinition } from '../../data/types'
import { useNow } from '../../exam/hooks'
import { useActiveExam } from '../../exam/store'
import { remainingMs } from '../../exam/timer'
import { formatClock, formatNumber, formatPercent, m, useUiLocale } from '../../i18n'
import { ToriSays, toriLine, type ToriMood } from '../../mascot'
import type { NextAction } from '../../study/next'
import { PRACTICE_SIZE } from '../../study/practice'
import { XP_RECOVERED, type StudySummary } from '../../study/progress'
import { endPractice } from '../../study/store'
import { domainName } from '../labels'
import { Icon, type IconName } from '../Icon'
import { KeepTogether } from '../KeepTogether'
import { PAGE_BUBBLE, daySeed } from './bubble'
import { ExamDoorLink } from './ExamDoor'
import { GoalRing } from './GoalRing'
import { practiceModeLabel } from './labels'

const NARROW = '(max-width: 52rem)'
const subscribeNarrow = (cb: () => void) => {
  const mq = window.matchMedia?.(NARROW)
  mq?.addEventListener('change', cb)
  return () => mq?.removeEventListener('change', cb)
}
/** Narrow boards stack, so Tori talks sideways there; wide boards put the bubble over Tori. */
function useNarrowBoard(): boolean {
  return useSyncExternalStore(subscribeNarrow, () => !!window.matchMedia?.(NARROW).matches, () => false)
}

interface ToriCue {
  mood: ToriMood
  line: string
}

function toriFor(next: NextAction, summary: StudySummary): ToriCue {
  const seed = daySeed(summary.today)
  switch (next.kind) {
    case 'resume-exam':
      return { mood: 'cheer', line: m.today_line_exam() }
    case 'resume-practice':
      return { mood: 'idle', line: m.today_line_practice() }
    // The headline carries the count; Tori adds the feeling (each fact is said once). He sits
    // on his books in every plate, so the due pile is cheered on rather than dug from a mound.
    case 'review':
      return { mood: 'cheer', line: seed % 2 === 0 ? m.today_line_review_1() : m.today_line_review_2() }
    case 'first':
      return { mood: 'think', line: toriLine('welcome', { seed: 1 }) }
    case 'weak-domain':
      return { mood: 'think', line: m.today_line_weak() }
    case 'random':
      return summary.streak.current >= 2
        ? { mood: 'cheer', line: toriLine('streak', { count: summary.streak.current, seed }) }
        : { mood: 'idle', line: toriLine('welcome', { seed }) }
    case 'rest':
      return { mood: 'sleep', line: toriLine('goal', { seed: 2 }) }
  }
}

/**
 * Today's plate: Tori on the book's warm page names the one next thing to do, its persimmon
 * button does it, and the ledge along the bottom holds today's goal, streak, acorns and XP.
 * Shared by home (returning learners) and the study room.
 */
export function TodayBoard({
  exam,
  summary,
  next,
  showExamClock = false,
  headingLevel = 'h2',
  toriSize = 144,
}: {
  exam: ExamDefinition
  summary: StudySummary
  next: NextAction
  /** Put the running exam's clock in the reason line (when no hall board sits beside it). */
  showExamClock?: boolean
  headingLevel?: 'h1' | 'h2'
  toriSize?: number
}) {
  const uid = useId()
  const cue = toriFor(next, summary)
  const narrow = useNarrowBoard()
  const Heading = headingLevel

  return (
    <section className="today-board plate" data-mode="study" data-next={next.kind} aria-labelledby={`${uid}-h`}>
      <div className="today-board-stage">
        <ToriSays
          mood={cue.mood}
          size={toriSize}
          placement={narrow ? 'right' : 'top'}
          className="today-board-tori"
          style={PAGE_BUBBLE}
        >
          {cue.line}
        </ToriSays>
        <div className="today-board-next">
          <NextBody next={next} exam={exam} summary={summary} showExamClock={showExamClock} headingId={`${uid}-h`} Heading={Heading} />
        </div>
      </div>
      <TodayLedge summary={summary} />
    </section>
  )
}

function NextBody({
  next,
  exam,
  summary,
  showExamClock,
  headingId,
  Heading,
}: {
  next: NextAction
  exam: ExamDefinition
  summary: StudySummary
  showExamClock: boolean
  headingId: string
  Heading: 'h1' | 'h2'
}) {
  const ui = useUiLocale()
  const running = useActiveExam()
  const title = (text: ReactNode) => (
    <Heading id={headingId} className="today-board-title">
      {text}
    </Heading>
  )
  const go = (children: ReactNode, search: PracticeStart, variant: 'primary' | 'secondary' = 'primary') => (
    <Link to="/study/session" search={search} className="cta today-board-cta" data-variant={variant}>
      {children}
      <Icon name="arrow-right" />
    </Link>
  )

  switch (next.kind) {
    case 'resume-exam':
      return (
        <>
          {/* The running exam may be the other one (the switch locks while it runs, but a backup
              or another tab can set this up): name it then. */}
          {title(
            running && running.examCode !== exam.code ? (
              <KeepTogether text={m.today_exam_title_other({ code: running.examCode })} keep={running.examCode} />
            ) : (
              m.today_exam_title()
            ),
          )}
          <p className="today-board-reason">{showExamClock ? <ExamClockReason /> : m.today_exam_reason()}</p>
          <div className="today-board-actions">
            <ExamDoorLink to="/exam/session" className="cta today-board-cta" variant="primary">
              {m.today_exam_cta()}
              <Icon name="arrow-right" />
            </ExamDoorLink>
          </div>
        </>
      )
    case 'resume-practice':
      return (
        <>
          {title(m.today_practice_title())}
          <p className="today-board-reason">
            {m.today_practice_reason({
              mode: next.domainId ? `${practiceModeLabel(next.mode)} · ${next.domainId}` : practiceModeLabel(next.mode),
              done: formatNumber(next.done),
              total: formatNumber(next.total),
            })}
          </p>
          <div className="today-board-actions">
            <Link to="/study/session" className="cta today-board-cta" data-variant="primary">
              {m.today_practice_cta()}
              <Icon name="arrow-right" />
            </Link>
            <button type="button" data-variant="quiet" className="today-board-discard" onClick={endPractice}>
              {m.today_practice_discard()}
            </button>
          </div>
        </>
      )
    case 'review':
      return (
        <>
          {title(m.today_review_title({ count: next.due }))}
          <p className="today-board-reason">{m.today_review_reason({ xp: XP_RECOVERED })}</p>
          <div className="today-board-actions">{go(m.today_review_cta(), { start: 'review', exam: exam.code })}</div>
        </>
      )
    case 'first':
      return (
        <>
          {title(m.today_first_title({ count: PRACTICE_SIZE }))}
          <p className="today-board-reason">{m.today_first_reason({ count: PRACTICE_SIZE })}</p>
          <div className="today-board-actions">{go(m.today_first_cta(), { start: 'random', exam: exam.code })}</div>
        </>
      )
    case 'weak-domain':
      return (
        <>
          {title(m.today_weak_title({ domain: next.domainId }))}
          <p className="today-board-reason">
            {m.today_weak_reason({ name: domainName(exam, next.domainId, ui), percent: formatPercent(next.accuracy) })}
          </p>
          <div className="today-board-actions">
            {go(m.today_weak_cta({ domain: next.domainId }), { start: 'domain', domain: next.domainId, exam: exam.code })}
          </div>
        </>
      )
    case 'random':
      return (
        <>
          {title(m.today_random_title({ count: Math.max(1, summary.dailyGoal - summary.todayAnswered) }))}
          <p className="today-board-reason">{m.today_random_reason({ count: PRACTICE_SIZE })}</p>
          <div className="today-board-actions">{go(m.today_random_cta({ count: PRACTICE_SIZE }), { start: 'random', exam: exam.code })}</div>
        </>
      )
    case 'rest':
      return (
        <>
          {title(m.today_rest_title())}
          <p className="today-board-reason">{m.today_rest_reason({ count: formatNumber(summary.todayAnswered) })}</p>
          <div className="today-board-actions">{go(m.today_rest_cta({ count: PRACTICE_SIZE }), { start: 'random', exam: exam.code }, 'secondary')}</div>
        </>
      )
  }
}

/** Search params that make /study/session start a practice on arrival, in the board's exam. */
type PracticeStart = { start: 'review' | 'random' | 'domain'; domain?: string; exam: string }

function ExamClockReason() {
  const active = useActiveExam()
  const now = useNow(1000, !!active)
  if (!active || now === null) return <>{m.today_exam_reason()}</>
  return <>{m.today_exam_reason_clock({ time: formatClock(remainingMs(active, now)) })}</>
}

/** The plate's ledge: today's goal, streak, acorns and XP. */
function TodayLedge({ summary }: { summary: StudySummary }) {
  const s = summary.streak
  const streakNote = s.todayActive ? m.today_streak_today() : s.current > 0 ? m.today_streak_pending() : m.today_streak_start()
  return (
    <ul className="today-ledge">
      <li data-stat="goal" data-goal-met={summary.goalMet ? 'true' : 'false'}>
        <GoalRing progress={summary.goalProgress} met={summary.goalMet} size={56} />
        <LedgeText
          label={m.today_goal_label()}
          value={m.today_goal_value({ done: formatNumber(summary.todayAnswered), goal: formatNumber(summary.dailyGoal) })}
          note={summary.goalMet ? m.today_goal_met() : undefined}
        />
      </li>
      <li data-stat="streak" data-today-active={s.todayActive ? 'true' : 'false'}>
        <LedgeText
          icon="calendar-check"
          label={m.today_streak_label()}
          value={m.today_streak_value({ count: s.current })}
          note={streakNote}
        />
      </li>
      <li data-stat="acorns">
        <LedgeText
          icon="acorn"
          label={m.today_acorns_label()}
          value={m.today_acorns_value({ count: formatNumber(summary.inQueue) })}
          note={m.today_acorns_mastered({ count: formatNumber(summary.mastered) })}
        />
      </li>
      <li data-stat="xp">
        <LedgeText icon="star" label={m.today_xp_label()} value={formatNumber(summary.xpToday)} note={m.today_xp_total({ total: formatNumber(summary.xpTotal) })} />
      </li>
    </ul>
  )
}

function LedgeText({ label, value, note, icon }: { label: string; value: string; note?: string; icon?: IconName }) {
  return (
    <span className="today-ledge-text">
      <span className="today-ledge-label">{label}</span>
      <span className="today-ledge-figures">
        {icon && <Icon name={icon} size={18} className="today-ledge-icon" />}
        <span className="today-ledge-value">{value}</span>
        {note && <span className="today-ledge-note">{note}</span>}
      </span>
    </span>
  )
}
