import type { CSSProperties } from 'react'
import { Link } from '@tanstack/react-router'
import type { ExamDefinition } from '../../data/types'
import { formatNumber, formatPercent, m } from '../../i18n'
import type { UiLocale } from '../../settings/settings'
import { WEAK_DOMAIN_MIN_ANSWERS } from '../../study/next'
import type { DomainAccuracy } from '../../study/progress'
import { domainName } from '../labels'
import { Icon } from '../Icon'

/**
 * Accuracy per domain as a meter list whose rows start practice in that domain. Every track
 * shares one scale (0–100%) and one solid target line at the pass-mark accuracy; the figures
 * beside each track carry the values, so the tracks are hidden from assistive tech.
 */
export function DomainMeters({
  exam,
  domains,
  target,
  ui,
}: {
  exam: ExamDefinition
  domains: readonly DomainAccuracy[]
  target: number
  ui: UiLocale
}) {
  return (
    <div className="domain-meters" style={{ '--target': `${target * 100}%` } as CSSProperties}>
      <p className="domain-meters-key">
        <span className="domain-meters-key-line" aria-hidden="true" />
        {m.study_domains_key({ percent: formatPercent(target) })}
      </p>
      <ul className="domain-meter-list">
        {domains.map((d) => {
          const name = domainName(exam, d.domainId, ui)
          const has = d.accuracy !== null
          const below = has && d.answered >= WEAK_DOMAIN_MIN_ANSWERS && (d.accuracy ?? 0) < target
          const figure = has ? formatPercent(d.accuracy ?? 0) : m.study_domain_no_data()
          return (
            <li key={d.domainId} data-domain={d.domainId} data-has-data={has ? 'true' : 'false'} data-below={below ? 'true' : 'false'}>
              <Link
                to="/study/session"
                search={{ start: 'domain', domain: d.domainId, exam: exam.code }}
                className="domain-meter"
                aria-label={
                  has
                    ? m.study_domain_row_label({ id: d.domainId, name, percent: figure, correct: formatNumber(d.correct), answered: formatNumber(d.answered) })
                    : m.study_domain_row_label_empty({ id: d.domainId, name })
                }
              >
                <span className="domain-meter-name">
                  <span className="domain-meter-label">
                    <span className="domain-id">{d.domainId}</span> {name}
                  </span>
                  {below && (
                    <span className="tag domain-meter-below">
                      <Icon name="alert" size={14} />
                      {m.study_domain_below()}
                    </span>
                  )}
                </span>
                <span className="domain-meter-figure">
                  <span className="domain-meter-pct">{figure}</span>
                  {has && <span className="domain-meter-count">{m.study_domain_count({ correct: d.correct, answered: d.answered })}</span>}
                </span>
                <span className="domain-meter-go" aria-hidden="true">
                  {m.study_domain_go()}
                  <Icon name="arrow-right" size={16} />
                </span>
                <span className="domain-meter-track" aria-hidden="true">
                  {has && <span className="domain-meter-fill" style={{ width: `${(d.accuracy ?? 0) * 100}%` }} />}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
