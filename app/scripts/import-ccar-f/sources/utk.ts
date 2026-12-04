/**
 * utkarsh1agarwal/claude-architect-exam-guide — Foundations mock exams 1–6 (Markdown).
 * Questions: mock-exam/exam-N-questions.md, answer key + domain tags: mock-exam/exam-N-answers.md.
 * The Professional (CCAR-P) exams under professional/ are out of scope.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkDraft, canonicalScenario, type Draft, type SourceInfo, type SourceResult } from '../lib/model.ts'

const Q_RE = /^\*\*Q?(\d+)\.(?:\s*\((Select|Choose) (TWO|THREE|2|3)\))?\*\*\s*(.*)$/i
const OPT_RE = /^\s*-\s+([A-J])\)\s+(.*)$/
const ANS_RE = /^\*\*Q?(\d+)\.\s*Answer:\s*([A-J](?:\s*(?:,|and)\s*[A-J])*)\*\*\s*\*\(([^)]*)\)\*\s*[—–-]\s*(.*)$/
const SCEN_RE = /^##\s+Scenario\s+\d+:\s*(.+?)(?:\s*\(Items?[^)]*\))?\s*$/

const COUNT: Record<string, number> = { two: 2, three: 3, '2': 2, '3': 3 }

export function parseUtk(root: string, info: SourceInfo): SourceResult {
  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []

  for (let exam = 1; exam <= 6; exam++) {
    const qFile = `mock-exam/exam-${exam}-questions.md`
    const aFile = `mock-exam/exam-${exam}-answers.md`
    const qLines = readFileSync(join(root, qFile), 'utf8').split('\n')
    const aLines = readFileSync(join(root, aFile), 'utf8').split('\n')

    // Answer key
    const answers = new Map<number, { letters: string[]; domains: string[]; text: string; scenario?: string }>()
    let aScenario: string | undefined
    for (let i = 0; i < aLines.length; i++) {
      const line = aLines[i] ?? ''
      const sm = SCEN_RE.exec(line)
      if (sm) { aScenario = sm[1]; continue }
      const m = ANS_RE.exec(line)
      if (!m) continue
      let text = m[4] ?? ''
      // continuation lines (none expected, but be safe)
      for (let j = i + 1; j < aLines.length; j++) {
        const nxt = aLines[j] ?? ''
        if (!nxt.trim() || nxt.startsWith('**') || nxt.startsWith('#') || nxt.startsWith('---')) break
        text += ' ' + nxt.trim()
      }
      answers.set(Number(m[1]), {
        letters: (m[2] ?? '').split(/\s*(?:,|and)\s*/).filter(Boolean),
        domains: (m[3] ?? '').split(/[,/]\s*/).map((s) => s.trim()).filter(Boolean),
        text: text.trim(),
        scenario: aScenario,
      })
    }

    // Questions
    let scenario: string | undefined
    let cur: { n: number; stem: string[]; selectTag?: string; options: { id: string; text: string }[]; scenario?: string } | undefined
    const flush = () => {
      if (!cur) return
      const ans = answers.get(cur.n)
      const originalId = `exam-${exam}#${cur.n}`
      if (!ans) {
        skipped.push({ originalId, file: qFile, reason: 'no answer-key entry' })
        cur = undefined
        return
      }
      const notes: string[] = []
      const primary = ans.domains[0] ?? ''
      if (!/^D[1-5]$/.test(primary)) notes.push(`unparsed domain tag "${ans.domains.join(', ')}"`)
      if (ans.domains.length > 1) notes.push(`source tags multiple domains (${ans.domains.join(', ')}); first used`)
      if (cur.scenario && ans.scenario && cur.scenario !== ans.scenario) notes.push('scenario heading differs between question and answer files')
      const selectCount = cur.selectTag ? (COUNT[cur.selectTag.toLowerCase()] ?? 1) : ans.letters.length
      if (!cur.selectTag && ans.letters.length > 1) notes.push('multiple-response item without a "(Select N)" marker in the stem')
      const d: Draft = {
        originalId,
        file: qFile,
        domainId: /^D[1-5]$/.test(primary) ? primary : 'D1',
        scenarioId: canonicalScenario(cur.scenario),
        type: selectCount > 1 ? 'multiple' : 'single',
        selectCount,
        stem: cur.stem.join(' ').trim(),
        options: cur.options,
        correctOptionIds: ans.letters,
        explanation: ans.text,
        notes,
        status: /^D[1-5]$/.test(primary) ? 'imported' : 'needs-fix',
      }
      if (cur.scenario && !d.scenarioId) d.notes.push(`unmapped scenario label "${cur.scenario}"`)
      checkDraft(d)
      drafts.push(d)
      cur = undefined
    }

    for (const line of qLines) {
      const sm = SCEN_RE.exec(line)
      if (sm) { flush(); scenario = sm[1]; continue }
      const qm = Q_RE.exec(line)
      if (qm) {
        flush()
        cur = { n: Number(qm[1]), stem: [qm[4] ?? ''], selectTag: qm[3], options: [], scenario }
        continue
      }
      if (!cur) continue
      const om = OPT_RE.exec(line)
      if (om) { cur.options.push({ id: om[1] ?? '', text: (om[2] ?? '').trim() }); continue }
      if (/^(#|---|\*End of|<!--)/.test(line)) { flush(); continue }
      if (line.trim()) {
        if (cur.options.length) {
          const last = cur.options[cur.options.length - 1]
          if (last) last.text += ' ' + line.trim()
        } else cur.stem.push(line.trim())
      }
    }
    flush()
  }
  return { info, drafts, skipped }
}
