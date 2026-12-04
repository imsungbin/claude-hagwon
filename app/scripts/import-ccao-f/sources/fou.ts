/**
 * foundersbr/anthropic-simulate-exame (MIT, v1.0 blueprint): assets/js/bank/ccao-f.js, read as a JS literal (never executed).
 * Item: {"id","s","d":1–7,"t":{"en":[stem, option 1…N, explanation]},"ans":[indices]}. `ans` is optional and defaults to [0]:
 * the author writes the correct option first and the simulator shuffles at run time. We shuffle deterministically at import.
 * Explanations never name options by letter (the source says so).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { extractLiteral } from '../../import-ccar-f/lib/js-literal.ts'
import { LETTERS, checkDraft, seededShuffle, stripSelectMarker, type Draft, type SourceResult } from '../lib/model.ts'

interface FouQ { id: string; s: unknown; d: number; t: { en: string[] }; ans?: number[] }

export function parseFou(root: string, files: string[]): SourceResult {
  const file = files[0]!
  const src = readFileSync(join(root, file), 'utf8')
  const at = src.indexOf('addConcepts(null,')
  const lit = extractLiteral(`const X = ${src.slice(src.indexOf('[', at))}`, 'X') as unknown as FouQ[]
  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []
  for (const q of lit) {
    const parts = q.t.en
    const rawStem = parts[0]!
    const opts = parts.slice(1, -1)
    const exp = parts[parts.length - 1]!
    const ans = q.ans ?? [0]
    const { stem, count } = stripSelectMarker(rawStem.trim())
    const order = seededShuffle(opts.map((_, i) => i), `fou:${q.id}`)
    const letterOf = new Map(order.map((i, j) => [i, LETTERS[j]!]))
    const d: Draft = {
      originalId: q.id,
      file,
      v10: q.d,
      sourceTag: `v1.0 d${q.d}`,
      type: 'single',
      selectCount: count,
      stem,
      options: order.map((i) => ({ id: letterOf.get(i)!, text: opts[i]!.trim() })),
      correctOptionIds: ans.map((i) => letterOf.get(i) ?? `?${i}`).sort(),
      explanation: exp.trim(),
      notes: [],
      status: 'imported',
    }
    checkDraft(d)
    drafts.push(d)
  }
  return { drafts, skipped }
}
