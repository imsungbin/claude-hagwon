/**
 * evggzzz/ccao-f-guide (CC BY 4.0, v1.0 blueprint): guide.md "## Sample Questions", Questions 4–15.
 * Questions 1–3 reproduce the official v1.0 exam-guide sample questions (the author says so) and are skipped.
 * Item: "**Question N:** stem" + "A. option" lines + "**Answer: X[ and Y].** explanation [Source: …]".
 * Domains come from the section's "Domain coverage" line, e.g. "Q6 (D2/D7)".
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unwrapMd } from '../../import-ccar-f/lib/text.ts'
import { checkDraft, stripSelectMarker, type Draft, type SourceResult } from '../lib/model.ts'

const OFFICIAL = new Set([1, 2, 3])

export function parseEvg(root: string, files: string[]): SourceResult {
  const file = files[0]!
  const lines = readFileSync(join(root, file), 'utf8').split('\n')
  const start = lines.findIndex((l) => /^## Sample Questions/.test(l))
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l))
  const body = lines.slice(start + 1, end === -1 ? undefined : end)
  const coverage = new Map<number, string>()
  const cov = body.find((l) => /^\*\*Domain coverage:\*\*/.test(l)) ?? ''
  for (const m of cov.matchAll(/Q(\d+)(?:[–-]Q(\d+))?\s*\(([^)]+)\)/g)) {
    for (let n = Number(m[1]); n <= Number(m[2] ?? m[1]); n++) coverage.set(n, m[3]!)
  }
  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []
  let cur: { n: number; stem: string[]; options: { id: string; text: string }[]; ans?: string[]; exp: string[] } | undefined
  const flush = () => {
    if (!cur) return
    if (OFFICIAL.has(cur.n)) {
      skipped.push({ originalId: `Question ${cur.n}`, file, reason: 'reproduces an official v1.0 exam-guide sample question (the source says items 1–3 are from the guide)' })
      cur = undefined
      return
    }
    const tag = coverage.get(cur.n)
    const { stem, count } = stripSelectMarker(unwrapMd(cur.stem))
    const d: Draft = {
      originalId: `Question ${cur.n}`,
      file,
      v10: tag ? Number(/D(\d)/.exec(tag)?.[1]) : undefined,
      sourceTag: tag ? `v1.0 ${tag}` : undefined,
      type: 'single',
      selectCount: count,
      stem,
      options: cur.options,
      correctOptionIds: cur.ans ?? [],
      explanation: unwrapMd(cur.exp),
      notes: [],
      status: 'imported',
    }
    checkDraft(d)
    drafts.push(d)
    cur = undefined
  }
  for (const line of body) {
    const q = /^\*\*Question (\d+):\*\*\s+(.*)$/.exec(line)
    if (q) { flush(); cur = { n: Number(q[1]), stem: [q[2]!], options: [], exp: [] }; continue }
    if (!cur) continue
    if (/^(### |---)/.test(line)) { flush(); continue }
    const o = /^([A-E])\.\s+(.*)$/.exec(line)
    if (o && !cur.ans) { cur.options.push({ id: o[1]!, text: o[2]!.trim() }); continue }
    const a = /^\*\*Answer:\s*([A-E](?:\s*(?:,|and)\s*[A-E])*)\.\*\*\s*(.*)$/.exec(line)
    if (a) { cur.ans = a[1]!.split(/\s*(?:,|and)\s*/); cur.exp.push(a[2]!); continue }
    if (cur.ans) cur.exp.push(line)
    else if (!cur.options.length) cur.stem.push(line)
  }
  flush()
  return { drafts, skipped }
}
