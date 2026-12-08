/**
 * chitboon/ccao-f-field-guide (CC BY 4.0, v1.0 blueprint).
 * - practice/mock-exam-60.md + mock-exam-60-key.md: 60 items; each key entry gives the answer letters, domain number, task wording and rationale.
 * - practice/frameworks.md: 28 AI Fluency framework items ("**N.** `[tag]` stem", <details> "**X.** rationale").
 * - practice/sequencing.md: 18 ordering items (numbered activities in the stem, five orderings on one line).
 * The "> *Multi-response discipline:* …" study tips after some key entries are not part of the rationale and are dropped.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unwrapMd } from '../../import-ccar-f/lib/text.ts'
import { checkDraft, stripSelectMarker, type Draft, type SourceResult } from '../lib/model.ts'

const ANS = /^([A-F](?:\s*,\s*[A-F])*)$/

export function parseChi(root: string): SourceResult {
  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []

  // ── mock exam ──
  {
    const file = 'practice/mock-exam-60.md'
    const keyFile = 'practice/mock-exam-60-key.md'
    const key = new Map<number, { ans: string[]; dom: number; task: string; text: string[] }>()
    let k: { n: number; text: string[] } | undefined
    for (const line of readFileSync(join(root, keyFile), 'utf8').split('\n')) {
      const m = /^\*\*(\d+)\.\s*([A-F](?:\s*,\s*[A-F])*)\*\*\s*[—–-]\s*D(\d),\s*(.*)$/.exec(line)
      if (m) {
        const rest = m[4]!
        // The first italic span contains the task wording.
        const t = /^\*([^*]+)\*(.*?)\.\s+(.*)$/.exec(rest)
        k = { n: Number(m[1]), text: [] }
        key.set(k.n, { ans: m[2]!.split(/\s*,\s*/), dom: Number(m[3]), task: t ? t[1]! + t[2]! : '', text: k.text })
        k.text.push(t ? t[3]! : rest)
        continue
      }
      if (!k) continue
      if (/^(#|---)/.test(line)) { k = undefined; continue }
      if (/^>/.test(line)) continue
      k.text.push(line)
    }
    const lines = readFileSync(join(root, file), 'utf8').split('\n')
    let cur: { n: number; stem: string[]; options: { id: string; text: string }[] } | undefined
    const flush = () => {
      if (!cur) return
      const kk = key.get(cur.n)
      const { stem, count } = stripSelectMarker(unwrapMd(cur.stem))
      const d: Draft = {
        originalId: `mock-exam-60 #${cur.n}`,
        file,
        v10: kk?.dom,
        sourceTag: kk ? `v1.0 D${kk.dom}, "${kk.task}"` : undefined,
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
      checkDraft(d)
      drafts.push(d)
      cur = undefined
    }
    for (const line of lines) {
      const q = /^\*\*(\d+)\.\*\*\s+(.*)$/.exec(line)
      if (q) { flush(); cur = { n: Number(q[1]), stem: [q[2]!], options: [] }; continue }
      if (!cur) continue
      if (/^(---|#)/.test(line)) { flush(); continue }
      const o = /^([A-F])\.\s+(.*)$/.exec(line)
      if (o) cur.options.push({ id: o[1]!, text: o[2]!.trim() })
      else if (!cur.options.length) cur.stem.push(line)
      else if (line.trim()) cur.options[cur.options.length - 1]!.text += ' ' + line.trim()
    }
    flush()
  }

  // ── frameworks + sequencing ──
  for (const [file, kind] of [['practice/frameworks.md', 'frameworks'], ['practice/sequencing.md', 'sequencing']] as const) {
    const lines = readFileSync(join(root, file), 'utf8').split('\n')
    type Cur = { n: number; tag?: string; stem: string[]; options: { id: string; text: string }[]; ans?: string[]; exp: string[]; inDetails: boolean }
    let cur: Cur | undefined
    const flush = () => {
      if (!cur) return
      const { stem, count } = stripSelectMarker(unwrapMd(cur.stem))
      const d: Draft = {
        originalId: `${kind} #${cur.n}`,
        file,
        sourceTag: `untagged (${kind} set${cur.tag ? `, source label ${cur.tag}` : ''})`,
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
    for (const line of lines) {
      const q = /^\*\*(\d+)\.\*\*\s+(?:`(\[[^\]]+\])`\s+)?(.*)$/.exec(line)
      if (q) { flush(); cur = { n: Number(q[1]), tag: q[2], stem: [q[3]!], options: [], exp: [], inDetails: false }; continue }
      if (!cur) continue
      if (/^---\s*$/.test(line) && !cur.inDetails) { flush(); continue }
      if (/^<details>/.test(line)) { cur.inDetails = true; continue }
      if (/^<\/details>/.test(line)) { cur.inDetails = false; continue }
      if (!cur.inDetails) {
        if (kind === 'sequencing' && /^A\.\s.*·\s*B\./.test(line)) {
          for (const part of line.split(/\s+·\s+/)) {
            const o = /^([A-F])\.\s+(.*)$/.exec(part.trim())
            if (o) cur.options.push({ id: o[1]!, text: o[2]!.trim() })
          }
          continue
        }
        const o = kind === 'frameworks' ? /^([A-F])\.\s+(.*)$/.exec(line) : null
        if (o) cur.options.push({ id: o[1]!, text: o[2]!.trim() })
        else if (!cur.options.length) cur.stem.push(line)
        continue
      }
      if (!cur.ans) {
        // Frameworks give the answer letter alone. Sequencing adds the ordered numbers.
        const a = /^\*\*([A-F](?:\s*,\s*[A-F])*)\.\*\*\s*(.*)$/.exec(line) ?? /^\*\*([A-F])\s*[—–-]\s*[\d,\s]+\.?\*\*\s*(.*)$/.exec(line)
        if (a && ANS.test(a[1]!)) { cur.ans = a[1]!.split(/\s*,\s*/); if (a[2]) cur.exp.push(a[2]); continue }
      }
      if (cur.ans) cur.exp.push(line)
    }
    flush()
  }
  return { drafts, skipped }
}
