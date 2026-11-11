import { type InlineRun, type MdBlock, parseMarkdown } from '@pa/domain';
import {
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

/** Word export of an artifact: the domain Markdown subset mapped to Word paragraphs. */

const FONT = { ascii: 'Calibri', eastAsia: 'Microsoft YaHei', hAnsi: 'Calibri' };
const HEADING = { 1: HeadingLevel.HEADING_1, 2: HeadingLevel.HEADING_2, 3: HeadingLevel.HEADING_3 } as const;

function runs(items: readonly InlineRun[]): (TextRun | ExternalHyperlink)[] {
  return items.map((r) => {
    const run = new TextRun({
      text: r.text,
      bold: r.bold ?? false,
      italics: r.italic ?? false,
      ...(r.code ? { font: 'Consolas' } : {}),
      ...(r.href ? { style: 'Hyperlink' } : {}),
    });
    return r.href ? new ExternalHyperlink({ link: r.href, children: [run] }) : run;
  });
}

const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB' };

function block(b: MdBlock, listIndex: number): (Paragraph | Table)[] {
  switch (b.kind) {
    case 'heading':
      return [new Paragraph({ heading: HEADING[b.level], children: runs(b.runs) })];
    case 'paragraph':
      return [new Paragraph({ children: runs(b.runs), spacing: { after: 120 } })];
    case 'list':
      return b.items.map(
        (item) =>
          new Paragraph({
            children: runs(item),
            // Each ordered list restarts at 1: one numbering instance per list.
            numbering: { reference: b.ordered ? 'ordered' : 'bullet', level: 0, instance: listIndex },
          }),
      );
    case 'quote':
      return [
        new Paragraph({
          children: runs(b.runs),
          indent: { left: 400 },
          border: { left: { style: BorderStyle.SINGLE, size: 12, color: 'CCCCCC', space: 8 } },
        }),
      ];
    case 'code':
      return b.text
        .split('\n')
        .map(
          (line) => new Paragraph({ children: [new TextRun({ text: line, font: 'Consolas', size: 20 })] }),
        );
    case 'rule':
      return [new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CCCCCC' } } })];
    case 'table': {
      const row = (cells: readonly (readonly InlineRun[])[], header: boolean) =>
        new TableRow({
          tableHeader: header,
          children: cells.map(
            (c) =>
              new TableCell({
                borders: { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder },
                children: [
                  new Paragraph({ children: runs(header ? c.map((r) => ({ ...r, bold: true })) : c) }),
                ],
              }),
          ),
        });
      return [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [row(b.header, true), ...b.rows.map((r) => row(r, false))],
        }),
        new Paragraph({}),
      ];
    }
  }
}

export async function artifactToDocx(title: string, body: string): Promise<Buffer> {
  const blocks = parseMarkdown(body);
  // The writer starts with the title as a heading; do not repeat it.
  const first = blocks[0];
  const hasTitle = first?.kind === 'heading' && first.level === 1;
  const doc = new Document({
    title,
    creator: 'Personal Agent',
    styles: {
      default: {
        document: { run: { font: FONT, size: 22 }, paragraph: { spacing: { line: 300 } } },
        title: { run: { font: FONT, size: 40, bold: true, color: '1F1F1F' } },
        heading1: {
          run: { font: FONT, size: 36, bold: true, color: '1F1F1F' },
          paragraph: { spacing: { before: 120, after: 200 } },
        },
        heading2: {
          run: { font: FONT, size: 28, bold: true, color: '1F1F1F' },
          paragraph: { spacing: { before: 280, after: 120 } },
        },
        heading3: {
          run: { font: FONT, size: 24, bold: true, color: '1F1F1F' },
          paragraph: { spacing: { before: 200, after: 80 } },
        },
        hyperlink: { run: { color: '1A56C4', underline: {} } },
      },
    },
    numbering: {
      config: [
        {
          reference: 'bullet',
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '•',
              style: { paragraph: { indent: { left: 400, hanging: 260 } } },
            },
          ],
        },
        {
          reference: 'ordered',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              style: { paragraph: { indent: { left: 400, hanging: 260 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        children: [
          ...(hasTitle
            ? []
            : [new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(title)] })]),
          ...blocks.flatMap((b, i) => block(b, i)),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}
