/**
 * mkhalid1/claude-certification-study-notes (MIT, 12/7 blueprint): "Practice items" in docs/associate/0N-*.md.
 * The domain is the page (file N = domain DN). Each item: "### Item N", stem, "- A." options, then a <details>
 * block with "**Answer: X.**" + explanation and "- **A** is wrong because …" per distractor.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unwrapMd } from '../../import-ccar-f/lib/text.ts'
import { checkDraft, stripSelectMarker, type Draft, type SourceResult } from '../lib/model.ts'

export function parseMkh(root: string, files: string[]): SourceResult {
  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []
  for (const file of files) {
    const dom = /\/0([1-6])-/.exec(file)![1]!
    const lines = readFileSync(join(root, file), 'utf8').split('\n')
    type Cur = { n: number; stem: string[]; options: { id: string; text: string }[]; ans?: string[]; exp: string[]; rat: Record<string, string>; inDetails: boolean }
    let cur: Cur | undefined
    const flush = () => {
      if (!cur) return
      const { stem, count } = stripSelectMarker(unwrapMd(cur.stem))
      const d: Draft = {
        originalId: `domain ${dom} item ${cur.n}`,
        file,
        domainId: `D${dom}`,
        sourceTag: `12/7 domain page ${dom}`,
        type: 'single',
        selectCount: count,
        stem,
        options: cur.options,
        correctOptionIds: cur.ans ?? [],
        explanation: unwrapMd(cur.exp),
        optionRationales: cur.rat,
        notes: [],
        status: 'imported',
      }
      checkDraft(d)
      drafts.push(d)
      cur = undefined
    }
    for (const line of lines) {
      const h = /^### Item (\d+)\s*$/.exec(line)
      if (h) { flush(); cur = { n: Number(h[1]), stem: [], options: [], exp: [], rat: {}, inDetails: false }; continue }
      if (!cur) continue
      if (/^#{1,3} /.test(line)) { flush(); continue }
      if (/^<details>/.test(line)) { cur.inDetails = true; continue }
      if (/^<\/?summary>|^<summary>/.test(line)) continue
      if (/^<\/details>/.test(line)) { cur.inDetails = false; continue }
      if (!cur.inDetails) {
        const o = /^-\s+([A-E])\.\s+(.*)$/.exec(line)
        if (o) cur.options.push({ id: o[1]!, text: o[2]!.trim() })
        else if (!cur.options.length) cur.stem.push(line)
        continue
      }
      const a = /^\*\*Answers?:\s*([A-E](?:\s*(?:,|and)\s*[A-E])*)\.?\*\*\s*(.*)$/.exec(line)
      if (a) { cur.ans = a[1]!.split(/\s*(?:,|and)\s*/); cur.exp.push(a[2]!); continue }
      const r = /^-\s+\*\*([A-E])\*\*\s+(?:is|are)\s+(.*)$/.exec(line)
      if (r) { const t = r[2]!.trim(); cur.rat[r[1]!] = t.charAt(0).toUpperCase() + t.slice(1); continue }
      if (!Object.keys(cur.rat).length) cur.exp.push(line)
    }
    flush()
  }
  return { drafts, skipped }
}
