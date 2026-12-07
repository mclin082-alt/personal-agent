import {
  type EditableMemory,
  type MemoryFileView,
  type MemoryLogDay,
  type MemoryName,
  type MemoryView,
  memoryFilesResponseSchema,
  memoryListResponseSchema,
  memoryLogResponseSchema,
} from '@pa/domain';

/** Memory (ADR 0043, LK01-E03): list and delete. */
export async function fetchMemories(): Promise<MemoryView[]> {
  const res = await fetch('/api/memories', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('memories');
  return memoryListResponseSchema.parse(await res.json()).memories;
}

export async function deleteMemory(name: MemoryName): Promise<void> {
  const res = await fetch(`/api/memories/${name}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok && res.status !== 404) throw new Error('memories');
}

/**
 * The memory document (ADR 0043) or one of the assistant's own files (ADR 0045): save the whole
 * text; empty text deletes it (an own file goes back to its default). `version` is the updatedAt
 * it was loaded at. 'changed': the assistant changed it since, nothing was saved.
 */
export async function saveMemoryFile(
  name: EditableMemory,
  body: string,
  version: string | null,
): Promise<SaveResult> {
  const res = await fetch(`/api/memories/${name}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body, version }),
  });
  if (res.status === 409) return 'changed';
  if (res.status === 422) return 'sensitive';
  if (!res.ok) throw new Error('memories');
  return 'saved';
}

/** 'changed': it changed since it was loaded; 'sensitive': it holds a password, code or ID number. */
export type SaveResult = 'saved' | 'changed' | 'sensitive';

/** The memory trail (ADR 0046): every change per day, newest day first. */
export async function fetchMemoryLog(): Promise<MemoryLogDay[]> {
  const res = await fetch('/api/memory-log', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('memory-log');
  return memoryLogResponseSchema.parse(await res.json()).days;
}

export async function deleteMemoryLogDay(day: string): Promise<void> {
  const res = await fetch(`/api/memory-log/${day}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok && res.status !== 404) throw new Error('memory-log');
}

/** ADR 0048: the files of the other layers (bank, people, groups, dreams). */
export async function fetchMemoryFiles(): Promise<MemoryFileView[]> {
  const res = await fetch('/api/memory-files', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('memory-files');
  return memoryFilesResponseSchema.parse(await res.json()).files;
}

/** A page or the synthesis, saved as a whole text. 'changed': it changed since it was loaded. */
export async function saveMemoryPage(
  path: string,
  body: string,
  version: string | null,
): Promise<SaveResult> {
  const res = await fetch(`/api/memory-files?path=${encodeURIComponent(path)}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body, version }),
  });
  if (res.status === 409) return 'changed';
  if (res.status === 422) return 'sensitive';
  if (!res.ok) throw new Error('memory-files');
  return 'saved';
}

export async function deleteMemoryPage(path: string): Promise<void> {
  const res = await fetch(`/api/memory-files?path=${encodeURIComponent(path)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  if (!res.ok && res.status !== 404) throw new Error('memory-files');
}
