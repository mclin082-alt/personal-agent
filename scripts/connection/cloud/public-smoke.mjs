import assert from 'node:assert/strict';
import tls from 'node:tls';
import { writeFile } from 'node:fs/promises';

// Dedicated synthetic deployment ONLY. Never reads real invitation or vault.
const origin = 'https://47-239-16-162.sslip.io';
const auth = `Basic ${Buffer.from('fixture:SYNTHETIC_PUBLIC_GATE_ONLY').toString('base64')}`;
const results = [];
const pass = check => { results.push({ check, result: 'PASS' }); console.log(`PASS ${check}`); };
const record = { executed_at: new Date().toISOString(), environment: 'public_https_cloud_synthetic',
  scope: 'Real ECS, public TLS and WSS; synthetic login and MCP only; no phone or official login' };
const api = (path, method = 'GET', cookie = '') => fetch(origin + path, { method,
  signal: AbortSignal.timeout(15000), headers: { Authorization: auth,
    ...(cookie ? { Cookie: cookie } : {}), ...(method === 'POST' ? { Origin: origin, 'Content-Type': 'application/json' } : {}) },
  ...(method === 'POST' ? { body: '{}' } : {}) });
let socket;
try {
  const redirect = await fetch(origin.replace('https:', 'http:'), { redirect: 'manual', signal: AbortSignal.timeout(15000) });
  assert.equal(redirect.status, 308); assert.equal(redirect.headers.get('location'), origin + '/');
  const unauth = await fetch(origin, { signal: AbortSignal.timeout(15000) }); assert.equal(unauth.status, 401);
  pass('Public CA TLS validates; HTTP redirects to HTTPS; unauthenticated HTTPS returns 401');
  const root = await api('/'); assert.equal(root.status, 200);
  assert.match(root.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
  const cookie = root.headers.get('set-cookie').split(';')[0];
  assert.equal((await api('/desktop/vnc.html')).status, 200);
  assert.equal((await fetch(origin, { headers: { Authorization: auth, Origin: 'https://foreign.invalid' } })).status, 401);
  pass('HTTPS proxy preserves auth and Secure session; noVNC assets protected; foreign Origin rejected');
  const started = await (await api('/api/connections', 'POST', cookie)).json(); assert.ok(started.connection_id);
  await new Promise(r => setTimeout(r, 500));
  socket = tls.connect({ host: new URL(origin).hostname, port: 443, servername: new URL(origin).hostname });
  await new Promise((resolve, reject) => {
    let data = Buffer.alloc(0), upgraded = false;
    const timeout = setTimeout(() => reject(Error('timeout')), 10000);
    socket.once('secureConnect', () => {
      if (!socket.authorized) return reject(Error('untrusted TLS'));
      socket.write(`GET /desktop/websockify HTTP/1.1\r\nHost: ${new URL(origin).host}\r\nAuthorization: ${auth}\r\nOrigin: ${origin}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Key: c3ludGhldGljLWZpeHR1cmU=\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Protocol: binary\r\n\r\n`);
    });
    socket.on('data', chunk => {
      data = Buffer.concat([data, chunk]);
      if (!upgraded) {
        const end = data.indexOf('\r\n\r\n'); if (end < 0) return;
        if (!data.toString().startsWith('HTTP/1.1 101')) { clearTimeout(timeout); return reject(Error('upgrade rejected')); }
        data = data.subarray(end + 4); upgraded = true;
      }
      if (data.length >= 14) {
        clearTimeout(timeout);
        try { assert.match(data.subarray(2, 14).toString(), /^RFB /); resolve(); } catch { reject(Error('no RFB')); }
      }
    });
    socket.once('error', error => { clearTimeout(timeout); reject(error); });
  });
  pass('Public WSS reaches sandbox desktop through Caddy and authenticated gateway (RFB handshake)');
  let state;
  for (let i = 0; i < 60; i++) {
    state = await (await api(`/api/connections/${started.connection_id}`, 'GET', cookie)).json();
    if (['connected', 'failed'].includes(state.state)) break;
    await new Promise(r => setTimeout(r, 250));
  }
  assert.equal(state.state, 'connected'); assert.equal(state.checks.business_read, 'synthetic_only');
  await new Promise(r => setTimeout(r, 300)); assert.equal(socket.destroyed, true);
  pass('Synthetic capture closes existing public WSS before post-login check');
  assert.equal((await api(`/api/connections/${started.connection_id}/disconnect`, 'POST', cookie)).status, 200);
  const disconnected = await (await api(`/api/connections/${started.connection_id}`, 'GET', cookie)).json();
  assert.equal(disconnected.state, 'disconnected');
  pass('HTTPS disconnect returns disconnected state');
  record.outcome = 'passed';
} catch { record.outcome = 'failed'; process.exitCode = 1; }
finally {
  socket?.destroy(); record.results = results;
  await writeFile(new URL('../../../docs/delivery/evidence/r01-e03/public-https-synthetic.json', import.meta.url), JSON.stringify(record, null, 2) + '\n');
  console.log(JSON.stringify(record));
}
