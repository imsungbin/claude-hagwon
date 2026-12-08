/**
 * Import UI strings from here, never from src/paraglide directly:
 *   import { m } from '../i18n'
 *   <button>{m.session_next()}</button>
 * Importing this module also installs the locale override (see runtime.ts).
 */
import './runtime'

export { m } from '../paraglide/messages.js'
export { localeStore, useUiLocale, useUiLocaleSync } from './runtime'
export * from './format'
