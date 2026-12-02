import { z } from 'zod';

/**
 * Memory files (LK01-E03, docs/experiments/LK01-luckin-mcp-order.md). One file per user and topic.
 * Each file has a text body (what the user and the model read) and data (exact ids the server
 * uses). Files are written from evidence (e.g. a paid order), typed by the student ("About me",
 * B02), or, for the three judgment files, added by the model through `remember` (ADR 0041). The
 * user can see and delete every file. Before a tool runs, the files matched to that tool are
 * loaded; ALWAYS_MEMORIES are loaded for every chat message.
 */

export const MEMORY_NAMES = ['coffee', 'about', 'status', 'open_loops', 'preferences'] as const;
export type MemoryName = (typeof MEMORY_NAMES)[number];

export const MEMORY_TITLES: Record<MemoryName, string> = {
  coffee: '咖啡',
  about: '关于我',
  status: '近况',
  open_loops: '没办完的事',
  preferences: '偏好',
};

/** Files given to the model with every chat message, whatever tools are on offer. */
export const ALWAYS_MEMORIES: readonly MemoryName[] = ['about'];

/** "About me" (B02): free text the student writes in Settings, e.g. major, year, timetable, habits. */
export const ABOUT_ME_MAX_CHARS = 1000;
export const aboutMeInputSchema = z.object({ body: z.string().max(ABOUT_ME_MAX_CHARS) });
export type AboutMeInput = z.infer<typeof aboutMeInputSchema>;

/** Which memory files a chat tool needs as context. Fixed rules, no search. */
export const TOOL_MEMORIES: Readonly<Record<string, readonly MemoryName[]>> = {
  order_luckin: ['coffee'],
  remember: ['status', 'open_loops', 'preferences'],
};

export const memoryViewSchema = z.object({
  name: z.enum(MEMORY_NAMES),
  title: z.string(),
  body: z.string(),
  updatedAt: z.string(),
});
export type MemoryView = z.infer<typeof memoryViewSchema>;
export const memoryListResponseSchema = z.object({ memories: z.array(memoryViewSchema) });

// --- judgment files (ADR 0041) -----------------------------------------------------------------

/**
 * What the proactive loop needs at the moment it judges: the student's current state, what is
 * still open, and how they want things. One line per fact, newest first, each with its date.
 */
export const JUDGMENT_MEMORIES = ['status', 'open_loops', 'preferences'] as const;
export type JudgmentMemoryName = (typeof JUDGMENT_MEMORIES)[number];

export const isJudgmentMemory = (n: string): n is JudgmentMemoryName =>
  (JUDGMENT_MEMORIES as readonly string[]).includes(n);

/** Lines kept per file; the oldest drop off first. */
export const JUDGMENT_MEMORY_CAPS: Readonly<Record<JudgmentMemoryName, number>> = {
  status: 10,
  open_loops: 15,
  preferences: 20,
};

/** 近况 is about now: a line older than this no longer counts and is removed. */
export const STATUS_TTL_DAYS = 14;
export const MEMORY_LINE_MAX_CHARS = 120;

export const memoryLineSchema = z.object({ id: z.string(), text: z.string(), at: z.string() });
export type MemoryLine = z.infer<typeof memoryLineSchema>;
export const judgmentMemorySchema = z.object({ lines: z.array(memoryLineSchema) });
export type JudgmentMemory = z.infer<typeof judgmentMemorySchema>;

/** Stored data as a judgment file; anything unreadable counts as empty. */
export function readJudgmentMemory(data: unknown): JudgmentMemory {
  const r = judgmentMemorySchema.safeParse(data);
  return r.success ? r.data : { lines: [] };
}

/** The lines that still count at `now`, newest first (expired 近况 left out). */
export function liveLines(name: JudgmentMemoryName, memory: JudgmentMemory, now: Date): MemoryLine[] {
  const lines = [...memory.lines].sort((a, b) => b.at.localeCompare(a.at));
  if (name !== 'status') return lines;
  const since = now.getTime() - STATUS_TTL_DAYS * 86_400_000;
  return lines.filter((l) => Date.parse(l.at) >= since);
}

export const rememberArgsSchema = z
  .object({
    file: z.enum(JUDGMENT_MEMORIES),
    add: z
      .string()
      .nullish()
      .transform((s) => s?.replace(/\s+/g, ' ').trim().slice(0, MEMORY_LINE_MAX_CHARS) || null),
    // Models sometimes send the number as a string, or 0 for "none".
    drop: z
      .union([z.number(), z.string()])
      .nullish()
      .transform((v) => {
        const n = Number(v);
        return Number.isInteger(n) && n > 0 ? n : null;
      }),
  })
  .refine((a) => a.add !== null || a.drop !== null, { message: 'add or drop is required' });
export type RememberArgs = z.infer<typeof rememberArgsSchema>;

export interface RememberResult {
  readonly memory: JudgmentMemory;
  readonly added: MemoryLine | null;
  readonly dropped: MemoryLine | null;
}

/**
 * One `remember` call: drop line `drop` (its number in the file as the model saw it, newest
 * first), then add `add` on top. The same text again only moves to the top with the new date.
 * Expired 近况 is removed on every write; the cap keeps the newest lines.
 */
export function applyRemember(
  name: JudgmentMemoryName,
  current: JudgmentMemory | null,
  args: Pick<RememberArgs, 'add' | 'drop'>,
  at: Date,
  newId: string,
): RememberResult {
  let lines = liveLines(name, current ?? { lines: [] }, at);
  let dropped: MemoryLine | null = null;
  if (args.drop !== null && args.drop <= lines.length) {
    dropped = lines[args.drop - 1] ?? null;
    lines = lines.filter((l) => l !== dropped);
  }
  let added: MemoryLine | null = null;
  if (args.add) {
    const same = lines.find((l) => l.text === args.add);
    added = { id: same?.id ?? newId, text: args.add, at: at.toISOString() };
    lines = [added, ...lines.filter((l) => l !== same)];
  }
  return { memory: { lines: lines.slice(0, JUDGMENT_MEMORY_CAPS[name]) }, added, dropped };
}

/** The readable text: numbered (the numbers `drop` refers to), newest first, each with its day. */
export function judgmentMemoryBody(name: JudgmentMemoryName, memory: JudgmentMemory, now: Date): string {
  return liveLines(name, memory, now)
    .map((l, i) => `${i + 1}. ${l.text}（${shanghaiDay(l.at)}）`)
    .join('\n');
}

/** The reply line under the answer, so a save is never silent. */
export function rememberReply(
  name: JudgmentMemoryName,
  r: Pick<RememberResult, 'added' | 'dropped'>,
): string {
  const title = MEMORY_TITLES[name];
  if (r.added && r.dropped) return `已更新（${title}）：${r.added.text}（替换了：${r.dropped.text}）`;
  if (r.added) return `记下了（${title}）：${r.added.text}`;
  if (r.dropped) return `划掉了（${title}）：${r.dropped.text}`;
  return `「${title}」里没有这一条，没有改动。`;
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
