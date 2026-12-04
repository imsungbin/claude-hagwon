import { Link, useParams } from '@tanstack/react-router'
import { useAttempt } from '../exam/store'
import type { Attempt } from '../exam/types'
import { m } from '../i18n'
import { examMissSplit } from '../study/progress'
import { ToriSays, toriLine } from '../mascot'
import { Icon } from './Icon'
import { PAGE_BUBBLE } from './study/bubble'

/**
 * Where Tori comes back after a mock exam (PRODUCT.md: the character disappears during the
 * exam and returns on submit). A named area in the result report's grid (styles/exam.css):
 * beside the score on wide screens, under it on phones. It carries data-mode="study", so
 * study tokens apply inside; the report around it stays monochrome.
 *
 * Tori celebrates at or above the pass mark and cheers otherwise, with one line, and offers
 * to practise the missed questions right away. Only answered-wrong questions are buried as
 * acorns; blanks are not queued (study/progress.ts examAnswerEvents) but are in the retry set.
 * The attempt comes from `attempt` or, on the result route, from its `attemptId` param.
 */
export function MascotSlot({ moment, passed, attempt }: { moment: 'result'; passed: boolean; attempt?: Attempt }) {
  const params = useParams({ strict: false }) as { attemptId?: string }
  const fromRoute = useAttempt(params.attemptId ?? '')
  const a = attempt ?? fromRoute
  if (!a) return <div className="mascot-slot" data-mascot-slot={moment} data-passed={passed ? 'true' : 'false'} data-mode="study" />

  const { buried, blank, missed } = examMissSplit(a)
  // Not-yet line 1 already says the misses were buried; the slot says that itself, so use 2–4.
  const line = passed ? toriLine('exam_pass', { seed: a.correct }) : toriLine('exam_not_yet', { seed: 1 + (a.correct % 3) })

  return (
    <div className="mascot-slot" data-mascot-slot={moment} data-passed={passed ? 'true' : 'false'} data-mode="study">
      <ToriSays mood={passed ? 'celebrate' : 'cheer'} size={96} placement="right" replayKey={a.id} loop={false} className="mascot-slot-tori" style={PAGE_BUBBLE}>
        {line}
      </ToriSays>
      {missed > 0 ? (
        <div className="mascot-slot-next">
          {buried > 0 && (
            <p className="mascot-slot-note">
              <Icon name="acorn" size={16} />
              <span>{m.slot_buried_note({ count: buried })}</span>
            </p>
          )}
          {blank > 0 && (
            <p className="mascot-slot-note" data-note="blank">
              {/* A dash for an empty answer: not an acorn (blanks are not buried), but the same
                  icon-plus-words line, so the two notes align. */}
              <Icon name="minus" size={16} />
              <span>{m.slot_blank_note({ count: blank })}</span>
            </p>
          )}
          <Link to="/study/session" search={{ start: 'missed', attempt: a.id, exam: a.examCode }} className="cta mascot-slot-cta" data-variant="primary">
            {m.slot_retry_cta({ count: missed })}
            <Icon name="arrow-right" />
          </Link>
        </div>
      ) : (
        <Link to="/study" className="mascot-slot-link">
          {m.slot_study_link()}
        </Link>
      )}
    </div>
  )
}
