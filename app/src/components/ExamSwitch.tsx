import { useId } from 'react'
import { EXAMS, examShortName } from '../bank/exams'
import { m } from '../i18n'
import { chooseExam, useExamSwitch } from '../settings/exam'
import { Icon } from './Icon'
import { KeepTogether } from './KeepTogether'

/**
 * Which exam the app is about: a radio group drawn as the segmented tray (the same control as
 * the header's language switch), one segment per exam with its short name and code. Choosing
 * one switches home, the hubs and sources at once, and the choice persists (Settings → exam).
 *
 * While a mock exam is running the radios are disabled and a note says why: the running exam's
 * clock does not stop and it is the only exam session there can be. `voice` matches the page's
 * register: the book speaks 해요체 (`friendly`), the exam hall and settings 합니다체 (`formal`).
 * Nothing is rendered while only one exam exists.
 */
export function ExamSwitch({ voice = 'friendly', className }: { voice?: 'friendly' | 'formal'; className?: string }) {
  const id = useId()
  const { code, lockedBy } = useExamSwitch()
  if (EXAMS.length < 2) return null
  const labelId = `${id}-label`
  const noteId = `${id}-note`
  return (
    <div className={className ? `exam-switch ${className}` : 'exam-switch'} data-exam-switch="" data-locked={lockedBy ? 'true' : undefined}>
      <span className="exam-switch-label" id={labelId}>
        {m.exam_switch_label()}
      </span>
      <div className="segmented exam-switch-options" role="radiogroup" aria-labelledby={labelId} aria-describedby={lockedBy ? noteId : undefined}>
        {EXAMS.map((e) => (
          <label key={e.code} data-exam={e.code}>
            <input type="radio" name={`${id}-exam`} value={e.code} checked={code === e.code} disabled={!!lockedBy} onChange={() => chooseExam(e.code)} />
            <span className="exam-switch-name" lang="en">
              {examShortName(e)}
            </span>
            <span className="exam-switch-code" lang="en">
              {e.code}
            </span>
          </label>
        ))}
      </div>
      {lockedBy && (
        <p className="exam-switch-note" id={noteId}>
          <Icon name="clock" size={16} />
          <span>
            <KeepTogether
              text={voice === 'formal' ? m.exam_switch_locked_formal({ code: lockedBy.examCode }) : m.exam_switch_locked({ code: lockedBy.examCode })}
              keep={lockedBy.examCode}
            />
          </span>
        </p>
      )}
    </div>
  )
}
