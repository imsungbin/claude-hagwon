/**
 * Amey-Thakur/CLAUDE-CERTIFICATIONS (MIT, v1.0 blueprint), associate-foundations/.
 * - practice-questions.md: 35 items, "**N. <v1.0 domain>.** stem", "- A." options, <details> rationale opening with "**X.**".
 * - mock-exam-1…3.md: 15 items each, "**N.** stem"; the "## Answer key" table gives "| N | X | <v1.0 domain> | Why |".
 * The markdown is the source of truth (the repo's question-bank.json mis-keys practice #5).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unwrapMd } from '../../import-ccar-f/lib/text.ts'
import { domainNumV10 } from '../lib/blueprint.ts'
import { checkDraft, stripSelectMarker, type Draft, type SourceResult } from '../lib/model.ts'

export function parseAme(root: string, files: string[]): SourceResult {
  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []

  for (const file of files) {
    const lines = readFileSync(join(root, file), 'utf8').split('\n')
    const practice = file.endsWith('practice-questions.md')
    const base = file.split('/').pop()!.replace(/\.md$/, '')
    const table = new Map<number, { ans: string[]; domain: string; why: string }>()
    if (!practice) {
      for (const line of lines) {
        const m = /^\|\s*(\d+)\s*\|\s*([A-E](?:\s*,\s*[A-E])*)\s*\|\s*([^|]+?)\s*\|\s*(.*?)\s*\|\s*$/.exec(line)
        if (m) table.set(Number(m[1]), { ans: m[2]!.split(/\s*,\s*/), domain: m[3]!, why: m[4]! })
      }
    }
    type Cur = { n: number; domain?: string; stem: string[]; options: { id: string; text: string }[]; ans?: string[]; exp: string[]; inDetails: boolean }
    let cur: Cur | undefined
    const flush = () => {
      if (!cur) return
      const t = table.get(cur.n)
      const domain = practice ? cur.domain : t?.domain
      const v10 = domain ? domainNumV10(domain) : undefined
      const { stem, count } = stripSelectMarker(unwrapMd(cur.stem))
      const d: Draft = {
        originalId: `${base} #${cur.n}`,
        file,
        v10,
        sourceTag: domain ? `v1.0 "${domain}"` : undefined,
        type: 'single',
        selectCount: count,
        stem,
        options: cur.options,
        correctOptionIds: (practice ? cur.ans : t?.ans) ?? [],
        explanation: practice ? unwrapMd(cur.exp) : (t?.why ?? ''),
        notes: [],
        status: 'imported',
      }
      if (domain && !v10) d.notes.push(`unrecognised v1.0 domain "${domain}"`)
      checkDraft(d)
      drafts.push(d)
      cur = undefined
    }
    for (const line of lines) {
      const q = practice ? /^\*\*(\d+)\.\s+([^*]+?)\.\*\*\s+(.*)$/.exec(line) : /^\*\*(\d+)\.\*\*\s+(.*)$/.exec(line)
      if (q) {
        flush()
        cur = practice
          ? { n: Number(q[1]), domain: q[2], stem: [q[3]!], options: [], exp: [], inDetails: false }
          : { n: Number(q[1]), stem: [q[2]!], options: [], exp: [], inDetails: false }
        continue
      }
      if (!cur) continue
      if (/^(## |---)/.test(line)) { flush(); continue }
      if (/^<details>/.test(line)) { cur.inDetails = true; continue }
      if (/^<\/details>/.test(line)) { cur.inDetails = false; continue }
      if (!cur.inDetails) {
        const o = /^-\s+([A-E])\.\s+(.*)$/.exec(line)
        if (o) cur.options.push({ id: o[1]!, text: o[2]!.trim() })
        else if (!cur.options.length) cur.stem.push(line)
        continue
      }
      if (!cur.ans) {
        const a = /^\*\*([A-E])\.\*\*\s*(.*)$/.exec(line)
        if (a) { cur.ans = [a[1]!]; cur.exp.push(a[2]!); continue }
        // practice #5 opens with the distractors ("**A** wastes … **B** aligns …, which is the tested judgment").
        if (/^\*\*[A-E]\*\*\s/.test(line)) {
          const keyed = /\*\*([A-E])\*\*[^*]*which is the tested judgment/.exec(line)
          cur.ans = keyed ? [keyed[1]!] : []
          cur.exp.push(line)
          continue
        }
      }
      cur.exp.push(line)
    }
    flush()
  }
  return { drafts, skipped }
}
