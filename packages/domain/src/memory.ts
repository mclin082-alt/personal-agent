import { z } from 'zod';

/**
 * Memory files (LK01-E03, docs/experiments/LK01-luckin-mcp-order.md). One file per user and topic.
 * Each file has a text body (what the user and the model read) and data (exact ids the server
 * uses). Files are written only from evidence (e.g. a paid order) or typed by the student
 * ("About me", B02), never by the model, and the user can see and delete them. Before a tool runs,
 * the files matched to that tool are loaded; ALWAYS_MEMORIES are loaded for every chat message.
 */

export const MEMORY_NAMES = ['coffee', 'about'] as const;
export type MemoryName = (typeof MEMORY_NAMES)[number];

export const MEMORY_TITLES: Record<MemoryName, string> = { coffee: '咖啡', about: '关于我' };

/** Files given to the model with every chat message, whatever tools are on offer. */
export const ALWAYS_MEMORIES: readonly MemoryName[] = ['about'];

/** "About me" (B02): free text the student writes in Settings, e.g. major, year, timetable, habits. */
export const ABOUT_ME_MAX_CHARS = 1000;
export const aboutMeInputSchema = z.object({ body: z.string().max(ABOUT_ME_MAX_CHARS) });
export type AboutMeInput = z.infer<typeof aboutMeInputSchema>;

/** Which memory files a chat tool needs as context. Fixed rules, no search. */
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

const shanghaiDay = (iso: string) =>
  new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric' }).format(
    new Date(iso),
  );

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
