import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Blocks, MarkdownBlocks } from '../components/Markdown'
import { Localized } from '../components/Localized'
import { parseMarkdown } from '../lib/markdown'
import { glossaryParts } from './load'
import { glossaryMatcher, parseGlossary } from './parse'

const source = (exam: string) => readFileSync(new URL(`../content/${exam}/i18n/glossary.md`, import.meta.url), 'utf8')
const match = glossaryMatcher(parseGlossary(source('ccar-f')))
const terms = (text: string) => match(text).filter((part) => part.entry).map((part) => part.text)

describe('exam glossary data and matching', () => {
  it('reads only bilingual definitions, with evidence for every entry', () => {
    for (const [exam, count] of [['ccar-f', 22], ['ccao-f', 24]] as const) {
      const entries = parseGlossary(source(exam))
      expect(entries).toHaveLength(count)
      for (const entry of entries) {
        expect(entry.definition.en.length).toBeGreaterThan(15)
        expect(entry.definition.ko).toMatch(/예요\.|이에요\./)
        for (const ref of entry.evidence.split(',')) {
          if (ref.startsWith('docs:')) continue
          const [task, fact] = ref.split(':')
          const ledger = JSON.parse(readFileSync(new URL(`../../scripts/notes/ledger/${exam}/${task}.json`, import.meta.url), 'utf8')) as { facts: { id: string }[] }
          expect(ledger.facts.some((f) => f.id === fact), ref).toBe(true)
        }
      }
    }
  })

  it('rejects missing sections, incomplete rows and duplicate aliases', () => {
    expect(() => parseGlossary('## 용어집\n')).toThrow(/section/)
    const header = '## 학습 용어 정의\n| en | ko | en definition | ko definition | evidence |\n|---|---|---|---|---|\n'
    expect(() => parseGlossary(header)).toThrow(/empty/)
    expect(() => parseGlossary(header + '| agent | 에이전트 | | 뜻 | 1.1:f1 |')).toThrow(/rows/)
    expect(() => parseGlossary(header + '| agent / Agent | 에이전트 | Meaning | 뜻 | 1.1:f1 |\n| agent | 다른 뜻 | Meaning | 뜻 | 1.1:f2 |')).toThrow(/Duplicate/)
  })

  it('keeps longest phrases, case, plural aliases and Korean particles', () => {
    const text = '에이전트 루프는 에이전트가 돌려요. SUBAGENTS use tool calls and a tool result.'
    expect(terms(text)).toEqual(['에이전트 루프', '에이전트', 'SUBAGENTS', 'tool calls', 'tool result'])
    expect(match(text).map((p) => p.text).join('')).toBe(text)
  })

  it('does not match substrings, identifiers, raw URLs or translation instructions', () => {
    expect(terms('agentic myagent subagents_extra tool_calls https://example.com/agent/context-window?skill=hook Which two')).toEqual([])
  })

  it('uses the content exam and leaves unknown exams plain', () => {
    expect(glossaryParts('CCAO-F', 'Project')[0]?.entry).toBeDefined()
    expect(glossaryParts('CCAR-F', 'Project')[0]?.entry).toBeUndefined()
    expect(glossaryParts('UNKNOWN', 'agent')).toEqual([{ text: 'agent' }])
  })

  it('distinguishes named features from ordinary English words', () => {
    const parts = glossaryParts('CCAO-F', 'Project project Skill skill Research research')
    expect(parts.filter((part) => part.entry).map((part) => part.text)).toEqual(['Project', 'Skill', 'Research'])
  })
})

describe('glossary rendering', () => {
  it('opts in only for explanation content and follows its actual fallback locale', () => {
    const plain = renderToStaticMarkup(createElement(Localized, { text: { en: 'agent' }, locale: 'ko', block: true }))
    expect(plain).not.toContain('glossary-term')
    const defined = renderToStaticMarkup(createElement(Localized, { text: { en: 'agent' }, locale: 'ko', block: true, glossaryExam: 'CCAR-F' }))
    expect(defined).toContain('aria-haspopup="dialog"')
    expect(defined).toContain('aria-expanded="false"')
    expect(defined).toContain('popover="auto"')
    expect(defined).toContain('popoverTargetAction="hide"')
    expect(defined).not.toContain('glossaryExam=')
    expect(defined).toMatch(/class="glossary-term" lang="ko"[^>]+aria-label="agent 뜻 보기"/)
    expect(defined).toContain('<span lang="en">agent</span>')
    expect(defined).toMatch(/role="dialog"[^>]+lang="en"/)
    expect(defined).toContain('A system in which a language model')
    expect(defined).not.toContain('진행 단계')
  })

  it('defines emphasized prose but preserves inline code and fenced code', () => {
    const html = renderToStaticMarkup(createElement(MarkdownBlocks, {
      text: '**agent** and *subagent* with `agent`\n\n```txt\nagent\n```',
      glossary: { examCode: 'CCAR-F', locale: 'ko' },
    }))
    expect(html.match(/class="glossary-term"/g)).toHaveLength(2)
    expect(html).toContain('<code>agent</code>')
    expect(html).toContain('<pre data-lang="txt"><code>agent</code></pre>')
    expect(html).toContain('진행 단계')
  })

  it('keeps note links free of nested interactive elements', () => {
    const html = renderToStaticMarkup(createElement(Blocks, {
      blocks: parseMarkdown('**[agent](note:1.1)** and agent', { note: true }),
      noteLink: (_task, children, key) => createElement('a', { key, href: '/study/notes/ccar-f/1-1' }, children),
      glossary: { examCode: 'CCAR-F', locale: 'en' },
    }))
    expect(html).toContain('<a href="/study/notes/ccar-f/1-1">agent</a>')
    expect(html.match(/class="glossary-term"/g)).toHaveLength(1)
  })
})
