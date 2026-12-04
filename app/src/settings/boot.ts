import { useEffect } from 'react'
import { DEFAULT_EXAM_CODE, EXAMS } from '../bank/exams'
import { useHydrated } from '../lib/hydrated'
import { STORAGE_PREFIX } from '../lib/storage'
import { SETTINGS_KEY } from './settings'

/**
 * The inline <head> script that runs before first paint. Prerendered pages are built with the
 * default settings, so two saved choices would otherwise show the wrong thing until hydration:
 *
 * - Theme: a saved manual theme is applied as `data-theme` on <html> (styles/tokens.css).
 * - Exam: when the saved exam is a registered one other than the default, <html> gets
 *   `data-exam-pending`, and every element marked `data-exam-view` (the page roots that show
 *   the chosen exam) stays invisible until the hydrated app shows the saved exam and
 *   `useExamPendingRelease` removes the marker (styles/base.css). People on the default exam
 *   never get the marker, so their first paint is unchanged.
 *
 * It reads the versioned settings envelope ({ v, data }, or a bare v0 object) and never
 * throws. scripts/csp.ts hashes it into the Content-Security-Policy at build time.
 */

/** Set on <html> while the page shows the default exam but a different one is saved. */
export const EXAM_PENDING_ATTR = 'data-exam-pending'

const OTHER_EXAM_CODES = EXAMS.map((e) => e.code).filter((c) => c !== DEFAULT_EXAM_CODE)

export const BOOT_SCRIPT = `(function(){try{var r=localStorage.getItem(${JSON.stringify(
  STORAGE_PREFIX + SETTINGS_KEY,
)});if(!r)return;var e=JSON.parse(r);var d=e&&typeof e==='object'&&'v' in e&&'data' in e?e.data:e;if(!d||typeof d!=='object')return;var h=document.documentElement;var t=d.theme;if(t==='light'||t==='dark')h.setAttribute('data-theme',t);var x=d.exam;if(typeof x==='string'&&${JSON.stringify(
  OTHER_EXAM_CODES,
)}.indexOf(x.toUpperCase())>=0)h.setAttribute(${JSON.stringify(EXAM_PENDING_ATTR)},'')}catch(_){}})()`

/**
 * Mount once in the root. The render after hydration reads every store's saved value at
 * once (useHydrated and the settings store flip in the same render), so by the time this
 * effect runs the page already shows the saved exam and can be revealed.
 */
export function useExamPendingRelease(): void {
  const hydrated = useHydrated()
  useEffect(() => {
    if (hydrated) document.documentElement.removeAttribute(EXAM_PENDING_ATTR)
  }, [hydrated])
}
