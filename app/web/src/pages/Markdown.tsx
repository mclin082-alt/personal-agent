import { type InlineRun, type MdBlock, parseMarkdown } from '@pa/domain';
import type { ReactNode } from 'react';

/**
 * Renders the domain Markdown subset (the same parser the Word and PDF exports use) as React
 * elements. No HTML is ever injected: every piece of text is a text node, and only http(s)
 * links are kept by the parser.
 */
function Inline({ runs }: { runs: readonly InlineRun[] }) {
  return (
    <>
      {runs.map((r, i) => {
        let node: ReactNode = r.text;
        if (r.code) node = <code>{node}</code>;
        if (r.italic) node = <em>{node}</em>;
        if (r.bold) node = <strong>{node}</strong>;
        if (r.href)
          node = (
            <a href={r.href} target="_blank" rel="noreferrer noopener">
              {node}
            </a>
          );
        // biome-ignore lint/suspicious/noArrayIndexKey: runs are static per render
        return <span key={i}>{node}</span>;
      })}
    </>
  );
}

function Block({ b }: { b: MdBlock }) {
  switch (b.kind) {
    case 'heading': {
      const H = (['h1', 'h2', 'h3'] as const)[b.level - 1] ?? 'h3';
      return (
        <H>
          <Inline runs={b.runs} />
        </H>
      );
    }
    case 'paragraph':
      return (
        <p>
          <Inline runs={b.runs} />
        </p>
      );
    case 'list': {
      const L = b.ordered ? 'ol' : 'ul';
      return (
        <L>
          {b.items.map((item, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: list items are static per render
            <li key={i}>
              <Inline runs={item} />
            </li>
          ))}
        </L>
      );
    }
    case 'quote':
      return (
        <blockquote>
          <Inline runs={b.runs} />
        </blockquote>
      );
    case 'code':
      return <pre>{b.text}</pre>;
    case 'rule':
      return <hr />;
    case 'table':
      return (
        <div className="md-table">
          <table>
            <thead>
              <tr>
                {b.header.map((c, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: cells are static per render
                  <th key={i}>
                    <Inline runs={c} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((row, r) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: rows are static per render
                <tr key={r}>
                  {row.map((c, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: cells are static per render
                    <td key={i}>
                      <Inline runs={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      {parseMarkdown(text).map((b, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: blocks are static per render
        <Block key={i} b={b} />
      ))}
    </div>
  );
}
