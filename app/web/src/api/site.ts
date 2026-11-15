import { useEffect, useState } from 'react';

/** Public site info (ADR 0030, ADR 0038), loaded before login. */
export interface SiteInfo {
  /** How students reach the owner; null when not set. */
  readonly supportContact: string | null;
  /** Messages a visitor can try without an account; null = no trial. */
  readonly guestMessageLimit: number | null;
  /** Whether the sign-up form needs a code. */
  readonly signupCodeRequired: boolean;
}

const EMPTY: SiteInfo = { supportContact: null, guestMessageLimit: null, signupCodeRequired: true };

export function useSiteInfo(): SiteInfo {
  const [info, setInfo] = useState<SiteInfo>(EMPTY);
  useEffect(() => {
    let live = true;
    fetch('/api/site', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Record<string, unknown> | null) => {
        if (!live || !d) return;
        setInfo({
          supportContact: typeof d.supportContact === 'string' ? d.supportContact : null,
          guestMessageLimit: typeof d.guestMessageLimit === 'number' ? d.guestMessageLimit : null,
          signupCodeRequired: d.signupCodeRequired !== false,
        });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return info;
}

/** How students reach the owner (ADR 0030). Null until loaded or when not set. */
export function useSupportContact(): string | null {
  return useSiteInfo().supportContact;
}

/** "联系 小红书 @x" or just "联系我们". */
export function contactPhrase(contact: string | null): string {
  return contact ? `联系 ${contact} ` : '联系我们';
}
