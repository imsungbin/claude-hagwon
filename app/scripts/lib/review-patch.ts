/**
 * Hand edits to imported English text, shared by both importers.
 *
 * Each importer reads `scripts/import-<exam>/data/review.json`, keyed "<slug>:<originalId>", and calls
 * `applyReviewPatch` on the matching draft before the bank files are written. A patch that cannot be applied
 * (unknown option, source sentence changed, rationale already present) is reported in `problems`; the importer
 * must then write nothing. Korean text, review status and domain/task for CCAR-F live in the Korean overlay
 * chunks (`i18n/ko/chunk-*.json`), not here.
 */

export interface Ref {
  url: string
  title: string
}

/** One exact-text edit. `from` must occur exactly once in the field, so a changed source fails loudly. */
export interface TextEdit {
  /** `explanation`, `stem`, `options.<id>` or `optionRationales.<id>`. */
  field: string
  from: string
  to: string
}

/** The fields of an importer draft that a patch may touch. */
export interface PatchableDraft {
  stem: string
  options: { id: string; text: string }[]
  explanation: string
  correctOptionIds: string[]
  optionRationales?: Record<string, string>
  refs?: Ref[]
}

export interface PatchEntry {
  /** Whole-text replacements. */
  stem?: string
  options?: Record<string, string>
  explanation?: string
  /** Replaces the answer key (a documented key correction; every id must be an option). */
  correctOptionIds?: string[]
  /** Replaces the whole rationale map (CCAO-F's older form; prefer `rationales` and `edits`). */
  optionRationales?: Record<string, string>
  /** Adds rationales for options the source has none for; fails if the source already has one. */
  rationales?: Record<string, string>
  /** Exact-text edits, applied in order after the replacements above. */
  edits?: TextEdit[]
  /** Up to three official doc links, most relevant first. Language-neutral. */
  refs?: Ref[]
}

export function applyReviewPatch(key: string, r: PatchEntry, d: PatchableDraft, problems: string[]): void {
  const optionIds = new Set(d.options.map((o) => o.id))
  if (r.stem !== undefined) d.stem = r.stem
  for (const [id, text] of Object.entries(r.options ?? {})) {
    const o = d.options.find((x) => x.id === id)
    if (!o) problems.push(`${key}: review edits unknown option ${id}`)
    else o.text = text
  }
  if (r.explanation !== undefined) d.explanation = r.explanation
  if (r.correctOptionIds) {
    for (const c of r.correctOptionIds) if (!optionIds.has(c)) problems.push(`${key}: answer key names unknown option ${c}`)
    d.correctOptionIds = r.correctOptionIds
  }
  if (r.optionRationales) {
    for (const k of Object.keys(r.optionRationales)) if (!optionIds.has(k)) problems.push(`${key}: rationale for unknown option ${k}`)
    d.optionRationales = r.optionRationales
  }
  for (const [id, text] of Object.entries(r.rationales ?? {})) {
    if (!optionIds.has(id)) problems.push(`${key}: rationale for unknown option ${id}`)
    else if (d.optionRationales?.[id] !== undefined) problems.push(`${key}: source already has a rationale for option ${id}; use edits`)
    else d.optionRationales = { ...(d.optionRationales ?? {}), [id]: text }
  }
  for (const e of r.edits ?? []) {
    const where = `${key}: edit of ${e.field}`
    const get = (): string | undefined => {
      if (e.field === 'stem') return d.stem
      if (e.field === 'explanation') return d.explanation
      const [kind, id] = e.field.split('.')
      if (kind === 'options') return d.options.find((o) => o.id === id)?.text
      if (kind === 'optionRationales') return d.optionRationales?.[id!]
      return undefined
    }
    const cur = get()
    if (cur === undefined) {
      problems.push(`${where}: no such field in the source`)
      continue
    }
    if (!e.from || e.from === e.to) {
      problems.push(`${where}: from must be non-empty and differ from to`)
      continue
    }
    const n = cur.split(e.from).length - 1
    if (n !== 1) {
      problems.push(`${where}: expected the source sentence exactly once, found ${n} (the source may have changed): ${JSON.stringify(e.from.slice(0, 80))}`)
      continue
    }
    const next = cur.replace(e.from, () => e.to)
    if (e.field === 'stem') d.stem = next
    else if (e.field === 'explanation') d.explanation = next
    else {
      const [kind, id] = e.field.split('.')
      if (kind === 'options') d.options.find((o) => o.id === id)!.text = next
      else d.optionRationales![id!] = next
    }
  }
  if (r.refs !== undefined) {
    if (r.refs.length > 3) problems.push(`${key}: refs has ${r.refs.length} entries, at most 3`)
    for (const ref of r.refs) {
      if (!/^https:\/\/\S+$/.test(ref.url) || !ref.title?.trim()) problems.push(`${key}: ref needs an https url and a title: ${JSON.stringify(ref)}`)
    }
    d.refs = r.refs
  }
}
