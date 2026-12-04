import type { MouseEventHandler } from 'react'
import { useHydrated } from '../lib/hydrated'
import { iosHapticAvailable } from '../lib/feel'

/** The id every HapticHit label points at. */
export const HAPTIC_SWITCH_ID = 'ios-haptic'

/** iOS gets its tick only after hydration: the prerendered page knows nothing of the device. */
function useIosHaptic(): boolean {
  return useHydrated() && iosHapticAvailable()
}

/**
 * The one switch every HapticHit toggles, for iOS Safari's system tick (see lib/feel.ts).
 * Rendered once, in the root. `visibility: hidden` keeps the renderer WebKit needs to toggle it
 * and makes it unfocusable; it never sits under a finger.
 */
export function HapticSwitch() {
  if (!useIosHaptic()) return null
  return (
    <input
      type="checkbox"
      // React has no type for `switch` yet; '' renders the bare attribute.
      {...{ switch: '' }}
      id={HAPTIC_SWITCH_ID}
      className="haptic-switch"
      aria-hidden="true"
      tabIndex={-1}
      // The label forwards each tap here as a second click; that copy is ours alone.
      onClick={(e) => e.stopPropagation()}
    />
  )
}

/**
 * A clear label over a press target, as its last child (the target must be positioned). A real
 * tap lands on it and toggles the switch: one tick per tap. Its click bubbles to the target, so
 * a `<button>`'s own onClick still runs. Over a target that is itself a label (an answer tile),
 * pass `onClick` to do what the covered label would have done. Hidden from assistive tech and
 * never focusable. Renders nothing where the vibration API exists.
 */
export function HapticHit({ onClick }: { onClick?: MouseEventHandler<HTMLLabelElement> }) {
  if (!useIosHaptic()) return null
  // A touch surface only: aria-hidden, never focusable; the target it covers carries the name.
  // eslint-disable-next-line jsx-a11y/label-has-associated-control
  return <label htmlFor={HAPTIC_SWITCH_ID} className="haptic-hit" aria-hidden="true" onClick={onClick} />
}
