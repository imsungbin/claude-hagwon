/**
 * hamzafarooq/claude-certified-architect — practice-exam.html (DOMAINS[].qs) and quick-quiz.html (QUESTIONS).
 * Data is read as JS literals (never executed). Items the source itself marks "★ exact sample question"
 * are copies of the official exam guide's sample questions; they are reported as official-sample stems
 * and excluded by the importer (Anthropic content, not covered by this repo's MIT license).
 * cheat-sheet/sample-questions.md ("Official sample questions") is used only to build that exclusion list.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { extractLiteral } from '../lib/js-literal.ts'
import { LETTERS, checkDraft, canonicalScenario, type Draft, type SourceInfo, type SourceResult } from '../lib/model.ts'
import { htmlToMd } from '../lib/text.ts'

interface HamQ { scenario: string; q: string; opts: string[]; correct: number; exp: string; tag?: string }

/**
 * quick-quiz.html has no domain field. Domains for its items, assigned by the importer from the
 * exam guide's task statements (index in QUESTIONS → domain, task, reason).
 */
const QUICK_QUIZ_DOMAINS: Record<number, { domainId: string; taskId?: string }> = {
  0: { domainId: 'D5', taskId: '5.1' }, // lost-in-the-middle in aggregated subagent output
  1: { domainId: 'D1', taskId: '1.3' }, // parallel Task calls
  2: { domainId: 'D3', taskId: '3.6' }, // -p flag in CI
  3: { domainId: 'D4', taskId: '4.5' }, // batch API for which review mode
  4: { domainId: 'D4', taskId: '4.1' }, // false-positive rate in review
  5: { domainId: 'D1', taskId: '1.1' }, // agentic loop stop_reason
  6: { domainId: 'D1', taskId: '1.6' }, // multi-concern decomposition
  7: { domainId: 'D3', taskId: '3.2' }, // skill context: fork
  8: { domainId: 'D3', taskId: '3.1' }, // CLAUDE.md modular organisation
  9: { domainId: 'D2', taskId: '2.4' }, // GitHub MCP server config
}

export function parseHam(root: string, info: SourceInfo): SourceResult {
  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []
  const officialSampleStems: string[] = []

  // practice-exam.html
  {
    const file = 'practice-exam.html'
    const src = readFileSync(join(root, file), 'utf8')
    const domains = extractLiteral(src, 'DOMAINS') as unknown as { id: number; qs: HamQ[] }[]
    // Stems the author marks as exact official sample questions (marker comment precedes the item's q:).
    const markedStems = new Set<string>()
    const re = /★ exact sample question[^\n]*\n\s*q\s*:\s*/g
    let m: RegExpExecArray | null
    while ((m = re.exec(src))) {
      const lit = extractLiteral(`const X = ${src.slice(m.index + m[0].length, m.index + m[0].length + 5000)}`, 'X')
      if (typeof lit === 'string') markedStems.add(lit)
    }
    for (const d of domains) {
      d.qs.forEach((q, i) => {
        const originalId = `practice-exam D${d.id} #${i + 1}`
        if (markedStems.has(q.q)) {
          officialSampleStems.push(htmlToMd(q.q))
          skipped.push({ originalId, file, reason: 'marked by the source as an exact official exam-guide sample question' })
          return
        }
        drafts.push(build(q, originalId, file, `D${d.id}`))
      })
    }
  }

  // quick-quiz.html
  {
    const file = 'quick-quiz.html'
    const src = readFileSync(join(root, file), 'utf8')
    const qs = extractLiteral(src, 'QUESTIONS') as unknown as HamQ[]
    qs.forEach((q, i) => {
      const dom = QUICK_QUIZ_DOMAINS[i]
      const d = build(q, `quick-quiz #${i + 1}`, file, dom?.domainId ?? 'D1', dom?.taskId)
      d.notes.push(dom ? 'domain/task assigned by importer (source has none)' : 'no domain in source; defaulted to D1')
      if (!dom) d.status = 'needs-fix'
      drafts.push(d)
    })
  }

  // cheat-sheet/sample-questions.md — stems only, for the exclusion list.
  {
    const md = readFileSync(join(root, 'cheat-sheet/sample-questions.md'), 'utf8')
    for (const para of md.split(/\n\s*\n/)) {
      const t = para.replace(/\s+/g, ' ').trim()
      if (t.length > 120 && /\?|:$/.test(t)) officialSampleStems.push(t)
    }
  }

  return { info, drafts, skipped, officialSampleStems }
}

function build(q: HamQ, originalId: string, file: string, domainId: string, taskId?: string): Draft {
  const unknown = new Set<string>()
  const d: Draft = {
    originalId,
    file,
    domainId,
    ...(taskId ? { taskId } : {}),
    scenarioId: canonicalScenario(q.scenario),
    type: 'single',
    selectCount: 1,
    stem: htmlToMd(q.q, unknown),
    options: q.opts.map((t, i) => ({ id: LETTERS[i]!, text: htmlToMd(t, unknown) })),
    correctOptionIds: typeof q.correct === 'number' && LETTERS[q.correct] ? [LETTERS[q.correct]!] : [],
    explanation: htmlToMd(q.exp ?? '', unknown),
    notes: [],
    status: 'imported',
  }
  if (q.scenario && !d.scenarioId) d.notes.push(`unmapped scenario label "${q.scenario}"`)
  if (unknown.size) d.notes.push(`stripped HTML tags: ${[...unknown].join(',')}`)
  if (typeof q.correct !== 'number' || q.correct >= q.opts.length) {
    d.status = 'needs-fix'
    d.notes.push(`answer index ${String(q.correct)} out of range for ${q.opts.length} options`)
  }
  checkDraft(d)
  return d
}
