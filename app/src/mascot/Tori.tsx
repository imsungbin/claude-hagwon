import { useEffect, useId, useRef, type CSSProperties, type RefObject } from 'react'
import { formatNumber, m } from '../i18n'
import { mulberry32 } from '../lib/random'
import { GrainContext } from './grain'
import { toriLabel } from './labels'
import { AcornGlyph, ToriArt } from './ToriArt'
import type { ToriMood } from './moods'
import toriCss from './tori.css?inline'

export interface ToriProps {
  /** Pose and expression. Default `idle`. */
  mood?: ToriMood
  /**
   * Rendered width and height in CSS px. Default 96. Detail follows size: below 96px the
   * sub-pixel details drop out and the print grain softens (64–95px), turns faint (40–63px)
   * and is off below 40px; below 56px lines thicken so the face stays crisp.
   */
  size?: number
  /** Acorns collected: shows a small count badge and joins the accessible name. */
  acornCount?: number
  /** Accessible name. Defaults to the localized description of the mood ("기뻐하는 토리"). */
  title?: string
  /** Purely decorative (e.g. next to text that already says it): hidden from assistive tech. */
  decorative?: boolean
  /**
   * Play motion. Default true. Reduced-motion users always get the still pose; set false
   * for long lists or print. The still pose is complete either way.
   */
  animate?: boolean
  /**
   * Keep idle loops running (breathing, tail sway, blinks). Default true. Set false beside
   * content people read for a while: entrances still play, then Tori holds still.
   */
  loop?: boolean
  /** Change to replay the mood's entrance with the same mood (e.g. each new correct answer). */
  replayKey?: string | number
  className?: string
  /** Inline styles, e.g. to override `--tori-*` palette properties. */
  style?: CSSProperties
}

export const TORI_DEFAULT_SIZE = 96
/** From this size up, every detail renders (glints, acorn-cap texture). */
export const TORI_DETAIL_FULL_SIZE = 96
/** Below this size Tori renders the simplified variant: thicker lines, no fine detail. */
export const TORI_DETAIL_MIN_SIZE = 56

/** Below this size the riso grain is left out: at icon sizes it only muddies the figure. */
export const TORI_GRAIN_MIN_SIZE = 40
/** From here the grain gets its light specks too (below it: faint dark specks only). */
export const TORI_GRAIN_SOFT_SIZE = 64
/** From here the grain prints at full strength. */
export const TORI_GRAIN_FULL_SIZE = 96

function detailFor(px: number): 'low' | 'mid' | 'high' {
  return px < TORI_DETAIL_MIN_SIZE ? 'low' : px < TORI_DETAIL_FULL_SIZE ? 'mid' : 'high'
}

type GrainLevel = 'off' | 'faint' | 'soft' | 'full'

function grainFor(px: number): GrainLevel {
  if (px < TORI_GRAIN_MIN_SIZE) return 'off'
  if (px < TORI_GRAIN_SOFT_SIZE) return 'faint'
  return px < TORI_GRAIN_FULL_SIZE ? 'soft' : 'full'
}

/** One grain tile: deterministic dots (seed 7) in two tones, as two compact paths. */
const GRAIN_TILE = 32
const GRAIN_DOTS = (() => {
  const rnd = mulberry32(7)
  const dots = (count: number, r0: number, r1: number) => {
    let d = ''
    for (let i = 0; i < count; i++) {
      const x = +(rnd() * GRAIN_TILE).toFixed(2)
      const y = +(rnd() * GRAIN_TILE).toFixed(2)
      const r = +(r0 + rnd() * (r1 - r0)).toFixed(2)
      d += `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
    }
    return d
  }
  return { light: dots(150, 0.32, 0.62), dark: dots(130, 0.3, 0.56) }
})()

/**
 * Riso / gouache grain, baked once into a static pattern of dots and laid inside each form
 * of the figure (see GrainContext in grain.ts), so it moves with the tail, head and arms and
 * costs no filter work per frame. Light specks lean to the fur's highlight and dark specks
 * to its crease; tori.css sets their strength per size tier. The pattern scale keeps a speck
 * under about a CSS pixel at any size, like real print tooth.
 */
function GrainPattern({ id, px }: { id: string; px: number }) {
  const k = +Math.min(4, Math.max(0.6, 190 / px)).toFixed(3)
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={GRAIN_TILE} height={GRAIN_TILE} patternTransform={`scale(${k})`}>
      <path className="t-grain-l" d={GRAIN_DOTS.light} />
      <path className="t-grain-d" d={GRAIN_DOTS.dark} />
    </pattern>
  )
}

/**
 * Pauses Tori's loops while it is offscreen. Writes a data attribute directly so the
 * SVG never re-renders for it.
 */
function usePauseOffscreen(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) delete el.dataset.offscreen
        else el.dataset.offscreen = ''
      }
    })
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
}

/**
 * Tori, the study-mode squirrel, a persimmon squirrel in round reading glasses drawn in the
 * picture-book style of the bookworm reference. Pure inline SVG; styles ship with the
 * component. Never render it inside the mock exam (see PRODUCT.md, Brand Commitments).
 *
 * Styling hooks: `.tori[data-mood][data-detail][data-grain][data-motion][data-loop]`,
 * `.tori-badge`, `--tori-*` custom properties (palette), `--tori-size`.
 */
export function Tori({
  mood = 'idle',
  size = TORI_DEFAULT_SIZE,
  acornCount,
  title,
  decorative = false,
  animate = true,
  loop = true,
  replayKey,
  className,
  style,
}: ToriProps) {
  const ref = useRef<HTMLSpanElement>(null)
  usePauseOffscreen(ref)
  const uid = `tori${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const px = Number.isFinite(size) && size > 0 ? size : TORI_DEFAULT_SIZE
  const count = typeof acornCount === 'number' && Number.isFinite(acornCount) && acornCount >= 0 ? Math.floor(acornCount) : null
  const base = title ?? toriLabel(mood)
  const label = count === null ? base : m.mascot_label_with_acorns({ label: base, count })
  const grain = grainFor(px)
  const grainId = `${uid}-grain`

  return (
    <span
      ref={ref}
      className={className ? `tori ${className}` : 'tori'}
      data-mood={mood}
      data-detail={detailFor(px)}
      data-grain={grain}
      data-motion={animate ? 'on' : 'off'}
      data-loop={loop ? 'on' : 'off'}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? true : undefined}
      style={{ '--tori-size': `${px}px`, ...style } as CSSProperties}
    >
      {/* React 19 hoists this into <head> once, however many Tori instances render. */}
      <style href="tori-mascot" precedence="default">
        {toriCss}
      </style>
      <svg viewBox="0 0 200 200" width={px} height={px} aria-hidden="true" focusable="false">
        {grain !== 'off' && (
          <defs>
            <GrainPattern id={grainId} px={px} />
          </defs>
        )}
        <GrainContext.Provider value={grain !== 'off' ? grainId : null}>
          <ToriArt key={`${mood}:${replayKey ?? ''}`} mood={mood} uid={uid} />
        </GrainContext.Provider>
      </svg>
      {count !== null && (
        <span className="tori-badge" aria-hidden="true">
          <AcornGlyph />
          {formatNumber(count)}
        </span>
      )}
    </span>
  )
}
