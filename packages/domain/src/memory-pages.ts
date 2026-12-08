import { z } from 'zod';

/**
 * The identity, index and synthesis layers of memory (ADR 0048, after Muse's write side):
 * - pages, one per person or group in the person's life (memory/people/<name>.md,
 *   memory/groups/<name>.md), each kind with a generated INDEX.md;
 * - claims: one per memory line, kept by the server (memory/bank/<kind>.md, read only);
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
  /** Memory lines (active claims) on the page and elsewhere that mention the name. */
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

// --- claims, the index layer -------------------------------------------------------------------

/** Muse's bank: facts about the world, what happened, opinions and preferences, reflections. */
export const CLAIM_KINDS = ['world', 'experience', 'opinions', 'reflections'] as const;
export type ClaimKind = (typeof CLAIM_KINDS)[number];
export const CLAIM_CONFIDENCE = ['high', 'medium', 'low'] as const;
export type ClaimConfidence = (typeof CLAIM_CONFIDENCE)[number];
export const CLAIM_SOURCES = ['chat', 'you', 'upkeep', 'dream'] as const;
export type ClaimSource = (typeof CLAIM_SOURCES)[number];
export const CLAIM_STATUS = ['active', 'superseded', 'removed'] as const;
export type ClaimStatus = (typeof CLAIM_STATUS)[number];

const EXPERIENCE_SECTIONS = new Set(['事实', '承诺', '近况', '没办完的事', '决定']);

/**
 * Which bank a line goes to, from its file and heading. MEMORY.md is mostly what is going on
 * (experience); USER.md and the pages are facts (world); 偏好 and AGENTS.md lessons are opinions.
 */
export function claimKind(file: string, section: string | null): ClaimKind {
  if (file === 'dream') return 'reflections';
  if (file === 'agents' || file === 'soul' || section === '偏好') return 'opinions';
  if (section === '关于我') return 'world';
  if (file === 'memory' || (section !== null && EXPERIENCE_SECTIONS.has(section))) return 'experience';
  return 'world';
}

/** How sure: what the person said or wrote is high; an inference or the upkeep pass is medium. */
export function claimConfidence(source: ClaimSource, inferred: boolean): ClaimConfidence {
  if (source === 'dream') return 'low';
  if (inferred || source === 'upkeep') return 'medium';
  return 'high';
}

export const claimViewSchema = z.object({
  id: z.string(),
  file: z.string(),
  page: z.string().nullable(),
  section: z.string().nullable(),
  text: z.string(),
  kind: z.enum(CLAIM_KINDS),
  confidence: z.enum(CLAIM_CONFIDENCE),
  source: z.enum(CLAIM_SOURCES),
  quote: z.string().nullable(),
  status: z.enum(CLAIM_STATUS),
  /** The text of the claim that superseded this one, when there is one. */
  supersededBy: z.string().nullable(),
  /** Texts of the claims this one superseded. */
  replaced: z.array(z.string()),
  times: z.number().int(),
  firstAt: z.string(),
  lastAt: z.string(),
});
export type ClaimView = z.infer<typeof claimViewSchema>;

export const BANK_FILES: Record<ClaimKind, string> = {
  world: 'memory/bank/world.md',
  experience: 'memory/bank/experience.md',
  opinions: 'memory/bank/opinions.md',
  reflections: 'memory/bank/reflections.md',
};
const BANK_TITLES: Record<ClaimKind, string> = {
  world: '# 事实（world）',
  experience: '# 经历（experience）',
  opinions: '# 观点和偏好（opinions）',
  reflections: '# 反思（reflections）',
};
const CONFIDENCE_ZH: Record<ClaimConfidence, string> = { high: '高', medium: '中', low: '低' };
const SOURCE_ZH: Record<ClaimSource, string> = {
  chat: '你说',
  you: '你写的',
  upkeep: '后台整理',
  dream: '夜间复盘',
};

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

/** One claim as one line, with its history: what the bank file and the search show. */
export function claimLine(c: ClaimView): string {
  const when =
    c.times > 1
      ? `${shanghaiDayOf(c.firstAt)} 起，提到 ${c.times} 次，最近 ${shanghaiDayOf(c.lastAt)}`
      : shanghaiDayOf(c.firstAt);
  const from = c.quote ? `${SOURCE_ZH[c.source]}：「${c.quote}」` : SOURCE_ZH[c.source];
  const parts = [
    `- ${c.text}`,
    `  置信${CONFIDENCE_ZH[c.confidence]}｜${when}｜${fileLabel(c.file, c.page)}｜${from}`,
  ];
  if (c.replaced.length) parts.push(`  取代了：${c.replaced.map((r) => `「${r}」`).join('、')}`);
  if (c.status === 'superseded')
    parts.push(`  已被取代${c.supersededBy ? `：现在是「${c.supersededBy}」` : ''}`);
  if (c.status === 'removed') parts.push('  已划掉');
  return parts.join('\n');
}

/** A bank file: the active claims of one kind, newest first. */
export function bankBody(kind: ClaimKind, claims: readonly ClaimView[]): string {
  const mine = claims
    .filter((c) => c.kind === kind && c.status === 'active')
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  return [
    BANK_TITLES[kind],
    '',
    '每一条记忆的底稿：从哪来、多确定、什么时候记下、取代了什么。由系统维护，只能查看。',
    '',
    ...(mine.length ? mine.map(claimLine) : ['（还没有）']),
  ].join('\n');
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
