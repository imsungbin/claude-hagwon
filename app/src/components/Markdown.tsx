import { Fragment, type ReactNode } from 'react'
import { parseMarkdown, type Block, type Inline } from '../lib/markdown'

/** Render inline nodes. Only React elements, never HTML strings. */
function renderInlineNodes(nodes: Inline[]): ReactNode[] {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'text':
        return <Fragment key={i}>{n.v}</Fragment>
      case 'code':
        return <code key={i}>{n.v}</code>
      case 'strong':
        return <strong key={i}>{renderInlineNodes(n.c)}</strong>
      case 'em':
        return <em key={i}>{renderInlineNodes(n.c)}</em>
    }
  })
}

const lines = (ls: Inline[][]) =>
  ls.map((l, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {renderInlineNodes(l)}
    </Fragment>
  ))

/** Block rendering: <p>, <ul>, <ol>, <pre><code>. Use inside a <div>-like container. */
export function MarkdownBlocks({ text }: { text: string }) {
  return (
    <>
      {parseMarkdown(text).map((b: Block, i) => {
        switch (b.t) {
          case 'p':
            return <p key={i}>{lines(b.lines)}</p>
          case 'ul':
            return (
              <ul key={i}>
                {b.items.map((it, j) => (
                  <li key={j}>{renderInlineNodes(it)}</li>
                ))}
              </ul>
            )
          case 'ol':
            return (
              <ol key={i} start={b.start}>
                {b.items.map((it, j) => (
                  <li key={j}>{renderInlineNodes(it)}</li>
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

