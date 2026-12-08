/**
 * raybeecham/claude-certified-associate-foundations (MIT, v1.0 blueprint): practice-exam-03 (60 items, blueprint-weighted).
 * Questions: "### N. [**Select two.**] stem" + "- **A.** option". Answer headings give the letters and v1.0 domain name, followed by the rationale.
 * data/questions.json and practice-exam-01/-02 (the same 56 module-quiz items, API/engineering-heavy) are not imported.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unwrapMd } from '../../import-ccar-f/lib/text.ts'
import { domainNumV10 } from '../lib/blueprint.ts'
import { checkDraft, stripSelectMarker, type Draft, type SourceResult } from '../lib/model.ts'

export function parseRay(root: string, files: string[]): SourceResult {
  const [file, keyFile] = files as [string, string]
  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []

  const key = new Map<number, { ans: string[]; domain: string; text: string[] }>()
  let k: { text: string[] } | undefined
  for (const line of readFileSync(join(root, keyFile), 'utf8').split('\n')) {
    const m = /^### (\d+)\.\s+\*\*([A-E](?:(?:,\s*|\s+|,?\s*and\s+)[A-E])*)\s*[—–-]\s*(.+?)\*\*\s*$/.exec(line)
    if (m) {
      k = { text: [] }
      key.set(Number(m[1]), { ans: m[2]!.split(/,?\s*and\s+|,\s*|\s+/).filter(Boolean), domain: m[3]!, text: k.text })
      continue
    }
    if (!k) continue
    if (/^(#|---)/.test(line)) { k = undefined; continue }
    k.text.push(line)
  }

  let cur: { n: number; stem: string[]; options: { id: string; text: string }[] } | undefined
  const flush = () => {
    if (!cur) return
    const kk = key.get(cur.n)
    const { stem, count } = stripSelectMarker(unwrapMd(cur.stem))
    const v10 = kk ? domainNumV10(kk.domain) : undefined
    const d: Draft = {
      originalId: `practice-exam-03 #${cur.n}`,
      file,
      v10,
      sourceTag: kk ? `v1.0 "${kk.domain}"` : undefined,
      type: 'single',
      selectCount: count,
      stem,
      options: cur.options,
      correctOptionIds: kk?.ans ?? [],
      explanation: kk ? unwrapMd(kk.text) : '',
      notes: [],
      status: 'imported',
    }
    if (!kk) { d.status = 'needs-fix'; d.notes.push('no answer-key entry') }
    else if (!v10) d.notes.push(`unrecognised v1.0 domain "${kk.domain}"`)
    checkDraft(d)
    drafts.push(d)
    cur = undefined
  }
  for (const line of readFileSync(join(root, file), 'utf8').split('\n')) {
    const q = /^### (\d+)\.\s+(.*)$/.exec(line)
    if (q) { flush(); cur = { n: Number(q[1]), stem: [q[2]!], options: [] }; continue }
    if (!cur) continue
    if (/^(## |---)/.test(line)) { flush(); continue }
    const o = /^-\s+\*\*([A-E])\.\*\*\s+(.*)$/.exec(line)
    if (o) cur.options.push({ id: o[1]!, text: o[2]!.trim() })
    else if (!cur.options.length) cur.stem.push(line)
  }
  flush()
  return { drafts, skipped }
}
