/** A vertical extent in viewport pixels. */
export interface Extent {
  top: number
  bottom: number
}

const union = (boxes: readonly Extent[]): Extent | null =>
  boxes.length === 0
    ? null
    : { top: Math.min(...boxes.map((b) => b.top)), bottom: Math.max(...boxes.map((b) => b.bottom)) }

const fits = (box: Extent, band: Extent) => box.bottom - box.top <= band.bottom - band.top

/**
 * How far to scroll (px; positive scrolls down) so the revealed answers sit inside the visible
 * band between the top chrome and the practice dock. Shows `want` (the correct and the chosen
 * tiles) when they fit together, otherwise `must` (the correct tiles), and aligns to the band's
 * top when even that is taller than the band. Zero when already visible.
 */
export function revealDelta(want: readonly Extent[], must: readonly Extent[], band: Extent): number {
  const both = union(want)
  const pick = both && fits(both, band) ? both : union(must)
  if (!pick) return 0
  if (!fits(pick, band)) return pick.top - band.top
  if (pick.bottom > band.bottom) return pick.bottom - band.bottom
  if (pick.top < band.top) return pick.top - band.top
  return 0
}
