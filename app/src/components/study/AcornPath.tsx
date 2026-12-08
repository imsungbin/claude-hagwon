import type { CSSProperties } from 'react'
import { formatNumber, m } from '../../i18n'
import { INTERVAL_DAYS } from '../../study/leitner'
import { Icon } from '../Icon'

/**
 * The review schedule drawn as the picture book's stack of hardcovers, from the engine's own
 * intervals: a miss lands on the top book (back in 1 day); each right answer on its day
 * slips it one book deeper (2, 4, 8, 16 days); five in a row and it leaves the stack. With
 * `counts` (acorns per box) and `mastered`, it is the learner's own stack: each book's page
 * block thickens with the acorns tucked in it, and the figures say how many. The figures and
 * labels carry the meaning; the book shapes are decoration.
 */
export function AcornPath({ counts, mastered, label }: { counts?: readonly number[]; mastered?: number; label: string }) {
  const withCounts = counts !== undefined
  return (
    <div className="acorn-stack" data-counts={withCounts ? 'true' : 'false'}>
      <ol className="acorn-stack-list" aria-label={label}>
        {!withCounts && (
          <li className="acorn-stack-end" data-step="missed">
            <Icon name="x-circle" size={18} className="acorn-stack-icon" />
            <span>{m.acorn_path_missed()}</span>
          </li>
        )}
        {INTERVAL_DAYS.map((days, i) => {
          const n = counts?.[i] ?? 0
          return (
            <li
              key={days}
              className="acorn-book"
              data-step="box"
              data-box={i + 1}
              data-empty={withCounts && n === 0 ? 'true' : undefined}
              style={{ '--acorns': withCounts ? Math.min(n, 12) : 0 } as CSSProperties}
            >
              <span className="acorn-book-spine">{withCounts ? m.acorn_path_interval({ days }) : m.acorn_path_after_days({ days })}</span>
              <span className="acorn-book-pages">
                {withCounts && (
                  <span className="acorn-book-count">
                    <Icon name="acorn" size={16} />
                    {m.acorn_path_count({ count: formatNumber(n) })}
                  </span>
                )}
              </span>
            </li>
          )
        })}
        <li className="acorn-stack-end" data-step="mastered">
          <Icon name="sprout" size={18} className="acorn-stack-icon" />
          <span>{m.acorn_path_mastered()}</span>
          {withCounts && <span className="acorn-stack-count">{m.acorn_path_count({ count: formatNumber(mastered ?? 0) })}</span>}
        </li>
      </ol>
    </div>
  )
}
