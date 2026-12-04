import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createFileRoute, Link, useRouterState } from '@tanstack/react-router'
import { getExam, getScenario } from '../../bank/exams'
import { useBank, type Bank } from '../../bank/load'
import { BankStatus } from '../../components/BankStatus'
import { ExplanationView } from '../../components/ExplanationView'
import { Icon } from '../../components/Icon'
import { domainName, langName, positionLetter } from '../../components/labels'
import { Localized } from '../../components/Localized'
import { MascotSlot } from '../../components/MascotSlot'
import { QuestionView } from '../../components/QuestionView'
import { SourceAttribution } from '../../components/SourceAttribution'
import { orderedOptions } from '../../exam/assemble'
import { useAttempt } from '../../exam/store'
import type { Attempt, AttemptItem } from '../../exam/types'
import { formatDateTime, formatDuration, formatNumber, formatPercent, m, useUiLocale } from '../../i18n'
import { focusNonControl } from '../../lib/focus'
import { useHydrated } from '../../lib/hydrated'
import { useSettings } from '../../settings/store'
import { useTaskBackfill } from '../../study/hooks'

export const Route = createFileRoute('/exam/result/$attemptId')({
  head: () => ({ meta: [{ title: m.meta_result() }] }),
  component: ResultPage,
})

function ResultPage() {
  const { attemptId } = Route.useParams()
  const hydrated = useHydrated()
  const attempt = useAttempt(attemptId)
  if (!hydrated)
    return (
      <div className="page page-exam-result" data-mode="exam">
        <p role="status">{m.common_loading()}</p>
      </div>
    )
  if (!attempt)
    return (
      <div className="page page-exam-result" data-mode="exam">
        <h1>{m.result_not_found()}</h1>
        <p>
          <Link to="/exam" className="cta" data-variant="secondary">
            {m.result_back_exam()}
          </Link>
        </p>
      </div>
    )
  return <Result attempt={attempt} />
}

/** Accuracy that maps to the passing score on the linear estimate (720 → about 69%). */
const passRatio = (a: Attempt) => (a.passingScore - a.scaleMin) / (a.scaleMax - a.scaleMin)

function Result({ attempt: a }: { attempt: Attempt }) {
  const exam = getExam(a.examCode)
  const ui = useUiLocale()
  const bankState = useBank(a.examCode)
  const bank = bankState.bank
  useTaskBackfill(bank)
  const [wrongOnly, setWrongOnly] = useState(false)
  // Arriving at one question (`#result-q-12`, the way back from its concept note): the
  // questions render only once the bank has loaded, so bring that one into view then.
  const hash = useRouterState({ select: (s) => s.location.hash.replace(/^#/, '') })
  const arrived = useRef(false)
  useEffect(() => {
    if (!bank || arrived.current || !/^result-q-\d+$/.test(hash)) return
    arrived.current = true
    const target = document.getElementById(hash)
    if (!target) return
    target.scrollIntoView({ block: 'start' })
    focusNonControl(target)
  }, [bank, hash])
  const wrongCount = a.items.filter((i) => !i.correct).length
  // Items served but not scored (exams with unscored items, e.g. CCAO-F 10 of 70): revealed
  // here, never during the exam. Old attempts have none.
  const unscored = useMemo(() => new Set(a.unscoredIds), [a.unscoredIds])
  const unscoredItems = a.items.filter((i) => unscored.has(i.questionId))
  const gap = a.scaledScore - a.passingScore
  const target = passRatio(a)
  const belowIds = a.byDomain.filter((d) => d.total > 0 && d.correct / d.total < target).map((d) => d.domainId)

  const scenarioStats = useMemo(() => {
    const stats = new Map<string, { total: number; correct: number }>()
    if (!bank) return stats
    for (const item of a.items) {
      const sid = bank.byId.get(item.questionId)?.scenarioId
      if (!sid) continue
      const s = stats.get(sid) ?? { total: 0, correct: 0 }
      s.total += 1
      if (item.correct) s.correct += 1
      stats.set(sid, s)
    }
    return stats
  }, [a.items, bank])

  return (
    <div className="page page-exam-result" data-mode="exam" data-passed={a.passed ? 'true' : 'false'}>
      <header className="result-head">
        <h1>
          {m.result_title()} <span className="exam-code">{a.examCode}</span>
        </h1>
        <p className="result-date">{formatDateTime(a.submittedAt)}</p>
      </header>

      {a.autoSubmitted && (
        <p className="notice result-auto" data-tone="info">
          <Icon name="clock" />
          <span>{m.result_auto_submitted()}</span>
        </p>
      )}

      <section className="result-report" aria-labelledby="result-score">
        <div className="result-score-block">
          <h2 id="result-score" className="result-score-label">
            {m.result_score_label()}
          </h2>
          <p className="result-score">
            <span className="result-score-value">{formatNumber(a.scaledScore)}</span>
            <span className="result-score-max">{m.result_score_max({ max: formatNumber(a.scaleMax) })}</span>
          </p>
          <p className="result-verdict" data-passed={a.passed ? 'true' : 'false'}>
            <Icon name={a.passed ? 'check-circle' : 'info'} />
            <span>
              {a.passed ? m.result_passed({ passing: formatNumber(a.passingScore) }) : m.result_failed({ passing: formatNumber(a.passingScore) })}
              <span className="result-gap">
                {' · '}
                {gap >= 0 ? m.result_gap_above({ points: formatNumber(gap) }) : m.result_gap_below({ points: formatNumber(-gap) })}
              </span>
            </span>
          </p>
        </div>

        <ScoreScale score={a.scaledScore} min={a.scaleMin} max={a.scaleMax} passing={a.passingScore} />

        <p className="result-estimate-note">
          <Icon name="info" size={16} />
          <span>
            {m.result_estimate_note({ min: formatNumber(a.scaleMin), max: formatNumber(a.scaleMax) })}
            {unscoredItems.length > 0 && <> {m.result_unscored_note({ total: a.items.length, scored: a.total, unscored: unscoredItems.length })}</>}
          </span>
        </p>

        <dl className="facts result-facts">
          <div>
            <dt>{m.result_fact_correct()}</dt>
            <dd>{m.result_fact_correct_value({ correct: a.correct, total: a.total })}</dd>
          </div>
          <div>
            <dt>{m.result_fact_time()}</dt>
            <dd>{formatDuration(a.elapsedMs)}</dd>
          </div>
          <div>
            <dt>{m.result_fact_language()}</dt>
            <dd>{langName(a.questionLocale)}</dd>
          </div>
          {unscoredItems.length > 0 && (
            <div>
              <dt>{m.result_fact_unscored()}</dt>
              <dd>{m.result_fact_correct_value({ correct: unscoredItems.filter((i) => i.correct).length, total: unscoredItems.length })}</dd>
            </div>
          )}
        </dl>
        {a.missingQuestionIds.length > 0 && (
          <p className="notice" data-tone="info">
            <Icon name="info" />
            <span>{m.result_missing({ count: a.missingQuestionIds.length })}</span>
          </p>
        )}

        <MascotSlot moment="result" passed={a.passed} />
      </section>

      {/* Said once: the study handoff (queue line + "practise the missed questions") lives in
          the mascot slot above, owned by the study designer. This section keeps the way back. */}
      <section className="result-next" aria-label={m.result_next_label()}>
        <div className="actions">
          <Link to="/exam" className="cta" data-variant="secondary">
            {m.result_back_exam()}
          </Link>
        </div>
      </section>

      <section className="page-section" aria-labelledby="result-domains">
        <h2 id="result-domains" className="section-heading">
          {m.result_domains_heading()}
        </h2>
        <p className="result-domains-key">
          <span className="result-domains-key-line" aria-hidden="true" />
          {m.result_domains_target({ percent: formatPercent(target), passing: formatNumber(a.passingScore) })}
        </p>
        <table className="result-domains" aria-labelledby="result-domains" style={{ '--target': `${target * 100}%` } as CSSProperties}>
          <thead>
            <tr>
              <th scope="col">{m.result_col_domain()}</th>
              <th scope="col" className="num">
                {m.result_col_correct()}
              </th>
              <th scope="col" className="num">
                {m.result_col_accuracy()}
              </th>
            </tr>
          </thead>
          <tbody>
            {a.byDomain.flatMap((d) => {
              const ratio = d.total ? d.correct / d.total : 0
              const below = d.total > 0 && ratio < target ? 'true' : 'false'
              return [
                <tr key={d.domainId} data-row="figures" data-domain={d.domainId} data-below={below}>
                  <th scope="row">
                    <span className="domain-label">
                      <span className="domain-id">{d.domainId}</span> {exam ? domainName(exam, d.domainId, ui) : ''}
                    </span>
                  </th>
                  <td className="num">{m.study_domain_count({ correct: d.correct, answered: d.total })}</td>
                  <td className="num result-domain-pct">{formatPercent(ratio)}</td>
                </tr>,
                // The bar repeats the figures above for sighted readers, so it is hidden from
                // assistive tech; a full-width row keeps every track aligned at every width.
                <tr key={`${d.domainId}-meter`} data-row="meter" data-below={below} aria-hidden="true">
                  <td colSpan={3}>
                    <span className="meter">
                      <span className="meter-fill" style={{ width: `${ratio * 100}%` }} />
                    </span>
                  </td>
                </tr>,
              ]
            })}
          </tbody>
        </table>
        {/* Said once: which domains sit below the line (the bars and figures show by how much). */}
        <p className="result-domains-summary">
          {belowIds.length > 0 ? m.result_domains_below_list({ list: belowIds.join(' · ') }) : m.result_domains_none_below()}
        </p>
      </section>

      {exam && a.scenarioIds.length > 0 && (
        <section className="page-section" aria-labelledby="result-scenarios">
          <h2 id="result-scenarios" className="section-heading">
            {m.result_scenarios_heading()}
          </h2>
          <ul className="result-scenarios">
            {a.scenarioIds.map((id) => {
              const sc = getScenario(exam, id)
              const s = scenarioStats.get(id)
              return (
                <li key={id} data-scenario-id={id}>
                  <span className="result-scenario-name">{sc ? <Localized text={sc.name} locale={a.questionLocale} /> : id}</span>
                  {s && <span className="result-scenario-stat">{m.result_scenario_stat({ correct: s.correct, total: s.total })}</span>}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="page-section" aria-labelledby="result-questions">
        <div className="result-questions-head">
          <h2 id="result-questions">{m.result_questions_heading()}</h2>
          {wrongCount > 0 && (
            <label className="checkbox-field">
              <input type="checkbox" checked={wrongOnly} onChange={(e) => setWrongOnly(e.target.checked)} />
              <span>{m.result_show_wrong_only_count({ count: wrongCount })}</span>
            </label>
          )}
        </div>

        <ResultSheet items={a.items} wrongOnly={wrongOnly} unscored={unscored} />

        <BankStatus state={bankState} />
        {bank && (
          <ol className="result-questions">
            {a.items.map((item, i) =>
              wrongOnly && item.correct ? null : (
                <ResultQuestion key={item.questionId} item={item} number={i + 1} bank={bank} attempt={a} scored={!unscored.has(item.questionId)} />
              ),
            )}
          </ol>
        )}
      </section>
    </div>
  )
}

/** The 100–1000 scale with the pass mark. The score and verdict are already text above. */
function ScoreScale({ score, min, max, passing }: { score: number; min: number; max: number; passing: number }) {
  const at = (v: number) => `${Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100))}%`
  return (
    <div className="score-scale" aria-hidden="true">
      <div className="score-scale-track">
        <span className="score-scale-fill" style={{ width: at(score) }} />
        <span className="score-scale-pass" style={{ left: at(passing) }} />
      </div>
      <div className="score-scale-axis">
        <span>{formatNumber(min)}</span>
        <span className="score-scale-pass-label" style={{ left: at(passing) }}>
          {m.result_pass_line({ score: formatNumber(passing) })}
        </span>
        <span>{formatNumber(max)}</span>
      </div>
    </div>
  )
}

/**
 * The answer sheet, graded: every question in place, linking to its explanation below. An
 * unscored item keeps its grade and adds a dotted inner frame (with words for screen readers
 * and a legend line under the sheet).
 */
function ResultSheet({ items, wrongOnly, unscored }: { items: AttemptItem[]; wrongOnly: boolean; unscored: ReadonlySet<string> }) {
  return (
    <nav className="result-sheet" aria-label={m.result_jump_label()}>
      <ol className="review-list" data-graded="true">
        {items.map((item, i) => {
          const blank = item.selected.length === 0
          const status = item.correct ? 'correct' : blank ? 'blank' : 'wrong'
          const dim = wrongOnly && item.correct
          const isUnscored = unscored.has(item.questionId)
          return (
            <li
              key={item.questionId}
              data-result={status}
              data-flagged={item.flagged ? 'true' : 'false'}
              data-scored={isUnscored ? 'false' : undefined}
              data-match={dim ? 'false' : 'true'}
              inert={dim}
            >
              <a href={`#result-q-${i + 1}`}>
                <span className="visually-hidden">
                  {m.review_item({ number: i + 1 })}:{' '}
                  {item.correct ? m.result_question_correct() : blank ? m.result_no_answer() : m.result_question_wrong()}
                  {item.flagged ? `, ${m.result_flagged()}` : ''}
                  {isUnscored ? `, ${m.result_unscored_tag()}` : ''}
                </span>
                <span className="review-cell-number" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="review-cell-answer" aria-hidden="true">
                  <Icon name={item.correct ? 'check' : blank ? 'minus' : 'x'} size={16} />
                </span>
                {item.flagged && (
                  <span className="review-cell-flag" aria-hidden="true">
                    <Icon name="flag-filled" size={14} />
                  </span>
                )}
              </a>
            </li>
          )
        })}
      </ol>
      {unscored.size > 0 && (
        <p className="result-sheet-legend" aria-hidden="true">
          <span className="result-sheet-legend-sample" />
          {m.result_unscored_legend()}
        </p>
      )}
    </nav>
  )
}

function ResultQuestion({ item, number, bank, attempt, scored }: { item: AttemptItem; number: number; bank: Bank; attempt: Attempt; scored: boolean }) {
  const [settings] = useSettings()
  const ui = useUiLocale()
  const q = bank.byId.get(item.questionId)
  if (!q)
    return (
      <li className="result-question" id={`result-q-${number}`} data-unavailable="true">
        <p className="notice">
          <Icon name="info" />
          <span>
            {m.review_item({ number })} — {m.result_question_unavailable()}
          </span>
        </p>
      </li>
    )
  // Same option order (and letters) as during the exam.
  const options = orderedOptions(q, attempt.optionOrder)
  const letters = (ids: readonly string[]) =>
    ids.length
      ? ids
          .map((id) => options.findIndex((o) => o.id === id))
          .sort((x, y) => x - y)
          .map(positionLetter)
          .join(', ')
      : m.result_no_answer()
  const blank = item.selected.length === 0
  const status = item.correct ? 'correct' : blank ? 'blank' : 'wrong'

  return (
    <li
      className="result-question"
      id={`result-q-${number}`}
      data-correct={item.correct ? 'true' : 'false'}
      data-result={status}
      data-flagged={item.flagged ? 'true' : 'false'}
      data-scored={scored ? undefined : 'false'}
    >
      <QuestionView
        question={q}
        options={options}
        locale={attempt.questionLocale}
        selected={item.selected}
        reveal
        rationaleLocale={settings.explanation}
        scenarioName={getScenario(bank.exam, q.scenarioId)?.name}
        header={
          <div className="result-question-head">
            <h3 className="question-number">{m.review_item({ number })}</h3>
            <span className="result-mark" data-result={status}>
              <Icon name={item.correct ? 'check-circle' : 'x-circle'} size={18} />
              {item.correct ? m.result_question_correct() : blank ? m.result_question_blank() : m.result_question_wrong()}
            </span>
            {item.flagged && (
              <span className="tag">
                <Icon name="flag-filled" size={14} />
                {m.result_flagged()}
              </span>
            )}
            {!scored && <span className="tag result-unscored-tag">{m.result_unscored_tag()}</span>}
            <span className="tag result-question-domain" title={domainName(bank.exam, q.domainId, ui)}>
              {q.domainId}
              <span className="result-question-domain-name">{domainName(bank.exam, q.domainId, ui)}</span>
            </span>
          </div>
        }
      />
      <p className="result-answers">
        <span>{m.result_your_answer({ answer: letters(item.selected) })}</span>
        <span>{m.result_correct_answer({ answer: letters(q.correctOptionIds) })}</span>
      </p>
      <ExplanationView question={q} options={options} locale={settings.explanation} noteFrom={{ kind: 'result', attemptId: attempt.id, number }} />
      <SourceAttribution source={q.source} />
    </li>
  )
}
