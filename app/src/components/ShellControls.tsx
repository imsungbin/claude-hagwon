import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { formatNumber, m, useUiLocale } from '../i18n'
import { feel } from '../lib/feel'
import { play, warmSounds } from '../lib/sound'
import { useResolvedTheme } from '../settings/theme'
import { useSettings } from '../settings/store'
import { Icon } from './Icon'

/** Header language switch. Picking a language pins it (Settings can return it to 'auto'). */
export function LanguageSwitch() {
  const ui = useUiLocale()
  const [, update] = useSettings()
  return (
    <div className="segmented lang-switch" role="group" aria-label={m.settings_ui_heading()}>
      <button type="button" lang="ko" aria-pressed={ui === 'ko'} onClick={() => update({ ui: 'ko' })}>
        한국어
      </button>
      <button type="button" lang="en" aria-pressed={ui === 'en'} onClick={() => update({ ui: 'en' })}>
        EN
      </button>
    </div>
  )
}

/** Header theme toggle: flips between light and dark (Settings also offers "match system"). */
export function ThemeToggle() {
  const theme = useResolvedTheme()
  const [, update] = useSettings()
  const next = theme === 'dark' ? 'light' : 'dark'
  const label = next === 'dark' ? m.shell_theme_to_dark() : m.shell_theme_to_light()
  return (
    <button type="button" className="theme-toggle" data-variant="quiet" aria-label={label} title={label} onClick={() => update({ theme: next })}>
      <Icon name={theme === 'dark' ? 'moon' : 'sun'} />
    </button>
  )
}

/** Space between the header button and its panel, and the panel's least distance to the edge. */
const PANEL_GAP = 8
const PANEL_EDGE = 16
/** Slider previews: at most one 정답 sound this often while dragging. */
const PREVIEW_MS = 200

/**
 * Header sound control: a speaker that shows whether sound is on, opening a small panel with
 * an on/off switch and a volume slider. Sound starts off; turning it on (or raising the volume)
 * plays 정답 once so the level is heard, not guessed.
 */
export function SoundControl() {
  const [settings, update] = useSettings()
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const sw = useRef<HTMLInputElement>(null)
  const lastPreview = useRef(0)
  const [open, setOpen] = useState(false)
  const audible = settings.soundOn && settings.soundVolume > 0
  const label = m.shell_sound_open()

  useEffect(() => {
    if (settings.soundOn) warmSounds()
  }, [settings.soundOn])

  // The panel hangs under its button, right edges aligned, and follows it if the window changes.
  const place = () => {
    const b = button.current?.getBoundingClientRect()
    const p = panel.current
    if (!b || !p) return
    p.style.top = `${Math.round(b.bottom + PANEL_GAP)}px`
    p.style.right = `${Math.max(PANEL_EDGE, Math.round(document.documentElement.clientWidth - b.right))}px`
  }
  useEffect(() => {
    if (!open) return
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open])

  const preview = (volume: number) => {
    const now = performance.now()
    if (now - lastPreview.current < PREVIEW_MS) return
    lastPreview.current = now
    play('correct', { volume })
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="sound-toggle"
        data-variant="quiet"
        popoverTarget={id}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        title={label}
        onClick={place}
      >
        <Icon name={audible ? 'volume' : 'volume-off'} />
      </button>
      <div
        id={id}
        ref={panel}
        className="sound-panel"
        popover="auto"
        role="dialog"
        aria-labelledby={`${id}-title`}
        onToggle={(event) => {
          const shown = event.newState === 'open'
          setOpen(shown)
          if (shown) {
            place()
            sw.current?.focus({ preventScroll: true })
          }
        }}
      >
        <p className="sound-panel-title" id={`${id}-title`}>
          {m.shell_sound_heading()}
        </p>
        <div className="sound-panel-row">
          <label htmlFor={`${id}-on`}>{m.shell_sound_switch()}</label>
          <input
            ref={sw}
            id={`${id}-on`}
            type="checkbox"
            role="switch"
            // A native switch: iOS Safari (17.4+) ticks under the finger; elsewhere the cue buzzes.
            {...{ switch: '' }}
            checked={settings.soundOn}
            onChange={(e) => {
              const on = e.target.checked
              feel('toggle')
              update({ soundOn: on, ...(on && settings.soundVolume === 0 ? { soundVolume: 100 } : {}) })
              if (on) play('correct')
            }}
          />
        </div>
        <div className="sound-panel-row sound-panel-volume">
          <label htmlFor={`${id}-volume`}>{m.shell_sound_volume()}</label>
          <input
            id={`${id}-volume`}
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.soundVolume}
            aria-valuetext={`${settings.soundVolume}%`}
            style={{ '--fill': `${settings.soundVolume}%` } as CSSProperties}
            onChange={(e) => {
              const volume = Number(e.target.value)
              // Raising the volume is a clear wish to hear: it turns sound on.
              update({ soundVolume: volume, ...(volume > 0 && !settings.soundOn ? { soundOn: true } : {}) })
              preview(volume)
            }}
          />
          <output htmlFor={`${id}-volume`} aria-hidden="true">
            {formatNumber(settings.soundVolume)}%
          </output>
        </div>
        <p className="field-hint">{m.shell_sound_note()}</p>
      </div>
    </>
  )
}
