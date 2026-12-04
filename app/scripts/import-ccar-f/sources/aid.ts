/**
 * AidenHiew/ccar-f-claude-architect-mock-exams — 19 papers.
 * - 16 built papers: tutor/build/data/*.js (`const Q = [...]`, the builder's source of truth for tutor/mock-*.html)
 * - 3 early quizzes with no data file: tutor/mock-exam.html (`Q`), tutor/d3-exam-quiz-*.html and
 *   tutor/d4-exam-quiz-*.html (`QUIZ`)
 * All read as JS literals (never executed).
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { extractLiteral } from '../lib/js-literal.ts'
import { LETTERS, checkDraft, canonicalScenario, domainFromTask, type Draft, type SourceInfo, type SourceResult } from '../lib/model.ts'
import { htmlToMd } from '../lib/text.ts'

const SCENARIO_CODES: Record<string, string> = {
  cs: 'Customer Support Resolution Agent',
  ma: 'Multi-Agent Research System',
  cc: 'Code Generation with Claude Code',
  de: 'Structured Data Extraction',
  dp: 'Developer Productivity with Claude',
  ci: 'Claude Code for CI',
}

interface BuiltQ {
  id: string; ts: string; s?: string; q: string; o: string[]; a: number; why: string
  wrong?: Record<string, { trap?: string; text: string }>
}

export function parseAid(root: string, info: SourceInfo): SourceResult {
  const drafts: Draft[] = []
  const skipped: SourceResult['skipped'] = []

  // 1) Built papers
  const dataDir = 'tutor/build/data'
  const files = readdirSync(join(root, dataDir)).filter((f) => f.endsWith('.js')).sort()
  for (const f of files) {
    const file = `${dataDir}/${f}`
    const src = readFileSync(join(root, file), 'utf8')
    const meta = extractLiteral(src, 'META') as { key?: string } | undefined
    const paper = meta?.key ?? f.replace(/\.js$/, '')
    const qs = extractLiteral(src, 'Q') as unknown as BuiltQ[]
    for (const q of qs) {
      const unknown = new Set<string>()
      const notes: string[] = []
      const domainId = domainFromTask(q.ts)
      if (!domainId) notes.push(`unparsed task statement "${q.ts}"`)
      const scenarioLabel = q.s ? SCENARIO_CODES[q.s] : undefined
      if (q.s && !scenarioLabel) notes.push(`unknown scenario code "${q.s}"`)
      const rationales: Record<string, string> = {}
      for (const [k, v] of Object.entries(q.wrong ?? {})) rationales[k] = htmlToMd(v.text, unknown)
      const d: Draft = {
        originalId: `${paper}/${q.id}`,
        file,
        domainId: domainId ?? 'D1',
        ...(domainId ? { taskId: q.ts } : {}),
        scenarioId: canonicalScenario(scenarioLabel),
        type: 'single',
        selectCount: 1,
        stem: htmlToMd(q.q, unknown),
        options: q.o.map((t, i) => ({ id: LETTERS[i]!, text: htmlToMd(t, unknown) })),
        correctOptionIds: LETTERS[q.a] && q.a < q.o.length ? [LETTERS[q.a]!] : [],
        explanation: htmlToMd(q.why ?? '', unknown),
        optionRationales: rationales,
        notes,
        status: domainId ? 'imported' : 'needs-fix',
      }
      if (unknown.size) notes.push(`stripped HTML tags: ${[...unknown].join(',')}`)
      if (d.correctOptionIds.length === 0) { d.status = 'needs-fix'; notes.push(`answer index ${q.a} out of range`) }
      const correct = d.correctOptionIds[0]
      if (correct && rationales[correct]) notes.push(`source has a "wrong" rationale for the keyed answer ${correct}`)
      checkDraft(d)
      drafts.push(d)
    }
  }

  // 2) tutor/mock-exam.html — opts carry ok flags; domain is an index into its DOMAINS list (D1..D5)
  {
    const file = 'tutor/mock-exam.html'
    const src = readFileSync(join(root, file), 'utf8')
    const qs = extractLiteral(src, 'Q') as unknown as { d: number; stem: string; opts: { t: string; ok: boolean }[]; why: string }[]
    qs.forEach((q, i) => {
      const unknown = new Set<string>()
      const correct = q.opts.flatMap((o, oi) => (o.ok ? [LETTERS[oi]!] : []))
      const d: Draft = {
        originalId: `mock-exam/Q${i + 1}`,
        file,
        domainId: `D${q.d + 1}`,
        type: correct.length > 1 ? 'multiple' : 'single',
        selectCount: Math.max(1, correct.length),
        stem: htmlToMd(q.stem, unknown),
        options: q.opts.map((o, oi) => ({ id: LETTERS[oi]!, text: htmlToMd(o.t, unknown) })),
        correctOptionIds: correct,
        explanation: htmlToMd(q.why ?? '', unknown),
        notes: [],
        status: 'imported',
      }
      if (!/^D[1-5]$/.test(d.domainId)) { d.status = 'needs-fix'; d.notes.push(`bad domain index ${q.d}`); d.domainId = 'D1' }
      if (unknown.size) d.notes.push(`stripped HTML tags: ${[...unknown].join(',')}`)
      if (q.opts[0]?.ok) d.notes.push('source lists the keyed option first in every item of this paper; shuffle options when displaying')
      checkDraft(d)
      drafts.push(d)
    })
  }

  // 3) tutor/d3-exam-quiz-*.html, tutor/d4-exam-quiz-*.html — fb = why-correct + "<b>X</b> (trap): text" per distractor
  for (const f of readdirSync(join(root, 'tutor')).filter((x) => /^d\d-exam-quiz-.*\.html$/.test(x)).sort()) {
    const file = `tutor/${f}`
    const src = readFileSync(join(root, file), 'utf8')
    const qs = extractLiteral(src, 'QUIZ') as unknown as { ts: string; sc?: string; stem: string; opts: string[]; ok: number; fb: string }[]
    const paper = f.replace(/\.html$/, '')
    qs.forEach((q, i) => {
      const unknown = new Set<string>()
      const notes: string[] = []
      const fb = q.fb.replace(/<span class="cite">[\s\S]*?<\/span>/g, '')
      const segs = fb.split(/<br\s*\/?>/i)
      const why: string[] = []
      const rationales: Record<string, string> = {}
      for (const seg of segs) {
        const m = /^\s*<b>([A-J])<\/b>\s*(?:\([^)]*\))?\s*:?\s*([\s\S]*)$/.exec(seg)
        if (m) rationales[m[1]!] = htmlToMd(m[2]!, unknown)
        else if (seg.trim()) why.push(seg)
      }
      const domainId = domainFromTask(q.ts)
      if (!domainId) notes.push(`unparsed task statement "${q.ts}"`)
      const d: Draft = {
        originalId: `${paper}/Q${i + 1}`,
        file,
        domainId: domainId ?? 'D1',
        ...(domainId ? { taskId: q.ts } : {}),
        scenarioId: canonicalScenario(q.sc),
        type: 'single',
        selectCount: 1,
        stem: htmlToMd(q.stem, unknown),
        options: q.opts.map((t, oi) => ({ id: LETTERS[oi]!, text: htmlToMd(t, unknown) })),
        correctOptionIds: LETTERS[q.ok] && q.ok < q.opts.length ? [LETTERS[q.ok]!] : [],
        explanation: htmlToMd(why.join('<br>'), unknown),
        optionRationales: rationales,
        notes,
        status: domainId ? 'imported' : 'needs-fix',
      }
      if (q.sc && !d.scenarioId) notes.push(`unmapped scenario label "${q.sc}"`)
      if (unknown.size) notes.push(`stripped HTML tags: ${[...unknown].join(',')}`)
      checkDraft(d)
      drafts.push(d)
    })
  }

  return { info, drafts, skipped }
}
