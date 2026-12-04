import { Fragment, type ReactNode } from 'react'
import { parseMarkdown, type Block, type Inline } from '../lib/markdown'

/** How a note renders a `note:` link (a router link); without it the link text stays plain. */
export type NoteLinkRenderer = (task: string, children: ReactNode, key: number) => ReactNode

/** Render inline nodes. Only React elements, never HTML strings. */
function renderInlineNodes(nodes: Inline[], noteLink?: NoteLinkRenderer): ReactNode[] {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'text':
        return <Fragment key={i}>{n.v}</Fragment>
      case 'code':
        return <code key={i}>{n.v}</code>
      case 'strong':
        return <strong key={i}>{renderInlineNodes(n.c, noteLink)}</strong>
      case 'em':
        return <em key={i}>{renderInlineNodes(n.c, noteLink)}</em>
      case 'link':
        return noteLink ? noteLink(n.task, renderInlineNodes(n.c), i) : <Fragment key={i}>{renderInlineNodes(n.c)}</Fragment>
    }
  })
}

const lines = (ls: Inline[][], noteLink?: NoteLinkRenderer) =>
  ls.map((l, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {renderInlineNodes(l, noteLink)}
    </Fragment>
  ))

/** Inline nodes as phrasing content (a note's section heading). */
export function InlineNodes({ nodes, noteLink }: { nodes: Inline[]; noteLink?: NoteLinkRenderer }) {
  return <>{renderInlineNodes(nodes, noteLink)}</>
}

/** Block rendering: <p>, <ul>, <ol>, <pre><code>. Use inside a <div>-like container. */
export function MarkdownBlocks({ text }: { text: string }) {
  return <Blocks blocks={parseMarkdown(text)} />
}

/** Parsed blocks as elements. Notes pass their own blocks (with headings) and a link renderer. */
export function Blocks({ blocks, noteLink }: { blocks: readonly Block[]; noteLink?: NoteLinkRenderer }) {
  return (
    <>
      {blocks.map((b: Block, i) => {
        switch (b.t) {
          case 'p':
            return <p key={i}>{lines(b.lines, noteLink)}</p>
          case 'h':
            return b.level === 2 ? <h2 key={i}>{renderInlineNodes(b.c, noteLink)}</h2> : <h3 key={i}>{renderInlineNodes(b.c, noteLink)}</h3>
          case 'ul':
            return (
              <ul key={i}>
                {b.items.map((it, j) => (
                  <li key={j}>{renderInlineNodes(it, noteLink)}</li>
                ))}
              </ul>
            )
          case 'ol':
            return (
              <ol key={i} start={b.start}>
                {b.items.map((it, j) => (
                  <li key={j}>{renderInlineNodes(it, noteLink)}</li>
                ))}
              </ol>
            )
          case 'pre':
            return (
              <pre key={i} data-lang={b.lang || undefined}>
                <code>{b.v}</code>
              </pre>
            )
        }
      })}
    </>
  )
}

/**
 * Phrasing-only rendering for places where block elements are invalid (inside <label>,
 * <legend>, <span>): paragraphs and list items become line breaks, code blocks become <code>.
 */
export function MarkdownInline({ text }: { text: string }) {
  const blocks = parseMarkdown(text)
  if (blocks.length === 1 && blocks[0]!.t === 'p' && blocks[0]!.lines.length === 1) {
    return <>{renderInlineNodes(blocks[0]!.lines[0]!)}</>
  }
  const parts: ReactNode[] = []
  blocks.forEach((b, i) => {
    if (i > 0) parts.push(<br key={`b${i}`} />)
    if (b.t === 'p') parts.push(<Fragment key={i}>{lines(b.lines)}</Fragment>)
    else if (b.t === 'pre') parts.push(<code key={i}>{b.v}</code>)
    else if (b.t === 'h') parts.push(<Fragment key={i}>{renderInlineNodes(b.c)}</Fragment>)
    else
      b.items.forEach((it, j) =>
        parts.push(
          <Fragment key={`${i}-${j}`}>
            {j > 0 && <br />}
            {b.t === 'ul' ? '• ' : `${b.start + j}. `}
            {renderInlineNodes(it)}
          </Fragment>,
        ),
      )
  })
  return <>{parts}</>
}

