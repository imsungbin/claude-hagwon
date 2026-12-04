/**
 * Programmatic focus for places that are not controls (a heading, a notice, <main>), used
 * when the control a keyboard user just pressed disappears. The element gets tabindex="-1"
 * for as long as it holds focus and `data-focus-target`, which draws no focus ring
 * (styles/base.css): the ring belongs to controls.
 */
export function focusNonControl(el: HTMLElement): void {
  if (!el.hasAttribute('tabindex')) {
    el.setAttribute('tabindex', '-1')
    el.addEventListener('blur', () => el.removeAttribute('tabindex'), { once: true })
  }
  el.dataset.focusTarget = ''
  el.focus({ preventScroll: true })
}

/**
 * Put focus at the start of the page content (its h1, else <main>), unless something inside
 * <main> already holds it.
 */
export function focusPageStart(): void {
  const main = document.getElementById('main')
  if (!main) return
  const active = document.activeElement
  if (active && active !== main && main.contains(active)) return
  const h1 = main.querySelector<HTMLElement>('h1')
  if (h1) focusNonControl(h1)
  else main.focus({ preventScroll: true })
}
