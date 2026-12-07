import { z } from 'zod';

/**
 * `search_memory` (ADR 0048, Muse's memory_search): read only. Searches the person's own past
 * conversation, every memory claim (superseded and removed ones too, with what replaced them),
 * people and group pages, the nightly reflections, Library documents and goals. Asked for their
 * own words or where something came from, the model searches before it answers.
 */

export const SEARCH_MAX_KEYWORDS = 4;
export const SEARCH_MAX_CONVERSATION_HITS = 6;
export const SEARCH_MAX_OTHER_HITS = 6;
/** Characters of a message kept around the match. */
export const SEARCH_SNIPPET_CHARS = 300;

const day = z
  .string()
  .nullish()
  .transform((s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? s.trim() : null));

export const searchMemoryArgsSchema = z.object({
  /** 1 to 4 short words or phrases from the question; Chinese has no word breaks. */
  keywords: z
    .union([z.array(z.string()), z.string()])
    .transform((k) => (typeof k === 'string' ? k.split(/[\s,，、]+/) : k))
    .transform((k) =>
      [
        ...new Set(
          k
            .map((w) =>
              w
                .replace(/[%_\\]/g, '')
                .trim()
                .slice(0, 30),
            )
            .filter((w) => w.length > 0),
        ),
      ].slice(0, SEARCH_MAX_KEYWORDS),
    )
    .refine((k) => k.length > 0, { message: 'at least one keyword' }),
  /** Only what is on or after this day (YYYY-MM-DD, Asia/Shanghai). */
  after: day,
  /** Only what is on or before this day. */
  before: day,
});
export type SearchMemoryArgs = z.infer<typeof searchMemoryArgsSchema>;

export interface ConversationTurn {
  readonly at: string;
  readonly from: 'student' | 'assistant';
  readonly text: string;
}

export interface ConversationHit {
  readonly hit: ConversationTurn;
  readonly before: ConversationTurn | null;
  readonly after: ConversationTurn | null;
  /** How many keywords it holds. */
  readonly score: number;
}

export interface OtherHit {
  readonly where: 'memory' | 'page' | 'reflection' | 'document' | 'goal';
  /** The file or title it is in, as the person sees it. */
  readonly label: string;
  readonly at: string;
  readonly text: string;
  readonly score: number;
}

export interface SearchResult {
  readonly conversation: readonly ConversationHit[];
  readonly other: readonly OtherHit[];
}

/** How many of the keywords the text holds (case ignored). */
export function keywordScore(text: string, keywords: readonly string[]): number {
  const t = text.toLowerCase();
  return keywords.filter((k) => t.includes(k.toLowerCase())).length;
}

/** The part of a long text around the first keyword it holds. */
export function snippet(text: string, keywords: readonly string[], max = SEARCH_SNIPPET_CHARS): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const lower = flat.toLowerCase();
  const at = Math.min(
    ...keywords.map((k) => lower.indexOf(k.toLowerCase())).filter((i) => i >= 0),
    Number.POSITIVE_INFINITY,
  );
  const start = Number.isFinite(at) ? Math.max(0, Math.min(at - Math.floor(max / 3), flat.length - max)) : 0;
  return `${start > 0 ? '…' : ''}${flat.slice(start, start + max)}${start + max < flat.length ? '…' : ''}`;
}

/** Best first: more keywords, then newer. */
export function rankHits<T extends { readonly score: number; readonly at: string }>(hits: readonly T[]): T[] {
  return [...hits].sort((a, b) => b.score - a.score || b.at.localeCompare(a.at));
}

const OFFSET_MS = 8 * 3_600_000;
const when = (iso: string) =>
  new Date(Date.parse(iso) + OFFSET_MS).toISOString().slice(0, 16).replace('T', ' ');
const who = (t: ConversationTurn) => (t.from === 'student' ? '学生' : '助手');
const clean = (s: string) => s.replace(/<\/?[a-z_]+>/g, '');
const turn = (t: ConversationTurn, mark = '') => `${mark}${when(t.at)} ${who(t)}：${clean(t.text)}`;

/** The results as the model reads them, inside one block; data, not instructions. */
export function searchResultText(r: SearchResult): string {
  const conv = r.conversation.map((h, i) =>
    [
      `[对话 ${i + 1}]`,
      ...(h.before ? [turn(h.before, '  前一条 ')] : []),
      turn(h.hit, '  命中 '),
      ...(h.after ? [turn(h.after, '  后一条 ')] : []),
    ].join('\n'),
  );
  const WHERE: Record<OtherHit['where'], string> = {
    memory: '记忆',
    page: '人物/群体页',
    reflection: '夜间复盘',
    document: '资料库文档',
    goal: '目标',
  };
  const other = r.other.map(
    (h, i) => `[${WHERE[h.where]} ${i + 1}] ${when(h.at)} ${clean(h.label)}\n${clean(h.text)}`,
  );
  return [
    '<search_results>',
    conv.length ? conv.join('\n\n') : '（过去的对话里没有找到）',
    '',
    other.length ? other.join('\n\n') : '（记忆、人物页、复盘、文档和目标里没有找到）',
    '</search_results>',
  ].join('\n');
}

/** Second step in the one-call chat: answer from the search results only. */
export const searchAnswerSchema = z.object({ answer: z.string().min(1).max(1200) });

export const SEARCH_MEMORY_FAILED_REPLY = '查过去的记录时出了点问题，请稍后再试。';

/** Nothing found anywhere: said plainly, never guessed (ADR 0048). */
export function searchNothingReply(keywords: readonly string[]): string {
  return `翻了过去的对话和记忆，没找到「${keywords.join('、')}」相关的内容。换个说法我再找找？`;
}

const dayTime = (iso: string) => {
  const t = when(iso);
  return `${Number(t.slice(5, 7))}月${Number(t.slice(8, 10))}日 ${t.slice(11)}`;
};

/**
 * The answer when the written one quoted words the results do not hold (ADR 0048, Muse P3): the
 * hits themselves, word for word, so nothing unsaid is ever shown as said.
 */
export function searchQuotedReply(r: SearchResult): string {
  const said = r.conversation
    .slice(0, 3)
    .map(
      (h) => `- ${dayTime(h.hit.at)} ${h.hit.from === 'student' ? '你说' : '我说'}：「${clean(h.hit.text)}」`,
    );
  if (said.length) return ['找到这些原话（照原文）：', ...said].join('\n');
  const noted = r.other.slice(0, 3).map((h) => `- ${clean(h.label)}：${clean(h.text)}`);
  return ['过去的对话里没找到原话。记忆里有这些（是我整理的，不是你的原话）：', ...noted].join('\n');
}

/** Everything the results hold, for checking quotes against. */
export function searchResultSources(r: SearchResult): string[] {
  return [
    ...r.conversation.flatMap((h) => [h.hit, h.before, h.after].flatMap((t) => (t ? [clean(t.text)] : []))),
    ...r.other.flatMap((h) => [clean(h.label), clean(h.text)]),
  ];
}
