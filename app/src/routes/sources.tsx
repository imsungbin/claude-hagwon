import { useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useBank } from '../bank/load'
import { BankStatus } from '../components/BankStatus'
import { ExamSwitch } from '../components/ExamSwitch'
import { Icon } from '../components/Icon'
import type { QuestionSource } from '../data/types'
import { formatNumber, m } from '../i18n'
import { useHydrated } from '../lib/hydrated'
import { useActiveExamCode } from '../settings/exam'

export const Route = createFileRoute('/sources')({
  head: () => ({ meta: [{ title: m.meta_sources() }] }),
  component: SourcesPage,
})

const licenseLabel = (l: QuestionSource['license']) =>
  l === 'MIT' ? m.license_mit() : l === 'CC-BY-4.0' ? m.license_cc_by() : m.license_original()

/** Repository root of a GitHub permalink ("…/owner/repo/blob/sha/file" → "…/owner/repo"). */
const repoUrl = (url: string) => /^https:\/\/github\.com\/[^/]+\/[^/]+/.exec(url)?.[0] ?? url

interface SourceGroup {
  name: string
  url: string
  author: string
  license: QuestionSource['license']
  count: number
}

/** Attribution for every question source in the chosen exam's bank (MIT and CC BY ask for it). */
function SourcesPage() {
  const examCode = useActiveExamCode()
  const hydrated = useHydrated()
  // Not before hydration: until then the chosen exam reads as the default.
  const bankState = useBank(hydrated ? examCode : undefined)
  const groups = useMemo(() => {
    const byName = new Map<string, SourceGroup>()
    for (const q of bankState.bank?.questions ?? []) {
      const g = byName.get(q.source.name)
      if (g) g.count += 1
      else byName.set(q.source.name, { name: q.source.name, url: repoUrl(q.source.url), author: q.source.author, license: q.source.license, count: 1 })
    }
    return [...byName.values()].sort((a, b) => b.count - a.count)
  }, [bankState.bank])

  return (
    <div className="page page-sources" data-exam-view>
      <h1>{m.sources_title()}</h1>
      <p className="lead">{m.sources_intro()}</p>

      <p className="notice sources-unofficial">
        <Icon name="info" />
        <span>{m.sources_unofficial()}</span>
      </p>

      <ExamSwitch voice="formal" />

      <BankStatus state={bankState} />
      {groups.length > 0 && (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable region must take focus so keyboard users can scroll the wide table
        <div className="sources-table-wrap" role="region" aria-label={m.sources_title()} tabIndex={0}>
          <table className="sources-table">
            <thead>
              <tr>
                <th scope="col">{m.sources_col_source()}</th>
                <th scope="col">{m.source_author()}</th>
                <th scope="col">{m.source_license()}</th>
                <th scope="col" className="num">
                  {m.sources_col_count()}
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.name} data-license={g.license}>
                  <th scope="row">
                    {g.license === 'original' ? (
                      g.name
                    ) : (
                      <a href={g.url} target="_blank" rel="noopener noreferrer">
                        {g.name}
                        <Icon name="external" size={14} />
                        <span className="visually-hidden"> ({m.common_opens_new_tab()})</span>
                      </a>
                    )}
                  </th>
                  <td>{g.author}</td>
                  <td>
                    <span className="tag">{licenseLabel(g.license)}</span>
                  </td>
                  <td className="num">{formatNumber(g.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="sources-changes">{m.sources_changes()}</p>
    </div>
  )
}
