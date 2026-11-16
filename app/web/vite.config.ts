import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** deploy/VERSION as `git archive` fills it ("<commit> <date>"); "dev" in a checkout. */
function appVersion(): string {
  try {
    const raw = readFileSync(new URL('../../deploy/VERSION', import.meta.url), 'utf8').trim();
    return raw && !raw.startsWith('$Format') ? raw : 'dev';
  } catch {
    return 'dev';
  }
}
const version = appVersion();

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    {
      // /version.json: an open app compares it with its own version (src/version.ts).
      name: 'version-file',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) });
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: '学生事务助理',
        short_name: '事务助理',
        description: '把通知交给它：理解成任务，提醒、跟进。',
        lang: 'zh-CN',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#2563eb',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        // API responses never enter the service worker cache.
        navigateFallbackDenylist: [/^\/api\//],
        // Web Push handlers (RM01 part C), kept in a plain file under public/.
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
});
