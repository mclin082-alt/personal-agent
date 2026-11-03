// One focused local HTTP smoke. Synthetic identities/config, no real model.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { TaskStore } from './task-store.mjs';
import { runClaim } from './worker-contract.mjs';
const dir = mkdtempSync(tmpdir() + '/l01-');
const owner = '111111111111111111111111', wrong = '222222222222222222222222';
const bridge = randomBytes(24).toString('hex'), worker = randomBytes(24).toString('hex');
writeFileSync(dir + '/model.env', 'MODEL_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1\nMODEL_NAME=synthetic\nMODEL_API_KEY=synthetic-unused\n', { mode: 0o600 });
const state = dir + '/tasks.json';
const results = [];
let child, base;
async function start() {
  child = spawn(process.execPath, [fileURLToPath(new URL('./broker.mjs', import.meta.url))], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', MODEL_FILE: dir + '/model.env', STATE_FILE: state, M1_OWNER: owner, BRIDGE_TOKEN: bridge, WORKER_TOKEN: worker }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('startup-timeout')), 5000);
    child.once('exit', () => { clearTimeout(timeout); reject(Error('startup-failed')); });
    child.stdout.on('data', chunk => {
      output += chunk;
      if (!output.includes('\n')) return;
      try { base = 'http://127.0.0.1:' + JSON.parse(output.split('\n')[0]).listening; clearTimeout(timeout); resolve(); } catch {}
    });
  });
}
async function stop(signal = 'SIGTERM') {
  if (child && child.exitCode === null && child.signalCode === null) { const exited = once(child, 'exit'); child.kill(signal); await exited; }
}
const headers = (who = owner) => ({ Authorization: `Bearer ${bridge}`, 'X-M1-User': who, 'Content-Type': 'application/json' });
const wh = { Authorization: `Bearer ${worker}`, 'Content-Type': 'application/json' };
const request = (path, h, data) => fetch(base + path, { method: data === undefined ? 'GET' : 'POST', headers: h, body: data === undefined ? undefined : JSON.stringify(data) });
const chat = (prompt, key = randomUUID(), who = owner, stream = false) => request('/v1/chat/completions', { ...headers(who), 'Idempotency-Key': key }, { messages: [{ role: 'user', content: prompt }], stream });
const taskId = async r => { assert.equal(r.status, 200); return (await r.json()).choices[0].message.content.match(/M1_TASK=([a-f0-9-]{36})/)[1]; };
const api = async (path, data) => { const r = await request(path, wh, data); if (!r.ok) throw Error(`broker-${r.status}`); return r.json(); };
const get = async id => (await request('/tasks/' + id, headers())).json();
const pass = name => results.push({ check: name, result: 'PASS' });
try {
  await start();
  const key = randomUUID();
  const accepted = await Promise.all(Array.from({ length: 8 }, () => chat('合成 task A', key).then(taskId)));
  const id = accepted[0]; assert.ok(accepted.every(x => x === id));
  let disk = JSON.parse(readFileSync(state)); assert.equal(disk.jobs.length, 1); assert.equal(disk.jobs[0].id, id);
  assert.equal(statSync(state).mode & 0o777, 0o600);
  assert.equal((await chat('不同的 task', key)).status, 409);
  assert.equal((await request('/v1/chat/completions', headers(), { messages: [{ role: 'user', content: 'missing key' }] })).status, 400);
  pass('Acceptance persisted before response; eight duplicate submits share one ID; conflicting/missing key rejected');
  assert.equal((await request('/tasks/' + id, {})).status, 401);
  assert.equal((await request('/tasks/' + id, headers(wrong))).status, 403);
  assert.equal((await request('/tasks/' + id + '/cancel', headers(wrong), {})).status, 403);
  assert.equal((await request('/v1/chat/completions', { Authorization: `Bearer ${bridge}` }, { user: owner, messages: [{ role: 'user', content: '我的任务' }] })).status, 403);
  assert.equal((await request('/worker/next', headers(), {})).status, 401);
  assert.equal((await request('/tasks/' + id, wh)).status, 401);
  pass('Anonymous, wrong owner, body identity and crossed bridge/worker credentials denied');
  const claims = await Promise.all(Array.from({ length: 8 }, () => api('/worker/next', {})));
  const claim = claims.find(Boolean); assert.equal(claim.id, id); assert.equal(claims.filter(Boolean).length, 1);
  assert.equal((await request('/worker/complete', wh, { id, lease: randomUUID() })).status, 409);
  pass('Concurrent claims produce one execution capability; stale claim denied');
  const artifact = '# 合成报告\n\n12 × 3 + 7 × 2 = 50 CNY\n\n```text\nembedded fence\n```';
  const effects = [];
  await runClaim(claim, api, async ctx => {
    await ctx.action('read_dataset', () => effects.push('read'));
    await ctx.action('calculate_total', () => effects.push('calculate'));
    await ctx.action('write_report', () => { effects.push('write'); writeFileSync(dir + '/report.md', artifact); });
    return { result: '已完成', artifact };
  });
  assert.deepEqual(effects, ['read', 'calculate', 'write']);
  assert.equal((await get(id)).status, 'complete');
  const content = (await (await chat('查看任务 ' + id)).json()).choices[0].message.content;
  assert.ok(content.includes('````markdown\n' + artifact + '\n````'));
  assert.match(await (await chat('查看任务 ' + id, randomUUID(), owner, true)).text(), /data: \[DONE\]/);
  await stop(); await start();
  assert.equal((await get(id)).artifact, readFileSync(dir + '/report.md', 'utf8'));
  assert.equal(await taskId(await chat('合成 task A', key)), id);
  assert.equal((await api('/worker/next', {})), null);
  pass('Three tools complete once; restart/query/SSE preserve ID, artifact and deduplication');
  const queuedId = await taskId(await chat('queued cancellation'));
  const cancellingId = await taskId(await chat('running cancellation'));
  assert.equal((await (await request('/tasks/' + queuedId + '/cancel', headers(), {})).json()).status, 'cancelled');
  const running = await api('/worker/next', {}); assert.equal(running.id, cancellingId);
  const cancelEffects = [];
  await runClaim(running, api, async ctx => {
    await ctx.action('read_dataset', async () => {
      cancelEffects.push('already-started');
      const response = await request('/tasks/' + cancellingId + '/cancel', headers(), {});
      assert.equal((await response.json()).status, 'cancel_requested');
    });
    await ctx.action('write_report', () => cancelEffects.push('must-not-start'));
    return { artifact: 'must not publish' };
  }, { heartbeatMs: 50 });
  assert.deepEqual(cancelEffects, ['already-started']);
  assert.equal((await get(cancellingId)).status, 'cancelled');
  assert.equal((await get(cancellingId)).artifact, undefined);
  assert.equal(await api('/worker/next', {}), null);
  pass('Queued cancellation never executes; running cancellation permits current action to finish and blocks all following actions');
  disk = JSON.parse(readFileSync(state)); assert.equal(disk.calls, 0); assert.equal(disk.jobs.length, 3);
  await stop();
  // Independent fixture: preserve a pre-L01 complete job and budget counters.
  const legacy = { id: randomUUID(), owner, prompt: 'legacy', status: 'complete', artifact: 'legacy report', events: ['queued', 'running', 'complete'], calls: 4 };
  writeFileSync(state, JSON.stringify({ owner, calls: 4, jobs: [legacy] }));
  await start();
  assert.equal((await get(legacy.id)).artifact, 'legacy report');
  const interrupted = await taskId(await chat('interrupt me'));
  const interruptedClaim = await api('/worker/next', {}); assert.equal(interruptedClaim.id, interrupted);
  const action = await api('/worker/event', { id: interrupted, lease: interruptedClaim.lease, event: 'write_report' });
  assert.ok(action.actionId);
  await stop(); await start();
  assert.equal((await get(interrupted)).status, 'needs_review');
  assert.equal((await request('/worker/complete', wh, { id: interrupted, lease: interruptedClaim.lease, artifact: 'late' })).status, 409);
  assert.equal(await api('/worker/next', {}), null);
  assert.equal(JSON.parse(readFileSync(state)).calls, 4);
  assert.equal((await get(legacy.id)).artifact, 'legacy report');
  pass('Restart fences unfinished action as needs_review; no replay/late completion; legacy results and model budget preserved');
  assert.throws(() => new TaskStore(state), /EEXIST/);
  await stop('SIGKILL'); assert.ok(existsSync(state + '.lock'));
  assert.throws(() => new TaskStore(state), /EEXIST/);
  // This test has awaited broker exit. Simulate the documented operator step.
  rmSync(state + '.lock', { recursive: true }); await start();
  assert.equal((await get(interrupted)).status, 'needs_review');
  pass('Second writer and hard-crash restart fail closed; explicit offline lock recovery preserves state');
  await stop();
  const expiry = new TaskStore(dir + '/expiry.json', { leaseMs: 1 });
  try {
    const submitted = expiry.submit(owner, randomUUID(), 'lease timeout'); const c = expiry.claim();
    await new Promise(r => setTimeout(r, 10));
    assert.equal(expiry.get(owner, submitted.id).status, 'needs_review'); assert.equal(expiry.claim(), null);
    assert.throws(() => expiry.worker(c.id, c.lease, () => {}), /stale-claim/);
  } finally { expiry.close(); }
  pass('Lost worker lease expires to needs_review and cannot be reclaimed');
  const summary = { date: new Date().toISOString(), scope: 'local HTTP + shared worker contract; deterministic tools; no cloud, ChatUI, LangGraph or real model', results };
  writeFileSync(new URL('../../docs/delivery/evidence/l01/local-smoke.json', import.meta.url), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
} finally { await stop(); rmSync(dir, { recursive: true, force: true }); }
