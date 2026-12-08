import { Icon } from '../Icon'

/**
 * Today's goal as a small ring meter (the brief pins a ring). Decorative: the figures next
 * to it carry the meaning. The track is a lighter step of the progress colour; the fill
 * starts at twelve o'clock and keeps a rounded end. A met goal closes the ring and shows a tick.
 * A goal met just now (`celebrate`) arrives with a thump.
 */
export function GoalRing({
  progress,
  size = 44,
  met = false,
  celebrate = false,
}: {
  progress: number
  size?: number
  met?: boolean
  /** The goal was met just now: the ring gives one thump and the tick pops in (study.css). */
  celebrate?: boolean
}) {
  const stroke = size >= 56 ? 6 : 5
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const p = met ? 1 : Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0))
  return (
    <span className="goal-ring" data-met={met ? 'true' : 'false'} data-celebrate={celebrate && met ? '' : undefined} style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} focusable="false">
        <circle className="goal-ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        {p > 0 && (
          <circle
            className="goal-ring-fill"
            cx={size / 2}
            cy={size / 2}
            r={r}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${p >= 1 ? c : Math.max(0.001, c * p)} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      {met && <Icon name="check" size={Math.round(size * 0.45)} className="goal-ring-check" />}
    </span>
  )
}
