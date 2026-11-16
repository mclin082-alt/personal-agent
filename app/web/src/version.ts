import { useEffect, useState } from 'react';

/**
 * The version of this web app (2026-11-16): the package's deploy/VERSION, "<commit> <date>", stamped
 * in at build time; "dev" when run from a checkout. The same build writes /version.json, so an open
 * app can see that the host has a newer one.
 */
declare const __APP_VERSION__: string;
export const APP_VERSION: string = __APP_VERSION__;

/** `2026-11-16 · aa3d886` (product text). */
export function versionLabel(v: string = APP_VERSION): string {
  const [sha, date] = v.split(' ');
  return date ? `${date} · ${sha}` : v;
}

/** The version the host serves now, or null when unknown (offline, local run). */
async function hostVersion(): Promise<string | null> {
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const v = ((await res.json()) as { version?: unknown }).version;
    return typeof v === 'string' ? v : null;
  } catch {
    return null;
  }
}

const CHECK_EVERY_MS = 5 * 60_000;

/** True when the host has a newer version than this page: checked on open and when the app comes back. */
export function useUpdateAvailable(): boolean {
  const [newer, setNewer] = useState(false);
  useEffect(() => {
    if (APP_VERSION === 'dev') return;
    let last = 0;
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < CHECK_EVERY_MS) return;
      last = Date.now();
      void hostVersion().then((v) => setNewer(v !== null && v !== APP_VERSION));
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  return newer;
}

/** Fetch the new service worker, let it take over, then reload (the home-screen app keeps the old one otherwise). */
export async function updateNow(): Promise<void> {
  const sw = navigator.serviceWorker;
  const reg = await sw?.getRegistration().catch(() => undefined);
  if (sw && reg) {
    await reg.update().catch(() => undefined);
    reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
    await new Promise<void>((done) => {
      const t = setTimeout(done, 4000);
      sw.addEventListener(
        'controllerchange',
        () => {
          clearTimeout(t);
          done();
        },
        { once: true },
      );
    });
  }
  window.location.reload();
}
