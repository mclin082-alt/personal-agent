import { z } from 'zod';

/**
 * The entry index (ADR 0051, memory spec 2.1): every content line of a memory file is one entry
 * with a stable citation `path#L<line>`, as Muse's memory.entries. Rebuilt per file in the
 * transaction that changes the file, so a citation is valid for the file as it is now. Headings,
 * empty lines and comment lines are not entries; generated files (bank, INDEX) are not indexed.
 */

/** What kind of file an entry is from. */
export const ENTRY_SOURCE_TYPES = [
  'memory',
  'user',
  'agents',
  'page',
  'daily',
  'dream',
  'synthesis',
] as const;
export type EntrySourceType = (typeof ENTRY_SOURCE_TYPES)[number];

export interface IndexedLine {
  /** 1-based line in the file as stored and shown. */
  readonly line: number;
  /** The heading the line sits under, or null. */
  readonly section: string | null;
  readonly body: string;
}

const HEADING = /^#{1,6}\s/;

/**
 * The content lines of a file, with their line numbers and headings. The migration that builds
 * entries for files written before the index (0024) applies the same rule in SQL.
 */
export function indexLines(text: string): IndexedLine[] {
  const out: IndexedLine[] = [];
  let section: string | null = null;
  text.split('\n').forEach((raw, i) => {
    if (HEADING.test(raw)) {
      section = raw.replace(/^#{1,6}\s+/, '').trim() || null;
      return;
    }
    if (/^\s*$/.test(raw) || /^\s*<!--/.test(raw)) return;
    out.push({ line: i + 1, section, body: raw });
  });
  return out;
}

export const citation = (path: string, line: number) => `${path}#L${line}`;

/** A citation as the tools take it: `MEMORY.md#L7`, `memory/2026-12-07.md#L12-L15`, `memory://md:MEMORY.md:7`. */
export interface Cited {
  readonly path: string;
  readonly from: number | null;
  readonly to: number | null;
}

export function parseCitation(s: string): Cited | null {
  const t = s.trim();
  const uri = /^memory:\/\/md:(.+):(\d+)$/.exec(t);
  if (uri?.[1] && uri[2]) {
    const n = Number(uri[2]);
    return { path: uri[1], from: n, to: n };
  }
  const m = /^([^#\s]+?)(?:#L(\d+)(?:-L?(\d+))?)?$/.exec(t);
  if (!m?.[1] || !/\.md$/.test(m[1])) return null;
  const from = m[2] ? Number(m[2]) : null;
  const to = m[3] ? Number(m[3]) : from;
  if (from !== null && (from < 1 || (to !== null && to < from))) return null;
  return { path: m[1], from, to };
}

/** memory_get (memory spec 4.3): read lines of a file by path or citation. Read only. */
export const memoryGetArgsSchema = z.object({
  path: z.string().trim().min(1).max(200),
  from: z.number().int().min(1).nullish(),
  lines: z.number().int().min(1).max(200).nullish(),
});
export type MemoryGetArgs = z.infer<typeof memoryGetArgsSchema>;

/** Lines memory_get returns when none are asked for. */
export const MEMORY_GET_DEFAULT_LINES = 40;

/** The lines of a file, numbered as the citations count them. */
export function numberedLines(text: string, from = 1, count = MEMORY_GET_DEFAULT_LINES): string {
  const lines = text.split('\n');
  return lines
    .slice(from - 1, from - 1 + count)
    .map((l, i) => `${from + i}| ${l}`)
    .join('\n');
}
