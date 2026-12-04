/**
 * preporato/claude-certification-guide (MIT, 12/7 blueprint).
 * - practice/ccao-f.json: 30 items tagged d1–d6. The author writes the correct option(s) FIRST and shuffles at
 *   build time, and the explanation names options with {a}…{e} placeholders. We shuffle deterministically
 *   (seeded by the item) and resolve each placeholder to the option's own text, never to a letter.
 * - ccao-f/guide.md "Worked questions": 12 items with no domain tag (domain/task come from data/review.json).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unwrapMd } from '../../import-ccar-f/lib/text.ts'
import { LETTERS, checkDraft, seededShuffle, stripSelectMarker, type Draft, type SourceResult } from '../lib/model.ts'

interface PreQ { domain: string; stem: string; options: Record<string, string>; answer: string[]; explanation: string }

export function parsePre(root: string): SourceResult {
  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []

  {
    const file = 'practice/ccao-f.json'
    const qs = (JSON.parse(readFileSync(join(root, file), 'utf8')) as { questions: PreQ[] }).questions
    qs.forEach((q, i) => {
      const originalId = `practice #${i + 1}`
      const { stem, count } = stripSelectMarker(q.stem.trim())
      const keys = seededShuffle(Object.keys(q.options), `pre:${originalId}`)
      const letterOf = new Map(keys.map((k, j) => [k, LETTERS[j]!]))
      const quote = (k: string) => `“${q.options[k]!.trim().replace(/[.]$/, '')}”`
      const unresolved: string[] = []
      const explanation = q.explanation.replace(/\{([a-z])\}/g, (m, k: string) => {
        if (q.options[k] === undefined) { unresolved.push(m); return m }
        return quote(k)
      })
      const d: Draft = {
        originalId,
        file,
        domainId: /^d[1-6]$/.test(q.domain) ? q.domain.toUpperCase() : undefined,
        sourceTag: `12/7 domain ${q.domain}`,
        type: 'single',
        selectCount: count,
        stem,
        options: keys.map((k) => ({ id: letterOf.get(k)!, text: q.options[k]!.trim() })),
        correctOptionIds: q.answer.map((k) => letterOf.get(k) ?? `?${k}`).sort(),
        explanation,
        notes: [],
        status: 'imported',
      }
      if (unresolved.length) {
        d.status = 'needs-fix'
        d.notes.push(`unresolved placeholder(s) ${unresolved.join(',')}`)
      }
      checkDraft(d)
      drafts.push(d)
    })
  }

  {
    const file = 'ccao-f/guide.md'
    const lines = readFileSync(join(root, file), 'utf8').split('\n')
    const start = lines.findIndex((l) => /^## Worked questions/.test(l))
    const end = lines.findIndex((l, i) => i > start && /^## /.test(l))
    let cur: { n: number; stem: string[]; options: { id: string; text: string }[]; ans?: string[]; exp: string[] } | undefined
    const flush = () => {
      if (!cur) return
      const raw = unwrapMd(cur.stem)
      const { stem, count } = stripSelectMarker(raw)
      const d: Draft = {
        originalId: `guide Q${cur.n}`,
        file,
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
    for (const line of lines.slice(start + 1, end)) {
      const q = /^\*\*Q(\d+)\.(?:\s*(\(Select \w+\)))?\*\*\s*(.*)$/.exec(line)
      if (q) {
        flush()
        cur = { n: Number(q[1]), stem: [`${q[2] ? q[2] + ' ' : ''}${q[3]}`], options: [], exp: [] }
        continue
      }
      if (!cur) continue
      const o = /^-\s+([A-E])\)\s+(.*)$/.exec(line)
      if (o) { cur.options.push({ id: o[1]!, text: o[2]!.trim() }); continue }
      const a = /^\*\*Answer:\s*([A-E](?:\s*(?:,|and)\s*[A-E])*)\.\*\*\s*(.*)$/.exec(line)
      if (a) { cur.ans = a[1]!.split(/\s*(?:,|and)\s*/); cur.exp.push(a[2]!); continue }
      if (cur.ans) cur.exp.push(line)
      else if (!cur.options.length) cur.stem.push(line)
    }
    flush()
  }
  return { drafts, skipped }
}
