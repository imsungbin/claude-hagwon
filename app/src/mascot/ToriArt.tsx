import { useContext, type CSSProperties, type ReactNode } from 'react'
import { GrainContext } from './grain'
import type { ToriMood } from './moods'

/*
 * Tori's construction, drawn in a 200×200 viewBox, in the picture-book world of the
 * user's bookworm reference image.
 *
 * - Flat, soft volumes and no outlines. Tone does the drawing: a darker persimmon for creases
 *   (tapered brush marks where one volume tucks under another) and the far side, peach for
 *   the belly, muzzle and highlights. Brown line only on accents: the round glasses, pupils,
 *   nose, mouth, tick marks.
 * - Props from the same world: books with brown and tan covers and cream pages; acorns
 *   (tan nut, brown cap) stay Tori's own object.
 * - Grain: a riso stipple baked into a static pattern (Tori.tsx) and laid inside each form,
 *   so it moves with the tail, head and arms instead of sliding under them.
 * - Materials are classes (`t-*`) resolved in tori.css, so the palette stays themeable.
 * - `t-d` marks sub-pixel detail that drops out below 96px; below 56px lines thicken.
 * - Pose transforms live in `transform` attributes; animated groups are separate
 *   (`t-jump`, `t-breath`, `t-tail`, …) so CSS animation never overwrites a pose. Pivots
 *   (neck, shoulders, tail base, feet) match tori.css.
 */

type V = readonly [number, number]
type Id = (part: string) => string

// --- geometry helpers --------------------------------------------------------------

const f2 = (v: number) => +v.toFixed(2)

const ell = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`

/** Rotate a vector by `deg` (SVG: positive = clockwise on screen). */
function rot([x, y]: V, deg: number): V {
  const r = (deg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return [f2(x * c - y * s), f2(x * s + y * c)]
}

/**
 * A tapered brush mark along the quadratic curve a → (control c) → b: `w` thick in the
 * middle, fading to a point at both ends, like a gouache crease rather than a pen line.
 */
function lens(a: V, c: V, b: V, w: number): string {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy) || 1
  const nx = (-dy / len) * w
  const ny = (dx / len) * w
  return `M${a[0]} ${a[1]}Q${f2(c[0] + nx)} ${f2(c[1] + ny)} ${b[0]} ${b[1]}Q${f2(c[0] - nx)} ${f2(c[1] - ny)} ${a[0]} ${a[1]}Z`
}

const quad = (p0: V, p1: V, p2: V, t: number): V => [
  (1 - t) * (1 - t) * p0[0] + 2 * t * (1 - t) * p1[0] + t * t * p2[0],
  (1 - t) * (1 - t) * p0[1] + 2 * t * (1 - t) * p1[1] + t * t * p2[1],
]

/** Smooth path through points (Catmull-Rom as cubic Béziers), without the initial move. */
function smooth(pts: readonly V[]): string {
  let d = ''
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)] as V
    const p1 = pts[i] as V
    const p2 = pts[i + 1] as V
    const p3 = pts[Math.min(pts.length - 1, i + 2)] as V
    d += `C${f2(p1[0] + (p2[0] - p0[0]) / 6)} ${f2(p1[1] + (p2[1] - p0[1]) / 6)} ${f2(p2[0] - (p3[0] - p1[0]) / 6)} ${f2(p2[1] - (p3[1] - p1[1]) / 6)} ${f2(p2[0])} ${f2(p2[1])}`
  }
  return d
}

/**
 * A soft, filled limb along the quadratic shoulder → (control) → paw: `w0` wide at the
 * shoulder, tapering to `w1` at the paw, with round ends. Returns the outline and a tapered
 * crease along one side, where the limb lies over the body.
 */
function limb(p0: V, p1: V, p2: V, w0: number, w1: number, side: 1 | -1) {
  const n = 10
  const left: V[] = []
  const right: V[] = []
  const normalAt = (t: number): V => {
    const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0])
    const dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1])
    const len = Math.hypot(dx, dy) || 1
    return [-dy / len, dx / len]
  }
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const [x, y] = quad(p0, p1, p2, t)
    const [nx, ny] = normalAt(t)
    const w = (w0 + (w1 - w0) * t) / 2
    left.push([x + nx * w, y + ny * w])
    right.push([x - nx * w, y - ny * w])
  }
  const rEnd = right[n] as V
  const lStart = left[0] as V
  const d =
    `M${f2(lStart[0])} ${f2(lStart[1])}${smooth(left)}` +
    `A${w1 / 2} ${w1 / 2} 0 0 0 ${f2(rEnd[0])} ${f2(rEnd[1])}` +
    `${smooth([...right].reverse())}` +
    `A${w0 / 2} ${w0 / 2} 0 0 0 ${f2(lStart[0])} ${f2(lStart[1])}Z`
  // A tapered mark along one edge: `out` past the edge (negative: inside the limb).
  const edge = (on: 1 | -1, out: number, width: number) => {
    const at = (t: number): V => {
      const [x, y] = quad(p0, p1, p2, t)
      const [nx, ny] = normalAt(t)
      const w = (w0 + (w1 - w0) * t) / 2 + out
      return [f2(x + on * nx * w), f2(y + on * ny * w)]
    }
    const a = at(0.18)
    const m = at(0.55)
    const b = at(0.92)
    const c: V = [f2(2 * m[0] - (a[0] + b[0]) / 2), f2(2 * m[1] - (a[1] + b[1]) / 2)]
    return lens(a, c, b, width)
  }
  // The crease hugs the chosen edge, slightly outside it, from near the shoulder to the paw.
  return { d, crease: edge(side, 0.4, 2.3), edge }
}

const vars = (v: Record<string, string>) => v as CSSProperties

// --- shapes ------------------------------------------------------------------------

/** Round head with soft, slightly full cheeks. */
const HEAD =
  'M86 41C117 41 137 61 137 89C137 101 134 111 129 118C131 121 132 124 130 127C120 134 104 137 86 137C68 137 52 134 42 127C40 124 41 121 43 118C38 111 35 101 35 89C35 61 55 41 86 41Z'
const MUZZLE = 'M86 102C100 102 110 109 110 118.5C110 128 100 134 86 134C72 134 62 128 62 118.5C62 109 72 102 86 102Z'
const BODY = 'M86 116C108 116 122 139 121 162C120 181 104 190 86 190C68 190 52 181 51 162C50 139 64 116 86 116Z'
const BELLY = 'M86 145C98 145 105 154 105 166.5C105 179 97 186 86 186C75 186 67 179 67 166.5C67 154 74 145 86 145Z'
/**
 * The plume: a narrow neck behind the body, widening to about 44 across, three soft scallops
 * of fluff on the outer edge, and a top that flips outward and curls back to a round tip.
 */
const TAIL =
  'M118 190C112 176 110 156 112 140C116 128 122 116 128 104C134 92 136 80 138 68C140 54 146 42 154 34C164 25 180 23 190 30C198 36 199 50 191 56C186 60 179 58 178 52C176 58 180 64 186 66C192 70 194 80 189 87C196 95 196 111 188 118C195 128 190 146 177 152C163 159 148 170 140 178C134 184 136 192 128 193C123 193.5 119 192 118 190Z'
/** One long crease where the plume tucks behind the body and head (half hidden by them). */
const TAIL_CREASE = lens([120, 178], [142, 128], [141, 76], 4.2)
/** Peach light on the flip, where the light lands. */
const TAIL_LIGHT = lens([160, 31], [176, 20], [190, 32], 3.2)
const HEAD_LIGHT = lens([48, 62], [59, 47], [77, 44], 3.6)
const NECK_CREASE = lens([63, 140], [86, 149.5], [109, 140], 3.2)
/** Ear with a rounded tip; the tuft is a soft teardrop leaning outward. */
const EAR = 'M-13 4C-14 -9 -8 -21 -3.2 -27.4Q0 -30.6 3.2 -27.4C8 -21 14 -9 13 4Z'
const EAR_IN = 'M-7 1C-8 -7 -4 -15 0 -20C4 -15 8 -7 7 1Z'
const TUFT_L = 'M-4.8 -25.2C-5.8 -28.8 -8.4 -31.4 -8.1 -35C-7.8 -38.2 -4.4 -39.4 -2.9 -37C-1.2 -34.2 1.6 -30.4 4.4 -26.8C1.5 -24.6 -2.1 -24.3 -4.8 -25.2Z'
const TUFT_R = 'M4.8 -25.2C5.8 -28.8 8.4 -31.4 8.1 -35C7.8 -38.2 4.4 -39.4 2.9 -37C1.2 -34.2 -1.6 -30.4 -4.4 -26.8C-1.5 -24.6 2.1 -24.3 4.8 -25.2Z'
const NOSE = 'M81.5 106.6C81.5 104.9 90.5 104.9 90.5 106.6C90.5 109.1 88 110.9 86 110.9C84 110.9 81.5 109.1 81.5 106.6Z'
const NUT = 'M-10 -2C-10 9 -5 15 0 18C5 15 10 9 10 -2Z'
const CAP = 'M-12.5 0C-13 -8 -7 -13 0 -13C7 -13 13 -8 12.5 0C8 2.5 -8 2.5 -12.5 0Z'
const STEM = 'M0 -12C0.5 -15.5 2 -18 4.5 -19.5'
const MOUND = 'M22 199C27 180 50 169 80 169C108 168 138 177 150 199Z'

const TAIL_PIVOT: V = [114, 180]
const NECK: V = [86, 137]
const EYE_L: V = [67, 92]
const EYE_R: V = [105, 92]
/** Shade offset for large forms: the base copy moves up-left, leaving a lower-right rim. */
const SHADE: V = [-5, -6]
/**
 * Headroom: the whole figure is drawn 4% smaller around the ground point, so the resting
 * tuft tips sit about 20 units below the top and the celebrate jump never leaves the box.
 */
const INSET = 'translate(100 196) scale(0.96) translate(-100 -196)'

const FOOT_L = ell(70, 187, 12, 6.5)
const FOOT_R = ell(102, 187, 12, 6.5)

// --- forms -------------------------------------------------------------------------

/** The grain, laid over a form and clipped with it, so it moves with that part. */
function Grain({ d }: { d: string }) {
  const grain = useContext(GrainContext)
  return grain ? <path d={d} className="t-grain" fill={`url(#${grain})`} /> : null
}

/**
 * A flat form with its far side: base fill first (clean outer edges), then, clipped to the
 * form, the shade colour covered by an up-left shifted copy of the base, so only a soft
 * lower-right band stays darker. Children (creases, highlights, patches) and the grain are
 * clipped too. `grain={false}` keeps a form clean (brown covers and caps stay brown).
 */
function Form({
  id,
  d,
  base,
  shade,
  off = SHADE,
  grain = true,
  children,
}: {
  id: string
  d: string
  base: string
  shade: string
  off?: V
  grain?: boolean
  children?: ReactNode
}) {
  return (
    <>
      <clipPath id={id}>
        <path d={d} />
      </clipPath>
      <path d={d} className={base} />
      <g clipPath={`url(#${id})`}>
        <path d={d} className={shade} />
        <path d={d} className={base} transform={`translate(${off[0]} ${off[1]})`} />
        {children}
        {grain && <Grain d={d} />}
      </g>
    </>
  )
}

// --- poses -------------------------------------------------------------------------

type Eyes = 'open' | 'bright' | 'look-up' | 'read' | 'look-down' | 'happy' | 'closed' | 'soft'
type Brows = 'neutral' | 'raised' | 'worried' | 'focus' | 'quizzical' | 'relaxed'
type Mouth = 'w' | 'open' | 'shout' | 'soft-frown' | 'hmm' | 'tongue' | 'snore' | 'calm'
type Arms = 'read' | 'hold' | 'hug' | 'cheer' | 'think' | 'nap' | 'dig' | 'hooray'
type Fx = 'none' | 'pop' | 'motion' | 'dots' | 'zzz' | 'dirt' | 'confetti'

interface Pose {
  eyes: Eyes
  brows: Brows
  mouth: Mouth
  arms: Arms
  /** Left and right ear rotation in degrees. */
  ears: V
  head: { rotate: number; dy: number }
  /** Tail rotation around its base in degrees (negative = perkier). */
  tail: number
  fx: Fx
  /** Reading glasses: on the eyes, or slid down the snout while he naps. */
  glasses: 'on' | 'slid'
}

const POSES: Record<ToriMood, Pose> = {
  idle: { eyes: 'read', brows: 'neutral', mouth: 'calm', arms: 'read', ears: [-14, 14], head: { rotate: 0, dy: 0 }, tail: 0, fx: 'none', glasses: 'on' },
  happy: { eyes: 'happy', brows: 'raised', mouth: 'open', arms: 'hold', ears: [-10, 10], head: { rotate: 0, dy: -1 }, tail: -4, fx: 'pop', glasses: 'on' },
  cheer: { eyes: 'bright', brows: 'raised', mouth: 'shout', arms: 'cheer', ears: [-8, 10], head: { rotate: 2, dy: -1 }, tail: -6, fx: 'motion', glasses: 'on' },
  think: { eyes: 'look-up', brows: 'quizzical', mouth: 'hmm', arms: 'think', ears: [-10, 22], head: { rotate: 5, dy: 0 }, tail: 2, fx: 'dots', glasses: 'on' },
  // Gentle: open eyes looking down, a small droop at the outer lids, ears tipped back.
  'sad-soft': { eyes: 'soft', brows: 'worried', mouth: 'soft-frown', arms: 'hug', ears: [-24, 24], head: { rotate: -4, dy: 2 }, tail: 6, fx: 'none', glasses: 'on' },
  sleep: { eyes: 'closed', brows: 'relaxed', mouth: 'snore', arms: 'nap', ears: [-28, 26], head: { rotate: 8, dy: 3 }, tail: -3, fx: 'zzz', glasses: 'slid' },
  dig: { eyes: 'look-down', brows: 'focus', mouth: 'tongue', arms: 'dig', ears: [-18, 18], head: { rotate: 0, dy: 7 }, tail: -8, fx: 'dirt', glasses: 'on' },
  celebrate: { eyes: 'happy', brows: 'raised', mouth: 'open', arms: 'hooray', ears: [-6, 6], head: { rotate: 0, dy: -2 }, tail: -6, fx: 'confetti', glasses: 'on' },
}

// --- parts -------------------------------------------------------------------------

function Tail({ id }: { id: Id }) {
  return (
    <Form id={id('tail')} d={TAIL} base="t-fur" shade="t-fur-sh" off={[-6, -5]}>
      <path d={TAIL_CREASE} className="t-crease-f" />
      <path d={TAIL_LIGHT} className="t-light-f" />
    </Form>
  )
}

function Body({ id }: { id: Id }) {
  return (
    <>
      <Form id={id('body')} d={BODY} base="t-fur" shade="t-fur-sh" off={[-6, -5]}>
        <Form id={id('belly')} d={BELLY} base="t-peach" shade="t-peach-sh" off={[-4, -4]} />
        {/* where the round head tucks into the body */}
        <path className="t-crease-f" d={NECK_CREASE} />
      </Form>
      <Form id={id('foot-l')} d={FOOT_L} base="t-fur" shade="t-fur-sh" off={[-3, -3]}>
        <path className="t-crease-f t-d" d={lens([62, 184.5], [70, 180.5], [78, 184.5], 2)} />
      </Form>
      <Form id={id('foot-r')} d={FOOT_R} base="t-fur" shade="t-fur-sh" off={[-3, -3]}>
        <path className="t-crease-f t-d" d={lens([94, 184.5], [102, 180.5], [110, 184.5], 2)} />
      </Form>
    </>
  )
}

function Ear({ id, side, at, angle }: { id: string; side: 'l' | 'r'; at: V; angle: number }) {
  // Keep the far side on the lower right whatever the ear's rotation.
  const off = rot([-2.4, -3], -angle)
  return (
    <g transform={`translate(${at[0]} ${at[1]}) rotate(${angle})`}>
      <g className={`t-ear t-ear-${side}`}>
        <path d={side === 'l' ? TUFT_L : TUFT_R} className="t-fur-sh t-tuft" />
        <Form id={id} d={EAR} base="t-fur" shade="t-fur-sh" off={off}>
          <path d={EAR_IN} className="t-peach" />
        </Form>
      </g>
    </g>
  )
}

/**
 * Big, simple eyes as in the reference: cream whites that nearly fill the round lenses, with
 * a small brown pupil placed by the gaze.
 */
const EYE_RX = 11
const EYE_RY = 11.8
const GAZE: Record<'open' | 'bright' | 'look-up' | 'read' | 'look-down', V> = {
  open: [0, 1.2],
  bright: [0, 0.6],
  'look-up': [-3, -4],
  read: [0, 4.2],
  'look-down': [0, 4.8],
}

function OpenEyes({ kind }: { kind: keyof typeof GAZE }) {
  const [gx, gy] = GAZE[kind]
  const r = kind === 'bright' ? 5.2 : 4.6
  return (
    <g className="t-eyes t-blinks">
      {[EYE_L, EYE_R].map(([x, y]) => (
        <ellipse key={x} className="t-eye" cx={x} cy={y + 0.6} rx={EYE_RX} ry={EYE_RY} />
      ))}
      <g className={kind === 'read' ? 't-pupils t-reading' : 't-pupils'}>
        {[EYE_L, EYE_R].map(([x, y]) => (
          <g key={x}>
            <circle className="t-pupil" cx={x + gx} cy={y + gy} r={r} />
            {kind === 'bright' && <circle className="t-eye t-d" cx={x + gx - 1.7} cy={y + gy - 1.8} r={1.3} />}
          </g>
        ))}
      </g>
    </g>
  )
}

function SoftEye({ id, at, side }: { id: string; at: V; side: 'l' | 'r' }) {
  const [x, y] = at
  // Open eye, gaze low and centred; only a small lid droops at the outer corner.
  const outer = side === 'l' ? x - 13 : x + 13
  const inner = side === 'l' ? x + 13 : x - 13
  return (
    <>
      <clipPath id={id}>
        <path d={`M${outer} ${y - 6.5}L${inner} ${y - 14}L${inner} ${y + 15}L${outer} ${y + 15}Z`} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <ellipse className="t-eye" cx={x} cy={y + 0.6} rx={EYE_RX} ry={EYE_RY} />
        <circle className="t-pupil" cx={x} cy={y + 3.4} r={4.5} />
      </g>
    </>
  )
}

function Eyes({ kind, id }: { kind: Eyes; id: Id }) {
  switch (kind) {
    case 'happy':
      return (
        <g className="t-eyes">
          {[EYE_L, EYE_R].map(([x, y]) => (
            <path key={x} className="t-line t-bold" d={`M${x - 8} ${y + 3}Q${x} ${y - 7} ${x + 8} ${y + 3}`} />
          ))}
        </g>
      )
    case 'closed':
      return (
        <g className="t-eyes">
          {[EYE_L, EYE_R].map(([x, y]) => (
            <path key={x} className="t-line t-bold" d={`M${x - 8} ${y + 1}Q${x} ${y + 7} ${x + 8} ${y + 1}`} />
          ))}
        </g>
      )
    case 'soft':
      return (
        <g className="t-eyes t-blinks">
          <SoftEye id={id('eye-l')} at={EYE_L} side="l" />
          <SoftEye id={id('eye-r')} at={EYE_R} side="r" />
        </g>
      )
    default:
      return <OpenEyes kind={kind} />
  }
}

/** Brows are tonal (crease persimmon) tapered brush marks, not ink: expression, no line work. */
const BROWS: Record<Brows, readonly [readonly [V, V, V], readonly [V, V, V]]> = {
  neutral: [[[58, 73], [66, 69.4], [74, 72]], [[98, 72], [106, 69.4], [114, 73]]],
  raised: [[[58, 69.5], [66, 64.6], [74, 68]], [[98, 68], [106, 64.6], [114, 69.5]]],
  worried: [[[58, 73.5], [65.5, 72.6], [73, 69]], [[99, 69], [106.5, 72.6], [114, 73.5]]],
  focus: [[[59, 71], [66.5, 70.6], [74, 74.5]], [[98, 74.5], [105.5, 70.6], [113, 71]]],
  quizzical: [[[58, 73], [66, 71.2], [74, 73.4]], [[98, 68], [106, 62.8], [114, 66.5]]],
  relaxed: [[[59, 76], [66, 74.2], [73, 76]], [[99, 76], [106, 74.2], [113, 76]]],
}

function Brows({ kind }: { kind: Brows }) {
  const [l, r] = BROWS[kind]
  return (
    <g className="t-brows">
      <path className="t-brow-f" d={lens(l[0], l[1], l[2], 3.2)} />
      <path className="t-brow-f" d={lens(r[0], r[1], r[2], 3.2)} />
    </g>
  )
}

/** Round reading glasses: two rims and a bridge, all inside the head's silhouette. */
function Glasses({ fit }: { fit: Pose['glasses'] }) {
  const [l, r] = [EYE_L, EYE_R]
  const rim = 14.2
  const shape = (
    <path
      className="t-glass"
      d={`${ell(l[0], l[1], rim, rim)}${ell(r[0], r[1], rim, rim)}M${l[0] + rim} ${l[1] - 1.5}Q86 ${l[1] - 6} ${r[0] - rim} ${r[1] - 1.5}`}
    />
  )
  // Napping: the glasses have slid down to the tip of the snout and sit a little crooked.
  return fit === 'slid' ? <g transform="translate(1 14) rotate(-6 86 106)">{shape}</g> : shape
}

function Teeth({ y }: { y: number }) {
  return (
    <>
      <rect className="t-tooth" x={82.6} y={y} width={3.3} height={4} rx={1} />
      <rect className="t-tooth" x={86.1} y={y} width={3.3} height={4} rx={1} />
    </>
  )
}

function Mouth({ kind, id }: { kind: Mouth; id: Id }) {
  switch (kind) {
    case 'open':
    case 'shout': {
      const d =
        kind === 'open'
          ? 'M77.5 114.6Q86 129 94.5 114.6Q86 117 77.5 114.6Z'
          : 'M80 115.2Q86 113.2 92 115.2Q93.4 124.6 86 126Q78.6 124.6 80 115.2Z'
      return (
        <g className="t-mouth-g">
          <clipPath id={id('mouth')}>
            <path d={d} />
          </clipPath>
          <path className="t-mouth" d={d} />
          <g clipPath={`url(#${id('mouth')})`}>
            <ellipse className="t-tongue" cx={86} cy={kind === 'open' ? 124.6 : 125.2} rx={6} ry={4.4} />
            <Teeth y={kind === 'open' ? 114.2 : 113.4} />
          </g>
        </g>
      )
    }
    case 'soft-frown':
      return <path className="t-line" d="M80.5 119.6Q86 116.4 91.5 119.6" />
    case 'hmm':
      return <path className="t-line" d="M84 118.6Q89 116.9 94.5 118.8" />
    case 'tongue':
      return (
        <g className="t-mouth-g">
          <ellipse className="t-tongue" cx={89.6} cy={119.6} rx={3} ry={2.7} />
          <path className="t-line" d="M80 115.8Q86 121 92 115.8" />
        </g>
      )
    case 'snore':
      return <ellipse className="t-mouth" cx={86} cy={119} rx={2.6} ry={2.2} />
    case 'w':
      return <path className="t-line" d="M86 110.9V115.6M79.5 115Q82.8 119.2 86 115.6Q89.2 119.2 92.5 115" />
    default:
      // calm: a small closed smile, reading
      return <path className="t-line" d="M86 110.9V114.8M81 115.2Q86 119 91 115.2" />
  }
}

function Head({ id, pose }: { id: Id; pose: Pose }) {
  return (
    <>
      <Ear id={id('ear-l')} side="l" at={[60, 55]} angle={pose.ears[0]} />
      <Ear id={id('ear-r')} side="r" at={[112, 55]} angle={pose.ears[1]} />
      <Form id={id('head')} d={HEAD} base="t-fur" shade="t-fur-sh">
        {/* one peach highlight where the light lands, like the reference's lit segment */}
        <path className="t-light-f" d={HEAD_LIGHT} />
        <Form id={id('muzzle')} d={MUZZLE} base="t-peach" shade="t-peach-sh" off={[-3, -4]} />
      </Form>
      <Brows kind={pose.brows} />
      <Eyes kind={pose.eyes} id={id} />
      <path className="t-ink" d={NOSE} />
      <Mouth kind={pose.mouth} id={id} />
      <Glasses fit={pose.glasses} />
    </>
  )
}

/** Acorn centred on its nut: about 25 wide and 38 tall, stem up. */
function Acorn({ id, at, rotate = 0, anim }: { id: string; at: V; rotate?: number; anim?: string }) {
  return (
    <g transform={`translate(${at[0]} ${at[1]})${rotate ? ` rotate(${rotate})` : ''}`}>
      <g className={anim ? `t-acorn ${anim}` : 't-acorn'}>
        <Form id={`${id}-nut`} d={NUT} base="t-nut" shade="t-nut-sh" off={[-3.5, -2.5]}>
          <path className="t-nut-hi" d="M-6.5 1C-6.5 6 -4.5 9.5 -2 11.5" />
        </Form>
        <path className="t-stem" d={STEM} />
        <Form id={`${id}-cap`} d={CAP} base="t-cap" shade="t-cap-sh" off={[-2.5, -3]} grain={false}>
          <g className="t-cap-hi t-d">
            <circle cx={-6} cy={-5.5} r={1.15} />
            <circle cx={0} cy={-8} r={1.15} />
            <circle cx={6} cy={-5.5} r={1.15} />
            <circle cx={-3} cy={-2.2} r={1.15} />
            <circle cx={3} cy={-2.2} r={1.15} />
          </g>
        </Form>
      </g>
    </g>
  )
}

/**
 * The open book on Tori's lap, tipped back so the cream page spread faces up: brown cover
 * as the rim and the back, cream pages with a few tan lines of text.
 */
function ReadingBook({ id }: { id: Id }) {
  return (
    <g className="t-book">
      <Form
        id={id('book-cover')}
        d="M53.5 151.5Q70 144.5 86 150Q102 144.5 118.5 151.5L117.5 175Q101.5 169 86 175.5Q70.5 169 54.5 175Z"
        base="t-cover"
        shade="t-cover-sh"
        off={[-2, -3]}
        grain={false}
      />
      <path className="t-page" d="M56.5 152.5Q71 146.5 85.5 151.6L85.5 170.6Q71 165 57.2 170.6Z" />
      <path className="t-page t-page-far" d="M115.5 152.5Q101 146.5 86.5 151.6L86.5 170.6Q101 165 114.8 170.6Z" />
      <path
        className="t-page-line"
        d="M86 151.6V170.6M61 157.2Q71 153.2 81.5 156.6M61 161.6Q71 157.6 81.5 161M61 166Q70 162.4 78 165.2M90.5 156.6Q101 153.2 111 157.2M90.5 161Q101 157.6 111 161.6M93 165.2Q102 162.4 111 166"
      />
    </g>
  )
}

/** A closed book, upright, cover to the viewer (tan with a brown spine band). */
function ClosedBook({ id, at, rotate = 0 }: { id: string; at: V; rotate?: number }) {
  return (
    <g transform={`translate(${at[0]} ${at[1]})${rotate ? ` rotate(${rotate})` : ''}`}>
      <path className="t-page" d="M-11 -17H13V18H-11Z" />
      <Form id={id} d="M-13 -18.5H11Q12.5 -18.5 12.5 -17V17Q12.5 18.5 11 18.5H-13Z" base="t-tan" shade="t-tan-sh" off={[-2, -2.5]}>
        <path className="t-spine" d="M-13 -18.5H-7V18.5H-13Z" />
        <path className="t-page-line t-d" d="M-2 -7H7M-2 -3H5" />
      </Form>
    </g>
  )
}

/** Open book face-down on the belly, like a little roof: Tori dozed off reading. */
function NapBook({ id }: { id: Id }) {
  return (
    <g className="t-book">
      <path className="t-page" d="M63 174L86 151L109 174L104 175L86 157L68 175Z" />
      <Form id={id('nap-l')} d="M60 175L86 148.5L88 152L66 177Z" base="t-cover" shade="t-cover-sh" off={[-1.5, -2]} grain={false} />
      <Form id={id('nap-r')} d="M112 175L86 148.5L84 152L106 177Z" base="t-cover-sh" shade="t-cover-sh" off={[-1.5, -2]} grain={false} />
    </g>
  )
}

/**
 * A soft, filled arm from shoulder to paw, with a tonal crease where it lies over the body.
 * `pop` is for an arm raised in front of the tail (same colour behind it): a broader shadow cast
 * onto the tail along the crease side and a peach light on the lit edge, so the arm separates.
 */
function Arm({
  id,
  from,
  via,
  to,
  side,
  w0 = 15,
  w1 = 11,
  pop = false,
  className,
}: {
  id: string
  from: V
  via: V
  to: V
  side: 1 | -1
  w0?: number
  w1?: number
  pop?: boolean
  className?: string
}) {
  const { d, crease, edge } = limb(from, via, to, w0, w1, side)
  return (
    <g className={className}>
      <path className="t-crease-f" d={pop ? edge(side, 0.6, 4.2) : crease} />
      <Form id={id} d={d} base="t-fur" shade="t-fur-sh" off={[-2, -2.4]}>
        {pop && <path className="t-light-f" d={edge(side === 1 ? -1 : 1, -2.6, 2.2)} />}
      </Form>
    </g>
  )
}

function Paw({ id, at, rx = 7, ry = 6.2, rotate = 0 }: { id: string; at: V; rx?: number; ry?: number; rotate?: number }) {
  const d = ell(0, 0, rx, ry)
  return (
    <g transform={`translate(${at[0]} ${at[1]})${rotate ? ` rotate(${rotate})` : ''}`}>
      <Form id={id} d={d} base="t-fur" shade="t-fur-sh" off={rot([-2, -2.2], -rotate)} />
    </g>
  )
}

/** Arms raised behind the head (drawn before the body). */
function BackArms({ kind, id }: { kind: Arms; id: Id }) {
  if (kind === 'cheer') {
    return (
      <g className="t-arm-raise t-arm-raise-l">
        <Arm id={id('arm-up')} from={[54, 138]} via={[30, 128]} to={[22, 94]} side={1} w0={16} w1={11} />
        <Paw id={id('fist')} at={[19, 88]} rx={8.2} ry={7.6} rotate={-20} />
        <path className="t-crease-f t-d" d={lens([14.5, 85.5], [18, 82.6], [22.5, 84.2], 1.4)} />
      </g>
    )
  }
  if (kind === 'hooray') {
    return (
      <>
        <g className="t-arm-raise t-arm-raise-l">
          <Arm id={id('arm-l')} from={[52, 136]} via={[28, 116]} to={[22, 76]} side={1} w0={16} w1={11} />
          <Acorn id={id('acorn')} at={[18, 50]} rotate={-14} />
          <Paw id={id('paw-l')} at={[21, 68]} rx={7.6} ry={7} rotate={-10} />
        </g>
        <g className="t-arm-raise t-arm-raise-r">
          {/* raised in front of the plume: a cast shadow on the tail side and a lit edge */}
          <Arm id={id('arm-r')} from={[120, 136]} via={[146, 116]} to={[152, 76]} side={-1} w0={16} w1={11} pop />
          <path className="t-crease-f" d={lens([158.5, 61], [163.5, 68.5], [159, 76], 2.4)} />
          <Paw id={id('paw-r')} at={[153, 68]} rx={7.4} ry={8} rotate={14} />
        </g>
      </>
    )
  }
  return null
}

/** Arms, books and acorns in front of the body. */
function FrontArms({ kind, id }: { kind: Arms; id: Id }) {
  switch (kind) {
    case 'read':
      return (
        <g className="t-hands">
          <ReadingBook id={id} />
          <Arm id={id('arm-l')} from={[57, 140]} via={[51, 150]} to={[55, 159]} side={1} w0={14} w1={11} />
          <Arm id={id('arm-r')} from={[115, 140]} via={[121, 150]} to={[117, 159]} side={-1} w0={14} w1={11} />
          <Paw id={id('paw-l')} at={[56, 161]} rx={6.6} ry={6} rotate={10} />
          <Paw id={id('paw-r')} at={[116, 161]} rx={6.6} ry={6} rotate={-10} />
        </g>
      )
    case 'hold':
    case 'hug': {
      const hug = kind === 'hug'
      return (
        <g className="t-hands">
          <Arm id={id('arm-l')} from={[58, 140]} via={hug ? [60, 152] : [58, 154]} to={hug ? [75, 156] : [72, 160]} side={1} />
          <Arm id={id('arm-r')} from={[114, 140]} via={hug ? [112, 152] : [114, 154]} to={hug ? [97, 156] : [100, 160]} side={-1} />
          <Acorn id={id('acorn')} at={hug ? [86, 159] : [86, 161]} />
          <Paw id={id('paw-l')} at={hug ? [77, 157] : [75, 161]} />
          <Paw id={id('paw-r')} at={hug ? [95, 157] : [97, 161]} />
        </g>
      )
    }
    case 'cheer':
      return (
        <g className="t-hands">
          <Arm id={id('arm-r')} from={[114, 140]} via={[115, 154]} to={[103, 161]} side={-1} />
          <Acorn id={id('acorn')} at={[89, 161]} rotate={-6} />
          <Paw id={id('paw-r')} at={[100, 161]} />
        </g>
      )
    case 'think':
      return (
        <g className="t-hands">
          <ClosedBook id={id('book')} at={[104, 162]} rotate={-8} />
          <Arm id={id('arm-r')} from={[116, 141]} via={[119, 156]} to={[110, 163]} side={-1} />
          <Paw id={id('paw-r')} at={[109, 164]} />
          <Arm id={id('arm-l')} from={[60, 154]} via={[60, 142]} to={[72, 135]} side={1} w0={14} w1={11} />
          <Paw id={id('paw-chin')} at={[76, 132]} rx={7.4} ry={6.4} rotate={-24} />
        </g>
      )
    case 'nap':
      return (
        <g className="t-hands">
          <NapBook id={id} />
          <Arm id={id('arm-l')} from={[58, 142]} via={[56, 156]} to={[64, 165]} side={1} />
          <Arm id={id('arm-r')} from={[114, 142]} via={[116, 156]} to={[108, 165]} side={-1} />
          <Paw id={id('paw-l')} at={[66, 166]} rx={6.6} ry={6} rotate={20} />
          <Paw id={id('paw-r')} at={[106, 166]} rx={6.6} ry={6} rotate={-20} />
        </g>
      )
    case 'dig':
      // Paws in the dirt, on top of the mound (drawn just before this group).
      return (
        <g className="t-hands">
          <g className="t-dig-l">
            <Arm id={id('arm-l')} from={[58, 141]} via={[50, 156]} to={[58, 167]} side={1} />
            <Paw id={id('paw-l')} at={[61, 170]} rx={7.6} ry={6.4} rotate={24} />
          </g>
          <g className="t-dig-r">
            <Arm id={id('arm-r')} from={[114, 141]} via={[122, 156]} to={[112, 167]} side={-1} />
            <Paw id={id('paw-r')} at={[109, 170]} rx={7.6} ry={6.4} rotate={-24} />
          </g>
        </g>
      )
    default:
      return null
  }
}

// --- effects -----------------------------------------------------------------------

function Zee({ at, s, w }: { at: V; s: number; w: number }) {
  return (
    <g transform={`translate(${at[0]} ${at[1]})`}>
      <path className="t-fx-line t-z" style={{ strokeWidth: w }} d={`M0 0H${s}L0 ${s}H${s}`} />
    </g>
  )
}

/**
 * Dirt clods thrown by the paws: resting spot (on the mound's right slope, or on open paper
 * on the left; never on the tail) and the paw they fly from.
 */
const CLODS: readonly { at: V; from: V; r: number }[] = [
  { at: [124, 173.4], from: [109, 170], r: 2.4 },
  { at: [135.5, 179.6], from: [109, 170], r: 3 },
  { at: [144.4, 187.8], from: [109, 170], r: 2.1 },
  { at: [9, 180], from: [61, 170], r: 2.7 },
]
/**
 * The dug-up acorn, flung out beside the mound where nothing overlaps it (left of the
 * paw, below the cheek), and the spot it came out of the ground.
 */
const DUG_AT: V = [24, 158]
const DUG_FROM: V = [58, 170]

function Mound({ id }: { id: Id }) {
  return (
    <g className="t-mound">
      <Form id={id('mound')} d={MOUND} base="t-dirt" shade="t-dirt-sh" off={[-4, -5]}>
        <g className="t-dirt-sh t-d">
          <circle cx={46} cy={188} r={1.7} />
          <circle cx={74} cy={181} r={1.3} />
          <circle cx={128} cy={190} r={1.6} />
          <circle cx={98} cy={192} r={1.2} />
        </g>
      </Form>
    </g>
  )
}

type Piece = { at: V; rot: number; kind: 'leaf' | 'dot' | 'page'; tone: 'fur' | 'tan' | 'peach' | 'ink' }
/**
 * Resting spots sit clear of the celebrate silhouette (raised arms, ear tufts, the swaying
 * tail): the layer paints behind Tori, so a piece under the figure would simply vanish.
 */
const CONFETTI: readonly Piece[] = [
  { at: [30, 20], rot: -30, kind: 'leaf', tone: 'fur' },
  { at: [74, 12], rot: 20, kind: 'page', tone: 'tan' },
  { at: [102, 14], rot: -14, kind: 'dot', tone: 'ink' },
  { at: [146, 12], rot: 30, kind: 'leaf', tone: 'peach' },
  { at: [128, 26], rot: 40, kind: 'dot', tone: 'fur' },
  { at: [190, 16], rot: -40, kind: 'page', tone: 'tan' },
  { at: [170, 6], rot: 12, kind: 'leaf', tone: 'fur' },
  { at: [8, 100], rot: 24, kind: 'page', tone: 'peach' },
  { at: [10, 132], rot: -20, kind: 'dot', tone: 'ink' },
  { at: [58, 8], rot: 10, kind: 'dot', tone: 'tan' },
]

function ConfettiShape({ kind }: { kind: Piece['kind'] }) {
  switch (kind) {
    case 'leaf':
      return <path d="M-6 0C-3 -4.5 3 -4.5 6 0C3 4.5 -3 4.5 -6 0Z" />
    case 'page':
      return <rect x={-4} y={-5} width={8} height={10} rx={1.4} />
    default:
      return <circle r={2.8} />
  }
}

/** Confetti bursts out from behind the head. */
const BURST_FROM: V = [86, 80]

/** Celebrate confetti. Painted behind the figure so no piece ever crosses Tori's face. */
function Confetti() {
  return (
    <g className="t-fx t-confetti">
      {CONFETTI.map((p, i) => (
        <g key={i} transform={`translate(${p.at[0]} ${p.at[1]})`}>
          <g
            className={`t-piece t-tone-${p.tone}`}
            style={vars({ '--bx': `${BURST_FROM[0] - p.at[0]}px`, '--by': `${BURST_FROM[1] - p.at[1]}px`, '--i': String(i) })}
          >
            <g transform={`rotate(${p.rot})`}>
              <ConfettiShape kind={p.kind} />
            </g>
          </g>
        </g>
      ))}
    </g>
  )
}

function Effects({ fx, id }: { fx: Fx; id: Id }) {
  switch (fx) {
    case 'pop':
      // The reference's little "!" marks: three short ink ticks off the top of the head.
      return (
        <g className="t-fx t-pop">
          <path className="t-fx-line" d="M27 56L18 51.5M33 43L27 35.5M45 35L42.5 25.5" />
        </g>
      )
    case 'motion':
      return (
        <g className="t-fx t-motion">
          <path className="t-fx-line" d="M7 104Q2 94 5 82M31 70Q29 64 31 58" />
        </g>
      )
    case 'dots':
      return (
        <g className="t-fx t-dots">
          <circle className="t-fx-dot" cx={32} cy={48} r={2.6} />
          <circle className="t-fx-dot" cx={21} cy={34} r={3.5} />
          <circle className="t-fx-dot" cx={11} cy={19} r={4.6} />
        </g>
      )
    case 'zzz':
      return (
        <g className="t-fx t-zzz">
          <Zee at={[34, 50]} s={7} w={2.4} />
          <Zee at={[20, 34]} s={9.5} w={2.8} />
          <Zee at={[5, 15]} s={12} w={3.2} />
        </g>
      )
    case 'dirt':
      return (
        <g className="t-fx t-dirt">
          <g transform={`translate(${DUG_AT[0]} ${DUG_AT[1]})`}>
            <g className="t-dug" style={vars({ '--fx': `${DUG_FROM[0] - DUG_AT[0]}px`, '--fy': `${DUG_FROM[1] - DUG_AT[1]}px` })}>
              <Acorn id={id('dug')} at={[0, 0]} rotate={-22} />
            </g>
          </g>
          <path className="t-fx-line t-trail" d="M41 162.5L47 164.5M40 169L46 171" />
          {CLODS.map(({ at, from, r }, i) => (
            <g key={i} transform={`translate(${at[0]} ${at[1]})`}>
              <g className="t-clod-x" style={vars({ '--fx': `${from[0] - at[0]}px`, '--i': String(i) })}>
                <g className="t-clod-y" style={vars({ '--fy': `${from[1] - at[1]}px`, '--i': String(i) })}>
                  <circle className="t-dirt-sh" r={r} />
                </g>
              </g>
            </g>
          ))}
        </g>
      )
    default:
      return null
  }
}

// --- figure ------------------------------------------------------------------------

export interface ToriArtProps {
  mood: ToriMood
  /** Unique, CSS-safe prefix for clip-path ids (one per rendered instance). */
  uid: string
}

/** The whole figure for one mood. Rendered inside an `<svg viewBox="0 0 200 200">`. */
export function ToriArt({ mood, uid }: ToriArtProps) {
  const pose = POSES[mood]
  const id: Id = (part) => `${uid}-${part}`
  const headTransform = `rotate(${pose.head.rotate} ${NECK[0]} ${NECK[1]}) translate(0 ${pose.head.dy})`
  return (
    <g className="t-figure" transform={INSET}>
      <ellipse className="t-shadow" cx={106} cy={193} rx={72} ry={3.4} />
      {pose.fx === 'confetti' && <Confetti />}
      <g className="t-jump">
        <g transform={`rotate(${pose.tail} ${TAIL_PIVOT[0]} ${TAIL_PIVOT[1]})`}>
          <g className="t-tail">
            <Tail id={id} />
          </g>
        </g>
        <g className="t-breath">
          <BackArms kind={pose.arms} id={id} />
          <Body id={id} />
          <g transform={headTransform}>
            <g className="t-head">
              <Head id={id} pose={pose} />
            </g>
          </g>
          {pose.fx === 'dirt' && <Mound id={id} />}
          <FrontArms kind={pose.arms} id={id} />
        </g>
      </g>
      <Effects fx={pose.fx} id={id} />
    </g>
  )
}

/** Small flat acorn for badges and inline counts (no ids, no clip paths). */
export function AcornGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="-13.5 -20.5 27 40" aria-hidden="true" focusable="false">
      <path className="t-nut" d={NUT} />
      <path className="t-nut-sh" d="M10 -2C10 9 5 15 0 18C4 13 6.5 7 6.5 -2Z" />
      <path className="t-stem" d={STEM} />
      <path className="t-cap" d={CAP} />
    </svg>
  )
}
