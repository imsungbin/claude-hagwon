import { useState, type CSSProperties, type ReactNode } from 'react'
import { Tori } from '../Tori'
import { ToriSays, type ToriSaysPlacement } from '../ToriSays'
import { TORI_MOODS, type ToriMood } from '../moods'
import { TORI_SITUATIONS, TORI_SITUATION_MOOD, toriLines, type ToriSituation } from '../lines'
import sheetCss from './sheet.css?inline'

/*
 * Designer review sheet for Tori. Dev only: loaded lazily by routes/dev/mascot.tsx and
 * excluded from production builds. Labels are intentionally not localized.
 */

export type SheetView = 'all' | 'moods' | 'large' | 'motion' | 'bubbles' | 'copy'

const SIZES = [32, 64, 128, 256] as const
const SMALL_SIZES = [32, 64, 128] as const
const SCHEMES = ['light', 'dark'] as const
type Scheme = (typeof SCHEMES)[number]

const MOOD_NOTES: Record<ToriMood, string> = {
  idle: 'default, reading a book',
  happy: 'correct answer',
  cheer: 'encouragement, streak',
  think: 'hint, explanation',
  'sad-soft': 'wrong answer, gentle',
  sleep: 'no activity, empty state',
  dig: 'review queue',
  celebrate: 'goal reached, exam passed',
}

const MOTION_NOTES: Record<ToriMood, string> = {
  idle: 'reading: pupils follow a line 4.4s · breath 3.6s · tail sway 3.1s (grain sways with it) · blink 5.4s · ear flick 7.3s',
  happy: 'hop 560ms + pop lines',
  cheer: 'fist pops out 420ms, pumps ×2',
  think: 'head tilts in 480ms, dots appear 140ms apart',
  'sad-soft': 'ears ease down, body settles 640ms',
  sleep: 'deep breath 4.6s, z’s drift 3.6s',
  dig: '4 scratches · dirt arcs · acorn pops up at 1.0s',
  celebrate: 'crouch, jump, land 1.1s · confetti burst · arms wave',
}

const COUNT_EXAMPLE: Partial<Record<ToriSituation, number>> = { streak: 5, review_due: 3 }

function Panel({ scheme, children, className }: { scheme: Scheme; children: ReactNode; className?: string }) {
  return (
    <div className={`ms-panel ${className ?? ''}`} data-scheme={scheme}>
      <p className="ms-panel-label">{scheme === 'light' ? 'Paper · #f8efe6' : 'Dark · #221a14'}</p>
      {children}
    </div>
  )
}

interface Motion {
  animate: boolean
  loop: boolean
  replay: number
}

function MoodGrid({ scheme, sizes, motion }: { scheme: Scheme; sizes: readonly number[]; motion: Motion }) {
  return (
    <Panel scheme={scheme}>
      <div className="ms-grid" style={{ '--cols': sizes.length } as CSSProperties}>
        <span />
        {sizes.map((s) => (
          <span key={s} className="ms-col-head">
            {s}px
          </span>
        ))}
        {TORI_MOODS.map((mood) => (
          <div key={mood} className="ms-row">
            <div className="ms-row-head">
              <b>{mood}</b>
              <span>{MOOD_NOTES[mood]}</span>
            </div>
            {sizes.map((s) => (
              <div key={s} className="ms-cell">
                <Tori mood={mood} size={s} animate={motion.animate} loop={motion.loop} replayKey={motion.replay} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Panel>
  )
}

function LargeGrid({ scheme, motion }: { scheme: Scheme; motion: Motion }) {
  return (
    <Panel scheme={scheme}>
      <div className="ms-large">
        {TORI_MOODS.map((mood) => (
          <figure key={mood} className="ms-large-item">
            <Tori
              mood={mood}
              size={256}
              animate={motion.animate}
              loop={motion.loop}
              replayKey={motion.replay}
              acornCount={mood === 'idle' ? 12 : undefined}
            />
            <figcaption>
              <b>{mood}</b> {MOOD_NOTES[mood]}
            </figcaption>
          </figure>
        ))}
      </div>
    </Panel>
  )
}

function MotionLab({ motion, onReplay }: { motion: Motion; onReplay: () => void }) {
  const [mood, setMood] = useState<ToriMood>('idle')
  return (
    <div className="ms-motion">
      {SCHEMES.map((scheme) => (
        <Panel key={scheme} scheme={scheme} className="ms-stage">
          <Tori mood={mood} size={240} animate={motion.animate} loop={motion.loop} replayKey={motion.replay} />
        </Panel>
      ))}
      <div className="ms-motion-controls">
        <div className="ms-mood-buttons" role="group" aria-label="Mood">
          {TORI_MOODS.map((m) => (
            <button key={m} type="button" aria-pressed={m === mood} onClick={() => setMood(m)}>
              {m}
            </button>
          ))}
        </div>
        <button type="button" className="ms-replay" onClick={onReplay}>
          Replay entrance
        </button>
        <dl className="ms-motion-notes">
          {TORI_MOODS.map((m) => (
            <div key={m} data-active={m === mood || undefined}>
              <dt>{m}</dt>
              <dd>{MOTION_NOTES[m]}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

const BUBBLE_SAMPLES: readonly { placement: ToriSaysPlacement; situation: ToriSituation; size: number }[] = [
  { placement: 'right', situation: 'review_due', size: 72 },
  { placement: 'left', situation: 'wrong', size: 72 },
  { placement: 'top', situation: 'exam_pass', size: 96 },
]

function Bubbles({ motion }: { motion: Motion }) {
  return (
    <div className="ms-bubbles">
      {SCHEMES.map((scheme) => (
        <Panel key={scheme} scheme={scheme}>
          <div className="ms-bubble-stack">
            {BUBBLE_SAMPLES.map(({ placement, situation, size }) => (
              <div key={placement} className="ms-bubble-sample" data-placement={placement}>
                <code>placement=&quot;{placement}&quot;</code>
                <ToriSays
                  placement={placement}
                  mood={TORI_SITUATION_MOOD[situation]}
                  size={size}
                  animate={motion.animate}
                  loop={motion.loop}
                  replayKey={motion.replay}
                >
                  {toriLines(situation, { count: COUNT_EXAMPLE[situation] ?? 0 })[0]}
                </ToriSays>
              </div>
            ))}
          </div>
        </Panel>
      ))}
      <div className="ms-phones">
        {SCHEMES.map((scheme) => (
          <Panel key={scheme} scheme={scheme} className="ms-phone">
            <p className="ms-phone-label">360px phone</p>
            <ToriSays mood="dig" size={64} acornCount={3} animate={motion.animate} loop={motion.loop} replayKey={motion.replay}>
              {toriLines('review_due', { count: 3, locale: 'ko' })[0]}
            </ToriSays>
            <ToriSays mood="sad-soft" size={56} animate={motion.animate} loop={motion.loop} replayKey={motion.replay}>
              {toriLines('wrong', { locale: 'ko' })[0]}
            </ToriSays>
            <ToriSays
              mood="cheer"
              size={56}
              placement="left"
              animate={motion.animate}
              loop={motion.loop}
              replayKey={motion.replay}
            >
              {toriLines('exam_start', { locale: 'en' })[2]}
            </ToriSays>
          </Panel>
        ))}
      </div>
    </div>
  )
}

function CopyDeck() {
  return (
    <div className="ms-copy">
      {TORI_SITUATIONS.map((situation) => {
        const count = COUNT_EXAMPLE[situation] ?? 0
        const ko = toriLines(situation, { count, locale: 'ko' })
        const en = toriLines(situation, { count, locale: 'en' })
        return (
          <section key={situation} className="ms-copy-row" aria-labelledby={`copy-${situation}`}>
            <header>
              <Tori mood={TORI_SITUATION_MOOD[situation]} size={48} decorative animate={false} />
              <div>
                <h3 id={`copy-${situation}`}>{situation}</h3>
                <p>
                  mood <code>{TORI_SITUATION_MOOD[situation]}</code>
                  {count ? (
                    <>
                      {' '}
                      · count <code>{count}</code>
                    </>
                  ) : null}
                </p>
              </div>
            </header>
            <ol lang="ko">
              {ko.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
            <ol lang="en">
              {en.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
          </section>
        )
      })}
    </div>
  )
}

export interface MascotSheetProps {
  view?: SheetView
  /** Start with motion off (still poses), e.g. for screenshots. */
  still?: boolean
  /** Start with idle loops off (entrances only), e.g. for motion captures. */
  noLoops?: boolean
}

export default function MascotSheet({ view = 'all', still = false, noLoops = false }: MascotSheetProps) {
  const [animate, setAnimate] = useState(!still)
  const [loop, setLoop] = useState(!noLoops)
  const [replay, setReplay] = useState(0)
  const motion: Motion = { animate, loop, replay }
  const show = (v: SheetView) => view === 'all' || view === v
  const bump = () => setReplay((n) => n + 1)

  return (
    <div className="mascot-sheet" data-view={view}>
      <style href="tori-dev-sheet" precedence="default">
        {sheetCss}
      </style>
      <header className="ms-head">
        <div>
          <h1>Tori · mascot sheet</h1>
          <p>
            Dev only (<code>/dev/mascot</code>), not built for production. Views:{' '}
            {(['all', 'moods', 'large', 'motion', 'bubbles', 'copy'] as const).map((v, i) => (
              <span key={v}>
                {i > 0 && ' · '}
                <a href={`?view=${v}`} aria-current={v === view ? 'page' : undefined}>
                  {v}
                </a>
              </span>
            ))}
          </p>
        </div>
        <div className="ms-controls">
          <label>
            <input type="checkbox" checked={animate} onChange={(e) => setAnimate(e.target.checked)} /> Motion
          </label>
          <label>
            <input type="checkbox" checked={loop} disabled={!animate} onChange={(e) => setLoop(e.target.checked)} /> Idle loops
          </label>
          <button type="button" onClick={bump}>
            Replay all
          </button>
        </div>
      </header>

      {show('moods') && (
        <section className="ms-section" aria-labelledby="ms-moods">
          <h2 id="ms-moods">Moods at 32 · 64 · 128px</h2>
          <div className="ms-pair">
            {SCHEMES.map((scheme) => (
              <MoodGrid key={scheme} scheme={scheme} sizes={SMALL_SIZES} motion={motion} />
            ))}
          </div>
        </section>
      )}

      {show('large') && (
        <section className="ms-section" aria-labelledby="ms-large">
          <h2 id="ms-large">Moods at 256px</h2>
          {SCHEMES.map((scheme) => (
            <LargeGrid key={scheme} scheme={scheme} motion={motion} />
          ))}
        </section>
      )}

      {view === 'all' && (
        <section className="ms-section" aria-labelledby="ms-all-sizes">
          <h2 id="ms-all-sizes">Every size, one row per mood</h2>
          <div className="ms-pair ms-pair-wide">
            {SCHEMES.map((scheme) => (
              <MoodGrid key={scheme} scheme={scheme} sizes={SIZES} motion={motion} />
            ))}
          </div>
        </section>
      )}

      {show('motion') && (
        <section className="ms-section" aria-labelledby="ms-motion">
          <h2 id="ms-motion">Motion</h2>
          <p className="ms-note">
            Transform and opacity only. Entrances replay when the mood or <code>replayKey</code> changes. With
            prefers-reduced-motion (or <code>animate=false</code>) every pose is still and complete.
          </p>
          <MotionLab motion={motion} onReplay={bump} />
        </section>
      )}

      {show('bubbles') && (
        <section className="ms-section" aria-labelledby="ms-bubbles">
          <h2 id="ms-bubbles">ToriSays</h2>
          <Bubbles motion={motion} />
        </section>
      )}

      {show('copy') && (
        <section className="ms-section" aria-labelledby="ms-copy">
          <h2 id="ms-copy">Copy deck (ko · en)</h2>
          <CopyDeck />
        </section>
      )}
    </div>
  )
}
