import type { CSSProperties, ReactNode } from 'react'
import { Tori } from './Tori'
import type { ToriMood } from './moods'
import saysCss from './tori-says.css?inline'

export type ToriSaysPlacement = 'right' | 'left' | 'top'

export interface ToriSaysProps {
  /** What Tori says: plain text or inline content. Use `toriLine()` for the copy deck. */
  children: ReactNode
  mood?: ToriMood
  /** Where the bubble sits relative to Tori. Default `right` (Tori on the left). */
  placement?: ToriSaysPlacement
  /** Tori's size in px. Default 72. */
  size?: number
  acornCount?: number
  /** Change to replay Tori's entrance and the bubble pop with the same mood. */
  replayKey?: string | number
  /** Play motion. Default true. Reduced-motion users always get still poses. */
  animate?: boolean
  /** Keep Tori's idle loops running after the entrance. Default true. */
  loop?: boolean
  /**
   * Announce changes politely (`role="status"`). For feedback that appears after an action;
   * keep the component mounted and change its text so screen readers pick it up.
   */
  live?: boolean
  className?: string
  style?: CSSProperties
}

/**
 * Tori with a speech bubble. Tori is decorative here: the bubble text carries the meaning.
 * Korean lines wrap at word boundaries (`word-break: keep-all`).
 *
 * Styling hooks: `.tori-says[data-placement]`, `.tori-says-bubble`, `.tori-says-text`,
 * `--tori-says-max` (bubble max width), `--tori-bubble-*` (colours).
 */
export function ToriSays({
  children,
  mood = 'idle',
  placement = 'right',
  size = 72,
  acornCount,
  replayKey,
  animate = true,
  loop = true,
  live = false,
  className,
  style,
}: ToriSaysProps) {
  const vertical = placement === 'top'
  return (
    <div
      className={className ? `tori-says ${className}` : 'tori-says'}
      data-placement={placement}
      data-motion={animate ? 'on' : 'off'}
      style={style}
    >
      <style href="tori-says" precedence="default">
        {saysCss}
      </style>
      <Tori
        mood={mood}
        size={size}
        acornCount={acornCount}
        replayKey={replayKey}
        animate={animate}
        loop={loop}
        decorative
      />
      <div key={replayKey} className="tori-says-bubble" role={live ? 'status' : undefined}>
        <svg
          className="tori-says-tail"
          viewBox={vertical ? '0 0 22 12' : '0 0 12 22'}
          aria-hidden="true"
          focusable="false"
        >
          {vertical ? (
            <>
              <path className="tori-says-tail-fill" d="M1.5 0C6 3.5 9.5 7 11 12C12.5 7 16 3.5 20.5 0Z" />
              <path className="tori-says-tail-line" d="M1.5 0C6 3.5 9.5 7 11 12C12.5 7 16 3.5 20.5 0" />
            </>
          ) : (
            <>
              <path className="tori-says-tail-fill" d="M12 1.5C8.5 6 5 9.5 0 11C5 12.5 8.5 16 12 20.5Z" />
              <path className="tori-says-tail-line" d="M12 1.5C8.5 6 5 9.5 0 11C5 12.5 8.5 16 12 20.5" />
            </>
          )}
        </svg>
        <div className="tori-says-text">{children}</div>
      </div>
    </div>
  )
}
