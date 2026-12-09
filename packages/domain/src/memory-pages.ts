import { z } from 'zod';

/**
 * The identity, index and synthesis layers of memory (ADR 0048, after Muse's write side):
 * - pages, one per person or group in the person's life (memory/people/<name>.md,
 *   memory/groups/<name>.md), each kind with a generated INDEX.md;
 * - (claims and the bank moved to memory-claims.ts with ADR 0051);
 * - dreaming: a nightly reflection (dreams/YYYY-MM-DD.md) and the synthesis of who they are and
 *   how to act for them (dreams/alignment/ALIGNMENT_SYNTHESIS.md).
 */

export const PAGE_KINDS = ['person', 'group'] as const;
export type PageKind = (typeof PAGE_KINDS)[number];
export const isPageKind = (s: string): s is PageKind => (PAGE_KINDS as readonly string[]).includes(s);

export const PAGE_MAX_CHARS = 1500;
/** Pages of one kind a person can have. */
export const MAX_PAGES = 60;
/** Index lines given to the model per kind. */
export const INDEX_LINES_IN_PROMPT = 30;
/** Pages given in full because their name came up. */
export const NAMED_PAGES_IN_PROMPT = 3;
export const PAGE_NAME_MAX_CHARS = 20;
/** Headings of a person's or group's page. */
export const PAGE_SECTIONS = ['关系', '近况', '偏好', '其他'] as const;

/** A page name as stored: one line, no path characters, short. Null when nothing is left. */
export function pageName(s: string | null | undefined): string | null {
  const n = s
    ?.replace(/[\\/:*?"<>|#\n\r\t]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PAGE_NAME_MAX_CHARS);
  return n || null;
}

const FOLDERS: Record<PageKind, string> = { person: 'people', group: 'groups' };

/**
 * Daily notes (ADR 0050): what happened that day, one line each with its time, at
 * memory/YYYY-MM-DD.md, where Muse keeps them. Stored as pages of kind daily, named by the day.
 */
export const DAILY_MAX_CHARS = 2500;
export const dailyPath = (day: string) => `memory/${day}.md`;
/** The trail of memory changes (ADR 0046) per day; it was at memory/YYYY-MM-DD.md before ADR 0050. */
export const changesPath = (day: string) => `memory/changes/${day}.md`;
export const pagePath = (kind: PageKind, name: string) => `memory/${FOLDERS[kind]}/${name}.md`;
export const indexPath = (kind: PageKind) => `memory/${FOLDERS[kind]}/INDEX.md`;

export interface PageSummary {
  readonly kind: PageKind;
  readonly name: string;
  readonly body: string;
  readonly updatedAt: string;
  /** Indexed lines on the page and elsewhere, and active claims, that mention the name. */
  readonly mentions: number;
}

/** The first line under 关系, or the first fact line: what the index says about a page. */
export function pageGist(body: string): string {
  const lines = body.split('\n');
  const h = lines.findIndex((l) => /^#{1,6}\s+关系\s*$/.test(l));
  const pool = h >= 0 ? lines.slice(h + 1) : lines;
  const first = pool.find((l) => l.trim() !== '' && !/^#{1,6}\s/.test(l)) ?? '';
  return first
    .replace(/^\s*[-*•]\s*/, '')
    .replace(/\s*（\d{1,2}月\d{1,2}日起?）\s*$/, '')
    .trim()
    .slice(0, 60);
}

/** Closest first: most mentions, then the most recently changed. Muse orders by closeness. */
export function byCloseness(pages: readonly PageSummary[]): PageSummary[] {
  return [...pages].sort((a, b) => b.mentions - a.mentions || b.updatedAt.localeCompare(a.updatedAt));
}

/** INDEX.md of one kind, as the person reads it and the model gets it. */
export function pageIndexBody(kind: PageKind, pages: readonly PageSummary[], limit?: number): string {
  const sorted = byCloseness(pages.filter((p) => p.kind === kind)).slice(0, limit);
  const title = kind === 'person' ? '# 人物' : '# 群体';
  if (sorted.length === 0) return `${title}\n\n（还没有）`;
  return [
    title,
    '',
    '按提到的次数和最近一次排。',
    '',
    ...sorted.map((p) => `- ${p.name}：${pageGist(p.body) || '（没写关系）'}`),
  ].join('\n');
}

/** Pages whose name appears in the text, closest first. */
export function pagesNamedIn(pages: readonly PageSummary[], text: string, limit = NAMED_PAGES_IN_PROMPT) {
  return byCloseness(pages.filter((p) => p.name.length >= 2 && text.includes(p.name))).slice(0, limit);
}

const OFFSET_MS = 8 * 3_600_000;
/** 2026-12-07 in Asia/Shanghai. */
export const shanghaiDayOf = (iso: string) =>
  new Date(Date.parse(iso) + OFFSET_MS).toISOString().slice(0, 10);

export function fileLabel(file: string, page: string | null): string {
  if (file === 'person' && page) return pagePath('person', page);
  if (file === 'group' && page) return pagePath('group', page);
  if (file === 'dream' && page) return `dreams/${page}.md`;
  if (file === 'daily' && page) return dailyPath(page);
  const fixed: Record<string, string> = {
    memory: 'MEMORY.md',
    user: 'USER.md',
    agents: 'AGENTS.md',
    soul: 'SOUL.md',
    identity: 'IDENTITY.md',
  };
  return fixed[file] ?? file;
}

// --- the files System files lists beyond the editable ones ------------------------------------

export const memoryFileSchema = z.object({
  path: z.string(),
  body: z.string(),
  updatedAt: z.string().nullable(),
  /** The person may save it as a whole text. */
  editable: z.boolean(),
  /** The person may delete it. */
  deletable: z.boolean(),
  /** What the file is, in one sentence, for the page. */
  hint: z.string(),
  /**
   * Read-only text shown after the file (ADR 0051): a day's note gets its 核实摘录 sections, one
   * per upkeep run. Not part of the file, never in a prompt.
   */
  appendix: z.string().nullable().optional(),
});
export type MemoryFileView = z.infer<typeof memoryFileSchema>;
export const memoryFilesResponseSchema = z.object({ files: z.array(memoryFileSchema) });

/** A page (1,500 characters) or the synthesis (2,500), saved as a whole text. */
export const pageInputSchema = z.object({
  body: z.string().max(2500),
  version: z.string().nullable(),
});

/** dreams/alignment/ALIGNMENT_SYNTHESIS.md */
export const ALIGNMENT_PATH = 'dreams/alignment/ALIGNMENT_SYNTHESIS.md';
export const ALIGNMENT_NAME = 'ALIGNMENT_SYNTHESIS';
export const ALIGNMENT_MAX_CHARS = 2500;
export const dreamPath = (day: string) => `dreams/${day}.md`;

/**
 * Where a System files path points: an editable or deletable page, a daily note, or a dream day. Null for any
 * other path (the fixed files have their own routes).
 */
export function parseLayerPath(
  path: string,
):
  | { readonly kind: PageKind; readonly name: string }
  | { readonly kind: 'dream'; readonly name: string }
  | { readonly kind: 'alignment'; readonly name: string }
  | { readonly kind: 'daily'; readonly name: string }
  | null {
  if (path === ALIGNMENT_PATH) return { kind: 'alignment', name: ALIGNMENT_NAME };
  const n = /^memory\/(\d{4}-\d{2}-\d{2})\.md$/.exec(path);
  if (n?.[1]) return { kind: 'daily', name: n[1] };
  const d = /^dreams\/(\d{4}-\d{2}-\d{2})\.md$/.exec(path);
  if (d?.[1]) return { kind: 'dream', name: d[1] };
  const m = /^memory\/(people|groups)\/(.+)\.md$/.exec(path);
  if (!m?.[1] || !m[2] || m[2] === 'INDEX') return null;
  const name = pageName(m[2]);
  if (name !== m[2]) return null;
  return { kind: m[1] === 'people' ? 'person' : 'group', name };
}
