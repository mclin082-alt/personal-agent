// Runs in the exact existing image, --network none. Actual LangGraph worker,
// synthetic model transport; no real credentials, no cloud services.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
const require = createRequire('/app/package.json');
const { resolveConfigHeaders } = require('@librechat/api');
const owner = '111111111111111111111111';
mkdirSync('/tmp/state', { mode: 0o700 });
writeFileSync('/tmp/model.env', 'MODEL_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1\nMODEL_NAME=synthetic\nMODEL_API_KEY=synthetic-unused\n');
const env = { ...process.env, BRIDGE_TOKEN: 'synthetic-bridge-only', WORKER_TOKEN: 'synthetic-worker-only', M1_OWNER: owner, MODEL_FILE: '/tmp/model.env', STATE_FILE: '/tmp/state/tasks.json', PORT: '8787', HOST: '127.0.0.1' };
let broker, worker;
const results = [];
const pass = check => results.push({ check, result: 'PASS' });
const wait = ms => new Promise(r => setTimeout(r, ms));
const h = { Authorization: 'Bearer ' + env.BRIDGE_TOKEN, 'X-M1-User': owner, 'Content-Type': 'application/json' };
const request = (path, data, extra = {}) => fetch('http://127.0.0.1:8787' + path, { method: data ? 'POST' : 'GET', headers: { ...h, ...extra }, body: data ? JSON.stringify(data) : undefined });
const submit = async (prompt, key) => {
  const llmConfig = { configuration: { defaultHeaders: { 'Idempotency-Key': '{{LIBRECHAT_BODY_MESSAGEID}}', 'X-M1-User': '{{LIBRECHAT_USER_ID}}' } } };
  resolveConfigHeaders({ llmConfig, user: { id: owner }, body: { messageId: key } });
  assert.equal(llmConfig.configuration.defaultHeaders['Idempotency-Key'], key);
  assert.equal(llmConfig.configuration.defaultHeaders['X-M1-User'], owner);
  const response = await request('/v1/chat/completions', { messages: [{ role: 'user', content: prompt }] }, llmConfig.configuration.defaultHeaders);
  assert.equal(response.status, 200);
  return (await response.json()).choices[0].message.content.match(/M1_TASK=([a-f0-9-]{36})/)[1];
};
const get = async id => (await request('/tasks/' + id)).json();
const until = async fn => { for (let i = 0; i < 200; i++) { const v = await fn(); if (v) return v; await wait(50); } throw Error('smoke-timeout'); };
const stop = async child => { if (child && child.exitCode === null && child.signalCode === null) { const end = once(child, 'exit'); child.kill(); await end; } };
async function startBroker() {
  broker = spawn(process.execPath, ['--import', '/smoke/test/mock-model.mjs', '/smoke/broker.mjs'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; broker.stderr.on('data', c => { err += c; });
  await until(async () => { if (broker.exitCode !== null) throw Error('broker-startup:' + err.slice(0, 300)); try { return (await fetch('http://127.0.0.1:8787/health')).ok; } catch { return false; } });
}
try {
  await startBroker();
  worker = spawn(process.execPath, ['/smoke/worker.mjs'], { env: { WORKER_TOKEN: env.WORKER_TOKEN, BROKER_URL: 'http://127.0.0.1:8787', PATH: process.env.PATH }, stdio: ['ignore', 'ignore', 'pipe'] });
  let workerError = ''; worker.stderr.on('data', c => { workerError += c; });
  const key = randomUUID(), id = await submit('读取合成数据、计算总额并写报告。', key);
  assert.equal(await submit('读取合成数据、计算总额并写报告。', key), id);
  pass('Pinned LibreChat request-time header resolver forwards trusted owner + stable messageId; duplicate request returns same task');
  const completed = await until(async () => { const j = await get(id); if (j.status === 'failed' || worker.exitCode !== null) throw Error('worker-failed:' + workerError.slice(0, 500)); return j.status === 'complete' && j; });
  assert.equal(completed.calls, 4); assert.match(completed.artifact, /50 CNY/);
  assert.deepEqual(completed.events, ['queued', 'running', 'read_dataset', 'calculate_total', 'write_report', 'complete']);
  assert.equal(readFileSync('/workspace/' + id + '/report.md', 'utf8'), completed.artifact);
  pass('Actual pinned LangGraph + ChatOpenAI worker completes four mock inferences and three real filesystem/calculation tools');
  const cancelled = await submit('取消测试', randomUUID());
  await until(async () => (await get(cancelled)).events.includes('read_dataset'));
  const response = await request('/tasks/' + cancelled + '/cancel', {}); assert.equal((await response.json()).status, 'cancel_requested');
  const final = await until(async () => { const j = await get(cancelled); return j.status === 'cancelled' && j; });
  assert.ok(!final.events.includes('write_report')); assert.equal(final.artifact, undefined);
  pass('Actual running LangGraph worker unwinds after cancellation and never starts write_report');
  await stop(worker); await stop(broker); await startBroker();
  assert.equal((await get(id)).artifact, completed.artifact); assert.equal((await get(id)).calls, 4);
  pass('Pinned-image broker restart preserves exact result and original inference count');
  console.log(JSON.stringify({ date: new Date().toISOString(), scope: 'pinned-image-local-integration; network none; real LangGraph and tools; deterministic mock model; no cloud or browser UI', node: process.version, results }, null, 2));
} finally { await stop(worker); await stop(broker); }
