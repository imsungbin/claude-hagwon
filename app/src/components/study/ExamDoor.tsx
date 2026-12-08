import { useEffect, useEffectEvent, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from '@tanstack/react-router'
import { Tori, toriLine } from '../../mascot'
import { play } from '../../lib/sound'

/**
 * The door's own length, from press to navigation. The hall then arrives with a 160ms
 * crossfade (styles/study.css, `html[data-exam-door]`), so a press settles in about 600ms.
 */
export const EXAM_DOOR_MS = 440
/** How long the arrival crossfade marker stays on <html> (longer than the crossfade). */
const ARRIVAL_MARK_MS = 600

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

type DoorTarget = '/exam' | '/exam/session'
type Arrival = 'door' | 'skip' | 'instant'

/**
 * A link from the study room into the exam hall. Pressing it plays the door: Tori says the
 * send-off line and steps off the page while the book's warmth and grain drain to the exam's
 * quiet paper, then the briefing arrives with a short crossfade. Any key or click skips straight through
 * with no crossfade; reduced motion goes there at once with no door. The running exam
 * (`/exam/session`) never animates, so arriving there is always a cut. Modified clicks
 * (new tab, etc.) stay plain links. Never used inside the exam itself.
 */
export function ExamDoorLink({
  to,
  children,
  className,
  variant,
  ariaLabel,
}: {
  to: DoorTarget
  children: ReactNode
  className?: string
  variant?: 'primary' | 'secondary' | 'quiet'
  ariaLabel?: string
}) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  const go = (arrival: Arrival) => {
    const crossfade = arrival === 'door' && to === '/exam' && typeof document.startViewTransition === 'function'
    if (crossfade) {
      const root = document.documentElement
      root.dataset.examDoor = ''
      // A plain timer, not tied to this component: the page unmounts as the hall arrives.
      window.setTimeout(() => delete root.dataset.examDoor, ARRIVAL_MARK_MS)
    }
    void navigate({ to, viewTransition: crossfade })
  }

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    // The last sound before the exam's quiet: one page turn.
    play('door')
    if (prefersReducedMotion()) go('instant')
    else setOpen(true)
  }

  return (
    <>
      <Link to={to} className={className} data-variant={variant} aria-label={ariaLabel} onClick={onClick}>
        {children}
      </Link>
      {open && <ExamDoor onDone={(skipped) => go(skipped ? 'skip' : 'door')} />}
    </>
  )
}

function ExamDoor({ onDone }: { onDone: (skipped: boolean) => void }) {
  // The door is read in about a third of a second, so it always says the shortest send-off.
  const [line] = useState(() => toriLine('exam_start', { seed: 0 }))
  const notifyDone = useEffectEvent(onDone)
  useEffect(() => {
    let done = false
    const finish = (skipped: boolean) => {
      if (done) return
      done = true
      notifyDone(skipped)
    }
    const timer = window.setTimeout(() => finish(false), EXAM_DOOR_MS)
    const skip = (e: Event) => {
      e.preventDefault()
      finish(true)
    }
    window.addEventListener('keydown', skip, true)
    window.addEventListener('pointerdown', skip, true)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', skip, true)
      window.removeEventListener('pointerdown', skip, true)
    }
  }, [])

  return createPortal(
    <div className="exam-door" data-mode="study" aria-hidden="true">
      {/* A tan shelf line runs under Tori's feet; the paper quiets around it (study.css). */}
      <div className="exam-door-stage">
        <p className="exam-door-line">{line}</p>
        {/* Still pose: the step-off is the door's one motion. */}
        <div className="exam-door-tori">
          <Tori mood="cheer" size={136} animate={false} decorative />
        </div>
      </div>
    </div>,
    document.body,
  )
}
