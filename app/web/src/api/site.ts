import { useEffect, useState } from 'react';

/** Public site info (ADR 0030): how students reach the owner. Null until loaded or when not set. */
export function useSupportContact(): string | null {
  const [contact, setContact] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/site', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { supportContact?: unknown } | null) => {
        if (live && typeof d?.supportContact === 'string') setContact(d.supportContact);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return contact;
}

/** "联系 小红书 @x" or just "联系我们". */
export function contactPhrase(contact: string | null): string {
  return contact ? `联系 ${contact} ` : '联系我们';
}
