import { Fragment, type ReactNode } from 'react'
import { parseMarkdown, type Block, type Inline } from '../lib/markdown'
import { GlossaryText, type GlossaryContext } from './GlossaryText'

/** How a note renders a `note:` link (a router link); without it the link text stays plain. */
export type NoteLinkRenderer = (task: string, children: ReactNode, key: number) => ReactNode

/** Render inline nodes. Only React elements, never HTML strings. */
function renderInlineNodes(nodes: Inline[], noteLink?: NoteLinkRenderer, glossary?: GlossaryContext): ReactNode[] {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'text':
        return <Fragment key={i}>{glossary ? <GlossaryText text={n.v} glossary={glossary} /> : n.v}</Fragment>
      case 'code':
        return <code key={i}>{n.v}</code>
      case 'strong':
        return <strong key={i}>{renderInlineNodes(n.c, noteLink, glossary)}</strong>
      case 'em':
        return <em key={i}>{renderInlineNodes(n.c, noteLink, glossary)}</em>
      case 'link':
        return noteLink ? noteLink(n.task, renderInlineNodes(n.c), i) : <Fragment key={i}>{renderInlineNodes(n.c)}</Fragment>
    }
  })
}

const lines = (ls: Inline[][], noteLink?: NoteLinkRenderer, glossary?: GlossaryContext) =>
  ls.map((l, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {renderInlineNodes(l, noteLink, glossary)}
    </Fragment>
  ))

/** Inline nodes as phrasing content (a note's section heading). */
export function InlineNodes({ nodes, noteLink }: { nodes: Inline[]; noteLink?: NoteLinkRenderer }) {
  return <>{renderInlineNodes(nodes, noteLink)}</>
}

/** Block rendering: <p>, <ul>, <ol>, <pre><code>. Use inside a <div>-like container. */
export function MarkdownBlocks({ text, glossary }: { text: string; glossary?: GlossaryContext }) {
  return <Blocks blocks={parseMarkdown(text)} glossary={glossary} />
}

/** Parsed blocks as elements. Notes pass their own blocks (with headings) and a link renderer. */
export function Blocks({ blocks, noteLink, glossary }: { blocks: readonly Block[]; noteLink?: NoteLinkRenderer; glossary?: GlossaryContext }) {
  return (
    <>
      {blocks.map((b: Block, i) => {
        switch (b.t) {
          case 'p':
            return <p key={i}>{lines(b.lines, noteLink, glossary)}</p>
          case 'h':
            return b.level === 2 ? <h2 key={i}>{renderInlineNodes(b.c, noteLink, glossary)}</h2> : <h3 key={i}>{renderInlineNodes(b.c, noteLink, glossary)}</h3>
          case 'ul':
            return (
              <ul key={i}>
                {b.items.map((it, j) => (
                  <li key={j}>{renderInlineNodes(it, noteLink, glossary)}</li>
                ))}
              </ul>
            )
          case 'ol':
            return (
              <ol key={i} start={b.start}>
                {b.items.map((it, j) => (
                  <li key={j}>{renderInlineNodes(it, noteLink, glossary)}</li>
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
export function MarkdownInline({ text, glossary }: { text: string; glossary?: GlossaryContext }) {
  const blocks = parseMarkdown(text)
  if (blocks.length === 1 && blocks[0]!.t === 'p' && blocks[0]!.lines.length === 1) {
    return <>{renderInlineNodes(blocks[0]!.lines[0]!, undefined, glossary)}</>
  }
  const parts: ReactNode[] = []
  blocks.forEach((b, i) => {
    if (i > 0) parts.push(<br key={`b${i}`} />)
    if (b.t === 'p') parts.push(<Fragment key={i}>{lines(b.lines, undefined, glossary)}</Fragment>)
    else if (b.t === 'pre') parts.push(<code key={i}>{b.v}</code>)
    else if (b.t === 'h') parts.push(<Fragment key={i}>{renderInlineNodes(b.c, undefined, glossary)}</Fragment>)
    else
      b.items.forEach((it, j) =>
        parts.push(
          <Fragment key={`${i}-${j}`}>
            {j > 0 && <br />}
            {b.t === 'ul' ? '• ' : `${b.start + j}. `}
            {renderInlineNodes(it, undefined, glossary)}
          </Fragment>,
        ),
      )
  })
  return <>{parts}</>
}

