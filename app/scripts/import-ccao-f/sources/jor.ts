/**
 * JordiiSM/claude-certified-associate-practice-questions (CC BY 4.0, 12/7 blueprint): 10 items in README.md.
 * Each: "### Question N", "*Domain: <12/7 domain name>*", stem, "- **A.**" options, then <details> with
 * "**Correct answer: X**", a short explanation and a "References:" list (kept in the explanation as Markdown).
 * The app's Markdown subset has no links, so "[title](url)" becomes "title (url)".
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unwrapMd } from '../../import-ccar-f/lib/text.ts'
import { domainId1207 } from '../lib/blueprint.ts'
import { checkDraft, stripSelectMarker, type Draft, type SourceResult } from '../lib/model.ts'

export function parseJor(root: string): SourceResult {
  const file = 'README.md'
  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []
  const lines = readFileSync(join(root, file), 'utf8').split('\n')
  type Cur = { n: number; domain?: string; stem: string[]; options: { id: string; text: string }[]; ans?: string[]; exp: string[]; inDetails: boolean }
  let cur: Cur | undefined
  const flush = () => {
    if (!cur) return
    const { stem, count } = stripSelectMarker(unwrapMd(cur.stem))
    const d: Draft = {
      originalId: `Question ${cur.n}`,
      file,
      domainId: cur.domain ? domainId1207(cur.domain) : undefined,
      sourceTag: `12/7 domain "${cur.domain ?? ''}"`,
      type: 'single',
      selectCount: count,
      stem,
      options: cur.options,
      correctOptionIds: cur.ans ?? [],
      explanation: unwrapMd(cur.exp).replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1 ($2)'),
      notes: [],
      status: 'imported',
    }
    checkDraft(d)
    drafts.push(d)
    cur = undefined
  }
  for (const line of lines) {
    const h = /^### Question (\d+)\s*$/.exec(line)
    if (h) { flush(); cur = { n: Number(h[1]), stem: [], options: [], exp: [], inDetails: false }; continue }
    if (!cur) continue
    if (/^## /.test(line)) { flush(); continue }
    const dm = /^\*Domain:\s*(.+?)\*\s*$/.exec(line)
    if (dm) { cur.domain = dm[1]; continue }
    if (/^<details>/.test(line)) { cur.inDetails = true; continue }
    if (/^<summary>/.test(line)) continue
    if (/^<\/details>/.test(line)) { cur.inDetails = false; continue }
    if (!cur.inDetails) {
      const o = /^-\s+\*\*([A-E])\.\*\*\s+(.*)$/.exec(line)
      if (o) cur.options.push({ id: o[1]!, text: o[2]!.trim() })
      else if (!cur.options.length) cur.stem.push(line)
      continue
    }
    const a = /^\*\*Correct answers?:\s*([A-E](?:\s*(?:,|and)\s*[A-E])*)\*\*\s*$/.exec(line)
    if (a) { cur.ans = a[1]!.split(/\s*(?:,|and)\s*/); continue }
    cur.exp.push(line)
  }
  flush()
  return { drafts, skipped }
}
