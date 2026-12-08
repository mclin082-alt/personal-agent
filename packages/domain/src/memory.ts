import { z } from 'zod';
import { SENSITIVE_REFUSED_REPLY } from './memory-guards.ts';
import {
  DAILY_MAX_CHARS,
  dailyPath,
  isPageKind,
  PAGE_KINDS,
  PAGE_MAX_CHARS,
  type PageKind,
  pageName,
  pagePath,
} from './memory-pages.ts';

/**
 * Memory (ADR 0043, ADR 0045). Files per user:
 * - `memory` 我的记忆 (MEMORY.md): one document the person and the model both edit, in three
 *   sections (ADR 0049): 事实, 承诺, 偏好; one line per topic, only what still holds next week;
 * - the assistant's own files (ADR 0045): `identity` (IDENTITY.md, its name), `soul` (SOUL.md,
 *   how it talks and its limits) and `agents` (AGENTS.md, lessons from the person's corrections).
 *   A file the person never changed is not stored: its default is shown and used;
 * - `coffee`, written by the server from paid orders (LK01-E03).
 * The memory document and the own files go with every chat message; the coffee file only when
 * `order_luckin` is offered. The person sees and edits them in 资料库 → 系统文件.
 */

export const MEMORY_NAMES = ['coffee', 'memory', 'user', 'identity', 'soul', 'agents'] as const;
export type MemoryName = (typeof MEMORY_NAMES)[number];

export const MEMORY_TITLES: Record<MemoryName, string> = {
  coffee: '咖啡',
  memory: '我的记忆',
  user: '关于你',
  identity: '名字',
  soul: '说话方式',
  agents: '做事规矩',
};

/** Files the person saves as a whole text and the model edits one line at a time. */
export const EDITABLE_MEMORIES = ['memory', 'user', 'identity', 'soul', 'agents'] as const;
export type EditableMemory = (typeof EDITABLE_MEMORIES)[number];
export const isEditableMemory = (n: string): n is EditableMemory =>
  (EDITABLE_MEMORIES as readonly string[]).includes(n);

/** The assistant's own files (ADR 0045), in the order the prompt gives them. */
export const SELF_FILES = ['identity', 'soul', 'agents'] as const;
export type SelfFile = (typeof SELF_FILES)[number];

/**
 * Files given to the model with every chat message, whatever tools are on offer: USER.md (who the
 * person is, ADR 0048) and the memory document. With them go the people and groups indexes, the
 * pages of those named, and the synthesis (memory-layers.ts).
 */
export const ALWAYS_MEMORIES: readonly MemoryName[] = ['user', 'memory'];

/** Which extra memory files a chat tool needs as context. Fixed rules, no search. */
export const TOOL_MEMORIES: Readonly<Record<string, readonly MemoryName[]>> = {
  order_luckin: ['coffee'],
};

export const memoryViewSchema = z.object({
  name: z.enum(MEMORY_NAMES),
  title: z.string(),
  body: z.string(),
  updatedAt: z.string(),
});
export type MemoryView = z.infer<typeof memoryViewSchema>;
export const memoryListResponseSchema = z.object({ memories: z.array(memoryViewSchema) });

// --- the memory document (ADR 0043) -----------------------------------------------------------

/** The whole document goes into every prompt, so it has a hard size. */
export const MEMORY_DOC_MAX_CHARS = 6000;
/** Each editable file goes into every prompt, so each has a hard size (ADR 0045). */
export const MEMORY_MAX_CHARS: Record<EditableMemory, number> = {
  memory: MEMORY_DOC_MAX_CHARS,
  user: 2000,
  identity: 300,
  soul: 2000,
  agents: 3000,
};
/** Lines the model writes carry their day, except in IDENTITY and SOUL, which are not events. */
export const DATED_MEMORIES: Readonly<Record<EditableMemory, boolean>> = {
  memory: true,
  user: true,
  identity: false,
  soul: false,
  agents: true,
};

export const DEFAULT_ASSISTANT_NAME = '助理';

/** What an own file says until the person changes it (ADR 0045). Not stored. */
export const MEMORY_DEFAULTS: Readonly<Partial<Record<EditableMemory, string>>> = {
  identity: `## 名字
- 名字：${DEFAULT_ASSISTANT_NAME}`,
  soul: `## 说话
- 中文，简短，像一个靠谱的朋友：不客套，不堆感叹号，不说「亲」
- 先给结果，再用半句话说为什么；能直接办的就直接办，不反复确认
- 不知道就说不知道，不编

## 分寸
- 对外的动作（下单、发给别人）先给你看，你确认了才做；付款由你自己完成
- 只提和眼前这件事有关的；你没问的私事不主动说
- 你说过不要的，就不再做`,
};

/** The name the assistant goes by: the 名字 line of IDENTITY.md, or the default. */
export function assistantName(identity: string | null | undefined): string {
  const m = /名字\s*[:：]\s*(.+)/.exec(identity ?? '');
  const name = m?.[1]
    ?.replace(/\s*（\d{1,2}月\d{1,2}日起?）\s*$/, '')
    .replace(/[*`#]/g, '')
    .trim()
    .slice(0, 12);
  return name || DEFAULT_ASSISTANT_NAME;
}
/** A line holds one topic (ADR 0049): its state, what is pending, what was decided and why. */
export const MEMORY_LINE_MAX_CHARS = 400;
/**
 * MEMORY.md's headings (ADR 0049), in this order: what is true, what the assistant took on, how
 * they want things. 关于我 goes to USER.md. The student may rename them or add their own.
 */
export const MEMORY_SECTIONS = ['事实', '承诺', '偏好'] as const;
/** Headings of the memory document before ADR 0049; a line filed under one goes to 事实. */
const LEGACY_SECTIONS = new Set(['近况', '没办完的事', '决定', '其他']);
/** The MEMORY.md heading a line goes under: 事实 when none is given or an old one is. */
export function memorySection(section: string | null | undefined): string {
  return !section || LEGACY_SECTIONS.has(section) ? MEMORY_SECTIONS[0] : section;
}
const DEFAULT_SECTION = '其他';

/** The student's save: the text, and the version (updatedAt) it was loaded at; null = none yet. */
export const memoryDocInputSchema = z.object({
  body: z.string().max(MEMORY_DOC_MAX_CHARS),
  version: z.string().nullable(),
});
export type MemoryDocInput = z.infer<typeof memoryDocInputSchema>;
export const memoryDocResponseSchema = z.object({ memory: memoryViewSchema.nullable() });
export type MemoryDocResponse = z.infer<typeof memoryDocResponseSchema>;

const oneLine = (s: string | null | undefined, max: number) =>
  s?.replace(/\s+/g, ' ').trim().slice(0, max) || null;

export const rememberArgsSchema = z
  .object({
    /**
     * Which file (ADR 0045, ADR 0048); the memory document when not given. `person` and `group`
     * are pages, one per person or group, named by `name`.
     */
    file: z
      .enum([...EDITABLE_MEMORIES, ...PAGE_KINDS, 'daily'])
      .nullish()
      .transform((f) => f ?? 'memory'),
    /** The person's or group's name, for file person or group. */
    name: z
      .string()
      .nullish()
      .transform((s) => pageName(s)),
    /** The line is the assistant's inference, not what the person said (ADR 0048). */
    inferred: z
      .boolean()
      .nullish()
      .transform((b) => b === true),
    /** The new line; null to only remove `replace`. */
    add: z
      .string()
      .nullish()
      .transform((s) => oneLine(s, MEMORY_LINE_MAX_CHARS)),
    /** The heading to file `add` under (事实, 承诺, 偏好, 关于我 or one already there); none for daily. */
    section: z
      .string()
      .nullish()
      .transform((s) => oneLine(s?.replace(/^#+/, ''), 20)),
    /** Part of an existing line, copied from the document, that is now wrong, outdated or done. */
    replace: z
      .string()
      .nullish()
      .transform((s) => oneLine(s, 200)),
    /**
     * For a rule or arrangement that holds only for a time or in some cases (ADR 0048, Muse 1.2):
     * where or when it applies, and how it ends when that is not a day ("这周内", "考试周内，考完就不用了").
     */
    scope: z
      .string()
      .nullish()
      .transform((s) => oneLine(s, 30)),
    /** The last day a scoped line holds (YYYY-MM-DD); after it, the line is no longer current. */
    until: z
      .string()
      .nullish()
      .transform((s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? s.trim() : null)),
  })
  .refine((a) => a.add !== null || a.replace !== null, { message: 'add or replace is required' })
  .refine((a) => !isPageKind(a.file) || a.name !== null, { message: 'name is required for a page' });
export type RememberArgs = z.infer<typeof rememberArgsSchema>;

export type RememberOutcome =
  | { readonly kind: 'added'; readonly line: string }
  | { readonly kind: 'replaced'; readonly line: string; readonly old: string }
  | { readonly kind: 'removed'; readonly old: string }
  | { readonly kind: 'not_found'; readonly target: string }
  | { readonly kind: 'ambiguous'; readonly target: string }
  | { readonly kind: 'full' }
  /** A password, code, card or ID number: never stored (ADR 0048, Muse 1.6). */
  | { readonly kind: 'sensitive' }
  /** A relation the person never said: not written, said nowhere (ADR 0048, Muse 1.1). */
  | { readonly kind: 'unsaid'; readonly line: string };

const HEADING = /^#{1,6}\s+(.+?)\s*$/;
const DATE_SUFFIX = /\s*（\d{1,2}月\d{1,2}日起?）\s*$/;
/** A line as the model would quote it: no list mark, no trailing date. */
function factOf(line: string): string {
  return line
    .replace(/^\s*(?:[-*•]|\d+[.、])\s*/, '')
    .replace(DATE_SUFFIX, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const isFact = (line: string) => line.trim() !== '' && !HEADING.test(line);

/** Index of the one fact line `target` names, or why there is none. */
function findLine(lines: readonly string[], target: string): number | 'not_found' | 'ambiguous' {
  const t = factOf(target);
  if (!t) return 'not_found';
  const hits = lines.flatMap((l, i) => (isFact(l) && factOf(l).includes(t) ? [i] : []));
  if (hits.length === 1) return hits[0] as number;
  if (hits.length === 0) return 'not_found';
  const exact = hits.filter((i) => factOf(lines[i] as string) === t);
  return exact.length === 1 ? (exact[0] as number) : 'ambiguous';
}

/** Where a new line under `section` goes: after the section's last line, or a new section at the end. */
function insertUnder(lines: string[], section: string, line: string): string[] {
  const h = lines.findIndex((l) => HEADING.exec(l)?.[1] === section);
  if (h < 0) {
    const body = [...lines];
    while (body.length && body[body.length - 1]?.trim() === '') body.pop();
    return [...body, ...(body.length ? [''] : []), `## ${section}`, line];
  }
  let end = h + 1;
  while (end < lines.length && !HEADING.test(lines[end] as string)) end++;
  let last = end - 1;
  while (last > h && (lines[last] as string).trim() === '') last--;
  return [...lines.slice(0, last + 1), line, ...lines.slice(last + 1)];
}

/**
 * One `remember` call on the document (ADR 0043): replace the line `replace` names with `add`
 * (or remove it when there is nothing to add), or add `add` under its section. Every line the
 * model writes carries its day; the same fact again only gets the new day. Nothing else in the
 * document changes, so a bad call can spoil one line at most.
 */
export function applyRemember(
  body: string,
  args: Pick<RememberArgs, 'add' | 'section' | 'replace'>,
  at: Date,
  opts: {
    readonly dated?: boolean;
    readonly max?: number;
    readonly start?: boolean;
    readonly defaultSection?: string;
  } = {},
): { readonly body: string; readonly outcome: RememberOutcome } {
  const lines = body.trim() === '' ? [] : body.split('\n');
  const max = opts.max ?? MEMORY_DOC_MAX_CHARS;
  // A scoped line's date is its start (「12月7日起」); any other line's date is when it was noted.
  const dated = args.add
    ? opts.dated === false
      ? `- ${args.add}`
      : `- ${args.add}（${shanghaiDay(at.toISOString())}${opts.start ? '起' : ''}）`
    : null;
  const finish = (out: string[], outcome: RememberOutcome) => {
    const text = out.join('\n').trim();
    if (outcome.kind !== 'removed' && text.length > max) return { body, outcome: { kind: 'full' } as const };
    return { body: text, outcome };
  };
  const swap = (i: number, line: string) => lines.map((l, j) => (j === i ? line : l));

  if (args.replace) {
    const i = findLine(lines, args.replace);
    if (typeof i !== 'number') return { body, outcome: { kind: i, target: args.replace } };
    const old = factOf(lines[i] as string);
    if (dated && args.add) return finish(swap(i, dated), { kind: 'replaced', line: args.add, old });
    return finish(
      lines.filter((_, j) => j !== i),
      { kind: 'removed', old },
    );
  }
  if (!dated || !args.add) return { body, outcome: { kind: 'not_found', target: '' } };
  const fact = factOf(args.add);
  const same = lines.findIndex((l) => isFact(l) && factOf(l) === fact);
  if (same >= 0) return finish(swap(same, dated), { kind: 'added', line: args.add });
  return finish(insertUnder(lines, args.section ?? opts.defaultSection ?? DEFAULT_SECTION, dated), {
    kind: 'added',
    line: args.add,
  });
}

const shanghaiTime = (at: Date) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(at);
const TIME_PREFIX = /^\d{1,2}:\d{2}\s+/;

/**
 * One `remember` call on today's note (ADR 0050): add a line with its time (「- 14:30 …」), or
 * replace or remove the one line `replace` names. Nothing else changes.
 */
export function applyDaily(
  body: string,
  args: Pick<RememberArgs, 'add' | 'replace'>,
  at: Date,
  max = DAILY_MAX_CHARS,
): { readonly body: string; readonly outcome: RememberOutcome } {
  const lines = body.trim() === '' ? [] : body.split('\n');
  const line = args.add ? `- ${shanghaiTime(at)} ${args.add}` : null;
  const finish = (out: string[], outcome: RememberOutcome) => {
    const text = out.join('\n').trim();
    if (outcome.kind !== 'removed' && text.length > max) return { body, outcome: { kind: 'full' } as const };
    return { body: text, outcome };
  };
  if (args.replace) {
    const i = findLine(lines, args.replace);
    if (typeof i !== 'number') return { body, outcome: { kind: i, target: args.replace } };
    const old = factOf(lines[i] as string).replace(TIME_PREFIX, '');
    if (line && args.add)
      return finish(
        lines.map((l, j) => (j === i ? line : l)),
        { kind: 'replaced', line: args.add, old },
      );
    return finish(
      lines.filter((_, j) => j !== i),
      { kind: 'removed', old },
    );
  }
  if (!line || !args.add) return { body, outcome: { kind: 'not_found', target: '' } };
  const fact = factOf(args.add);
  if (lines.some((l) => isFact(l) && factOf(l).replace(TIME_PREFIX, '') === fact))
    return { body, outcome: { kind: 'added', line: args.add } };
  return finish([...lines, line], { kind: 'added', line: args.add });
}

/** Each file as the person sees it in System files. */
export const MEMORY_PATHS: Record<MemoryName, string> = {
  memory: 'MEMORY.md',
  user: 'USER.md',
  identity: 'IDENTITY.md',
  soul: 'SOUL.md',
  agents: 'AGENTS.md',
  coffee: 'memory/coffee.md',
};

/** The reply line under the answer, so a save is never silent; empty for a relation never said. */
export function rememberReply(o: RememberOutcome, file: MemoryFile = 'memory'): string {
  if (file.startsWith('daily:')) return dailyReply(o);
  const where = file === 'memory' ? '记忆' : memoryFilePath(file);
  const inFile = file === 'memory' ? '记忆' : `${where} `;
  if (file === 'identity' && (o.kind === 'added' || o.kind === 'replaced')) {
    const name = assistantName(`- ${o.line}`);
    if (/名字\s*[:：]/.test(o.line)) return `以后我叫${name}。`;
  }
  const said = (verb: string, rest: string) =>
    file === 'memory' ? `${verb}：${rest}` : `${verb}（${where}）：${rest}`;
  switch (o.kind) {
    case 'added':
      return said('记下了', o.line);
    case 'replaced':
      return o.old === o.line ? said('记下了', o.line) : said('已更新', `${o.line}（替换了：${o.old}）`);
    case 'removed':
      return said('划掉了', o.old);
    case 'not_found':
      return `${inFile}里没找到「${o.target}」，没有改动。`;
    case 'ambiguous':
      return `${inFile}里有几条都像「${o.target}」，没有改动。`;
    case 'sensitive':
      return SENSITIVE_REFUSED_REPLY;
    case 'unsaid':
      return '';
    case 'full':
      return `${inFile}满了（${maxCharsOf(file)} 字），这条没记上：先在「资料库 → 系统文件 → ${memoryFilePath(file)}」里删掉一些。`;
  }
}

/** Today's note (ADR 0050) says it in its own words: it is not memory, only the day. */
function dailyReply(o: RememberOutcome): string {
  switch (o.kind) {
    case 'added':
      return `记在今天的笔记：${o.line}`;
    case 'replaced':
      return o.old === o.line ? `记在今天的笔记：${o.line}` : `今天的笔记改了：${o.line}（原来：${o.old}）`;
    case 'removed':
      return `从今天的笔记划掉了：${o.old}`;
    case 'not_found':
      return `今天的笔记里没找到「${o.target}」，没有改动。`;
    case 'ambiguous':
      return `今天的笔记里有几条都像「${o.target}」，没有改动。`;
    case 'sensitive':
      return SENSITIVE_REFUSED_REPLY;
    case 'unsaid':
      return '';
    case 'full':
      return `今天的笔记满了（${DAILY_MAX_CHARS} 字），这条没记上。`;
  }
}

// --- coffee -----------------------------------------------------------------------------------

export const coffeeDrinkSchema = z.object({
  deptId: z.number().int(),
  storeName: z.string(),
  productId: z.number().int(),
  /** Luckin's SKU encodes the options (cup, ice, sugar): ordering it again repeats them. */
  skuCode: z.string(),
  name: z.string(),
  options: z.string(),
  count: z.number().int().positive(),
  lastAt: z.string(),
});
export type CoffeeDrink = z.infer<typeof coffeeDrinkSchema>;

export const coffeeMemorySchema = z.object({ drinks: z.array(coffeeDrinkSchema) });
export type CoffeeMemory = z.infer<typeof coffeeMemorySchema>;

const MAX_DRINKS = 5;

/** Adds one paid order. The usual drink is drinks[0]: most orders, then most recent. */
export function addCoffeeOrder(
  memory: CoffeeMemory | null,
  order: Omit<CoffeeDrink, 'count' | 'lastAt'>,
  at: Date,
): CoffeeMemory {
  const drinks = [...(memory?.drinks ?? [])];
  const i = drinks.findIndex((d) => d.deptId === order.deptId && d.skuCode === order.skuCode);
  const prev = i >= 0 ? drinks.splice(i, 1)[0] : undefined;
  drinks.push({ ...order, count: (prev?.count ?? 0) + 1, lastAt: at.toISOString() });
  drinks.sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt));
  return { drinks: drinks.slice(0, MAX_DRINKS) };
}

export function usualCoffee(memory: CoffeeMemory | null): CoffeeDrink | null {
  return memory?.drinks[0] ?? null;
}

function shanghaiDay(iso: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'long',
    day: 'numeric',
  }).format(new Date(iso));
}

/** The readable text of the coffee file. Generated from the data, never written by the model. */
export function coffeeMemoryBody(memory: CoffeeMemory): string {
  const line = (d: CoffeeDrink) =>
    `${d.name}（${d.options || '默认规格'}），瑞幸${d.storeName}，${d.count} 次，最近 ${shanghaiDay(d.lastAt)}`;
  const [usual, ...others] = memory.drinks;
  if (!usual) return '还没有付过款的订单。';
  return [
    '来自你在这里付过款的瑞幸订单。',
    `- 常点：${line(usual)}`,
    ...others.map((d) => `- 也点过：${line(d)}`),
  ].join('\n');
}

// --- files a line can go to (ADR 0048) ----------------------------------------------------------

/** A file `remember` writes: an editable file, or a person's or group's page. */
/** A daily note is `daily:YYYY-MM-DD` (ADR 0050). */
export type MemoryFile = EditableMemory | `${PageKind}:${string}` | `daily:${string}`;

export function memoryFilePath(f: MemoryFile): string {
  const i = f.indexOf(':');
  if (i < 0) return MEMORY_PATHS[f as EditableMemory];
  const kind = f.slice(0, i);
  return kind === 'daily' ? dailyPath(f.slice(i + 1)) : pagePath(kind as PageKind, f.slice(i + 1));
}

export function maxCharsOf(f: MemoryFile): number {
  if (f.startsWith('daily:')) return DAILY_MAX_CHARS;
  return f.includes(':') ? PAGE_MAX_CHARS : MEMORY_MAX_CHARS[f as EditableMemory];
}

/** The plain fact of a line (no list mark, no date): how claims name a line. */
export const memoryFactOf = factOf;
