import { createFileRoute, Link } from '@tanstack/react-router'
import { examTasks } from '../../bank/tasks'
import { ExamSwitch } from '../../components/ExamSwitch'
import { Icon } from '../../components/Icon'
import { langName } from '../../components/labels'
import { AcornPath } from '../../components/study/AcornPath'
import { DomainMeters } from '../../components/study/DomainMeters'
import { ExamDoorLink } from '../../components/study/ExamDoor'
import { TodayBoard } from '../../components/study/TodayBoard'
import { useActiveExam, useAttempts } from '../../exam/store'
import { formatNumber, m, useUiLocale } from '../../i18n'
import { Tori } from '../../mascot'
import { notedTasks } from '../../notes/load'
import { useActiveExamDefinition } from '../../settings/exam'
import { useSettings } from '../../settings/store'
import { useStudySummary } from '../../study/hooks'
import { boxCounts, nextDigDay, recommendNext, targetAccuracy, type DigDay } from '../../study/next'
import { PRACTICE_SIZE } from '../../study/practice'
import { XP_EXPLANATION, XP_RECOVERED } from '../../study/progress'
import { usePracticeSession, useStudyState } from '../../study/store'

export const Route = createFileRoute('/study/')({
  head: () => ({ meta: [{ title: m.meta_study() }] }),
  component: StudyRoom,
})

function StudyRoom() {
  const exam = useActiveExamDefinition()
  const ui = useUiLocale()
  const summary = useStudySummary(exam.code)
  const state = useStudyState()
  const practice = usePracticeSession()
  const active = useActiveExam()
  const attempts = useAttempts().filter((a) => a.examCode === exam.code).length
  const [settings] = useSettings()

  if (!summary) return <StudyRoomLoading />

  const target = targetAccuracy(exam)
  const next = recommendNext({
    summary,
    examCode: exam.code,
    // A running mock exam leads whichever exam it belongs to (its clock does not stop).
    examActive: !!active,
    practice,
    attempts,
    target,
    weights: Object.fromEntries(exam.domains.map((d) => [d.id, d.weight])),
  })
  const cards = Object.values(state.cards)
  const dig = nextDigDay(cards, summary.today, exam.code)

  return (
    <div className="page page-study" data-exam-view data-mode="study">
      <h1 className="visually-hidden">{m.study_title()}</h1>
      <ExamSwitch className="page-exam-switch" />
      <TodayBoard exam={exam} summary={summary} next={next} showExamClock />

      <div className="study-desk">
        <section className="study-section study-more" aria-labelledby="study-more-h">
          <h2 id="study-more-h" className="study-section-title">
            {m.study_more_heading()}
          </h2>
          <h3 className="study-subtitle">{m.study_domain_practice_heading()}</h3>
          <DomainMeters exam={exam} domains={summary.domains} target={target} ui={ui} />
          <ul className="study-ways">
            <li>
              <Link to="/study/session" search={{ start: 'random', exam: exam.code }} className="study-way">
                <Icon name="shuffle" className="study-way-icon" />
                <span className="study-way-text">
                  <span className="study-way-title">{m.study_random_title({ count: PRACTICE_SIZE })}</span>
                  <span className="study-way-desc">{m.study_random_desc()}</span>
                </span>
                <Icon name="arrow-right" className="study-way-go" />
              </Link>
            </li>
            <li>
              <Link to="/study/notes" className="study-way">
                <Icon name="study" className="study-way-icon" />
                <span className="study-way-text">
                  <span className="study-way-title">{m.study_notes_title()}</span>
                  <span className="study-way-desc">
                    {m.study_notes_desc({ notes: formatNumber(notedTasks(exam.code).size), tasks: formatNumber(examTasks(exam.code).length) })}
                  </span>
                </span>
                <Icon name="arrow-right" className="study-way-go" />
              </Link>
            </li>
            <li>
              <ExamDoorLink to="/exam" className="study-way">
                <Icon name="exam" className="study-way-icon" />
                <span className="study-way-text">
                  <span className="study-way-title">{m.study_exam_title()}</span>
                  <span className="study-way-desc">
                    {m.study_exam_desc({ questions: formatNumber(exam.questionCount), minutes: formatNumber(exam.durationMinutes) })}
                  </span>
                </span>
                <Icon name="arrow-right" className="study-way-go" />
              </ExamDoorLink>
            </li>
          </ul>
        </section>

        <section className="study-section study-cellar" aria-labelledby="study-cellar-h">
          <h2 id="study-cellar-h" className="study-section-title">
            {m.study_cellar_heading()}
          </h2>
          {summary.inQueue + summary.mastered === 0 ? (
            <div className="study-cellar-empty">
              <Tori mood="sleep" size={64} decorative loop={false} />
              <p>{m.study_cellar_empty()}</p>
            </div>
          ) : (
            <>
              <p className="study-cellar-summary">
                {m.study_cellar_summary({ inQueue: formatNumber(summary.inQueue), mastered: formatNumber(summary.mastered) })}
              </p>
              <AcornPath counts={boxCounts(cards, exam.code)} mastered={summary.mastered} label={m.acorn_path_cellar_label()} />
              {dig && <p className="study-cellar-next">{digDayText(dig)}</p>}
            </>
          )}

          <h3 className="study-subtitle">{m.study_xp_heading()}</h3>
          <p className="study-note">{m.study_xp_rule({ recovered: XP_RECOVERED, explanation: XP_EXPLANATION })}</p>
          <p className="study-note">
            {m.study_language_note({ question: langName(settings.question), explanation: langName(settings.explanation) })}{' '}
            <Link to="/settings" hash="settings-content">
              {m.study_language_change()}
            </Link>
          </p>
        </section>
      </div>
    </div>
  )
}

function digDayText(dig: DigDay): string {
  const count = formatNumber(dig.count)
  return dig.inDays === 1 ? m.study_cellar_next_tomorrow({ count }) : m.study_cellar_next_days({ days: dig.inDays, count })
}

/**
 * Prerender and hydration: the switch and the board's frame with a still Tori, so nothing jumps
 * when the numbers land.
 */
function StudyRoomLoading() {
  return (
    <div className="page page-study" data-exam-view data-mode="study">
      <h1 className="visually-hidden">{m.study_title()}</h1>
      <ExamSwitch className="page-exam-switch" />
      <section className="today-board plate" data-loading="true" aria-busy="true">
        <div className="today-board-stage">
          <div className="today-board-tori">
            <Tori mood="idle" size={144} animate={false} decorative />
          </div>
          <p className="today-board-reason" role="status">
            {m.common_loading()}
          </p>
        </div>
      </section>
    </div>
  )
}
