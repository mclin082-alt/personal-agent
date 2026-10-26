import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { Vault, Connections } from '../core.mjs';
import { luckinAdapter } from '../luckin.mjs';
import { serve } from '../server.mjs';
import { gateway } from './gateway.mjs';

delete process.env.DEBUG; delete process.env.PWDEBUG;
const require = createRequire(`${process.env.CONNECTION_NODE_MODULES}/`);
const { chromium } = require('playwright');
const origin = process.env.CONNECTION_ORIGIN;
const mock = process.env.CONNECTION_SYNTHETIC_TEST === '1';
if (!origin || (!origin.startsWith('https://') && !(mock && origin.startsWith('http://127.0.0.1:')))) throw new Error('HTTPS origin required');
const record = { started_at: new Date().toISOString(), environment: mock ? 'local_container_synthetic' : 'remote_candidate',
  login_and_capture: 'not_started', mcp: 'not_started', live_view: 'off', account_ownership: 'not_verified' };
const save = () => writeFile('/evidence/latest-cloud.json', JSON.stringify(record, null, 2), { mode: 0o600 });
let browser, app, front, display, websocket, vnc, timer, closing;
function start(command, args) {
  const child = spawn(command, args, { stdio: 'ignore' });
  child.on('error', () => { void close(true); });
  return child;
}
async function stop(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  const done = once(child, 'exit').catch(() => {});
  child.kill('SIGTERM');
  const timeout = setTimeout(() => child.kill('SIGKILL'), 2000);
  await done; clearTimeout(timeout);
}
async function stopView() {
  const child = vnc; vnc = null;
  await stop(child); // Await process exit before any credential UI action.
  record.live_view = 'off'; await save();
}
async function close(failed = false) {
  if (closing) return closing;
  closing = (async () => {
    clearTimeout(timer);
    await front?.close().catch(() => {});
    await app?.close().catch(() => {});
    await stopView();
    await browser?.close().catch(() => {});
    await stop(websocket); await stop(display);
    await rm('/tmp/connection-vault', { recursive: true, force: true });
    record.stopped = true; record.failed = failed; record.local_credentials = 'deleted'; await save();
  })();
  return closing;
}
try {
  await mkdir('/evidence', { recursive: true }); await save();
  const access = JSON.parse(await readFile('/run/access.json', 'utf8'));
  if (!/^[a-f0-9]{64}$/.test(access.hash) || !access.owner) throw new Error('Invalid private access config');
  const secret = randomBytes(32).toString('hex');
  display = start('Xvfb', [':99', '-screen', '0', '430x900x24', '-nolisten', 'tcp']);
  await new Promise(resolve => setTimeout(resolve, 500));
  websocket = start('websockify', ['--web=/usr/share/novnc', '127.0.0.1:6080', '127.0.0.1:5900']);
  record.startup_stage = 'chromium_sandbox_launch'; await save();
  browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: false, chromiumSandbox: true,
    args: ['--disable-crash-reporter', '--disable-breakpad', '--no-first-run', '--disable-session-crashed-bubble'] });
  if (mock) {
    const original = browser.newContext.bind(browser);
    browser.newContext = async (...args) => {
      const context = await original(...args);
      await context.route('**/*', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><button onclick="setTimeout(()=>document.querySelector('#copy').hidden=false,5000);this.remove()">登录</button><button id="copy" hidden title="复制 Token" onclick="navigator.clipboard.writeText('SYNTHETIC_ONLY_CONTAINER_FIXTURE_0123456789')">合成凭证</button>` }));
      return context;
    };
  }
  const official = luckinAdapter(browser, phase => { record.worker_phase = phase; void save(); }, {
    businessRead: true,
    async beforeLogin() {
      await stopView();
      vnc = start('x11vnc', ['-display', ':99', '-rfbport', '5900', '-localhost', '-forever', '-shared', '-nopw', '-nosel', '-quiet']);
      record.live_view = 'on_user_only'; await save();
    },
    beforeCapture: stopView, afterLogin: stopView,
  });
  const adapter = {
    async login(signal) {
      record.login_and_capture = 'waiting_for_user'; await save();
      try {
        const token = await official.login(signal);
        record.login_and_capture = 'completed_auth_context_closed'; await save(); return token;
      } catch { record.login_and_capture = 'failed_or_cancelled'; await save(); throw new Error('Login incomplete'); }
    },
    async check(token, signal) {
      try {
        if (record.live_view !== 'off' || browser.contexts().length !== 0) throw new Error('Auth context still present');
        const checks = mock ? { initialize: true, tools_list: true, tool_count: 1, business_read: 'synthetic_only', account_ownership: 'not_verified' } : await official.check(token, signal);
        record.mcp = mock ? 'synthetic_only' : 'protocol_and_shop_read_passed'; record.checks = checks; await save(); return checks;
      } catch { record.mcp = 'failed_or_cancelled'; await save(); throw new Error('MCP incomplete'); }
    },
  };
  const vault = new Vault('/tmp/connection-vault'); await vault.init();
  app = await serve(new Connections(vault, adapter), 3091, { origin, owner: access.owner, secret });
  front = await gateway({ origin, access, secret, appPort: 3091 });
  record.startup_stage = 'ready'; record.ready = true; await save();
  timer = setTimeout(() => { void close(); }, 30 * 60 * 1000);
  for (const event of ['SIGINT', 'SIGTERM']) process.on(event, () => { void close(); });
  browser.on('disconnected', () => { void close(); });
} catch (error) { if (mock) await writeFile('/evidence/synthetic-debug.txt', error.message); record.startup_failure = /sandbox|namespace|sys_chroot|Operation not permitted/i.test(error.message) ? 'sandbox_unavailable' : 'startup_failed'; await close(true); process.exitCode = 1; }
