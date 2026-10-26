import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { randomBytes, scryptSync } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gateway } from './gateway.mjs';
import { serve } from '../server.mjs';
import { Vault, Connections } from '../core.mjs';
import { shopRead, SHOP_ARGS } from '../mcp.mjs';
import { luckinAdapter } from '../luckin.mjs';
import { createRequire } from 'node:module';

const directory = await mkdtemp(join(tmpdir(), 'r01-cloud-synthetic-'));
const results = [], pass = check => { results.push({ check, result: 'PASS' }); console.log(`PASS ${check}`); };
const origin = 'https://r01.example.invalid';
const salt = 'synthetic-salt', password = 'synthetic-gateway-fixture', secret = randomBytes(32).toString('hex');
const access = { username: 'fixture', salt, hash: scryptSync(password, salt, 32).toString('hex'), owner: 'fixture-owner' };
const auth = `Basic ${Buffer.from(`fixture:${password}`).toString('base64')}`;
let app, front, desktop, browser;
const request = (port, path, { method = 'GET', headers = {}, body = '' } = {}) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path, method, headers: { Host: new URL(origin).host, Authorization: auth, ...headers } }, res => {
    let text = ''; res.on('data', chunk => { text += chunk; }); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
  }); req.on('error', reject); req.end(body);
});
try {
  const schema = { name: 'queryShopList', inputSchema: { type: 'object', properties: { longitude: { type: 'number' }, latitude: { type: 'number' } }, required: ['longitude', 'latitude'] } };
  let calls = 0;
  const send = async body => { calls++; assert.equal(body.method, 'tools/call'); assert.deepEqual(body.params, { name: 'queryShopList', arguments: SHOP_ARGS });
    return { content: [{ type: 'text', text: JSON.stringify({ code: 0, success: true, data: [{ deptId: 12, deptName: 'Synthetic shop', secret: 'SYNTHETIC_RESPONSE_SECRET' }] }) }] }; };
  assert.deepEqual(await shopRead(send, [schema]), { business_read: 'shop_query_passed', shop_count: 1, account_ownership: 'not_verified' });
  await assert.rejects(shopRead(send, [{ ...schema, inputSchema: { ...schema.inputSchema, required: ['unexpected'] } }]));
  assert.equal(calls, 1);
  await assert.rejects(shopRead(async () => ({ structuredContent: { code: 401, success: false, data: [] } }), [schema]));
  await assert.rejects(shopRead(async () => ({ isError: true, content: [] }), [schema]));
  pass('Fixed read tool and public coordinates, schema drift stops before call, business errors reject, raw fields removed');

  const vault = new Vault(directory); await vault.init();
  const connections = new Connections(vault, { async login() { return 'SYNTHETIC_CLOUD_CREDENTIAL_0123456789'; }, async check() { return { business_read: 'synthetic_only' }; } });
  app = await serve(connections, 0, { origin, secret, owner: access.owner });
  desktop = http.createServer((req, res) => { assert.equal(req.headers.authorization, undefined); assert.equal(req.headers.cookie, undefined); res.end('synthetic desktop'); });
  desktop.on('upgrade', (req, socket) => {
    assert.equal(req.headers.authorization, undefined);
    socket.end('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');
  });
  await new Promise(resolve => desktop.listen(0, '127.0.0.1', resolve));
  front = await gateway({ origin, access, secret, appPort: app.server.address().port, desktopPort: desktop.address().port, host: '127.0.0.1', port: 0 });
  const port = front.server.address().port;
  for (const path of ['/', '/ui.js', '/api/connections', '/desktop/vnc.html']) assert.equal((await request(port, path, { headers: { Authorization: '' } })).status, 401);
  assert.equal((await request(port, '/', { headers: { Authorization: `Basic ${Buffer.from('fixture:wrong').toString('base64')}` } })).status, 401);
  assert.equal((await request(port, '/', { headers: { Host: 'evil.example' } })).status, 401);
  assert.equal((await request(port, '/', { headers: { Origin: 'https://evil.example' } })).status, 401);
  const navigation = { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document' };
  assert.equal((await request(port, '/', { headers: navigation })).status, 200);
  assert.equal((await request(port, '/', { method: 'HEAD', headers: navigation })).status, 401);
  assert.equal((await request(port, '/', { headers: { ...navigation, Authorization: '' } })).status, 401);
  assert.equal((await request(port, '/', { headers: { ...navigation, Origin: 'https://evil.example' } })).status, 401);
  assert.equal((await request(port, '/api/connections', { headers: navigation })).status, 401);
  assert.equal((await request(port, '/', { method: 'POST', headers: navigation })).status, 401);
  assert.equal((await request(port, '/', { headers: { ...navigation, 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Dest': 'empty' } })).status, 401);
  assert.equal((await request(port, '/', { headers: { ...navigation, 'Sec-Fetch-Dest': 'iframe' } })).status, 401);
  pass('Authenticated cross-site root document navigation passes without auth loop; missing auth, foreign Origin, API, POST, fetch and iframe stay denied');
  assert.equal((await request(app.server.address().port, '/')).status, 403);
  const root = await request(port, '/'); assert.equal(root.status, 200);
  assert.match(root.headers['set-cookie'][0], /HttpOnly; Secure; SameSite=Strict/);
  const cookie = root.headers['set-cookie'][0].split(';')[0];
  const post = path => request(port, path, { method: 'POST', headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' }, body: '{}' });
  const started = await post('/api/connections'); assert.equal(started.status, 201);
  const id = JSON.parse(started.text).connection_id; await connections.owned(access.owner, id).done;
  assert.equal((await post(`/api/connections/${id}/disconnect`)).status, 200);
  await assert.rejects(vault.get(access.owner, id));
  assert.equal((await request(port, '/desktop/vnc.html', { headers: { Cookie: cookie } })).text, 'synthetic desktop');
  pass('All remote routes authenticate; Host/Origin and direct app bypass denied; trusted owner bootstrap uses Secure cookie; disconnect deletes credential');

  const upgrade = headers => new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1'); let text = '';
    socket.on('connect', () => socket.write(`GET /desktop/websockify HTTP/1.1\r\nHost: ${new URL(origin).host}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Key: c3ludGhldGljLWZpeHR1cmU=\r\nSec-WebSocket-Version: 13\r\n${headers}\r\n\r\n`));
    socket.on('data', chunk => { text += chunk; if (text.includes('\r\n')) { socket.destroy(); resolve(text.split('\r\n')[0]); } }); socket.on('error', reject);
  });
  assert.match(await upgrade(`Origin: ${origin}`), /403/);
  assert.match(await upgrade(`Authorization: ${auth}\r\nOrigin: https://evil.example`), /403/);
  assert.match(await upgrade(`Authorization: ${auth}`), /403/);
  assert.match(await upgrade(`Authorization: ${auth}\r\nOrigin: ${origin}`), /101/);
  pass('noVNC WebSocket rejects missing auth, foreign/missing Origin; same-origin authenticated upgrade passes');

  delete process.env.DEBUG; delete process.env.PWDEBUG;
  const require = createRequire(process.env.CONNECTION_NODE_MODULES ? `${process.env.CONNECTION_NODE_MODULES}/` : '/Users/lll/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/');
  browser = await require('playwright').chromium.launch({ channel: 'chrome', headless: true });
  const original = browser.newContext.bind(browser); let stopped = false;
  browser.newContext = async (...args) => {
    const context = await original(...args);
    await context.exposeFunction('assertStopped', () => { assert.equal(stopped, true); });
    await context.route('**/*', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><button onclick="document.querySelector('#create').hidden=false;this.remove()">登录</button><button hidden id="create" onclick="assertStopped();document.querySelector('#copy').hidden=false;this.remove()">点击创建或者查看Token</button><button hidden id="copy" title="复制 Token" onclick="assertStopped();navigator.clipboard.writeText('SYNTHETIC_CAPTURE_FIXTURE_0123456789')">复制</button>` })); return context;
  };
  const events = [];
  const adapter = luckinAdapter(browser, () => {}, { beforeLogin() { events.push('start'); }, beforeCapture() { stopped = true; events.push('stop'); }, afterLogin() { events.push('cleanup'); } });
  assert.equal(await adapter.login(new AbortController().signal), 'SYNTHETIC_CAPTURE_FIXTURE_0123456789');
  assert.deepEqual(events, ['start', 'stop', 'cleanup']); assert.equal(browser.contexts().length, 0);
  await assert.rejects(luckinAdapter(browser, () => {}, { beforeCapture() { throw Error('synthetic stop failure'); } }).login(new AbortController().signal));
  assert.equal(browser.contexts().length, 0);
  pass('Live-view stop awaited before credential UI; stop failure prevents capture and closes browser context');
  await writeFile(new URL('../../../docs/delivery/evidence/r01-e03/cloud-preflight-tests.json', import.meta.url), JSON.stringify({ executed_at: new Date().toISOString(), scope: 'local synthetic gateway, read allowlist and capture hooks; not cloud or phone', results }, null, 2));
} catch (e) { console.error(`FAIL cloud synthetic: ${e.name}`); process.exitCode = 1; }
finally { await front?.close(); await app?.close(); if (desktop) { desktop.closeAllConnections(); await new Promise(resolve => desktop.close(resolve)); } await browser?.close(); await rm(directory, { recursive: true, force: true }); }
