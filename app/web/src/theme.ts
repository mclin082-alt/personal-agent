/**
 * Appearance (ADR 0044, Muse's Settings → General → Appearance): mode (浅色 / 深色 / 跟随系统)
 * and an accent colour, kept on this device. Applied before the first paint (main.tsx).
 */
export type Mode = 'light' | 'dark' | 'system';

export const ACCENTS: readonly { name: string; value: string }[] = [
  { name: '蓝', value: '#1d7cf2' },
  { name: '靛', value: '#3f5bd8' },
  { name: '紫', value: '#9a52e0' },
  { name: '粉', value: '#e0418a' },
  { name: '橙', value: '#e8780c' },
  { name: '绿', value: '#2f9e57' },
  { name: '棕', value: '#9a7b5b' },
];

const MODE_KEY = 'appearance.mode';
const ACCENT_KEY = 'appearance.accent';

export function readMode(): Mode {
  const v = localStorage.getItem(MODE_KEY);
  return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
}
export function readAccent(): string {
  const v = localStorage.getItem(ACCENT_KEY);
  return ACCENTS.some((a) => a.value === v) ? (v as string) : (ACCENTS[0]?.value ?? '#1d7cf2');
}

export function applyAppearance(mode = readMode(), accent = readAccent()): void {
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.setProperty('--accent', accent);
}

export function saveMode(mode: Mode): void {
  localStorage.setItem(MODE_KEY, mode);
  applyAppearance(mode);
}
export function saveAccent(accent: string): void {
  localStorage.setItem(ACCENT_KEY, accent);
  applyAppearance(undefined, accent);
}
