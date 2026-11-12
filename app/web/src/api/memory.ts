import { type MemoryName, type MemoryView, memoryListResponseSchema } from '@pa/domain';

/** Memory files (LK01-E03): list and delete. */
export async function fetchMemories(): Promise<MemoryView[]> {
  const res = await fetch('/api/memories', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('memories');
  return memoryListResponseSchema.parse(await res.json()).memories;
}

export async function deleteMemory(name: MemoryName): Promise<void> {
  const res = await fetch(`/api/memories/${name}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok && res.status !== 404) throw new Error('memories');
}

/** "About me" (B02): save the student's own text; empty text deletes it. */
export async function saveAboutMe(body: string): Promise<void> {
  const res = await fetch('/api/memories/about', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });
  if (!res.ok) throw new Error('memories');
}
