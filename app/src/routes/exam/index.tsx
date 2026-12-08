import { useRef, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { scenariosPerExam, scoredCountOf } from '../../bank/exams'
import { loadBank, useBank } from '../../bank/load'
import { bankStats } from '../../bank/stats'
import { BankStatus } from '../../components/BankStatus'
import { ConfirmPanel } from '../../components/ConfirmPanel'
import { ExamSwitch } from '../../components/ExamSwitch'
import { Icon } from '../../components/Icon'
import { KeepTogether } from '../../components/KeepTogether'
import { largestRemainder } from '../../exam/assemble'
import { useNow } from '../../exam/hooks'
import { abandonActiveExam, startExam, useActiveExam, useAttempts } from '../../exam/store'
import { remainingMs } from '../../exam/timer'
import type { ExamSession } from '../../exam/types'
import { formatClock, formatDate, formatDateTime, formatNumber, formatPercent, m, useUiLocale } from '../../i18n'
import { useHydrated } from '../../lib/hydrated'
import { useActiveExamDefinition } from '../../settings/exam'
import { examQuestionLocale } from '../../settings/settings'
import { settingsStore, useSettings } from '../../settings/store'
import { domainName, langName } from '../../components/labels'

export const Route = createFileRoute('/exam/')({
  head: () => ({ meta: [{ title: m.meta_exam() }] }),
  component: ExamSetup,
})

function ExamSetup() {
  const exam = useActiveExamDefinition()
  const ui = useUiLocale()
  const hydrated = useHydrated()
  // Not before hydration: until then the chosen exam reads as the default, which may not be the
  // one to load (a bank is large).
  const bankState = useBank(hydrated ? exam.code : undefined)
  const [settings, update] = useSettings()
  const active = useActiveExam()
  const attempts = useAttempts().filter((a) => a.examCode === exam.code)
  const navigate = useNavigate()
  const [confirmAbandon, setConfirmAbandon] = useState(false)
  const starting = useRef(false)
  // Set while a start waits for the bank: the button reads as disabled and the wait is announced.
  const [pending, setPending] = useState(false)

  const bank = bankState.bank
  // Until the bank arrives, its precounted size stands in (bank/stats.test.ts keeps the two
  // equal), so the panel is final from the first paint and nothing shifts when the bank lands.
  const known = bank ? bank.eligible.length : bankState.status === 'loading' ? bankStats(exam.code)?.eligible : undefined
  const available = known ?? 0
  const questionLocale = examQuestionLocale(settings)
  const maxWeight = Math.max(...exam.domains.map((d) => d.weight))
  const perDomain = largestRemainder(
    exam.domains.map((d) => d.weight),
    exam.questionCount,
  )
  const scored = scoredCountOf(exam)

  const start = async () => {
    // One start at a time: a second click while the bank is still arriving does nothing
    // (startExam would refuse a second session anyway).
    if (starting.current) return
    starting.current = true
    setPending(!bank)
    try {
      // Clicked before the bank arrived: wait for the load already in flight. If it fails,
      // useBank shares the same load, so the page shows the error notice and disables the button.
      const ready = bank ?? (await loadBank(exam.code).catch(() => undefined))
      // The exam was switched while its bank was still arriving: start nothing.
      if (!ready || settingsStore.get().exam !== ready.exam.code) return
      const res = startExam({ bank: ready, questionLocale, shuffleOptions: settings.shuffleOptions })
      if (res.ok || res.reason === 'active-exists') void navigate({ to: '/exam/session' })
    } finally {
      starting.current = false
      setPending(false)
    }
  }

  return (
    <div className="page page-exam-setup" data-exam-view data-mode="exam">
      <header className="setup-head">
        <h1>
          {m.exam_title()} <span className="exam-code">{exam.code}</span>
        </h1>
        <p className="exam-name" lang="en">
          {exam.name}
        </p>
        <ExamSwitch voice="formal" />
      </header>
      {/* No loading notice here: the page does not need the bank to render (see `known`). */}
      {bankState.status !== 'loading' && <BankStatus state={bankState} />}

      <div className="setup-layout">
        <div className="setup-main">
          <section className="setup-section" aria-labelledby="exam-facts">
            <h2 id="exam-facts">{m.exam_facts_heading()}</h2>
            <dl className="facts exam-facts">
              <div>
                <dt>{m.exam_fact_questions()}</dt>
                <dd>{m.exam_fact_questions_value({ count: formatNumber(exam.questionCount) })}</dd>
              </div>
              <div>
                <dt>{m.exam_fact_duration()}</dt>
                <dd>{m.exam_fact_duration_value({ minutes: formatNumber(exam.durationMinutes) })}</dd>
              </div>
              <div>
                <dt>{m.exam_fact_passing()}</dt>
                <dd>{m.exam_fact_passing_value({ score: formatNumber(exam.passingScore) })}</dd>
              </div>
              <div>
                <dt>{m.exam_fact_scale()}</dt>
                <dd>{m.exam_fact_scale_value({ min: formatNumber(exam.scaleMin), max: formatNumber(exam.scaleMax) })}</dd>
              </div>
            </dl>

            <h3 className="setup-subheading">{m.exam_domains_heading()}</h3>
            <ul className="domain-weights">
              {exam.domains.map((d, i) => (
                <li key={d.id} data-domain={d.id}>
                  <span className="domain-id">{d.id}</span>
                  <span className="domain-name">{domainName(exam, d.id, ui)}</span>
                  <span className="domain-weight">{formatPercent(d.weight / 100)}</span>
                  <span className="domain-share">{m.exam_domain_share({ count: formatNumber(perDomain[i] ?? 0) })}</span>
                  <span className="domain-bar" aria-hidden="true">
                    <span style={{ width: `${(d.weight / maxWeight) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            <p className="setup-footnote">{m.exam_domain_share_note({ total: formatNumber(exam.questionCount) })}</p>
          </section>

          <section className="setup-section" aria-labelledby="exam-rules">
            <h2 id="exam-rules">{m.exam_rules_heading()}</h2>
            <ul className="exam-rules">
              <li>{m.exam_rule_timer({ minutes: exam.durationMinutes })}</li>
              {scored < exam.questionCount && (
                <li>{m.exam_rule_unscored({ total: exam.questionCount, scored, unscored: exam.questionCount - scored })}</li>
              )}
              {exam.scenarios.length > 0 && (
                <li>{m.exam_rule_scenarios({ count: scenariosPerExam(exam), total: exam.scenarios.length })}</li>
              )}
              <li>{m.exam_rule_navigation()}</li>
              <li>{m.exam_rule_multiple()}</li>
              <li>{m.exam_rule_tools()}</li>
              <li>{m.exam_rule_time_notices()}</li>
              <li>{m.exam_rule_feedback()}</li>
              <li>{m.exam_rule_autosubmit()}</li>
              <li>{m.exam_rule_estimate()}</li>
            </ul>
          </section>

          <section className="setup-section" aria-labelledby="exam-language">
            <h2 id="exam-language">{m.exam_language_heading()}</h2>
            <dl className="exam-language">
              <div>
                <dt>{m.exam_language_questions_label()}</dt>
                <dd lang={questionLocale}>{langName(questionLocale)}</dd>
              </div>
              <div>
                <dt>{m.exam_language_explanations_label()}</dt>
                <dd>{langName(settings.explanation)}</dd>
              </div>
            </dl>
            {settings.examQuestionsInEnglish && (
              <p className="notice exam-language-note">
                <Icon name="globe" />
                <span>{m.exam_language_locked_note()}</span>
              </p>
            )}
            <p>
              <Link to="/settings" hash="settings-content">
                {m.exam_language_change()}
              </Link>
            </p>
          </section>

          <section className="setup-section" aria-labelledby="exam-history">
            <h2 id="exam-history">{m.exam_history_heading()}</h2>
            {attempts.length === 0 ? (
              <p className="setup-empty">{m.exam_history_empty()}</p>
            ) : (
              <table className="exam-history" aria-labelledby="exam-history">
                <thead>
                  <tr>
                    <th scope="col">{m.exam_history_col_date()}</th>
                    <th scope="col" className="num">
                      {m.exam_history_col_score()}
                    </th>
                    <th scope="col">{m.exam_history_col_result()}</th>
                    <th scope="col">
                      <span className="visually-hidden">{m.exam_history_view()}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((a) => (
                    <tr key={a.id} data-passed={a.passed ? 'true' : 'false'}>
                      <td>{formatDateTime(a.submittedAt)}</td>
                      <td className="num">{formatNumber(a.scaledScore)}</td>
                      <td>
                        <span className="result-tag" data-passed={a.passed ? 'true' : 'false'}>
                          <Icon name={a.passed ? 'check' : 'minus'} size={16} />
                          {a.passed ? m.result_pass_short() : m.result_fail_short()}
                        </span>
                      </td>
                      <td className="exam-history-link">
                        <Link to="/exam/result/$attemptId" params={{ attemptId: a.id }}>
                          {m.exam_history_view()}
                          <span className="visually-hidden"> ({formatDate(a.submittedAt)})</span>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <aside className="setup-aside">
          {active ? (
            // The one exam session there can be, whichever exam it belongs to. When it is the
            // other exam's (the switch locks while one runs, but a backup or another tab can set
            // this up), say so and offer it; this exam cannot start until it ends.
            <section className="setup-panel exam-active" data-exam={active.examCode} aria-labelledby="exam-active">
              <h2 id="exam-active">
                {active.examCode === exam.code ? (
                  m.exam_active_heading()
                ) : (
                  <KeepTogether text={m.exam_active_other_heading({ code: active.examCode })} keep={active.examCode} />
                )}
              </h2>
              {active.examCode !== exam.code && (
                <p className="setup-panel-note">
                  <KeepTogether text={m.exam_active_other_desc({ exam: exam.code })} keep={exam.code} />
                </p>
              )}
              <ActiveSummary session={active} />
              <div className="setup-panel-actions">
                <Link to="/exam/session" className="cta" data-variant="primary">
                  {m.exam_resume()}
                  <Icon name="arrow-right" />
                </Link>
                <button type="button" data-variant="danger" onClick={() => setConfirmAbandon(true)}>
                  {m.exam_abandon()}
                </button>
              </div>
              {confirmAbandon && (
                <ConfirmPanel
                  tone="danger"
                  title={m.exam_abandon_title()}
                  description={m.exam_abandon_desc()}
                  confirmLabel={m.exam_abandon_confirm()}
                  onCancel={() => setConfirmAbandon(false)}
                  onConfirm={() => {
                    abandonActiveExam()
                    setConfirmAbandon(false)
                  }}
                />
              )}
            </section>
          ) : (
            <section className="setup-panel exam-start" aria-labelledby="exam-start">
              <h2 id="exam-start">{m.exam_start_heading()}</h2>
              {known !== undefined && <p className="bank-count">{m.exam_bank_count({ count: available })}</p>}
              {known !== undefined && available > 0 && available < exam.questionCount && (
                <p className="notice bank-short" data-tone="info" role="note">
                  <Icon name="info" />
                  <span>{m.exam_bank_short({ count: available, needed: exam.questionCount })}</span>
                </p>
              )}
              <label className="checkbox-field">
                <input type="checkbox" checked={settings.shuffleOptions} onChange={(e) => update({ shuffleOptions: e.target.checked })} />
                <span>{m.exam_shuffle_label()}</span>
              </label>
              <button
                type="button"
                className="cta"
                data-variant="primary"
                disabled={known === undefined || available === 0}
                aria-disabled={pending || undefined}
                onClick={() => void start()}
              >
                {m.exam_start()}
                <Icon name="arrow-right" />
              </button>
              {/* Announces the wait when the start was clicked before the bank arrived. */}
              <span className="visually-hidden" role="status">
                {pending ? m.common_loading() : ''}
              </span>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}

function ActiveSummary({ session }: { session: ExamSession }) {
  const now = useNow(1000)
  const answered = Object.values(session.answers).filter((a) => a.length > 0).length
  return (
    <dl className="active-summary">
      <div>
        <dt>{m.session_time_remaining()}</dt>
        <dd className="active-clock">{now === null ? '--:--' : formatClock(remainingMs(session, now))}</dd>
      </div>
      <div>
        <dt>{m.exam_active_answered()}</dt>
        <dd>{m.exam_active_answered_value({ answered, total: session.questionIds.length })}</dd>
      </div>
      <div>
        <dt>{m.exam_active_started()}</dt>
        <dd>{formatDateTime(session.startedAt)}</dd>
      </div>
    </dl>
  )
}
