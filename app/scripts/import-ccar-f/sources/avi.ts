/**
 * avidevelops/claude-architect-exam-prep — Q&A in README.md (CC BY 4.0).
 * The README has no domain tags; domains come from contrib/expanded-counter-explanations.json
 * (a CC BY 4.0 community enrichment in the same repo), with a few overrides listed below.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkDraft, canonicalScenario, type Draft, type SourceInfo, type SourceResult } from '../lib/model.ts'
import { unwrapMd } from '../lib/text.ts'

/** Where the contrib file's domain clearly contradicts the exam guide's task statements. */
const DOMAIN_OVERRIDES: Record<string, { domainId: string; why: string }> = {
  Q19: { domainId: 'D2', why: 'exposing content catalogs as MCP Resources is task 2.4 (MCP server integration)' },
  Q24: { domainId: 'D1', why: 'parallel subagent spawning via multiple Task calls is task 1.3' },
}

type Section = 'none' | 'question' | 'options' | 'correct' | 'others' | 'note' | 'takeaway'

export function parseAvi(root: string, info: SourceInfo): SourceResult {
  const file = 'README.md'
  const lines = readFileSync(join(root, file), 'utf8').split('\n')
  const contrib = JSON.parse(readFileSync(join(root, 'contrib/expanded-counter-explanations.json'), 'utf8')) as {
    questions: { question_id: string; domain: string; correct_option: string }[]
  }
  const contribById = new Map(contrib.questions.map((q) => [q.question_id, q]))

  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []

  interface Block {
    qid: string
    title: string
    scenario?: string
    question: string[]
    options: { id: string; text: string }[]
    answerLine?: string
    correct: string[]
    others: string[]
    note: string[]
    takeaway: string[]
  }
  let b: Block | undefined
  let sec: Section = 'none'

  const flush = () => {
    if (!b) return
    const blk = b
    b = undefined
    const ansLetter = /Correct Answer:\s*([A-J])\b\s*[—–-]/.exec(blk.answerLine ?? '')?.[1]
    if (!blk.options.length) {
      skipped.push({ originalId: blk.qid, file, reason: 'no answer options in the source (free-response item)' })
      return
    }
    const notes: string[] = []
    let status: Draft['status'] = 'imported'
    const c = contribById.get(blk.qid)
    let domainId = c?.domain ?? ''
    if (DOMAIN_OVERRIDES[blk.qid]) {
      const o = DOMAIN_OVERRIDES[blk.qid]!
      notes.push(`domain overridden ${domainId}→${o.domainId}: ${o.why}`)
      domainId = o.domainId
    } else if (c) {
      notes.push('domain from contrib/expanded-counter-explanations.json (community enrichment), not the original author')
    }
    if (!/^D[1-5]$/.test(domainId)) {
      notes.push('no domain available; defaulted to D1')
      domainId = 'D1'
      status = 'needs-fix'
    }
    if (!ansLetter) {
      notes.push(`could not parse answer letter from "${blk.answerLine ?? ''}"`)
      status = 'needs-fix'
    }
    if (c && ansLetter && c.correct_option !== ansLetter) {
      status = 'needs-fix'
      notes.push(
        `answer disputed within the source: README keys ${ansLetter}, contrib JSON keys ${c.correct_option}`,
      )
    }
    if (blk.scenario && !canonicalScenario(blk.scenario)) notes.push(`source topic label (not an exam scenario): "${blk.scenario}"`)

    const rationales: Record<string, string> = {}
    for (const l of blk.others) {
      const m = /^-\s+\*\*([A-J])\)\*\*\s*(.*)$/.exec(l.trim())
      if (m) rationales[m[1]!] = m[2]!.trim()
      else if (l.trim()) {
        const last = Object.keys(rationales).pop()
        if (last) rationales[last] += ' ' + l.trim()
      }
    }
    const parts = [unwrapMd(blk.correct)]
    const note = unwrapMd(blk.note)
    if (note) parts.push(`**Real-World Note:** ${note}`)
    const take = unwrapMd(blk.takeaway).replace(/\s*---\s*$/, '')
    if (take) parts.push(`**Exam Takeaway:** ${take}`)

    const d: Draft = {
      originalId: blk.qid,
      file,
      domainId,
      scenarioId: canonicalScenario(blk.scenario),
      type: 'single',
      selectCount: 1,
      stem: unwrapMd(blk.question),
      options: blk.options,
      correctOptionIds: ansLetter ? [ansLetter] : [],
      explanation: parts.filter(Boolean).join('\n\n'),
      optionRationales: rationales,
      notes,
      status,
    }
    checkDraft(d)
    drafts.push(d)
  }

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '')
    const h = /^###\s+(Q\d+):\s*(.*)$/.exec(line)
    if (h) {
      flush()
      b = { qid: h[1]!, title: h[2]!, question: [], options: [], correct: [], others: [], note: [], takeaway: [] }
      sec = 'none'
      continue
    }
    if (!b) continue
    if (/^##\s/.test(line)) { flush(); continue }
    const sc = /^>\s*\*Scenario:\s*(.*?)\*\s*$/.exec(line)
    if (sc) { b.scenario = sc[1]; continue }
    if (/^\*\*Question:\*\*/.test(line)) { sec = 'question'; continue }
    if (/^\*\*Options:\*\*/.test(line)) { sec = 'options'; continue }
    if (/Correct Answer:/.test(line)) { b.answerLine = line; sec = 'none'; continue }
    if (/^\*\*Why this is correct:\*\*/.test(line)) { sec = 'correct'; continue }
    if (/^\*\*Why the others are weaker:\*\*/.test(line)) { sec = 'others'; continue }
    if (/^\*\*.*Real-World Note:\*\*/.test(line)) { sec = 'note'; continue }
    if (/^\*\*.*Exam Takeaway:\*\*/.test(line)) { sec = 'takeaway'; continue }
    if (line === '---') { sec = 'none'; continue }
    switch (sec) {
      case 'question': b.question.push(line); break
      case 'options': {
        const m = /^-\s+([A-J])\)\s+(.*)$/.exec(line.trim())
        if (m) b.options.push({ id: m[1]!, text: m[2]!.trim() })
        else if (line.trim() && b.options.length) b.options[b.options.length - 1]!.text += ' ' + line.trim()
        break
      }
      case 'correct': b.correct.push(line); break
      case 'others': b.others.push(line); break
      case 'note': b.note.push(line); break
      case 'takeaway': b.takeaway.push(line); break
      default: break
    }
  }
  flush()
  return { info, drafts, skipped }
}
