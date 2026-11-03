// Read-only negative checks from the shared platform; does not create tasks or call a model.
import { request } from 'node:https';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('../../', import.meta.url));
const dir = join(root, 'scripts/personal-vm/private');
const parse = path => Object.fromEntries(readFileSync(path, 'utf8').trim().split('\n').map(l => l.split('=')));
const token = parse(join(dir, 'bridge.env')).BRIDGE_TOKEN;
const owner = parse(join(root, 'scripts/runtime-m1/private/m1.env')).M1_OWNER;
const ca = readFileSync(join(dir, 'server.crt'));
const probe = (authorization, user, trusted = true) => new Promise((resolve, reject) => {
  const headers = { 'content-type': 'application/json', 'x-m1-user': user };
  if (authorization) headers.authorization = authorization;
  const req = request('https://172.18.188.161:18443/v1/chat/completions', {
    method: 'POST', ca: trusted ? ca : undefined, headers, timeout: 8000,
  }, res => { let body = ''; res.on('data', chunk => body += chunk); res.on('end', () => resolve({ status: res.statusCode, body })); });
  req.on('timeout', () => req.destroy(Error('timeout')));
  req.on('error', reject);
  req.end(JSON.stringify({ messages: [{ role: 'user', content: '我的任务' }], stream: false }));
});
try {
  const anonymous = await probe(null, owner);
  assert.equal(anonymous.status, 401);
  const wrong = await probe(`Bearer ${token}`, '000000000000000000000000');
  assert.equal(wrong.status, 403);
  const authorized = await probe(`Bearer ${token}`, owner);
  assert.equal(authorized.status, 200);
  const data = JSON.parse(authorized.body);
  assert.ok(data.choices?.[0]?.message?.content);
  let untrustedRejected = false;
  try { await probe(null, owner, false); } catch { untrustedRejected = true; }
  assert.equal(untrustedRejected, true);
  const record = { at: new Date().toISOString(), anonymous: 401, wrongOwner: 403,
    trustedOwner: 200, untrustedCertificateRejected: true, taskCreated: false, modelCalls: 0 };
  writeFileSync(join(dir, 'preflight.json'), JSON.stringify(record), { mode: 0o600 });
  console.log(JSON.stringify(record));
} catch (error) { console.error('FAIL VM01 private TLS/auth preflight', error.code ?? 'assertion-or-request'); process.exitCode = 1; }
