import { z } from 'zod';
import { MEMORY_LINE_MAX_CHARS, MEMORY_PATHS, type MemoryFile, memoryFilePath } from './memory.ts';
import { isPageKind, pageName } from './memory-pages.ts';

/**
 * The memory trail (ADR 0046): every change to the memory document and the assistant's own
 * files, with where it came from (the person's words, their own save, or the upkeep pass and its
 * reason). Shown per day as memory/changes/YYYY-MM-DD.md in System files (ADR 0050; the day's
 * note is memory/YYYY-MM-DD.md); read only, deletable per day.
 */

export const MEMORY_LOG_KINDS = ['added', 'replaced', 'removed', 'edited', 'upkeep'] as const;
export const MEMORY_LOG_SOURCES = ['chat', 'you', 'upkeep'] as const;
/** The person's words or a reason, as kept in the trail. */
export const MEMORY_LOG_NOTE_MAX_CHARS = 120;
/** Days shown in System files. */
export const MEMORY_LOG_DAYS_SHOWN = 30;

export const memoryLogEntrySchema = z.object({
  at: z.string(),
  file: z.string(),
  kind: z.enum(MEMORY_LOG_KINDS),
  line: z.string().nullable(),
  old: z.string().nullable(),
  source: z.enum(MEMORY_LOG_SOURCES),
  note: z.string().nullable(),
});
export type MemoryLogEntry = z.infer<typeof memoryLogEntrySchema>;

export const memoryLogDaySchema = z.object({
  /** YYYY-MM-DD, Asia/Shanghai. */
  day: z.string(),
  entries: z.array(memoryLogEntrySchema),
});
export type MemoryLogDay = z.infer<typeof memoryLogDaySchema>;
export const memoryLogResponseSchema = z.object({ days: z.array(memoryLogDaySchema) });

const OFFSET_MS = 8 * 3_600_000;
/** The UTC instants a Shanghai day starts and ends at. */
export function shanghaiDayRange(day: string): { readonly from: Date; readonly to: Date } {
  const from = new Date(Date.parse(`${day}T00:00:00Z`) - OFFSET_MS);
  return { from, to: new Date(from.getTime() + 24 * 3_600_000) };
}
export const isDay = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

const hm = (iso: string) => new Date(Date.parse(iso) + OFFSET_MS).toISOString().slice(11, 16);
const pathOf = (file: string) => {
  if (file in MEMORY_PATHS) return MEMORY_PATHS[file as keyof typeof MEMORY_PATHS];
  const [kind] = file.split(':');
  return kind && isPageKind(kind) ? memoryFilePath(file as MemoryFile) : file;
};

/** One line of the day file. */
export function memoryLogLine(e: MemoryLogEntry): string {
  const where = pathOf(e.file);
  const why =
    e.source === 'chat' && e.note
      ? ` ← 你说：「${e.note}」`
      : e.source === 'upkeep' && e.note && e.kind !== 'upkeep'
        ? ` ← 整理：${e.note}`
        : '';
  const by = e.source === 'upkeep' && e.kind !== 'upkeep' ? '整理时' : '';
  switch (e.kind) {
    case 'added':
      return `- ${hm(e.at)} ${by}记下了（${where}）：${e.line ?? ''}${why}`;
    case 'replaced':
      return `- ${hm(e.at)} ${by}已更新（${where}）：${e.line ?? ''}（替换了：${e.old ?? ''}）${why}`;
    case 'removed':
      return `- ${hm(e.at)} ${by}划掉了（${where}）：${e.old ?? ''}${why}`;
    case 'edited':
      return `- ${hm(e.at)} 你改了 ${where}`;
    case 'upkeep':
      return `- ${hm(e.at)} 整理了一次：${e.note ?? '没有要改的'}`;
  }
}

/** The day file as the person reads it, oldest first. */
export function memoryLogBody(d: MemoryLogDay): string {
  const [, m, dd] = d.day.split('-');
  const lines = [...d.entries].sort((a, b) => a.at.localeCompare(b.at)).map(memoryLogLine);
  return [`# ${Number(m)}月${Number(dd)}日`, '', ...lines].join('\n');
}

// --- the upkeep pass (ADR 0046) ---------------------------------------------------------------

export const UPKEEP_MAX_CHANGES = 5;

const oneLine = (s: string | null | undefined, max: number) =>
  s?.replace(/\s+/g, ' ').trim().slice(0, max) || null;
/** Upkeep reads files with line numbers (`[L3] `, ADR 0051); a number copied into a line is dropped. */
const unnumbered = (s: string | null | undefined) => s?.replace(/^\s*\[L\d+\]\s*/, '');

export const upkeepChangeSchema = z
  .object({
    /**
     * MEMORY.md, today's note (ADR 0050), USER.md, AGENTS.md and the people and group pages (ADR 0048): the pass never
     * renames the assistant or changes its voice.
     */
    file: z
      .enum(['memory', 'daily', 'user', 'agents', 'person', 'group'])
      .nullish()
      .transform((f) => f ?? 'memory'),
    /** The person's or group's name, for a page. */
    name: z
      .string()
      .nullish()
      .transform((s) => pageName(s)),
    add: z
      .string()
      .nullish()
      .transform((s) => oneLine(unnumbered(s), MEMORY_LINE_MAX_CHARS)),
    section: z
      .string()
      .nullish()
      .transform((s) => oneLine(s?.replace(/^#+/, ''), 20)),
    /** A scoped rule's range and last day (Muse 1.2), as in remember. */
    scope: z
      .string()
      .nullish()
      .transform((s) => oneLine(s, 30)),
    until: z
      .string()
      .nullish()
      .transform((s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? s.trim() : null)),
    replace: z
      .string()
      .nullish()
      .transform((s) => oneLine(unnumbered(s), 200)),
    /**
     * The claim this change consolidates (ADR 0051): an active claim's id, or the position (0-based)
     * of a claim in this reply's `claims`. Kept with the trail row, so memory_explain can show it.
     */
    claim: z
      .union([z.string(), z.number().int().min(0)])
      .nullish()
      .transform((c) => c ?? null),
    why: z
      .string()
      .nullish()
      .transform((s) => oneLine(s, MEMORY_LOG_NOTE_MAX_CHARS)),
  })
  .refine((c) => c.add !== null || c.replace !== null)
  .refine((c) => (c.file !== 'person' && c.file !== 'group') || c.name !== null);
export type UpkeepChange = z.infer<typeof upkeepChangeSchema>;

export const upkeepReplySchema = z
  .object({
    /** Claims extracted from the conversation and today's note (ADR 0051); checked by the server. */
    claims: z.array(z.unknown()).max(60).default([]),
    changes: z.array(z.unknown()).max(20).default([]),
    /** The spec's name for `changes`; either is read. */
    memory_changes: z.array(z.unknown()).max(20).optional(),
    note: z.string().nullish(),
  })
  .transform(({ memory_changes, ...r }) => ({
    ...r,
    changes: r.changes.length ? r.changes : (memory_changes ?? []),
  }));

/** The usable changes of a reply, at most UPKEEP_MAX_CHANGES; a bad entry is dropped, not the pass. */
export function upkeepChanges(reply: z.infer<typeof upkeepReplySchema>): UpkeepChange[] {
  return reply.changes
    .flatMap((c) => {
      const p = upkeepChangeSchema.safeParse(c);
      return p.success ? [p.data] : [];
    })
    .slice(0, UPKEEP_MAX_CHANGES);
}
