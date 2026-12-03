import { assistantName, DEFAULT_ASSISTANT_NAME } from '@pa/domain';
import { useSyncExternalStore } from 'react';
import { fetchMemories } from './api/memory.ts';

/**
 * The assistant's name (ADR 0045): the 名字 line of the person's IDENTITY.md, or 「助理」. Loaded
 * once after sign-in and again whenever System files saves; every place that shows the name
 * reads it from here.
 */
let name = DEFAULT_ASSISTANT_NAME;
const listeners = new Set<() => void>();

export function setAssistantName(next: string): void {
  if (next === name) return;
  name = next;
  for (const l of listeners) l();
}

export async function loadAssistantName(): Promise<void> {
  try {
    const files = await fetchMemories();
    setAssistantName(assistantName(files.find((f) => f.name === 'identity')?.body));
  } catch {
    // Keep the name it has; the default is fine to show.
  }
}

export function useAssistantName(): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => name,
  );
}
