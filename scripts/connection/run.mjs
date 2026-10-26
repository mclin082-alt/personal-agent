import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { Vault, Connections } from './core.mjs';
import { luckinAdapter } from './luckin.mjs';
import { serve } from './server.mjs';

// Disable verbose library diagnostics before loading Playwright.
delete process.env.DEBUG; delete process.env.PWDEBUG;
const require = createRequire(process.env.CONNECTION_NODE_MODULES ? `${process.env.CONNECTION_NODE_MODULES}/` : '/Users/lll/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/');
const { chromium } = require('playwright');
let browser, app, closing = false;
async function close() {
  if (closing) return; closing = true;
  await app?.close().catch(() => {});
  await browser?.close().catch(() => {});
}
try {
  const vault = new Vault(fileURLToPath(new URL('../../work/connection-spike/private/', import.meta.url)));
  await vault.init();
  browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--disable-crash-reporter', '--disable-breakpad'] });
  const evidence = fileURLToPath(new URL('../../docs/delivery/evidence/r01-e03/', import.meta.url));
  mkdirSync(evidence, { recursive: true });
  const record = { started_at: new Date().toISOString(), scope: 'local real-login preflight; no order calls', login_and_capture: 'not_started', mcp: 'not_started' };
  const save = () => writeFileSync(`${evidence}latest-real-preflight.json`, JSON.stringify(record, null, 2));
  const official = luckinAdapter(browser, phase => { record.worker_phase = phase; save(); }, { businessRead: true });
  save();
  const adapter = {
    async login(signal) {
      record.login_and_capture = 'waiting_for_user'; save();
      try {
        const token = await official.login(signal);
        record.login_and_capture = 'completed_auth_context_closed'; save();
        console.log('Official login and in-worker capture completed; auth browser context closed.');
        return token;
      } catch {
        record.login_and_capture = signal.aborted ? 'cancelled' : 'failed'; save();
        throw new Error('Official login preflight incomplete');
      }
    },
    async check(token, signal) {
      try {
        const checks = await official.check(token, signal);
        record.mcp = 'protocol_and_shop_read_passed'; record.checks = checks; save();
        console.log('Official MCP protocol and public-location shop query passed. Membership ownership remains unverified.');
        return checks;
      } catch {
        record.mcp = signal.aborted ? 'cancelled' : 'failed'; save();
        throw new Error('Official MCP preflight incomplete');
      }
    },
  };
  app = await serve(new Connections(vault, adapter));
  const ui = await browser.newContext({ viewport: { width: 900, height: 860 }, locale: 'zh-CN' });
  await ui.addCookies([{ name: 'connection_session', value: app.issueSession(randomUUID()), url: app.origin, httpOnly: true, sameSite: 'Strict' }]);
  const page = await ui.newPage();
  await page.goto(app.origin);
  console.log('R01-E03 local preflight ready at http://127.0.0.1:3091 (use the dedicated Chrome window). No request or credential logging.');
  browser.on('disconnected', () => { void close(); });
  process.on('SIGINT', () => { void close(); }); process.on('SIGTERM', () => { void close(); });
  setTimeout(() => { void close(); }, 30 * 60 * 1000).unref();
} catch { await close(); console.error('连接实验启动失败；未输出底层错误或敏感信息。'); process.exitCode = 1; }
