import { z } from 'zod';

/**
 * Artifacts (Libraries tab): documents the assistant writes for the student, such as a short
 * research report. The body is Markdown, kept to a small subset so the web view, the Word export
 * and the PDF export all read it the same way (parseMarkdown below).
 */

export const ARTIFACT_KINDS = ['report'] as const;
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export const MAX_ARTIFACT_TITLE = 80;
export const MAX_ARTIFACT_BODY = 30_000;
export const ARTIFACT_FORMATS = ['docx', 'pdf', 'md'] as const;
export type ArtifactFormat = (typeof ARTIFACT_FORMATS)[number];

export const artifactSummarySchema = z.object({
  id: z.uuid(),
  kind: z.enum(ARTIFACT_KINDS),
  title: z.string(),
  /** First words of the body, for list rows. */
  excerpt: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ArtifactSummary = z.infer<typeof artifactSummarySchema>;

export const artifactViewSchema = artifactSummarySchema.extend({ body: z.string() });
export type ArtifactView = z.infer<typeof artifactViewSchema>;

export const artifactListResponseSchema = z.object({ artifacts: z.array(artifactSummarySchema) });
export type ArtifactListResponse = z.infer<typeof artifactListResponseSchema>;

/** Arguments of the `write_document` chat tool. */
export const writeDocumentArgsSchema = z.object({
  title: z.string().trim().min(1).max(MAX_ARTIFACT_TITLE),
  /** What the document should cover, in the student's words plus anything the model adds. */
  request: z.string().trim().min(1).max(2000),
  /** One web search to research the topic first; null when no outside facts are needed. */
  search_query: z.string().trim().min(1).max(200).nullable().optional(),
});
export type WriteDocumentArgs = z.infer<typeof writeDocumentArgsSchema>;

export function artifactFileName(title: string, format: ArtifactFormat): string {
  const base =
    title
      .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_ARTIFACT_TITLE) || 'document';
  return `${base}.${format}`;
}

export function artifactExcerpt(body: string, max = 80): string {
  const text = parseMarkdown(body)
    .flatMap((b) => (b.kind === 'paragraph' ? [inlineText(b.runs)] : []))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

// ---------------------------------------------------------------------------
// Markdown subset: headings, paragraphs, lists, quotes, code blocks, rules, tables;
// inline bold, italic, code and links. Anything else is kept as plain text.
// ---------------------------------------------------------------------------

export interface InlineRun {
  readonly text: string;
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly code?: boolean;
  /** Only http(s) links are kept. */
  readonly href?: string;
}

export type MdBlock =
  | { readonly kind: 'heading'; readonly level: 1 | 2 | 3; readonly runs: readonly InlineRun[] }
  | { readonly kind: 'paragraph'; readonly runs: readonly InlineRun[] }
  | {
      readonly kind: 'list';
      readonly ordered: boolean;
      readonly items: readonly (readonly InlineRun[])[];
    }
  | { readonly kind: 'quote'; readonly runs: readonly InlineRun[] }
  | { readonly kind: 'code'; readonly text: string }
  | { readonly kind: 'rule' }
  | {
      readonly kind: 'table';
      readonly header: readonly (readonly InlineRun[])[];
      readonly rows: readonly (readonly (readonly InlineRun[])[])[];
    };

export function inlineText(runs: readonly InlineRun[]): string {
  return runs.map((r) => r.text).join('');
}

const INLINE_RE = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|\*[^*\s][^*]*\*)/g;

export function parseInline(text: string): InlineRun[] {
  const runs: InlineRun[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const at = m.index ?? 0;
    if (at > last) runs.push({ text: text.slice(last, at) });
    const t = m[0];
    if (t.startsWith('**') || t.startsWith('__')) runs.push({ text: t.slice(2, -2), bold: true });
    else if (t.startsWith('`')) runs.push({ text: t.slice(1, -1), code: true });
    else if (t.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(t);
      const label = link?.[1] ?? t;
      const href = link?.[2] ?? '';
      runs.push(/^https?:\/\//i.test(href) ? { text: label, href } : { text: label });
    } else runs.push({ text: t.slice(1, -1), italic: true });
    last = at + t.length;
  }
  if (last < text.length) runs.push({ text: text.slice(last) });
  return runs.filter((r) => r.text !== '');
}

const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const isTableRule = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const cells = (l: string) =>
  l
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => parseInline(c.trim()));

export function parseMarkdown(md: string): MdBlock[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MdBlock[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: 'paragraph', runs: parseInline(para.join(' ')) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const trimmed = line.trim();
    if (trimmed === '') {
      flush();
      continue;
    }
    if (trimmed.startsWith('```')) {
      flush();
      const code: string[] = [];
      for (i++; i < lines.length && !(lines[i] as string).trim().startsWith('```'); i++) {
        code.push(lines[i] as string);
      }
      blocks.push({ kind: 'code', text: code.join('\n') });
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (h) {
      flush();
      const level = Math.min((h[1] as string).length, 3) as 1 | 2 | 3;
      blocks.push({ kind: 'heading', level, runs: parseInline((h[2] as string).replace(/\s#+$/, '')) });
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flush();
      blocks.push({ kind: 'rule' });
      continue;
    }
    if (isTableRow(line) && i + 1 < lines.length && isTableRule(lines[i + 1] as string)) {
      flush();
      const header = cells(line);
      const rows: InlineRun[][][] = [];
      for (i += 2; i < lines.length && isTableRow(lines[i] as string); i++)
        rows.push(cells(lines[i] as string));
      i--;
      blocks.push({ kind: 'table', header, rows });
      continue;
    }
    const bullet = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (bullet) {
      flush();
      const ordered = /\d/.test(bullet[1] as string);
      const items: InlineRun[][] = [parseInline(bullet[2] as string)];
      for (; i + 1 < lines.length; i++) {
        const next = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i + 1] as string);
        if (!next || /\d/.test(next[1] as string) !== ordered) break;
        items.push(parseInline(next[2] as string));
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }
    if (trimmed.startsWith('>')) {
      flush();
      const quote: string[] = [trimmed.replace(/^>\s?/, '')];
      for (; i + 1 < lines.length && (lines[i + 1] as string).trim().startsWith('>'); i++) {
        quote.push((lines[i + 1] as string).trim().replace(/^>\s?/, ''));
      }
      blocks.push({ kind: 'quote', runs: parseInline(quote.join(' ')) });
      continue;
    }
    para.push(trimmed);
  }
  flush();
  return blocks;
}
