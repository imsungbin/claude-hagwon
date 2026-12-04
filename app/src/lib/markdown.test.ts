import { describe, expect, it } from 'vitest'
import { inlineText, parseInline, parseMarkdown, stripFactMarkers, type Block, type Inline } from './markdown'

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

describe('concept-note extensions (opt-in)', () => {
  it('leave question text exactly as before', () => {
    const text = '## Not a heading\n- one item\nSee [x](note:1.4) {f3}'
    expect(parseMarkdown(text)).toEqual([
      { t: 'p', lines: [[{ t: 'text', v: '## Not a heading' }], [{ t: 'text', v: '- one item' }], [{ t: 'text', v: 'See [x](note:1.4) {f3}' }]] },
    ])
  })

  it('in notes: headings, one-line lists, note links only, and fact markers dropped', () => {
    expect(parseMarkdown('## 핵심 개념\n\n### 둘째 {f1}\n\n- 하나 {f2 f3}\n\n문장. {2.1:f4} 다음. [문서](https://x.y) [과제 1.4](note:1.4)', { note: true })).toEqual([
      { t: 'h', level: 2, c: [{ t: 'text', v: '핵심 개념' }] },
      { t: 'h', level: 3, c: [{ t: 'text', v: '둘째' }] },
      { t: 'ul', items: [[{ t: 'text', v: '하나' }]] },
      {
        t: 'p',
        lines: [[{ t: 'text', v: '문장. 다음. [문서](https://x.y) ' }, { t: 'link', task: '1.4', c: [{ t: 'text', v: '과제 1.4' }] }]],
      },
    ])
  })

  it('drop markers only outside code spans and only after a space', () => {
    expect(parseInline('값은 `a {f2} b` 예요. {f3}', { note: true })).toEqual([
      { t: 'text', v: '값은 ' },
      { t: 'code', v: 'a {f2} b' },
      { t: 'text', v: ' 예요.' },
    ])
    expect(parseInline('붙은x{f1} 그대로', { note: true })).toEqual([{ t: 'text', v: '붙은x{f1} 그대로' }])
    expect(stripFactMarkers('`a {f2} b` 끝 {f2}')).toBe('`a {f2} b` 끝')
  })

  it('render a note link inside bold, and leave one inside a code span as code', () => {
    expect(parseInline('**자세한 건 [과제 1.2](note:1.2)에 있어요**', { note: true })).toEqual([
      {
        t: 'strong',
        c: [
          { t: 'text', v: '자세한 건 ' },
          { t: 'link', task: '1.2', c: [{ t: 'text', v: '과제 1.2' }] },
          { t: 'text', v: '에 있어요' },
        ],
      },
    ])
    expect(parseInline('`[과제 1.2](note:1.2)` 형식', { note: true })).toEqual([
      { t: 'code', v: '[과제 1.2](note:1.2)' },
      { t: 'text', v: ' 형식' },
    ])
    expect(parseInline('[`stop_reason` 노트](note:1.1)', { note: true })).toEqual([
      { t: 'link', task: '1.1', c: [{ t: 'code', v: 'stop_reason' }, { t: 'text', v: ' 노트' }] },
    ])
    // Question text never gets note links.
    expect(parseInline('**a [x](note:1.2)**')).toEqual([{ t: 'strong', c: [{ t: 'text', v: 'a [x](note:1.2)' }] }])
  })

  it('keep code blocks and code spans intact in notes', () => {
    expect(parseMarkdown('```\nif x {f1}\n```', { note: true })).toEqual([{ t: 'pre', lang: '', v: 'if x {f1}' }])
    expect(stripFactMarkers('`{a}` 값 {f1}')).toBe('`{a}` 값')
  })
})
