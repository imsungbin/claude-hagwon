import { describe, expect, it } from 'vitest'
import { inlineText, parseInline, parseMarkdown, type Block, type Inline } from './markdown'

const kinds = (nodes: Inline[]) => nodes.map((n) => n.t)

describe('inline markdown', () => {
  it('parses code, strong and em', () => {
    expect(parseInline('Use `tool_choice` with **forced** calls, *before* batching.')).toEqual([
      { t: 'text', v: 'Use ' },
      { t: 'code', v: 'tool_choice' },
      { t: 'text', v: ' with ' },
      { t: 'strong', c: [{ t: 'text', v: 'forced' }] },
      { t: 'text', v: ' calls, ' },
      { t: 'em', c: [{ t: 'text', v: 'before' }] },
      { t: 'text', v: ' batching.' },
    ])
  })

  it('keeps code inside strong', () => {
    expect(parseInline('**use `x` here**')).toEqual([
      { t: 'strong', c: [{ t: 'text', v: 'use ' }, { t: 'code', v: 'x' }, { t: 'text', v: ' here' }] },
    ])
  })

  it('leaves glob patterns and lone asterisks literal', () => {
    for (const s of [
      '* matches within one folder level; **/ matches any number of folders. services/**/*.rs matches every .rs file under services/, however deep.',
      'Add paths: **/db/**/*.sql to the rule file',
      'Glob with the pattern **/IntegrationTests/**/*.cs',
      'A single * matches, so "app/*.dart" only matches Dart files; "app/**/*.dart" matches all.',
      'Compute 2 * 3 * 4.',
    ]) {
      const nodes = parseInline(s)
      expect(kinds(nodes)).toEqual(['text'])
      expect(inlineText(nodes)).toBe(s)
    }
  })

  it('allows a slash command in bold and Korean particles after a delimiter', () => {
    expect(kinds(parseInline('**/compact for valid context.** Then go on.'))).toEqual(['strong', 'text'])
    expect(parseInline('**강조**는 이렇게')[0]).toEqual({ t: 'strong', c: [{ t: 'text', v: '강조' }] })
  })

  it('never produces HTML: angle brackets stay text', () => {
    expect(parseInline('<img src=x onerror=alert(1)> **b**')).toEqual([
      { t: 'text', v: '<img src=x onerror=alert(1)> ' },
      { t: 'strong', c: [{ t: 'text', v: 'b' }] },
    ])
  })
})

describe('block markdown', () => {
  it('splits paragraphs, line breaks and lists', () => {
    const blocks = parseMarkdown('The math:\n- one\n- two\n\nSecond para\nline two')
    expect(blocks.map((b) => b.t)).toEqual(['p', 'ul', 'p'])
    expect((blocks[2] as Extract<Block, { t: 'p' }>).lines).toHaveLength(2)
  })

  it('needs two lines for a list, so a sentence starting with "* " stays text', () => {
    expect(parseMarkdown('* matches one level').map((b) => b.t)).toEqual(['p'])
    const ol = parseMarkdown('3. c\n4. d')[0]
    expect(ol).toMatchObject({ t: 'ol', start: 3 })
  })

  it('parses fenced code verbatim and treats an unclosed fence as text', () => {
    expect(parseMarkdown('Before\n```json\n{"a": "**x**"}\n```\nAfter')).toEqual([
      { t: 'p', lines: [[{ t: 'text', v: 'Before' }]] },
      { t: 'pre', lang: 'json', v: '{"a": "**x**"}' },
      { t: 'p', lines: [[{ t: 'text', v: 'After' }]] },
    ])
    expect(parseMarkdown('```\nno end').map((b) => b.t)).toEqual(['p'])
  })
})
