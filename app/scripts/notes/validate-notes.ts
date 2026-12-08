/**
 * Validate concept notes against the format in app/scripts/notes/README.md ("Concept notes").
 *
 *   node app/scripts/notes/validate-notes.ts [--self-test] [note.md ...]
 *
 * With no file arguments it checks app/src/content/<exam>/notes/<taskId>.<locale>.md for both locales of every exam and
 * reports which tasks in tasks.json have no note yet (reported, not a failure). Needs no docs cache:
 * fact markers are checked against the ledgers in app/scripts/notes/ledger/. Exits 1 on any failure.
 *
 * parseNote() and validateNote() are exported so the app or tests can reuse the logic.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { checkCommitted, DEFAULT_FULL, DEFAULT_OUT, fullExists } from './publish-ledger.ts'
import { isOfficialUrl } from '../../src/lib/refs.ts'
import { NOTE_HEADINGS, NOTE_LOCALES, type NoteLocale } from '../../src/notes/format.ts'

const HERE = import.meta.dirname
const APP = resolve(HERE, '../..')
const LEDGER_DIR = join(HERE, 'ledger')
const CONTENT_DIR = join(APP, 'src/content')

// ── limits (keep in sync with README "Concept notes") ──────────────────────
const KO_LIMITS = {
  title: 20,
  summary: 60,
  summarySentences: 2,
  refs: [3, 5],
  ask: { items: [2, 4], chars: 50 },
  concept: { subs: [2, 4], blocks: [1, 3], listItems: 4, total: [500, 1100], codeLines: 12, codeCols: 40, codeBlocks: 1 },
  pitfalls: { items: [3, 5], chars: 120 },
  guide: { items: [1, 3], chars: 160 },
  body: [1100, 2300],
} as const

// English uses more characters for the same short reading; structural limits stay shared.
const EN_LIMITS = {
  ...KO_LIMITS,
  title: 60,
  summary: 160,
  ask: { ...KO_LIMITS.ask, chars: 100 },
  concept: { ...KO_LIMITS.concept, total: [900, 2300] },
  pitfalls: { ...KO_LIMITS.pitfalls, chars: 240 },
  guide: { ...KO_LIMITS.guide, chars: 360 },
  body: [1700, 4600],
} as const
const [H_ASK, H_CONCEPT, H_PITFALL, H_GUIDE] = NOTE_HEADINGS.ko
const EXAM_CLAIMS = ['시험은 ', '시험이 기대', '시험에서는 ', '시험 답', '시험 기준', '정답은 가이드']
const EN_EXAM_CLAIMS = /\b(?:the (?:real |actual )?exam (?:tests?|expects?|requires?|asks?|follows?|uses?|keys?)|(?:the )?(?:exam(?:'s)? )?answer key (?:is|follows|uses)|on the (?:real |actual )?exam)\b/i
const GUIDE_HOST = 'cc.sj-cdn.net'
const FRAME_PHRASES = ['가이드는', '가이드도', '가이드 기준', '문서는', '문서도', '문서에는']
const FRAME_MAX = 6
const FM_KEYS = ['exam', 'task', 'title', 'summary', 'refs']
const EXAMS = ['CCAR-F', 'CCAO-F']

// ── types ──────────────────────────────────────────────────────────────────
export interface Issue { line: number; rule: string; message: string }
export interface Marker { ids: string[]; line: number; raw: string }
export interface Item { line: number; raw: string }
export interface Block {
  kind: 'paragraph' | 'list' | 'code'
  line: number
  /** paragraph: joined text; list: items joined; code: the code lines joined by \n */
  raw: string
  items: Item[]
  codeLines: string[]
}
export interface Heading { level: number; title: string; line: number }
export interface Sub { heading: Heading; blocks: Block[] }
export interface Section { heading: Heading; blocks: Block[]; subs: Sub[] }
export interface Ref { url: string; title: string; line: number }
export interface Frontmatter {
  /** key -> raw string value (refs excluded) */
  values: Record<string, { value: string; line: number }>
  refs: Ref[]
  refsLine: number
  keys: string[]
}
export interface Note {
  frontmatter: Frontmatter | undefined
  /** 1-based line number of the first body line */
  bodyStart: number
  headings: Heading[]
  sections: Section[]
  /** body lines outside code fences, with line numbers */
  lines: { line: number; text: string; inFence: boolean }[]
  parseIssues: Issue[]
}

// ── text helpers ───────────────────────────────────────────────────────────
const MARKER_TAIL = /\s*\{([^{}]*)\}\s*$/
const INLINE_CODE = /`[^`]*`/g

/** Raw text without the trailing fact marker, backticks, bold marks and link syntax (what a reader counts). */
export function plain(raw: string): string {
  return raw
    .replace(/(`[^`]*`)|\s*\{[^{}]*\}/g, (_m, code?: string) => code ?? '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`/g, '')
    .replace(/\*\*/g, '')
    .trim()
}
const noCode = (s: string) => s.replace(INLINE_CODE, '')
const len = (s: string) => [...s].length

export function extractMarker(raw: string, line: number): { marker?: Marker; rest: string } {
  const m = raw.match(MARKER_TAIL)
  if (!m) return { rest: raw }
  return { marker: { ids: m[1].trim().split(/\s+/).filter(Boolean), line, raw: m[0].trim() }, rest: raw.slice(0, m.index) }
}

// ── parser ─────────────────────────────────────────────────────────────────
function unquote(v: string): string {
  const t = v.trim()
  const q = t.match(/^(["'])(.*)\1$/)
  return q ? q[2] : t
}

function parseFrontmatter(lines: string[], issues: Issue[]): { fm?: Frontmatter; end: number } {
  if (lines[0]?.trim() !== '---') {
    issues.push({ line: 1, rule: 'fm-missing', message: 'file must start with a "---" frontmatter block' })
    return { end: 0 }
  }
  let end = -1
  for (let i = 1; i < lines.length; i++) if (lines[i].trim() === '---') { end = i; break }
  if (end < 0) {
    issues.push({ line: 1, rule: 'fm-missing', message: 'frontmatter block is not closed with "---"' })
    return { end: 0 }
  }
  const fm: Frontmatter = { values: {}, refs: [], refsLine: 0, keys: [] }
  let inRefs = false
  let cur: Ref | undefined
  for (let i = 1; i < end; i++) {
    const text = lines[i]
    const ln = i + 1
    if (!text.trim() || text.trim().startsWith('#')) continue
    const top = text.match(/^([A-Za-z_]+):(?:\s+(.*))?$/)
    if (top) {
      inRefs = false
      const [, key, val = ''] = top
      if (fm.keys.includes(key)) issues.push({ line: ln, rule: 'fm-keys', message: `duplicate key "${key}"` })
      fm.keys.push(key)
      if (key === 'refs') { inRefs = true; fm.refsLine = ln; if (val.trim()) issues.push({ line: ln, rule: 'fm-refs', message: 'refs must be a list of url/title items' }) }
      else fm.values[key] = { value: unquote(val), line: ln }
      continue
    }
    if (inRefs) {
      const item = text.match(/^\s+-\s+(url|title):\s*(.*)$/)
      const cont = text.match(/^\s+(url|title):\s*(.*)$/)
      const hit = item ?? cont
      if (hit) {
        const [, k, v] = hit
        if (item) { cur = { url: '', title: '', line: ln }; fm.refs.push(cur) }
        if (!cur) { issues.push({ line: ln, rule: 'fm-refs', message: 'ref field outside a list item' }); continue }
        if (k === 'url') cur.url = unquote(v); else cur.title = unquote(v)
        continue
      }
    }
    issues.push({ line: ln, rule: 'fm-syntax', message: `cannot parse frontmatter line: ${text.trim()}` })
  }
  return { fm, end: end + 1 }
}

/** Parse a note (frontmatter, headings, sections, blocks, lines). Never throws; structural problems land in parseIssues. */
export function parseNote(text: string): Note {
  const all = text.replace(/\r\n/g, '\n').split('\n')
  const parseIssues: Issue[] = []
  const { fm, end } = parseFrontmatter(all, parseIssues)
  const note: Note = { frontmatter: fm, bodyStart: end + 1, headings: [], sections: [], lines: [], parseIssues }

  let section: Section | undefined
  let sub: Sub | undefined
  let para: Block | undefined
  let list: Block | undefined
  let code: Block | undefined

  const container = (): Block[] | undefined => (sub ? sub.blocks : section?.blocks)
  const place = (b: Block) => {
    const c = container()
    if (c) c.push(b)
    else parseIssues.push({ line: b.line, rule: 'heading-order', message: 'content before the first "##" heading' })
  }

  for (let i = end; i < all.length; i++) {
    const t = all[i]
    const ln = i + 1
    if (/^\s*```/.test(t)) {
      if (code) { code = undefined; note.lines.push({ line: ln, text: t, inFence: true }) }
      else {
        para = list = undefined
        code = { kind: 'code', line: ln, raw: '', items: [], codeLines: [] }
        place(code)
        note.lines.push({ line: ln, text: t, inFence: true })
      }
      continue
    }
    if (code) { code.codeLines.push(t); code.raw = code.codeLines.join('\n'); note.lines.push({ line: ln, text: t, inFence: true }); continue }
    note.lines.push({ line: ln, text: t, inFence: false })

    const h = t.match(/^(#{1,6})\s+(.*?)\s*$/)
    if (h) {
      para = list = undefined
      const heading: Heading = { level: h[1].length, title: h[2], line: ln }
      note.headings.push(heading)
      if (heading.level === 2) { section = { heading, blocks: [], subs: [] }; sub = undefined; note.sections.push(section) }
      else if (heading.level === 3) {
        if (section) { sub = { heading, blocks: [] }; section.subs.push(sub) }
        else parseIssues.push({ line: ln, rule: 'heading-order', message: '"###" before any "##" section' })
      }
      continue
    }
    if (!t.trim()) { para = undefined; continue }
    const bullet = t.match(/^\s*[-*+]\s+(.*)$/)
    if (bullet) {
      para = undefined
      if (!list) { list = { kind: 'list', line: ln, raw: '', items: [], codeLines: [] }; place(list) }
      list.items.push({ line: ln, raw: bullet[1] })
      list.raw = list.items.map((x) => x.raw).join(' ')
      continue
    }
    // continuation of a list item (indented) or paragraph text
    if (list && /^\s+\S/.test(t)) {
      const last = list.items[list.items.length - 1]
      last.raw += ' ' + t.trim()
      list.raw = list.items.map((x) => x.raw).join(' ')
      continue
    }
    list = undefined
    if (para) { para.raw += ' ' + t.trim(); continue }
    para = { kind: 'paragraph', line: ln, raw: t.trim(), items: [], codeLines: [] }
    place(para)
  }
  if (code) parseIssues.push({ line: code.line, rule: 'code-fence', message: 'code fence is never closed' })
  return note
}

// ── context (tasks and ledgers) ────────────────────────────────────────────
export interface LedgerInfo { facts: Set<string>; urls: Set<string>; /** facts whose url is on the exam-guide host */ guide: Set<string> }
export interface Context {
  /** exam code -> task ids */
  tasks: Record<string, Set<string>>
  ledger: (exam: string, taskId: string) => LedgerInfo | undefined
}

export function urlKey(url: string): string {
  return url.trim().replace(/#.*$/, '').replace(/\/+$/, '').replace(/\.md$/, '')
}

export function loadContext(): Context {
  const raw = JSON.parse(readFileSync(join(HERE, 'tasks.json'), 'utf8')) as Record<string, unknown>
  const tasks: Record<string, Set<string>> = {}
  for (const exam of EXAMS) tasks[exam] = new Set(((raw[exam] ?? []) as { id: string }[]).map((t) => t.id))
  const cache = new Map<string, LedgerInfo | undefined>()
  return {
    tasks,
    ledger(exam, taskId) {
      const key = `${exam}/${taskId}`
      if (cache.has(key)) return cache.get(key)
      const file = join(LEDGER_DIR, exam.toLowerCase(), `${taskId}.json`)
      let info: LedgerInfo | undefined
      if (existsSync(file)) {
        try {
          const d = JSON.parse(readFileSync(file, 'utf8')) as { facts?: { id: string; url?: string }[]; reading?: { url?: string }[] }
          const urls = new Set<string>()
          for (const f of d.facts ?? []) if (f.url) urls.add(urlKey(f.url))
          for (const r of d.reading ?? []) if (r.url) urls.add(urlKey(r.url))
          const guide = new Set((d.facts ?? []).filter((f) => { try { return new URL(f.url ?? '').host === GUIDE_HOST } catch { return false } }).map((f) => f.id))
          info = { facts: new Set((d.facts ?? []).map((f) => f.id)), urls, guide }
        } catch { info = undefined }
      }
      cache.set(key, info)
      return info
    },
  }
}

// ── validation ─────────────────────────────────────────────────────────────
export interface Expect { exam?: string; taskId?: string; locale?: NoteLocale }

const MARKER_ID = /^(?:(\d+\.\d+):)?(f\d+)$/

export function validateNote(note: Note, ctx: Context, expect: Expect = {}): Issue[] {
  const locale = expect.locale ?? 'ko'
  const LIMITS = locale === 'en' ? EN_LIMITS : KO_LIMITS
  const [H_ASK, H_CONCEPT, H_PITFALL, H_GUIDE] = NOTE_HEADINGS[locale]
  const mentionsGuide = (text: string) => locale === 'en' ? /\bguide\b/i.test(text) : text.includes('가이드')
  const out: Issue[] = [...note.parseIssues]
  const add = (line: number, rule: string, message: string) => out.push({ line, rule, message })
  const fm = note.frontmatter
  let exam = expect.exam
  let taskId = expect.taskId

  // frontmatter
  if (fm) {
    const keys = fm.keys
    for (const k of keys) if (!FM_KEYS.includes(k)) add(fm.values[k]?.line ?? 1, 'fm-keys', `unknown key "${k}" (allowed: ${FM_KEYS.join(', ')})`)
    for (const k of FM_KEYS) if (!keys.includes(k)) add(1, 'fm-keys', `missing key "${k}"`)
    const v = (k: string) => fm.values[k]
    const e = v('exam')
    if (e) {
      if (!EXAMS.includes(e.value)) add(e.line, 'fm-exam', `exam must be one of ${EXAMS.join(', ')}`)
      else if (expect.exam && e.value !== expect.exam) add(e.line, 'fm-exam', `exam "${e.value}" does not match the folder (${expect.exam})`)
      exam ??= EXAMS.includes(e.value) ? e.value : undefined
    }
    const t = v('task')
    if (t) {
      if (!/^\d+\.\d+$/.test(t.value)) add(t.line, 'fm-task', 'task must be an id such as "1.1"')
      else if (expect.taskId && t.value !== expect.taskId) add(t.line, 'fm-task', `task "${t.value}" does not match the file name (${expect.taskId})`)
      taskId ??= t.value
    }
    // Fact markers belong to body sentences; the title and summary are shown as they are.
    for (const key of ['title', 'summary'] as const) {
      const f = v(key)
      if (f && /\{[^{}]*\}/.test(noCode(f.value))) add(f.line, 'fm-marker', `${key} must not carry a fact marker or braces outside code`)
    }
    const title = v('title')
    if (title) {
      const n = len(title.value.replace(/`/g, ''))
      if (!n) add(title.line, 'fm-title', 'title is empty')
      else if (n > LIMITS.title) add(title.line, 'fm-title', `title is ${n} characters, at most ${LIMITS.title} (backticks not counted)`)
    }
    const sum = v('summary')
    if (sum) {
      const n = len(sum.value.replace(/`/g, ''))
      const sentences = sum.value.split(/[.!?。](?:\s+|$)/).filter((s) => s.trim()).length
      if (!n) add(sum.line, 'fm-summary', 'summary is empty')
      else if (n > LIMITS.summary) add(sum.line, 'fm-summary', `summary is ${n} characters, at most ${LIMITS.summary} (backticks not counted)`)
      if (sentences > LIMITS.summarySentences) add(sum.line, 'fm-summary', `summary has ${sentences} sentences, at most ${LIMITS.summarySentences}`)
    }
    const refsAt = fm.refsLine || 1
    if (keys.includes('refs') && (fm.refs.length < LIMITS.refs[0] || fm.refs.length > LIMITS.refs[1])) add(refsAt, 'fm-refs', `refs has ${fm.refs.length} items, need ${LIMITS.refs[0]} to ${LIMITS.refs[1]}`)
    const seen = new Set<string>()
    for (const r of fm.refs) {
      if (!/^https:\/\//.test(r.url)) add(r.line, 'fm-refs', `ref needs an https url (got "${r.url}")`)
      else if (!isOfficialUrl(r.url)) add(r.line, 'fm-refs', `ref url is not official (src/lib/refs.ts OFFICIAL_HOSTS, OFFICIAL_DOCUMENTS): ${r.url}`)
      if (/\.md(?:#.*)?$/.test(r.url)) add(r.line, 'fm-refs', 'ref url must be the human page: drop the trailing .md that the ledger carries')
      if (!r.title) add(r.line, 'fm-refs', 'ref needs a title')
      if (seen.has(urlKey(r.url))) add(r.line, 'fm-refs', `duplicate ref url ${r.url}`)
      seen.add(urlKey(r.url))
    }
  }

  const examOk = exam && EXAMS.includes(exam)
  const taskKnown = !!(examOk && taskId && ctx.tasks[exam!]?.has(taskId))
  if (examOk && taskId && !taskKnown) add(fm?.values.task?.line ?? 1, 'fm-task', `task ${taskId} is not in tasks.json for ${exam}`)
  const ledger = taskKnown ? ctx.ledger(exam!, taskId!) : undefined
  if (taskKnown && !ledger) add(1, 'ledger-missing', `no ledger at app/scripts/notes/ledger/${exam!.toLowerCase()}/${taskId}.json`)
  if (ledger && fm) {
    for (const r of fm.refs) if (r.url && !ledger.urls.has(urlKey(r.url))) add(r.line, 'ref-url', `ref url is not in the task's ledger (reading or a fact url): ${r.url}`)
  }

  // body: global line rules
  for (const { line, text, inFence } of note.lines) {
    if (/[—―]/.test(text)) add(line, 'dash-arrow', 'em dash is not allowed')
    if (/[←-⇿⟵-⟿➔-➾]/.test(text)) add(line, 'dash-arrow', 'arrows are not allowed')
    if (inFence) continue
    const bare = noCode(text)
    for (const c of text.match(INLINE_CODE) ?? []) if (/\]\(note:/.test(c)) add(line, 'link', 'a note link inside a code span shows as code, not a link; take it out of the backticks')
    if (/(?:^|[^-<])(?:-->|->|=>)/.test(bare)) add(line, 'dash-arrow', 'arrows are not allowed')
    if (/^\s*\|/.test(text) || /^\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+$/.test(text)) add(line, 'table', 'tables are not allowed')
    if (/!\[/.test(bare)) add(line, 'image', 'images are not allowed')
    if (/<\/?[A-Za-z!][^>]*>/.test(bare)) add(line, 'html', 'raw HTML is not allowed')
    if (/\[\^/.test(bare)) add(line, 'footnote', 'footnotes are not allowed')
    for (const m of bare.matchAll(/\[([^\]]*)\]\(([^)]*)\)/g)) {
      const dest = m[2].trim()
      const n = dest.match(/^note:(\d+\.\d+)$/)
      if (!n) add(line, 'link', `body links must be "note:<taskId>", got "${dest}" (official pages belong in refs)`)
      else if (examOk && !ctx.tasks[exam!]?.has(n[1])) add(line, 'link', `note:${n[1]} is not a task of ${exam}`)
    }
    if (/https?:\/\//.test(bare.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'))) add(line, 'link', 'bare URLs are not allowed in the body; official pages go in refs')
    const prose = bare.replace(/\s*\{[^{}]*\}/g, '')
    if (
      /[(（][A-D][)）]/.test(prose) ||
      /(?:^|[\s([])[A-D][)）]/.test(prose) ||
      /(?:선택지|보기|옵션|항목|정답은?|답은?)\s*[A-D](?![A-Za-z])/.test(prose) ||
      /\b(?:[Oo]ptions?|[Cc]hoices?|[Aa]nswers?)\s+[A-D](?![A-Za-z])/.test(prose) ||
      /\b[A-D]\s+(?:and|or)\s+[A-D]\b/.test(prose) ||
      /(?:^|[^A-Za-z0-9])[A-D]번/.test(prose)
    ) add(line, 'option-letter', 'do not refer to answer options by letter')
  }

  // headings and order
  for (const h of note.headings) {
    if (h.level === 1) add(h.line, 'h1', 'no "#" heading in the body (the title comes from frontmatter)')
    else if (h.level > 3) add(h.line, 'heading-level', `"${'#'.repeat(h.level)}" headings are not allowed`)
  }
  const order = [H_ASK, H_CONCEPT, H_PITFALL, H_GUIDE]
  const titles = note.sections.map((s) => s.heading.title)
  let last = -1
  const seenSec = new Set<string>()
  for (const s of note.sections) {
    const idx = order.indexOf(s.heading.title)
    if (idx < 0) add(s.heading.line, 'heading-order', `unknown section "${s.heading.title}" (allowed: ${order.join(', ')})`)
    else if (seenSec.has(s.heading.title)) add(s.heading.line, 'heading-order', `duplicate section "${s.heading.title}"`)
    else if (idx < last) add(s.heading.line, 'heading-order', `section "${s.heading.title}" is out of order (expected ${order.join(', ')})`)
    else last = idx
    seenSec.add(s.heading.title)
  }
  for (const req of [H_ASK, H_CONCEPT, H_PITFALL]) if (!titles.includes(req)) add(note.bodyStart, 'heading-order', `missing section "${req}"`)
  const find = (t: string) => note.sections.find((s) => s.heading.title === t)

  // marker checks for one text unit (paragraph or list item)
  const checkMarker = (raw: string, line: number, required: boolean, label: string): string => {
    // Markers may follow any sentence; the paragraph or item must still end with one. Braces inside inline code are ignored.
    const masked = raw.replace(INLINE_CODE, (c) => ' '.repeat(c.length))
    const found = [...masked.matchAll(/\{([^{}]*)\}/g)]
    const stray = masked.replace(/\{[^{}]*\}/g, '')
    if (/[{}]/.test(stray)) add(line, 'marker-syntax', `${label}: unbalanced or nested braces; a fact marker looks like {f1 f2}`)
    if (!found.length) {
      if (required) add(line, 'marker-missing', `${label} needs a fact marker such as {f1 f2} at its end`)
      return raw
    }
    if (!required) { add(line, 'marker-unexpected', `${label} must not carry a fact marker`); return raw }
    if (!MARKER_TAIL.test(masked)) add(line, 'marker-position', `${label} must end with a fact marker (markers may also follow earlier sentences)`)
    for (const f of found) {
      const ids = f[1].trim().split(/\s+/).filter(Boolean)
      if (!ids.length) add(line, 'marker-syntax', `${label}: empty fact marker`)
      for (const id of ids) {
        const m = id.match(MARKER_ID)
        if (!m) { add(line, 'marker-syntax', `${label}: bad marker id "${id}" (use f3 or 2.1:f4)`); continue }
        if (!examOk) continue
        const tid = m[1] ?? taskId
        if (!tid) continue
        if (m[1] && !ctx.tasks[exam!]?.has(m[1])) { add(line, 'marker-id', `${label}: marker ${id} points at task ${m[1]}, which is not a task of ${exam}`); continue }
        const lg = m[1] ? ctx.ledger(exam!, m[1]) : ledger
        if (!lg) { if (m[1]) add(line, 'marker-id', `${label}: no ledger for task ${m[1]} (marker ${id})`); continue }
        if (!lg.facts.has(m[2])) add(line, 'marker-id', `${label}: fact ${m[2]} does not exist in the ledger of task ${tid}`)
      }
    }
    return raw
  }
  /** Ledger facts a marked text cites, resolved through the right task's ledger. */
  const cited = (raw: string): { guide: boolean }[] => {
    const masked = raw.replace(INLINE_CODE, (c) => ' '.repeat(c.length))
    const out: { guide: boolean }[] = []
    for (const f of masked.matchAll(/\{([^{}]*)\}/g)) {
      for (const id of f[1].trim().split(/\s+/)) {
        const m = id.match(MARKER_ID)
        if (!m || !examOk) continue
        const lg = m[1] ? ctx.ledger(exam!, m[1]) : ledger
        if (lg?.facts.has(m[2])) out.push({ guide: lg.guide.has(m[2]) })
      }
    }
    return out
  }
  const textUnits = (blocks: Block[]): { raw: string; line: number; kind: string }[] =>
    blocks.flatMap((b) => (b.kind === 'paragraph' ? [{ raw: b.raw, line: b.line, kind: 'paragraph' }] : b.kind === 'list' ? b.items.map((i) => ({ raw: i.raw, line: i.line, kind: 'bullet' })) : []))

  // 시험이 묻는 것
  const ask = find(H_ASK)
  if (ask) {
    for (const b of ask.blocks) if (b.kind !== 'list') add(b.line, 'ask-shape', `"${H_ASK}" holds bullets only`)
    if (ask.subs.length) add(ask.subs[0].heading.line, 'heading-level', `"###" appears only inside "${H_CONCEPT}"`)
    const items = ask.blocks.flatMap((b) => b.items)
    if (items.length < LIMITS.ask.items[0] || items.length > LIMITS.ask.items[1]) add(ask.heading.line, 'ask-count', `${items.length} bullets, need ${LIMITS.ask.items[0]} to ${LIMITS.ask.items[1]}`)
    for (const it of items) {
      const rest = checkMarker(it.raw, it.line, false, 'question')
      const n = len(plain(rest))
      if (n > LIMITS.ask.chars) add(it.line, 'ask-length', `question is ${n} characters, at most ${LIMITS.ask.chars}`)
    }
  }

  // 핵심 개념
  let codeBlocks = 0
  let conceptChars = 0
  const concept = find(H_CONCEPT)
  if (concept) {
    for (const b of concept.blocks) add(b.line, 'concept-shape', `content in "${H_CONCEPT}" must sit under a "###" subsection`)
    const L = LIMITS.concept
    if (concept.subs.length < L.subs[0] || concept.subs.length > L.subs[1]) add(concept.heading.line, 'concept-subsections', `${concept.subs.length} "###" subsections, need ${L.subs[0]} to ${L.subs[1]}`)
    for (const s of concept.subs) {
      const textBlocks = s.blocks.filter((b) => b.kind !== 'code')
      if (textBlocks.length < L.blocks[0] || textBlocks.length > L.blocks[1]) add(s.heading.line, 'concept-blocks', `subsection has ${textBlocks.length} paragraphs/lists, need ${L.blocks[0]} to ${L.blocks[1]}`)
      for (const b of s.blocks) if (b.kind === 'list' && b.items.length > L.listItems) add(b.line, 'concept-blocks', `bullet list has ${b.items.length} items, at most ${L.listItems}`)
      for (const u of textUnits(s.blocks)) {
        const rest = checkMarker(u.raw, u.line, true, u.kind)
        conceptChars += len(plain(rest))
      }
      // A block that rests only on exam-guide facts must say "가이드" (in it or an earlier block of the subsection).
      let mentioned = false
      for (const b of s.blocks) {
        if (b.kind === 'code') continue
        if (mentionsGuide(b.raw)) mentioned = true
        const facts = (b.kind === 'list' ? b.items.map((i) => i.raw) : [b.raw]).flatMap(cited)
        if (facts.length && facts.every((f) => f.guide) && !mentioned) add(b.line, 'guide-attribution', 'this block cites only exam-guide facts, so a guide attribution must appear in it or in an earlier block of the subsection (say what the guide says)')
      }
    }
  }
  for (const b of note.sections.flatMap((s) => [...s.blocks, ...s.subs.flatMap((x) => x.blocks)])) {
    if (b.kind !== 'code') continue
    codeBlocks++
    if (b.codeLines.length > LIMITS.concept.codeLines) add(b.line, 'code-limit', `code block has ${b.codeLines.length} lines, at most ${LIMITS.concept.codeLines}`)
    b.codeLines.forEach((cl, i) => { if (len(cl) > LIMITS.concept.codeCols) add(b.line + 1 + i, 'code-limit', `code line is ${len(cl)} columns, at most ${LIMITS.concept.codeCols}`) })
    if (codeBlocks > LIMITS.concept.codeBlocks) add(b.line, 'code-limit', `more than ${LIMITS.concept.codeBlocks} code block in the note`)
  }
  if (concept && (conceptChars < LIMITS.concept.total[0] || conceptChars > LIMITS.concept.total[1])) add(concept.heading.line, 'concept-length', `"${H_CONCEPT}" is ${conceptChars} characters, need ${LIMITS.concept.total[0]} to ${LIMITS.concept.total[1]} (markers, backticks, headings and code excluded)`)

  // bullet sections with markers
  const bulletSection = (sec: Section | undefined, name: string, L: { items: readonly number[]; chars: number }, rule: string, shape: boolean) => {
    if (!sec) return
    if (sec.subs.length) add(sec.subs[0].heading.line, 'heading-level', `"###" appears only inside "${H_CONCEPT}"`)
    for (const b of sec.blocks) if (b.kind !== 'list') add(b.line, `${rule}-shape`, `"${name}" holds bullets only`)
    const items = sec.blocks.flatMap((b) => b.items)
    if (items.length < L.items[0] || items.length > L.items[1]) add(sec.heading.line, `${rule}-count`, `${items.length} bullets, need ${L.items[0]} to ${L.items[1]}`)
    for (const it of items) {
      const rest = checkMarker(it.raw, it.line, true, 'bullet')
      if (shape && !/^\*\*[^*]+\.\*\*\s+\S/.test(rest.trim())) add(it.line, `${rule}-shape`, 'bullet must look like "**이름.** 이유"')
      const n = len(plain(rest))
      if (n > L.chars) add(it.line, `${rule}-length`, `bullet is ${n} characters, at most ${L.chars}`)
    }
  }
  bulletSection(find(H_PITFALL), H_PITFALL, LIMITS.pitfalls, 'pitfall', true)
  bulletSection(find(H_GUIDE), H_GUIDE, LIMITS.guide, 'guide', false)
  for (const it of find(H_GUIDE)?.blocks.flatMap((b) => b.items) ?? []) {
    const facts = cited(it.raw)
    if (!mentionsGuide(it.raw)) add(it.line, 'guide-attribution', 'every bullet here must name the guide')
    if (!facts.some((f) => f.guide) || !facts.some((f) => !f.guide)) add(it.line, 'guide-attribution', 'a difference needs both sides sourced: cite at least one exam-guide fact and at least one non-guide fact')
  }
  // No statements about what the real exam does or keys; only the guide is quoted ("시험 가이드 기준으로는", "가이드는 ...").
  const askLines = new Set<number>(ask ? [ask.heading.line, ...ask.blocks.flatMap((b) => b.items.map((i) => i.line))] : [])
  for (const { line, text, inFence } of note.lines) {
    if (inFence || askLines.has(line)) continue
    const hit = locale === 'en' ? text.match(EN_EXAM_CLAIMS)?.[0] : EXAM_CLAIMS.find((p) => text.includes(p))
    if (hit) add(line, 'exam-claim', `"${hit}" states what the real exam does or keys, which we do not know. Attribute guide-sourced points to the guide ("시험 가이드 기준으로는", "가이드는 ~라고 적어요"); say what the guide says, what the docs say now, and that the learner should know both`)
  }

  // whole body: visible text only (headings and prose; no code, markers, backticks, bullets)
  let body = 0
  for (const { text, inFence } of note.lines) {
    if (inFence) continue
    const t = text.replace(/^\s*(?:#{1,6}|[-*+])\s+/, '')
    body += len(plain(t))
  }
  if (body < LIMITS.body[0] || body > LIMITS.body[1]) add(note.bodyStart, 'body-length', `body is ${body} characters, need ${LIMITS.body[0]} to ${LIMITS.body[1]} (markers, backticks and code excluded)`)

  return out.sort((a, b) => a.line - b.line)
}

/** Sentences that frame a claim as "the guide says" / "the docs say" (reported, warned above FRAME_MAX). */
export function countSourceFrames(note: Note): number {
  let n = 0
  for (const sec of note.sections) {
    for (const b of [...sec.blocks, ...sec.subs.flatMap((x) => x.blocks)]) {
      if (b.kind === 'code') continue
      const texts = b.kind === 'list' ? b.items.map((i) => i.raw) : [b.raw]
      for (const t of texts) {
        for (const sentence of plain(t).split(/(?<=[.?!])\s+/)) {
          if (/\b(?:the )?(?:exam guide|guide|docs|documentation) (?:says?|states?|describes?|lists?|calls?|requires?|adds?)\b/i.test(sentence) || FRAME_PHRASES.some((p) => sentence.includes(p)) || /라고 (적어요|해요)\.?$/.test(sentence)) n++
        }
      }
    }
  }
  return n
}

// ── self-test ──────────────────────────────────────────────────────────────
const FILLER = '이 문장은 길이를 채우기 위한 예시 문장이에요 '
const ko = (n: number): string => FILLER.repeat(Math.ceil(n / FILLER.length)).slice(0, n).trim().padEnd(n, '요')

function sampleNote(): string {
  return `---
exam: CCAR-F
task: "1.1"
title: 에이전트 루프와 \`stop_reason\`
summary: 루프는 \`stop_reason\`으로 돌고 멈춰요.
refs:
  - url: https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons
    title: Handling stop reasons
  - url: https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works
    title: How tool use works
  - url: https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls#fragment
    title: Handle tool calls
---

## ${H_ASK}

- 루프를 이어 갈지 끝낼지 무엇으로 정하나요?
- \`stop_reason\` 값마다 루프는 무엇을 해야 하나요?

## ${H_CONCEPT}

### 제어 신호는 \`stop_reason\`

${ko(300)} {f1 f2}

### 도구 결과 돌려주기

${ko(300)} {f3}

\`\`\`python
while resp.stop_reason == "tool_use":
    run_tools(resp)
\`\`\`

### 다른 과제와 이어지는 내용

${ko(140)} {2.1:f1} ${ko(130)} 자세한 내용은 [과제 1.2](note:1.2)에 있어요. {2.1:f1}

## ${H_PITFALL}

- **텍스트가 있으면 끝났다고 보기.** ${ko(90)} {f4}
- **max_tokens 무시하기.** ${ko(90)} {f1}
- **결과를 빼먹기.** ${ko(90)} {f2 f3}
- **루프 횟수 제한 없음.** ${ko(90)} {f5}

## ${H_GUIDE}

- 가이드는 하나를 가르쳐요. 지금 문서는 다르게 적어요. ${ko(80)} {f1 f5}
`
}

function sampleEnglishNote(): string {
  const prose = 'This example checks the format and its evidence markers while keeping the reading compact. '
  const en = (n: number) => prose.repeat(Math.ceil(n / prose.length)).slice(0, n)
  return `---
exam: CCAR-F
task: "1.1"
title: Agent loops and control signals
summary: Use the response signal to decide whether the loop continues.
refs:
  - url: https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons
    title: Handling stop reasons
  - url: https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works
    title: How tool use works
  - url: https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls
    title: Handle tool calls
---

## What the exam asks

- Which signal controls the loop?
- How should the application return results?

## Key concepts

### Check the signal

${en(600)} {f1 f2}

### Return results

${en(600)} {f3}

## Common traps

- **Ignoring the signal.** ${en(150)} {f1}
- **Discarding results.** ${en(150)} {f2}
- **Omitting errors.** ${en(150)} {f3}

## Exam guide and current docs

- The guide describes one approach. Current docs add another. ${en(100)} {f1 f5}
`
}

function selfTest(): boolean {
  const ctx: Context = {
    tasks: { 'CCAR-F': new Set(['1.1', '1.2', '2.1']), 'CCAO-F': new Set(['1.1']) },
    ledger: (exam, id) => {
      if (exam !== 'CCAR-F') return undefined
      const urls = new Set(
        ['https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons.md', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works.md', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls.md'].map(urlKey),
      )
      if (id === '1.1') return { facts: new Set(['f1', 'f2', 'f3', 'f4', 'f5']), urls, guide: new Set(['f5']) }
      if (id === '2.1') return { facts: new Set(['f1', 'f2']), urls, guide: new Set(['f2']) }
      return undefined
    },
  }
  const expect: Expect = { exam: 'CCAR-F', taskId: '1.1' }
  let ok = true
  const report = (pass: boolean, name: string, detail = '') => { ok &&= pass; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`) }

  const base = sampleNote()
  const good = validateNote(parseNote(base), ctx, expect)
  report(good.length === 0, 'valid sample has no issues', good.map((i) => `${i.line} ${i.rule}: ${i.message}`).join(' | '))

  const attributed = validateNote(parseNote(base.replace(`${ko(300)} {f3}`, `가이드가 말해요. ${ko(300)} {f5}`)), ctx, expect)
  report(!attributed.some((i) => i.rule === 'guide-attribution'), 'accepts: guide-only block that says 가이드')
  report(countSourceFrames(parseNote(base)) === 2, 'counts source-frame sentences', `got ${countSourceFrames(parseNote(base))}`)
  const para = ko(300)
  const bad: [string, string, (s: string) => string][] = [
    ['marker-missing', 'paragraph without marker', (s) => s.replace(`${para} {f3}`, para)],
    ['marker-position', 'marker mid-paragraph but not at the end', (s) => s.replace('있어요. {2.1:f1}', '있어요.')],
    ['marker-id', 'unknown fact id', (s) => s.replace('{f1 f2}', '{f1 f99}')],
    ['marker-id', 'cross-task marker to a task without ledger', (s) => s.replace('{2.1:f1}', '{1.2:f1}')],
    ['marker-id', 'cross-task fact that does not exist', (s) => s.replace('{2.1:f1}', '{2.1:f9}')],
    ['marker-syntax', 'malformed marker id', (s) => s.replace('{f1 f2}', '{f1 g2}')],
    ['marker-unexpected', 'marker on an exam question', (s) => s.replace('무엇으로 정하나요?', '무엇으로 정하나요? {f1}')],
    ['fm-refs', 'ref url ending in .md', (s) => s.replace('how-tool-use-works\n', 'how-tool-use-works.md\n')],
    ['guide-attribution', 'guide-only block never says 가이드', (s) => s.replace(`${ko(300)} {f3}`, `${ko(300)} {f5}`)],
    ['guide-attribution', 'cross-task guide-only block', (s) => s.replace(`${ko(300)} {f3}`, `${ko(300)} {2.1:f2}`)],
    ['guide-attribution', 'difference bullet cites only non-guide facts', (s) => s.replace('{f1 f5}', '{f1 f2}')],
    ['guide-attribution', 'difference bullet without 가이드', (s) => s.replace('가이드는 하나를', '문서 하나를')],
    ['exam-claim', 'guide section claims the exam answer', (s) => s.replace('가이드는 하나를', '시험 답은 가이드이고 가이드는 하나를')],
    ['exam-claim', 'concept text says what the exam does', (s) => s.replace('### 제어 신호는 `stop_reason`\n\n', '### 제어 신호는 `stop_reason`\n\n시험에서는 이렇게 물어요. ')],
    ['exam-claim', '"시험 기준에서는" is a claim', (s) => s.replace('가이드는 하나를', '시험 기준에서는 하나를')],
    ['ref-url', 'ref url not in the ledger', (s) => s.replace('handling-stop-reasons\n', 'something-else\n')],
    ['fm-refs', 'too few refs', (s) => s.replace('  - url: https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls#fragment\n    title: Handle tool calls\n', '')],
    ['fm-title', 'title too long', (s) => s.replace('title: 에이전트 루프와', 'title: 아주아주아주아주아주아주 긴 제목이에요 에이전트 루프와')],
    ['fm-summary', 'summary too long', (s) => s.replace('summary: 루프는', `summary: ${ko(70)} 루프는`)],
    ['fm-task', 'task does not match file name', (s) => s.replace('task: "1.1"', 'task: "1.2"')],
    ['fm-keys', 'unknown frontmatter key', (s) => s.replace('exam: CCAR-F', 'exam: CCAR-F\nlevel: 3')],
    ['dash-arrow', 'em dash', (s) => s.replace('무엇으로 정하나요?', '무엇으로 — 정하나요?')],
    ['dash-arrow', 'arrow', (s) => s.replace('무엇으로 정하나요?', '무엇으로 → 정하나요?')],
    ['table', 'table row', (s) => s.replace('## 핵심 개념\n', '## 핵심 개념\n\n| a | b |\n')],
    ['image', 'image', (s) => s.replace('도구 결과 돌려주기\n', '도구 결과 돌려주기\n\n![x](y.png)\n')],
    ['html', 'raw HTML', (s) => s.replace('도구 결과 돌려주기\n', '도구 결과 돌려주기\n\n<div>x</div>\n')],
    ['link', 'external link in body', (s) => s.replace('[과제 1.2](note:1.2)', '[문서](https://example.com)')],
    ['link', 'note link to a missing task', (s) => s.replace('note:1.2', 'note:9.9')],
    ['link', 'note link inside a code span', (s) => s.replace('[과제 1.2](note:1.2)', '`[과제 1.2](note:1.2)`')],
    ['fm-refs', 'ref on an unofficial host', (s) => s.replace('https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons', 'https://example.com/handling-stop-reasons')],
    ['fm-marker', 'fact marker in the title', (s) => s.replace('title: 에이전트 루프와', 'title: 루프 {f1}')],
    ['fm-marker', 'fact marker in the summary', (s) => s.replace('으로 돌고 멈춰요.', '으로 돌고 멈춰요. {f1}')],
    ['option-letter', 'option letter', (s) => s.replace('무엇으로 정하나요?', '무엇으로 정하나요? (A)')],
    ['h1', 'level-1 heading', (s) => s.replace(`## ${H_ASK}`, `# 제목\n\n## ${H_ASK}`)],
    ['heading-order', 'sections out of order', (s) => s.replace(`## ${H_PITFALL}`, `## ${H_GUIDE}\n\n- x {f1}\n\n## ${H_PITFALL}`)],
    ['heading-order', 'missing pitfalls section', (s) => s.replace(`## ${H_PITFALL}`, '## 다른 제목')],
    ['code-limit', 'two code blocks', (s) => s.replace('### 다른 과제와 이어지는 내용\n', '### 다른 과제와 이어지는 내용\n\n```\nx\n```\n')],
    ['code-limit', 'code line too wide', (s) => s.replace('run_tools(resp)', 'run_tools(resp) ' + 'x'.repeat(40))],
    ['concept-subsections', 'one subsection only', (s) => s.replace(/### 도구 결과 돌려주기[\s\S]*?(?=## 자주)/, '')],
    ['concept-length', 'concept section too short', (s) => s.split(ko(300)).join('짧아요')],
    ['pitfall-count', 'only two pitfalls', (s) => s.replace(/- \*\*max_tokens[^\n]*\n- \*\*결과[^\n]*\n/, '')],
    ['pitfall-shape', 'pitfall without bold name', (s) => s.replace('**결과를 빼먹기.** ', '결과를 빼먹기. ')],
    ['pitfall-length', 'pitfall too long', (s) => s.replace('**결과를 빼먹기.** ' + ko(90), '**결과를 빼먹기.** ' + ko(140))],
    ['ask-count', 'one exam question', (s) => s.replace(/- `stop_reason` 값마다[^\n]*\n/, '')],
    ['body-length', 'body too short', (s) => s.split(ko(300)).join(ko(40)).replace(/## 시험 가이드와 지금 문서[\s\S]*$/, '')],
  ]
  for (const [rule, name, mutate] of bad) {
    const mutated = mutate(base)
    const issues = validateNote(parseNote(mutated), ctx, expect)
    report(mutated !== base && issues.some((i) => i.rule === rule), `rejects: ${name}`, `expects ${rule}${issues.some((i) => i.rule === rule) ? '' : `, got [${[...new Set(issues.map((i) => i.rule))].join(', ')}]`}`)
  }
  const english = sampleEnglishNote()
  const enExpect: Expect = { ...expect, locale: 'en' }
  const enIssues = validateNote(parseNote(english), ctx, enExpect)
  report(enIssues.length === 0, 'valid English sample has no issues', enIssues.map((i) => i.rule).join(', '))
  const enBad: [string, string, (s: string) => string][] = [
    ['heading-order', 'English file with Korean headings', (s) => s.replace('Key concepts', H_CONCEPT)],
    ['fm-title', 'English title over 60 characters', (s) => s.replace('title: Agent loops and control signals', `title: ${'x'.repeat(61)}`)],
    ['fm-summary', 'English summary over 160 characters', (s) => s.replace(/summary: .*/, `summary: ${'x'.repeat(161)}`)],
    ['ask-length', 'English question over 100 characters', (s) => s.replace('Which signal controls the loop?', 'x'.repeat(101))],
    ['concept-length', 'English concepts under 900 characters', (s) => s.replace(/This example[^{}]+(?= \{f[13])/g, 'Short.')],
    ['pitfall-length', 'English bullet over 240 characters', (s) => s.replace('**Ignoring the signal.**', `**Ignoring the signal.** ${'x'.repeat(241)}`)],
    ['guide-length', 'English difference over 360 characters', (s) => s.replace('The guide describes one approach.', `The guide describes one approach. ${'x'.repeat(361)}`)],
    ['body-length', 'English body over 4600 characters', (s) => s + 'x'.repeat(4601)],
    ['marker-id', 'English unknown fact', (s) => s.replace('{f1 f2}', '{f99}')],
    ['marker-missing', 'English paragraph without evidence', (s) => s.replace(' {f3}\n\n## Common', '\n\n## Common')],
    ['guide-attribution', 'English guide-only concept without attribution', (s) => s.replace('{f3}\n\n## Common', '{f5}\n\n## Common')],
    ['guide-attribution', 'English difference without guide attribution', (s) => s.replace('The guide describes one approach.', 'One approach exists.')],
    ['guide-attribution', 'English difference lacking product evidence', (s) => s.replace('{f1 f5}', '{f5}')],
    ['exam-claim', 'English claim about exam expectations', (s) => s.replace('### Check the signal', '### Check the signal\n\nThe exam expects this response. {f1}')],
    ['option-letter', 'English option letter reference', (s) => s.replace('Which signal controls the loop?', 'Why is option B correct?')],
    ['option-letter', 'English paired letter reference', (s) => s.replace('Which signal controls the loop?', 'Why are A and C correct?')],
  ]
  for (const [rule, name, mutate] of enBad) {
    const mutated = mutate(english)
    const issues = validateNote(parseNote(mutated), ctx, enExpect)
    report(mutated !== english && issues.some((i) => i.rule === rule), `rejects: ${name}`, `expects ${rule}`)
  }
  report(validateNote(parseNote(english.replace('### Return results', '### Return results\n\nPer the exam guide, follow this approach. {f5}')), ctx, enExpect).length === 0,
    'accepts: English guide attribution inherited within subsection')
  report(!validateNote(parseNote(english.replace('Which signal controls the loop?', 'Which tool answers a question?')), ctx, enExpect).some((i) => i.rule === 'option-letter'), 'accepts: English indefinite article after answers')
  report(validateNote(parseNote(english), ctx, expect).some((i) => i.rule === 'heading-order'), 'rejects: English headings in a Korean file')
  const ccao = validateNote(parseNote(base.replace('exam: CCAR-F', 'exam: CCAO-F')), ctx, { exam: 'CCAO-F', taskId: '1.1' })
  report(ccao.some((i) => i.rule === 'ledger-missing'), 'rejects: note whose task has no ledger', 'expects ledger-missing')
  return ok
}

// ── main ───────────────────────────────────────────────────────────────────
function noteFiles(): string[] {
  if (!existsSync(CONTENT_DIR)) return []
  const files: string[] = []
  for (const d of readdirSync(CONTENT_DIR, { withFileTypes: true })) {
    const nd = join(CONTENT_DIR, d.name, 'notes')
    if (!d.isDirectory() || !existsSync(nd)) continue
    for (const f of readdirSync(nd).sort()) if (f.endsWith('.md')) files.push(join(nd, f))
  }
  return files
}

function main(): void {
  const args = process.argv.slice(2)
  if (args.includes('--self-test')) process.exit(selfTest() ? 0 : 1)
  const ctx = loadContext()
  const given = args.filter((a) => !a.startsWith('--')).map((f) => resolve(f))
  const files = given.length ? given : noteFiles()
  let failures = 0
  let checked = 0
  const present = new Map<string, Set<string>>()
  for (const file of files) {
    const rel = relative(process.cwd(), file)
    const name = basename(file)
    const m = name.match(/^(\d+\.\d+)\.(ko|en)\.md$/)
    const exam = basename(dirname(dirname(file))).toUpperCase()
    const examOk = EXAMS.includes(exam)
    if (!m) { console.error(`${rel}:1 file-name: expected <taskId>.<ko|en>.md (for example 1.1.en.md)`); failures++; checked++; continue }
    const locale = m[2] as NoteLocale
    const key = `${exam}/${locale}`
    const ids = present.get(key) ?? new Set<string>()
    if (examOk) { ids.add(m[1]); present.set(key, ids) }
    checked++
    const parsed = parseNote(readFileSync(file, 'utf8'))
    const issues = validateNote(parsed, ctx, { exam: examOk ? exam : undefined, taskId: m[1], locale })
    const frames = countSourceFrames(parsed)
    console.log(`${rel}: ${frames} source-frame sentence(s)${frames > FRAME_MAX ? ` WARNING: more than ${FRAME_MAX}; state the point, not who says it` : ''}`)
    for (const i of issues) console.error(`${rel}:${i.line} ${i.rule}: ${i.message}`)
    failures += issues.length
  }
  if (!given.length && fullExists({ full: DEFAULT_FULL, out: DEFAULT_OUT })) {
    // The full ledgers are here, so a stale committed copy would hide behind passing markers: check it.
    for (const p of checkCommitted({ full: DEFAULT_FULL, out: DEFAULT_OUT })) { console.error(`publish-ledger: ${p}`); failures++ }
  }
  console.log(`${checked} note file(s), ${failures} failure(s)`)
  if (!given.length) {
    for (const exam of EXAMS) for (const locale of NOTE_LOCALES) {
      const all = [...ctx.tasks[exam]]
      const missing = all.filter((t) => !present.get(`${exam}/${locale}`)?.has(t))
      console.log(`coverage ${exam} ${locale}: ${all.length - missing.length}/${all.length} notes${missing.length ? `; missing ${missing.join(', ')}` : ''}`)
    }
  }
  process.exit(failures ? 1 : 0)
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) main()
