import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { examTasks, getTask } from '../bank/tasks'
import { notePathParts, parseNoteSource } from './frontmatter'
import { NOTE_HEADINGS, NOTE_LOCALES } from './format'
import { parseNoteBody, slugTask, taskSlug } from './parse'
import { noteBodyModule, parseNoteFile, slimTasks } from './plugin'

const NOTE = `---
exam: CCAR-F
task: "1.1"
title: 에이전트 루프와 \`stop_reason\`
summary: 'It''s a loop: 루프는 돌아요.'
refs:
  - url: https://platform.claude.com/docs/en/a.md
    title: Page A
  - title: Page B
    url: https://code.claude.com/docs/en/b
---

## 시험이 묻는 것

- 루프는 무엇을 보고 멈추나요?

## 핵심 개념

### 신호는 \`stop_reason\`

첫 문장이에요. {f1} 둘째 문장이에요. {f2 f3}
같은 문단의 둘째 줄 {2.1:f4}

- 하나 {f5}
- [과제 1.4](note:1.4)를 보세요. {f6}

## 자주 나오는 함정

- **텍스트를 끝으로 보기.** 이유예요. {f7}

## 시험 가이드와 지금 문서

- 가이드와 문서가 달라요. {f8, f9}
`

describe('note frontmatter', () => {
  it('reads the flat keys, quoted values and the refs list', () => {
    const { meta, body } = parseNoteSource(NOTE)
    expect(meta).toEqual({
      exam: 'CCAR-F',
      task: '1.1',
      title: '에이전트 루프와 `stop_reason`',
      summary: "It's a loop: 루프는 돌아요.",
      refs: [
        { url: 'https://platform.claude.com/docs/en/a.md', title: 'Page A' },
        { url: 'https://code.claude.com/docs/en/b', title: 'Page B' },
      ],
    })
    expect(body.trimStart().startsWith('## 시험이 묻는 것')).toBe(true)
  })

  it('never shows a fact marker in the title or summary, and keeps braces inside code', () => {
    const src = '---\nexam: CCAR-F\ntask: "1.1"\ntitle: 루프와 `{a}` {f1}\nsummary: 멈춰요. {f2 2.1:f3}\n---\n'
    expect(parseNoteSource(src).meta).toMatchObject({ title: '루프와 `{a}`', summary: '멈춰요.' })
  })

  it('rejects malformed notes with a readable reason', () => {
    expect(() => parseNoteSource('no frontmatter')).toThrow(/must start/)
    expect(() => parseNoteSource('---\nexam: CCAR-F\n')).toThrow(/not closed/)
    expect(() => parseNoteSource('---\nexam: CCAR-F\ntask: "1.1"\ntitle: t\n---\n')).toThrow(/"summary" is required/)
    expect(() => parseNoteSource('---\nexam: X\ntask: one\ntitle: t\nsummary: s\n---\n')).toThrow(/task must look like/)
    expect(() => parseNoteSource('---\nexam: X\ntask: "1.1"\ntitle: t\nsummary: s\nextra: 1\n---\n')).toThrow(/unknown key "extra"/)
    expect(() => parseNoteSource('---\nexam: X\ntask: "1.1"\ntitle: t\nsummary: s\nrefs:\n  - url: https://x\n---\n')).toThrow(/url and title/)
  })

  it('knows where a note lives', () => {
    expect(notePathParts('/a/src/content/ccar-f/notes/1.1.ko.md?note-meta')).toEqual({ examDir: 'ccar-f', task: '1.1', locale: 'ko' })
    expect(notePathParts('../content/ccao-f/notes/6.3.en.md')).toEqual({ examDir: 'ccao-f', task: '6.3', locale: 'en' })
    expect(notePathParts('/a/src/content/ccar-f/questions.utk.json')).toBeUndefined()
  })
})

describe('note body', () => {
  const sections = parseNoteBody(parseNoteSource(NOTE).body)

  it('splits at ## headings with stable ids per known section', () => {
    expect(sections.map((s) => [s.kind, s.id, s.titleText])).toEqual([
      ['asks', 'note-asks', '시험이 묻는 것'],
      ['concepts', 'note-concepts', '핵심 개념'],
      ['traps', 'note-traps', '자주 나오는 함정'],
      ['guide-diff', 'note-guide-diff', '시험 가이드와 지금 문서'],
    ])
  })

  it('keeps ### headings, one-line lists and note links inside a section, and drops fact markers', () => {
    const concepts = sections[1]!.blocks
    expect(concepts[0]).toEqual({ t: 'h', level: 3, c: [{ t: 'text', v: '신호는 ' }, { t: 'code', v: 'stop_reason' }] })
    expect(concepts[1]).toEqual({
      t: 'p',
      lines: [[{ t: 'text', v: '첫 문장이에요. 둘째 문장이에요.' }], [{ t: 'text', v: '같은 문단의 둘째 줄' }]],
    })
    expect(concepts[2]).toEqual({
      t: 'ul',
      items: [
        [{ t: 'text', v: '하나' }],
        [
          { t: 'link', task: '1.4', c: [{ t: 'text', v: '과제 1.4' }] },
          { t: 'text', v: '를 보세요.' },
        ],
      ],
    })
    expect(sections[0]!.blocks).toEqual([{ t: 'ul', items: [[{ t: 'text', v: '루프는 무엇을 보고 멈추나요?' }]] }])
    expect(JSON.stringify(sections)).not.toMatch(/\{f\d|:f\d/)
  })

  it('maps task ids to route slugs and back', () => {
    expect(taskSlug('1.10')).toBe('1-10')
    expect(slugTask('1-10')).toBe('1.10')
    expect(slugTask('1.1')).toBeUndefined()
    expect(slugTask('x-1')).toBeUndefined()
  })
})

/** The string a `?note-body` module exports. */
const bodyOf = (module: string) => JSON.parse(module.replace(/^export default /, '')) as string
/** Text with code fences and code spans removed (where braces are content, not markers). */
const outsideCode = (s: string) => s.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '')

describe('the notes build step', () => {
  it('serves a note body without fact markers, code and fences left as written', () => {
    const src = [
      '---',
      'exam: CCAR-F',
      'task: "1.1"',
      'title: t',
      'summary: s',
      '---',
      '',
      '## 핵심 개념',
      '',
      '첫 문장이에요. {f2 f3 f7} 둘째 문장, `a {f2} b` 그대로예요. {2.1:f4}',
      '- 항목 {f5}',
      '```',
      'if x {f1}',
      '```',
      '',
    ].join('\r\n')
    const body = bodyOf(noteBodyModule(src))
    expect(body).toContain('첫 문장이에요. 둘째 문장, `a {f2} b` 그대로예요.\n- 항목\n```\nif x {f1}\n```')
    expect(outsideCode(body)).not.toMatch(/\{(?:\d+\.\d+:)?f\d/)
    expect(parseNoteSource(body).meta.task).toBe('1.1')
  })
})

describe('locale contracts in the build plugin', () => {
  const file = 'content/ccar-f/notes/1.1.ko.md'
  it('rejects an unsupported locale, a wrong section language and mismatched metadata', () => {
    expect(() => parseNoteFile(NOTE, file.replace('.ko.', '.ja.'))).toThrow(/unsupported note locale/)
    expect(() => parseNoteFile(NOTE, file.replace('.ko.', '.en.'))).toThrow(/expected en section headings/)
    expect(() => parseNoteFile(NOTE, file.replace('1.1.ko', '1.2.ko'))).toThrow(/does not match its file name/)
    expect(() => parseNoteFile(NOTE, file.replace('ccar-f', 'ccao-f'))).toThrow(/does not match its folder/)
  })
})

describe('the notes on disk', () => {
  const root = new URL('../content/', import.meta.url)
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((p) => notePathParts(`content/${p.replace(/\\/g, '/')}`))

  it('has both languages and identical cited fact sets for all 51 tasks', () => {
    expect(files).toHaveLength(102)
    const facts = (source: string) => [...new Set([...outsideCode(source).matchAll(/\{((?:(?:\d+\.\d+:)?f\d+\s*)+)\}/g)].flatMap((m) => m[1]!.trim().split(/\s+/)))].sort()
    for (const exam of ['CCAR-F', 'CCAO-F']) for (const task of examTasks(exam)) {
      const sources = NOTE_LOCALES.map((locale) => readFileSync(new URL(`${exam.toLowerCase()}/notes/${task.id}.${locale}.md`, root), 'utf8'))
      expect(facts(sources[1]!), `${exam}/${task.id} evidence parity`).toEqual(facts(sources[0]!))
    }
  })

  it('passes the Korean and English validator regression cases', () => {
    const output = execFileSync(process.execPath, [fileURLToPath(new URL('../../scripts/notes/validate-notes.ts', import.meta.url)), '--self-test'], { encoding: 'utf8' })
    expect(output).not.toContain('FAIL')
    expect(output).toContain('valid English sample has no issues')
  })

  it.each(files)('%s parses, matches its path and shows no fact marker', (rel) => {
    const parts = notePathParts(`content/${rel.replace(/\\/g, '/')}`)!
    const { meta, body } = parseNoteSource(readFileSync(new URL(rel, root), 'utf8'), rel)
    expect(meta.exam.toLowerCase()).toBe(parts.examDir)
    expect(meta.task).toBe(parts.task)
    expect(getTask(meta.exam, meta.task), 'a task of the exam guide').toBeDefined()
    const sections = parseNoteBody(body)
    const locale = NOTE_LOCALES.find((l) => l === parts.locale)!
    expect(sections.map((s) => s.titleText)).toEqual(NOTE_HEADINGS[locale].slice(0, sections.length))
    expect(parseNoteFile(readFileSync(new URL(rel, root), 'utf8'), `content/${rel}`).locale).toBe(locale)
    expect(JSON.stringify(sections)).not.toMatch(/\{\s*(\d+\.\d+:)?f\d+/)
    // What the build serves for this note carries no marker outside code.
    expect(outsideCode(bodyOf(noteBodyModule(readFileSync(new URL(rel, root), 'utf8'))))).not.toMatch(/\{\s*(?:\d+\.\d+:)?f\d/)
  })
})

describe('exam-guide tasks', () => {
  it('come from tasks.json with only the fields the app shows', () => {
    const raw = JSON.parse(readFileSync(new URL('../../scripts/notes/tasks.json', import.meta.url), 'utf8'))
    const slim = slimTasks(raw)
    expect(Object.keys(slim).sort()).toEqual(['CCAO-F', 'CCAR-F'])
    expect(Object.keys(slim['CCAR-F']![0]!).sort()).toEqual(['domainId', 'id', 'statement', 'title'])
    expect(() => slimTasks({ X: [{ id: '1.1' }] })).toThrow(/needs id, domainId/)
  })

  it('reach the app through the build (CCAR-F 30, CCAO-F 21, each under its own domain)', () => {
    expect(examTasks('CCAR-F')).toHaveLength(30)
    expect(examTasks('ccao-f')).toHaveLength(21)
    for (const t of [...examTasks('CCAR-F'), ...examTasks('CCAO-F')]) expect(t.id.split('.')[0]).toBe(t.domainId.slice(1))
    expect(getTask('CCAR-F', '1.1')?.statement).toMatch(/agentic loops/)
    expect(getTask('CCAR-F', undefined)).toBeUndefined()
  })
})
