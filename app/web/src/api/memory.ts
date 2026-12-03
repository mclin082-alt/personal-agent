import { type MemoryName, type MemoryView, memoryListResponseSchema } from '@pa/domain';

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
 * The memory document (ADR 0043): save the whole text; empty text deletes it. `version` is the
 * updatedAt it was loaded at. 'changed': the assistant changed it since, nothing was saved.
 */
export async function saveMemoryDocument(body: string, version: string | null): Promise<'saved' | 'changed'> {
  const res = await fetch('/api/memories/memory', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body, version }),
  });
  if (res.status === 409) return 'changed';
  if (!res.ok) throw new Error('memories');
  return 'saved';
}
