import { describe, expect, it } from 'vitest';
import {
  artifactExcerpt,
  artifactFileName,
  parseInline,
  parseMarkdown,
  writeDocumentArgsSchema,
} from './artifacts.ts';

describe('parseMarkdown', () => {
  it('reads headings, paragraphs, lists, quotes, code, rules and tables', () => {
    const md = [
      '# 报告标题',
      '',
      '第一段，**重点**和`代码`。',
      '续行。',
      '',
      '## 要点',
      '- 一',
      '- 二',
      '1. 甲',
      '2. 乙',
      '> 引用',
      '---',
      '| 项目 | 时间 |',
      '| --- | --- |',
      '| 报名 | 10 月 |',
      '```',
      'x = 1',
      '```',
    ].join('\n');
    const kinds = parseMarkdown(md).map((b) => b.kind);
    expect(kinds).toEqual([
      'heading',
      'paragraph',
      'heading',
      'list',
      'list',
      'quote',
      'rule',
      'table',
      'code',
    ]);
    const para = parseMarkdown(md)[1];
    expect(para?.kind === 'paragraph' && para.runs.map((r) => r.text).join('')).toBe(
      '第一段，重点和代码。 续行。',
    );
    const table = parseMarkdown(md).find((b) => b.kind === 'table');
    expect(table?.kind === 'table' && table.rows.length).toBe(1);
  });

  it('caps heading levels at 3', () => {
    expect(parseMarkdown('#### deep')[0]).toMatchObject({ kind: 'heading', level: 3 });
  });
});

describe('parseInline', () => {
  it('keeps only http(s) links', () => {
    expect(parseInline('[a](https://x.cn) [b](javascript:alert(1))')).toEqual([
      { text: 'a', href: 'https://x.cn' },
      { text: ' ' },
      { text: 'b' },
      { text: ')' },
    ]);
  });
  it('reads bold and italic', () => {
    expect(parseInline('**b** *i*')).toEqual([
      { text: 'b', bold: true },
      { text: ' ' },
      { text: 'i', italic: true },
    ]);
  });
});

describe('helpers', () => {
  it('makes a safe file name', () => {
    expect(artifactFileName('a/b: c?', 'docx')).toBe('a b c.docx');
    expect(artifactFileName('  ', 'pdf')).toBe('document.pdf');
  });
  it('makes an excerpt from paragraphs only', () => {
    expect(artifactExcerpt('# T\n\n正文 **粗体**。', 80)).toBe('正文 粗体。');
  });
  it('validates write_document arguments', () => {
    expect(writeDocumentArgsSchema.safeParse({ title: '六级备考', request: '写一份计划' }).success).toBe(
      true,
    );
    expect(writeDocumentArgsSchema.safeParse({ title: '', request: 'x' }).success).toBe(false);
  });
});
