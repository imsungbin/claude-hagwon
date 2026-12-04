import { m, useUiLocale } from '../i18n'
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
