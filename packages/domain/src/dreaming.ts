import { z } from 'zod';
import { ALIGNMENT_MAX_CHARS } from './memory-pages.ts';

/**
 * Dreaming (ADR 0048, Muse: "reviews recent conversations for what worked, what ruptured, and
 * who this user is becoming. It writes dated reflections under ~/dreams/, repair threads for
 * anything that needs mending, and a synthesis of how to act for this user."). One nightly pass.
 */

export const DREAM_ITEM_MAX_CHARS = 160;
export const DREAM_MAX_ITEMS = 5;

const item = z
  .string()
  .transform((s) => s.replace(/\s+/g, ' ').trim().slice(0, DREAM_ITEM_MAX_CHARS))
  .refine((s) => s.length > 0);
const items = z
  .array(z.unknown())
  .default([])
  .transform((a) =>
    a
      .flatMap((x) => {
        const p = item.safeParse(x);
        return p.success ? [p.data] : [];
      })
      .slice(0, DREAM_MAX_ITEMS),
  );

export const dreamReplySchema = z.object({
  /** What worked in these conversations, with its evidence. */
  worked: items,
  /** What went wrong: a misunderstanding, a wrong fact, a tone that did not land. */
  ruptured: items,
  /** What needs mending next time, as an action. */
  repairs: items,
  /** Who this person is becoming, one or two sentences; empty when nothing new. */
  becoming: z
    .string()
    .nullish()
    .transform((s) => s?.replace(/\s+/g, ' ').trim().slice(0, 300) || null),
  /** The whole new synthesis (他是谁 / 该怎么对他 / 待修补); null to keep the current one. */
  synthesis: z
    .string()
    .nullish()
    .transform((s) => s?.trim().slice(0, ALIGNMENT_MAX_CHARS) || null),
});
export type DreamReply = z.infer<typeof dreamReplySchema>;

/** dreams/YYYY-MM-DD.md */
export function dreamBody(day: string, r: DreamReply): string {
  const [, m, d] = day.split('-');
  const list = (xs: readonly string[]) => (xs.length ? xs.map((x) => `- ${x}`) : ['- （没有）']);
  return [
    `# ${Number(m)}月${Number(d)}日 夜间复盘`,
    '',
    '## 做对了',
    ...list(r.worked),
    '',
    '## 出了岔子',
    ...list(r.ruptured),
    '',
    '## 需要修补',
    ...list(r.repairs),
    '',
    '## 在变成什么样',
    r.becoming ? `- ${r.becoming}` : '- （没有新的）',
  ].join('\n');
}

/** Every reflection item, to keep as claims of kind reflections. */
export function dreamItems(r: DreamReply): { readonly section: string; readonly text: string }[] {
  return [
    ...r.worked.map((text) => ({ section: '做对了', text })),
    ...r.ruptured.map((text) => ({ section: '出了岔子', text })),
    ...r.repairs.map((text) => ({ section: '需要修补', text })),
    ...(r.becoming ? [{ section: '在变成什么样', text: r.becoming }] : []),
  ];
}
