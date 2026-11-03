// Retry the same originating ChatUI request, including across an API restart.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const meta = JSON.parse(readFileSync(new URL('../private/l01-ui.json', import.meta.url)));
const state = () => JSON.parse(readFileSync(meta.dir + '/state/tasks.json'));
const before = state();
const login = await fetch(meta.url + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'l01@example.test', password: 'L01-smoke-Only-2026!' }) });
assert.equal(login.status, 200);
const { token } = await login.json();
const data = { text: 'L01 original request retry smoke', endpoint: 'L01Runtime', endpointType: 'custom', model: 'l01-agent', messageId: randomUUID(), clientRequestId: randomUUID(), parentMessageId: '00000000-0000-0000-0000-000000000000', conversationId: null, isTemporary: true };
const send = async () => { const r = await fetch(meta.url + '/api/agents/chat/L01Runtime', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' }, body: JSON.stringify(data), signal: AbortSignal.timeout(20000) }); return { status: r.status, response: await r.text() }; };
const responses = await Promise.all([send(), send()]);
assert.ok(responses.every(r => r.status === 200 && ['started', 'resumed'].includes(JSON.parse(r.response).status)), 'Originating requests started/resumed');
for (let i=0;i<100 && state().jobs.length===before.jobs.length;i++) await new Promise(r=>setTimeout(r,50));
assert.equal(state().jobs.length, before.jobs.length + 1, 'Concurrent original requests create one broker task');
const created = state().jobs.find(j => !before.jobs.some(b => b.id === j.id));
const restart = spawnSync('docker', ['compose', '-p', meta.project, '-f', meta.dir + '/compose.json', 'restart', 'api'], { encoding: 'utf8', timeout: 30000 });
assert.equal(restart.status, 0);
for (let i = 0; i < 60; i++) { try { if ((await fetch(meta.url + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
await send();
assert.equal(state().jobs.length, before.jobs.length + 1, 'Same original request after API restart must not create a new task');
assert.equal(state().jobs.find(j => j.id === before.jobs[0].id).calls, before.jobs[0].calls);
const result = { date: new Date().toISOString(), scope: 'local actual LibreChat HTTP ingress; synthetic account, mock model', results: [{ check: 'Concurrent original clientRequestId and replay after API restart create exactly one additional broker task', result: 'PASS', concurrentHttpStatuses: responses.map(r => r.status), totalTasksBefore: before.jobs.length, totalTasksAfter: state().jobs.length, taskId: created.id }] };
writeFileSync(new URL('../../../docs/delivery/evidence/l01/ui-api-smoke.json', import.meta.url), JSON.stringify(result, null, 2)); console.log(JSON.stringify(result));
