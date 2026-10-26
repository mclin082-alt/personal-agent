import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { request as httpRequest } from 'node:http';
import { Vault, Connections } from './core.mjs';
import { serve } from './server.mjs';
import { luckinAdapter, OFFICIAL, MCP } from './luckin.mjs';

delete process.env.DEBUG; delete process.env.PWDEBUG;
const require = createRequire(process.env.CONNECTION_NODE_MODULES ? `${process.env.CONNECTION_NODE_MODULES}/` : '/Users/lll/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/');
const { chromium } = require('playwright');
const directory = await mkdtemp(join(tmpdir(), 'connection-spike-tests-'));
const results = [], pass = check => { results.push({ check, result: 'PASS' }); console.log(`PASS ${check}`); };
const fakeToken = 'SYNTHETIC_FIXTURE_NOT_A_REAL_CREDENTIAL_0123456789';
let app, browser;
try {
  const vault = new Vault(directory); await vault.init();
  const id = randomUUID(); await vault.put('fixture-user-a', id, fakeToken);
  const encrypted = await readFile(vault.path(id), 'utf8');
  assert.equal(encrypted.includes(fakeToken), false);
  assert.equal(await vault.get('fixture-user-a', id), fakeToken);
  const restored = new Vault(directory); await restored.init();
  assert.equal(await restored.get('fixture-user-a', id), fakeToken);
  await assert.rejects(vault.get('fixture-user-b', id));
  const altered = JSON.parse(encrypted); altered.owner = 'fixture-user-b';
  await writeFile(vault.path(id), JSON.stringify(altered));
  await assert.rejects(vault.get('fixture-user-b', id));
  await writeFile(vault.path(id), encrypted); await vault.remove('fixture-user-a', id);
  pass('AES-GCM encryption, restart decryption, owner check and tamper rejection');

  const adapter = { async login() { return fakeToken; }, async check(token) { assert.equal(token, fakeToken); return { initialize: true, tools_list: true, tool_count: 8 }; } };
  const connections = new Connections(vault, adapter);
  app = await serve(connections, 0);
  const sessionA = app.issueSession('fixture-user-a'), sessionB = app.issueSession('fixture-user-b');
  const request = (path, { session = sessionA, method = 'GET', origin = app.origin, host } = {}) => fetch(`${app.origin}${path}`, { method, headers: { Cookie: `connection_session=${session}`, ...(host ? { Host: host } : {}), ...(method === 'POST' ? { Origin: origin, 'Content-Type': 'application/json' } : {}) }, ...(method === 'POST' ? { body: '{}' } : {}) });
  assert.equal((await request('/', { session: 'invalid' })).status, 401);
  const rebindingStatus = await new Promise((resolve, reject) => {
    const req = httpRequest(app.origin, { headers: { Host: 'attacker.example', Cookie: `connection_session=${sessionA}` } }, res => { res.resume(); resolve(res.statusCode); });
    req.on('error', reject); req.end();
  });
  assert.equal(rebindingStatus, 403);
  assert.equal((await request('/api/connections', { method: 'POST', origin: 'https://attacker.example' })).status, 403);
  const started = await (await request('/api/connections', { method: 'POST' })).json();
  await connections.owned('fixture-user-a', started.connection_id).done;
  const status = await (await request(`/api/connections/${started.connection_id}`)).json();
  assert.equal(status.state, 'connected'); assert.equal(JSON.stringify(status).includes(fakeToken), false);
  assert.equal((await request(`/api/connections/${started.connection_id}`, { session: sessionB })).status, 403);
  assert.equal((await request(`/api/connections/${started.connection_id}/disconnect`, { session: sessionB, method: 'POST' })).status, 403);
  await request(`/api/connections/${started.connection_id}/disconnect`, { method: 'POST' });
  await assert.rejects(vault.get('fixture-user-a', started.connection_id));
  pass('HTTP trusted session, origin/Host checks, cross-user denial and disconnect deletion');

  const waiting = new Connections(vault, { login(signal) { return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error(fakeToken)), { once: true })); } });
  const w = waiting.begin('fixture-user-a');
  assert.throws(() => waiting.begin('fixture-user-a'));
  assert.equal((await waiting.disconnect('fixture-user-a', w.connection_id)).state, 'disconnected');
  const broken = new Connections(vault, { async login() { return fakeToken; }, async check() { throw new Error(fakeToken); } });
  const f = broken.begin('fixture-user-a'); await broken.owned('fixture-user-a', f.connection_id).done;
  assert.equal(broken.status('fixture-user-a', f.connection_id).state, 'failed');
  assert.equal(JSON.stringify(broken.status('fixture-user-a', f.connection_id)).includes(fakeToken), false);
  await assert.rejects(vault.get('fixture-user-a', f.connection_id));
  pass('Cancel pending login, reject concurrent begin, sanitize errors and clean failed credentials');

  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const originalNewContext = browser.newContext.bind(browser);
  browser.newContext = async (...args) => {
    const context = await originalNewContext(...args);
    await context.route('**/*', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><button hidden>点击创建或者查看Token</button><button onclick="document.querySelector('#copy').hidden=false;this.remove()">登录</button><button hidden id="copy" title="复制 Token" aria-label="Synthetic copy icon label" onclick="navigator.clipboard.writeText('${fakeToken}')"><svg width="20" height="20"></svg></button>` }));
    return context;
  };
  const capture = luckinAdapter(browser);
  assert.equal(await capture.login(new AbortController().signal), fakeToken);
  assert.equal(browser.contexts().length, 0);
  browser.newContext = originalNewContext;
  pass('Worker captures official copy UI output without OS clipboard and closes auth context (synthetic page)');

  const originalFetch = globalThis.fetch, methods = [];
  globalThis.fetch = async (url, options) => {
    assert.equal(url, MCP); assert.equal(options.headers.Authorization, `Bearer ${fakeToken}`); assert.equal(options.redirect, 'error');
    const body = JSON.parse(options.body); methods.push(body.method);
    if (body.method === 'notifications/initialized') return new Response(null, { status: 202 });
    const result = body.method === 'initialize' ? { protocolVersion: '2025-03-26' } : { tools: [{ name: 'fixture-read' }] };
    return new Response(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: body.id, result })}\n\n`, { headers: { 'Content-Type': 'text/event-stream', 'mcp-session-id': 'synthetic-session' } });
  };
  try { const checked = await capture.check(fakeToken, new AbortController().signal); assert.equal(checked.account_ownership, 'not_verified'); assert.equal(checked.business_read, 'not_executed'); }
  finally { globalThis.fetch = originalFetch; }
  assert.deepEqual(methods, ['initialize', 'notifications/initialized', 'tools/list']);
  pass('MCP SSE parsing and fixed protocol-method allowlist; no business/order calls (mock transport)');

  const ui = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ui.addCookies([{ name: 'connection_session', value: sessionA, url: app.origin, httpOnly: true, sameSite: 'Strict' }]);
  const page = await ui.newPage(); await page.goto(app.origin);
  await page.getByRole('button', { name: '连接瑞幸', exact: true }).click();
  await page.getByRole('status').getByText('凭证已安全接收', { exact: false }).waitFor();
  assert.equal((await page.locator('body').innerText()).includes(fakeToken), false);
  await page.reload(); await page.getByRole('status').getByText('凭证已安全接收', { exact: false }).waitFor();
  const evidence = fileURLToPath(new URL('../../docs/delivery/evidence/r01-e03/', import.meta.url));
  await mkdir(evidence, { recursive: true });
  await page.locator('small').first().evaluate(el => { el.textContent += ' · Mock：合成数据，无真实登录'; });
  await page.screenshot({ path: join(evidence, 'mock-mobile.png'), fullPage: true });
  await page.getByRole('button', { name: '断开本地连接', exact: true }).click();
  await page.getByRole('status').getByText('本地连接已断开', { exact: false }).waitFor();
  pass('390px UI connects, refreshes and disconnects; no credential in UI (mock adapter)');
  await app.close(); app = null; await browser.close(); browser = null;
  assert.equal((await readdir(directory)).filter(name => name.endsWith('.json')).length, 0);
  pass('Shutdown clears all active development credentials');
  await writeFile(join(evidence, 'preflight-tests.json'), JSON.stringify({ executed_at: new Date().toISOString(), scope: 'local synthetic tests only; no real credentials or official MCP calls', results }, null, 2));
} catch (e) { console.error(`FAIL connection preflight: ${e.name}; ${e.stack?.split('\n').filter(l => l.trim().startsWith('at ')).slice(0,3).join('\n')}`); process.exitCode = 1; }
finally { await app?.close(); await browser?.close(); await rm(directory, { recursive: true, force: true }); }
