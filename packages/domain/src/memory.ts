import { z } from 'zod';

/**
 * Memory (ADR 0043). Two files per user: `memory` 我的记忆, one document the student and the model
 * both edit (what the student is like, their state now, what is still open, how they want
 * things), and `coffee`, written by the server from paid orders (LK01-E03). The document goes
 * with every chat message, to the read path and to every proactive look; the coffee file only
 * when `order_luckin` is offered. The student sees and edits the document in Settings.
 */

export const MEMORY_NAMES = ['coffee', 'memory'] as const;
export type MemoryName = (typeof MEMORY_NAMES)[number];

export const MEMORY_TITLES: Record<MemoryName, string> = {
  coffee: '咖啡',
  memory: '我的记忆',
};

/** Files given to the model with every chat message, whatever tools are on offer. */
export const ALWAYS_MEMORIES: readonly MemoryName[] = ['memory'];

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
export const MEMORY_LINE_MAX_CHARS = 120;
/** Headings the model files lines under; the student may rename or delete them. */
export const MEMORY_SECTIONS = ['关于我', '近况', '没办完的事', '偏好'] as const;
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
    /** The new line; null to only remove `replace`. */
    add: z
      .string()
      .nullish()
      .transform((s) => oneLine(s, MEMORY_LINE_MAX_CHARS)),
    /** The heading to file `add` under (近况, 没办完的事, 偏好, 关于我 or one already there). */
    section: z
      .string()
      .nullish()
      .transform((s) => oneLine(s?.replace(/^#+/, ''), 20)),
    /** Part of an existing line, copied from the document, that is now wrong, outdated or done. */
    replace: z
      .string()
      .nullish()
      .transform((s) => oneLine(s, 200)),
  })
  .refine((a) => a.add !== null || a.replace !== null, { message: 'add or replace is required' });
export type RememberArgs = z.infer<typeof rememberArgsSchema>;

export type RememberOutcome =
  | { readonly kind: 'added'; readonly line: string }
  | { readonly kind: 'replaced'; readonly line: string; readonly old: string }
  | { readonly kind: 'removed'; readonly old: string }
  | { readonly kind: 'not_found'; readonly target: string }
  | { readonly kind: 'ambiguous'; readonly target: string }
  | { readonly kind: 'full' };

const HEADING = /^#{1,6}\s+(.+?)\s*$/;
const DATE_SUFFIX = /\s*（\d{1,2}月\d{1,2}日）\s*$/;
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
): { readonly body: string; readonly outcome: RememberOutcome } {
  const lines = body.trim() === '' ? [] : body.split('\n');
  const dated = args.add ? `- ${args.add}（${shanghaiDay(at.toISOString())}）` : null;
  const finish = (out: string[], outcome: RememberOutcome) => {
    const text = out.join('\n').trim();
    if (outcome.kind !== 'removed' && text.length > MEMORY_DOC_MAX_CHARS)
      return { body, outcome: { kind: 'full' } as const };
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
  return finish(insertUnder(lines, args.section ?? DEFAULT_SECTION, dated), {
    kind: 'added',
    line: args.add,
  });
}

/** The reply line under the answer, so a save is never silent. */
export function rememberReply(o: RememberOutcome): string {
  switch (o.kind) {
    case 'added':
      return `记下了：${o.line}`;
    case 'replaced':
      return o.old === o.line ? `记下了：${o.line}` : `已更新：${o.line}（替换了：${o.old}）`;
    case 'removed':
      return `划掉了：${o.old}`;
    case 'not_found':
      return `记忆里没找到「${o.target}」，没有改动。`;
    case 'ambiguous':
      return `记忆里有几条都像「${o.target}」，没有改动。`;
    case 'full':
      return `记忆满了（${MEMORY_DOC_MAX_CHARS} 字），这条没记上：先在「设置 → 记忆」里删掉一些。`;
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
