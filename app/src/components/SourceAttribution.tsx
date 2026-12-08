import type { QuestionSource } from '../data/types'
import { m } from '../i18n'

const licenseLabel = (l: QuestionSource['license']) =>
  l === 'MIT' ? m.license_mit() : l === 'CC-BY-4.0' ? m.license_cc_by() : m.license_original()

/**
 * Attribution required by MIT / CC BY: source name (linked), author, license.
 * Show it with every question whose content is visible.
 */
export function SourceAttribution({ source }: { source: QuestionSource }) {
  return (
    <footer className="source-attribution" data-license={source.license}>
      <dl>
        <dt>{m.source_label()}</dt>
        <dd>
          {source.url ? (
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.name}
              <span className="visually-hidden"> ({m.common_opens_new_tab()})</span>
            </a>
          ) : (
            source.name
          )}
        </dd>
        <dt>{m.source_author()}</dt>
        <dd>{source.author}</dd>
        <dt>{m.source_license()}</dt>
        <dd>{licenseLabel(source.license)}</dd>
        {source.originalId && (
          <>
            <dt>{m.source_original_id()}</dt>
            <dd>{source.originalId}</dd>
          </>
        )}
      </dl>
    </footer>
  )
}
