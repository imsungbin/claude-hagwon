import { useId, type ReactNode } from 'react'
import type { ContentLocale, LocalizedText, Question, QuestionOption } from '../data/types'
import { m } from '../i18n'
import { HapticHit } from './Haptic'
import { Icon } from './Icon'
import { positionLetter } from './labels'
import { Localized } from './Localized'

export interface QuestionViewProps {
  question: Question
  /** Options in display order (see `orderedOptions` for shuffled exams). */
  options?: readonly QuestionOption[]
  /** Content language for the stem and options. */
  locale: ContentLocale
  selected: readonly string[]
  /** Omit for a read-only view. */
  onSelect?: (optionId: string) => void
  struck?: readonly string[]
  /** Omit to hide the eliminate buttons (e.g. in study mode). */
  onToggleStrike?: (optionId: string) => void
  /** Mark correct options and the user's choices (study feedback, exam results). */
  reveal?: boolean
  /** Rendered above the stem, e.g. "Question 3 of 60". */
  header?: ReactNode
  /** Scenario name shown as a section label above the stem (in the question language). */
  scenarioName?: LocalizedText
  /** Show each option's rationale under the option itself (with `reveal`). */
  rationaleLocale?: ContentLocale
  /** Lay iOS's tap tick over each choosable tile (components/Haptic.tsx). Book only: the exam is silent. */
  tapTick?: boolean
}

/**
 * One question: stem, instruction ("Choose one" / "Select 2"), and options as real radio
 * buttons or checkboxes. Styling hooks:
 * - `.question[data-type]`, `.option[data-selected|data-struck|data-correct]`
 * - `.option-letter`, `.option-text`, `.option-strike[data-struck]`, `.option-badge[data-badge]`
 * - `.question-scenario[data-scenario-id]`, `.option-rationale` (rationale attached to its option,
 *   so it stays correct when options are shuffled)
 */
export function QuestionView({
  question: q,
  options = q.options,
  locale,
  selected,
  onSelect,
  struck = [],
  onToggleStrike,
  reveal = false,
  header,
  scenarioName,
  rationaleLocale,
  tapTick = false,
}: QuestionViewProps) {
  const uid = useId()
  const stemId = `${uid}-stem`
  const countId = `${uid}-count`
  const multiple = q.selectCount > 1
  const atLimit = multiple && selected.length >= q.selectCount
  const readOnly = !onSelect || reveal

  return (
    <article className="question" data-type={q.type} data-question-id={q.id} data-reveal={reveal ? 'true' : undefined}>
      {header}
      {scenarioName && (
        <p className="question-scenario" data-scenario-id={q.scenarioId}>
          <span className="question-scenario-label">{m.question_scenario_label()}</span>
          <span className="visually-hidden">: </span>
          <Localized text={scenarioName} locale={locale} />
        </p>
      )}
      <Localized block className="question-stem" id={stemId} text={q.stem} locale={locale} />
      <fieldset className="question-options" aria-describedby={multiple && !reveal ? `${stemId} ${countId}` : stemId}>
        <legend className="question-instruction" lang={locale}>
          {multiple ? m.question_select_n({ count: q.selectCount }, { locale }) : m.question_choose_one({}, { locale })}
        </legend>
        <ol className="option-list">
          {options.map((o, i) => {
            const letter = positionLetter(i)
            const isSelected = selected.includes(o.id)
            const isStruck = struck.includes(o.id)
            const isCorrect = q.correctOptionIds.includes(o.id)
            const disabled = readOnly || (atLimit && !isSelected)
            return (
              <li
                key={o.id}
                className="option"
                data-option-id={o.id}
                data-selected={isSelected ? 'true' : 'false'}
                data-struck={isStruck ? 'true' : 'false'}
                data-correct={reveal ? (isCorrect ? 'true' : 'false') : undefined}
              >
                <label className="option-label">
                  <input
                    type={multiple ? 'checkbox' : 'radio'}
                    name={`${uid}-option`}
                    value={o.id}
                    checked={isSelected}
                    disabled={disabled}
                    onChange={() => onSelect?.(o.id)}
                  />
                  <span className="option-letter">{letter}</span>{' '}
                  <Localized className="option-text" text={o.text} locale={locale} />
                  {isStruck && <span className="visually-hidden"> ({m.option_struck()})</span>}
                </label>
                {/* Over the tile's own label, so it picks the option itself: a radio stays picked, a checkbox flips. */}
                {tapTick && !disabled && !(isSelected && !multiple) && <HapticHit onClick={() => onSelect?.(o.id)} />}
                {onToggleStrike && !reveal && (
                  <button
                    type="button"
                    className="option-strike"
                    // The label itself flips (지우기 ↔ 되살리기), so the state is in the name;
                    // aria-pressed on top would read "Restore A, pressed". Style keys off data-struck.
                    data-struck={isStruck ? 'true' : undefined}
                    aria-label={isStruck ? m.option_unstrike({ option: letter }) : m.option_strike({ option: letter })}
                    onClick={() => onToggleStrike(o.id)}
                  >
                    <Icon name={isStruck ? 'restore' : 'strike'} size={16} />
                    <span className="option-strike-text">{isStruck ? m.option_unstrike_short() : m.option_strike_short()}</span>
                  </button>
                )}
                {reveal && (isCorrect || isSelected) && (
                  <span className="option-badges">
                    {isCorrect && (
                      <span className="option-badge" data-badge="correct">
                        <Icon name="check" size={14} />
                        {m.option_correct()}
                      </span>
                    )}
                    {isSelected && (
                      <span className="option-badge" data-badge="chosen">
                        {m.option_your_choice()}
                      </span>
                    )}
                  </span>
                )}
                {reveal && rationaleLocale && q.optionRationales?.[o.id] && (
                  <div className="option-rationale">
                    <span className="visually-hidden">{m.option_rationale_label()}: </span>
                    <Localized block text={q.optionRationales[o.id]!} locale={rationaleLocale} glossaryExam={q.examCode} />
                  </div>
                )}
              </li>
            )
          })}
        </ol>
        {/* In-session chrome: after reveal, the badges say what was chosen. */}
        {multiple && !reveal && (
          <p className="selection-count" id={countId} aria-live="polite">
            {m.question_selected_of({ selected: selected.length, count: q.selectCount })}
            {atLimit && !readOnly && <> {m.question_limit_reached()}</>}
          </p>
        )}
      </fieldset>
    </article>
  )
}
