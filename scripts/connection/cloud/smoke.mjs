import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm, chmod } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { scryptSync, randomUUID } from 'node:crypto';
import net from 'node:net';

// Disposable synthetic container only. Never target a real-login container.
const root = resolve('work/connection-cloud'); await mkdir(root, { recursive: true });
const dir = await mkdtemp(join(root, 'synthetic-'));
const name = `r01-synthetic-${randomUUID().slice(0, 8)}`, origin = 'http://127.0.0.1:3098';
const password = 'SYNTHETIC_CONTAINER_GATEWAY_ONLY', salt = 'fixture-salt';
const auth = `Basic ${Buffer.from(`fixture:${password}`).toString('base64')}`;
const environment = process.env.CONNECTION_SMOKE_ENV === 'cloud_vm_synthetic' ? 'cloud_vm_synthetic' : 'local_container_synthetic';
const output = environment === 'cloud_vm_synthetic' ? 'cloud-vm-synthetic-smoke.json' : 'cloud-container-smoke.json';
const results = [], record = { executed_at: new Date().toISOString(), environment, scope: 'Linux container synthetic only; no official login or real MCP' };
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const check = label => { results.push({ check: label, result: 'PASS' }); console.log(`PASS ${label}`); };
let ws;
try {
  await mkdir(`${dir}/evidence`, { mode: 0o777 });
  // umask applies to mkdir; Linux bind mounts preserve host permissions. This
  // disposable directory contains synthetic records only, never real secrets.
  await chmod(`${dir}/evidence`, 0o777);
  await writeFile(`${dir}/access.json`, JSON.stringify({ username: 'fixture', salt, hash: scryptSync(password, salt, 32).toString('hex'), owner: 'synthetic-founder' }), { mode: 0o644 });
  docker('run', '-d', '--name', name, '--read-only', '--user', '1000:1000', '--cap-drop=ALL', '--security-opt', 'no-new-privileges', '--security-opt', `seccomp=${resolve('scripts/connection/cloud/seccomp.json')}`, '--shm-size=256m', '--pids-limit=256', '--memory=2g', '--ulimit', 'core=0', '--log-driver=none', '--tmpfs', '/tmp:rw,nosuid,nodev,size=512m,mode=1777', '--tmpfs', '/home/node:rw,nosuid,nodev,size=128m,uid=1000,gid=1000,mode=0700', '-p', '127.0.0.1:3098:8080', '-e', `CONNECTION_ORIGIN=${origin}`, '-e', 'CONNECTION_SYNTHETIC_TEST=1', '-v', `${dir}/access.json:/run/access.json:ro`, '-v', `${dir}/evidence:/evidence`, '-v', `${resolve('scripts/connection')}:/app:ro`, 'personal-agent-r01-cloud:spike');
  let state;
  for (let i = 0; i < 100; i++) {
    try { state = JSON.parse(await readFile(`${dir}/evidence/latest-cloud.json`)); } catch {}
    if (state?.ready || state?.stopped) break; await sleep(100);
  }
  if (!state?.ready) { record.startup = state ?? { outcome: 'no_ready_evidence' }; throw new Error('Container not ready'); }
  check('Non-root read-only container launches Chromium with sandbox enabled and no extra capabilities');
  const api = async (path, method = 'GET', cookie = '') => fetch(`${origin}${path}`, { method, headers: { Authorization: auth, ...(cookie ? { Cookie: cookie } : {}), ...(method === 'POST' ? { Origin: origin, 'Content-Type': 'application/json' } : {}) }, ...(method === 'POST' ? { body: '{}' } : {}) });
  assert.equal((await fetch(origin)).status, 401);
  const rootPage = await api('/'); assert.equal(rootPage.status, 200);
  const cookie = rootPage.headers.get('set-cookie').split(';')[0];
  assert.equal((await api('/desktop/vnc.html')).status, 200);
  check('Container gateway protects product and serves authenticated noVNC assets');
  const started = await (await api('/api/connections', 'POST', cookie)).json();
  const id = started.connection_id; assert.ok(id);
  await sleep(600);
  ws = net.connect(3098, '127.0.0.1');
  await new Promise((resolve, reject) => {
    let buffer = Buffer.alloc(0), upgraded = false;
    const timeout = setTimeout(() => reject(Error('No RFB handshake')), 5000);
    ws.once('connect', () => ws.write(`GET /desktop/websockify HTTP/1.1\r\nHost: 127.0.0.1:3098\r\nAuthorization: ${auth}\r\nOrigin: ${origin}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Key: c3ludGhldGljLWZpeHR1cmU=\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Protocol: binary\r\n\r\n`));
    ws.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!upgraded) {
        const end = buffer.indexOf('\r\n\r\n'); if (end < 0) return;
        if (!buffer.toString().startsWith('HTTP/1.1 101')) { clearTimeout(timeout); reject(Error('Desktop upgrade rejected')); return; }
        buffer = buffer.subarray(end + 4); upgraded = true;
      }
      if (buffer.length >= 14) {
        try { assert.match(buffer.subarray(2,14).toString(), /^RFB /); clearTimeout(timeout); resolve(); } catch(e) { clearTimeout(timeout); reject(e); }
      }
    }); ws.once('error', error => { clearTimeout(timeout); reject(error); });
  });
  check('Authenticated same-origin WebSocket reaches live Xvfb desktop (RFB handshake)');
  let status;
  for (let i = 0; i < 100; i++) { status = await (await api(`/api/connections/${id}`, 'GET', cookie)).json(); if (['connected', 'failed'].includes(status.state)) break; await sleep(100); }
  assert.equal(status.state, 'connected');
  assert.equal(status.checks.business_read, 'synthetic_only');
  state = JSON.parse(await readFile(`${dir}/evidence/latest-cloud.json`));
  assert.equal(state.live_view, 'off'); assert.equal(state.login_and_capture, 'completed_auth_context_closed');
  await sleep(100); assert.equal(ws.destroyed, true);
  check('Capture stops live desktop including existing socket; official context closes before post-login check');
  assert.equal((await api(`/api/connections/${id}/disconnect`, 'POST', cookie)).status, 200);
  assert.deepEqual(JSON.parse(docker('exec', name, 'node', '-e', "console.log(JSON.stringify(require('fs').readdirSync('/tmp/connection-vault').filter(n=>n.endsWith('.json'))))")), []);
  check('Disconnect removes encrypted connection credential');
  docker('stop', '-t', '10', name);
  state = JSON.parse(await readFile(`${dir}/evidence/latest-cloud.json`));
  assert.equal(state.stopped, true); assert.equal(state.local_credentials, 'deleted');
  record.runtime = { image_id: docker('image', 'inspect', 'personal-agent-r01-cloud:spike', '--format', '{{.Id}}'), architecture: docker('image', 'inspect', 'personal-agent-r01-cloud:spike', '--format', '{{.Architecture}}') };
  check('SIGTERM shuts down browser, gateway and display and removes ephemeral vault');
} catch (error) { try { console.error(await readFile(`${dir}/evidence/synthetic-debug.txt`, 'utf8')); } catch {} record.outcome = 'failed'; record.failure = error.name; record.synthetic_failure_detail = error.message; console.error(error.message); console.error('FAIL local container synthetic smoke; see sanitized evidence'); process.exitCode = 1; }
finally {
  ws?.destroy(); try { docker('rm', '-f', name); } catch {}
  record.results = results; record.outcome ??= 'passed';
  await writeFile(new URL(`../../../docs/delivery/evidence/r01-e03/${output}`, import.meta.url), JSON.stringify(record, null, 2));
  await rm(dir, { recursive: true, force: true });
}
