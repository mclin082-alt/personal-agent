import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { TaskStore, ContractError } from './task-store.mjs';
const cfg = Object.fromEntries(readFileSync(process.env.MODEL_FILE ?? '/secrets/model.env', 'utf8').trim().split('\n').map(l => l.split(/=(.*)/s).slice(0, 2)));
const endpoint = new URL(cfg.MODEL_BASE_URL);
if (endpoint.protocol !== 'https:' || !endpoint.hostname.endsWith('.aliyuncs.com') || endpoint.username || endpoint.password) throw Error('Official model URL required');
const allowedOwner = process.env.M1_OWNER;
if (!/^[a-f0-9]{24}$/.test(allowedOwner ?? '')) throw Error('Explicit M1_OWNER required');
if (!process.env.BRIDGE_TOKEN || !process.env.WORKER_TOKEN || process.env.BRIDGE_TOKEN === process.env.WORKER_TOKEN) throw Error('Distinct bridge and worker tokens required');
const store = new TaskStore(process.env.STATE_FILE ?? '/state/tasks.json');
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const reply = (r, n, v) => { r.writeHead(n, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(v)); };
const authorized = (q, key) => same(q.headers.authorization, `Bearer ${key}`);
const fail = (status, code) => { throw new ContractError(status, code); };
const body = async q => {
  let s = '';
  for await (const c of q) { s += c; if (Buffer.byteLength(s) > 500000) fail(413, 'body-limit'); }
  try { return s ? JSON.parse(s) : {}; } catch { fail(400, 'invalid-json'); }
};
const safeJob = j => ({ id: j.id, owner: j.owner, status: j.status, events: j.events, artifact: j.artifact, error: j.error, calls: j.calls, result: j.result });
const aborts = new Map();
const timer = setInterval(() => store.expire(), 1000); timer.unref();
const describe = j => {
  let content = `任务 ${j.id}：${j.status}\n步骤：${j.events.join(' → ')}`;
  if (j.status === 'complete') {
    const artifact = j.artifact ?? '';
    const fence = '`'.repeat(Math.max(3, ...[...artifact.matchAll(/`+/g)].map(m => m[0].length + 1)));
    content += `\n\n${j.result}\n\n以下为报告原文，点击代码块右上角下载按钮保存：\n\n${fence}markdown\n${artifact}\n${fence}`;
  }
  if (j.status === 'failed') content += '\n执行失败；未自动重试。';
  if (j.status === 'needs_review') content += '\n执行中断，结果待核查；不会自动重新执行。';
  if (j.status === 'cancel_requested') content += '\n已请求取消；当前动作可能仍在结束，不再启动后续动作。';
  if (j.status === 'cancelled') content += '\n已取消。';
  return content;
};
const server = createServer(async (q, r) => {
  try {
    const url = new URL(q.url, 'http://broker');
    if (url.pathname === '/health' && q.method === 'GET') return reply(r, 200, { ok: true, contract: 'l01-v1' });
    if (url.pathname.startsWith('/worker/')) {
      if (!authorized(q, process.env.WORKER_TOKEN)) return reply(r, 401, { error: 'worker-auth' });
      if (url.pathname === '/worker/next' && q.method === 'POST') {
        const j = store.claim();
        return reply(r, 200, j ? { id: j.id, lease: j.lease, prompt: j.prompt, model: cfg.MODEL_NAME } : null);
      }
      if (q.method !== 'POST') fail(405, 'method');
      const data = await body(q);
      const update = (fn, options) => store.worker(data.id, data.lease, fn, options);
      if (url.pathname === '/worker/heartbeat') return reply(r, 200, update(j => {
        j.leaseUntil = Date.now() + store.leaseMs; return { status: j.status };
      }, { cancelling: true }));
      if (url.pathname === '/worker/cancelled') return reply(r, 200, update(j => {
        if (j.status !== 'cancel_requested') fail(409, 'cancellation-not-requested');
        j.status = 'cancelled'; j.events.push('cancelled'); delete j.lease; delete j.action;
        return { ok: true };
      }, { cancelling: true }));
      if (url.pathname === '/worker/event') {
        if (!['read_dataset', 'calculate_total', 'write_report'].includes(data.event)) fail(400, 'event');
        return reply(r, 200, update(j => {
          if (j.action) fail(409, 'action-in-progress');
          j.action = { id: randomUUID(), name: data.event }; j.events.push(data.event);
          return { actionId: j.action.id };
        }));
      }
      if (url.pathname === '/worker/action-done') return reply(r, 200, update(j => {
        if (!j.action || j.action.id !== data.actionId) fail(409, 'stale-action');
        delete j.action; return { ok: true };
      }, { cancelling: true }));
      if (url.pathname === '/worker/complete') return reply(r, 200, update(j => {
        if (j.action) fail(409, 'action-in-progress');
        j.status = data.error ? 'failed' : 'complete'; j.error = data.error ? 'runtime-failed' : undefined;
        j.result = String(data.result ?? '').slice(0, 5000); j.artifact = String(data.artifact ?? '').slice(0, 6000);
        j.events.push(j.status); delete j.lease; return { ok: true };
      }));
      if (url.pathname === '/worker/inference') {
        const request = data.request;
        if (!request || !Array.isArray(request.messages) || request.messages.length > 30) fail(400, 'messages');
        const actionId = update((j, db) => {
          if (j.action) fail(409, 'action-in-progress');
          if (db.calls >= 12 || j.calls >= 6) fail(429, 'experiment-budget');
          db.calls++; j.calls++;
          j.action = { id: randomUUID(), name: 'inference' }; return j.action.id;
        });
        const controller = new AbortController(); aborts.set(data.id, controller);
        const timeout = setTimeout(() => controller.abort(), 45000);
        try {
          const upstream = await fetch(`${cfg.MODEL_BASE_URL}/chat/completions`, {
            method: 'POST', headers: { Authorization: `Bearer ${cfg.MODEL_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...request, model: cfg.MODEL_NAME, stream: false, max_tokens: 1024, enable_thinking: false }), signal: controller.signal,
          });
          if (!upstream.ok) fail(502, 'model-http');
          const answer = await upstream.json();
          update(j => { if (j.action?.id !== actionId) fail(409, 'stale-action'); delete j.action; });
          return reply(r, 200, answer);
        } catch (e) {
          // A cancelled, expired or restarted claim cannot publish a late result.
          try { update(j => { if (j.action?.id === actionId) delete j.action; }, { cancelling: true }); } catch {}
          if (e instanceof ContractError) throw e;
          fail(502, 'model-unavailable');
        } finally { clearTimeout(timeout); aborts.delete(data.id); }
      }
      fail(404, 'route');
    }
    if (!authorized(q, process.env.BRIDGE_TOKEN)) return reply(r, 401, { error: 'bridge-auth' });
    const owner = q.headers['x-m1-user'];
    if (typeof owner !== 'string' || !/^[a-f0-9]{24}$/.test(owner)) fail(403, 'trusted-owner-required');
    if (owner !== allowedOwner) fail(403, 'single-personal-runtime');
    if (url.pathname === '/tasks' && q.method === 'GET') return reply(r, 200, store.list(owner).map(safeJob));
    const taskRoute = url.pathname.match(/^\/tasks\/([a-f0-9-]{36})(\/cancel)?$/);
    if (taskRoute) {
      if (taskRoute[2] && q.method === 'POST') {
        const j = store.cancel(owner, taskRoute[1]); aborts.get(j.id)?.abort(); return reply(r, 200, safeJob(j));
      }
      if (!taskRoute[2] && q.method === 'GET') {
        const j = store.get(owner, taskRoute[1]); return j ? reply(r, 200, safeJob(j)) : reply(r, 404, { error: 'not-found' });
      }
      fail(405, 'method');
    }
    if (url.pathname !== '/v1/chat/completions' || q.method !== 'POST') fail(404, 'route');
    const data = await body(q);
    if (!Array.isArray(data.messages)) fail(400, 'messages');
    const prompt = data.messages.filter(m => m?.role === 'user').at(-1)?.content;
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 5000) fail(400, 'prompt');
    const query = prompt.trim().match(/^(查看任务|取消任务)\s+([a-f0-9-]{36})$/);
    let j, content;
    if (query) {
      j = query[1] === '取消任务' ? store.cancel(owner, query[2]) : store.get(owner, query[2]);
      if (!j) fail(404, 'not-found');
      if (query[1] === '取消任务') aborts.get(j.id)?.abort();
      content = describe(j);
    } else if (prompt.trim() === '我的任务') {
      content = store.list(owner).map(x => `${describe(x).split('\n')[0]}\n查看任务 ${x.id}\n取消任务 ${x.id}`).join('\n\n') || '暂无任务。';
    } else {
      // The bridge supplies the generation messageId. LibreChat clientRequestId
      // deduplicates the originating submission onto that same generation.
      // Reusing this key with different content is rejected after restart too.
      const key = q.headers['idempotency-key'];
      if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(key)) fail(400, 'idempotency-key-required');
      j = store.submit(owner, key, prompt);
      content = `任务已接受。M1_TASK=${j.id}\n状态：${j.status}\n关闭网页后继续。\n\n查看任务 ${j.id}\n取消任务 ${j.id}\n也可在新聊天发送：我的任务`;
    }
    const base = { id: `chatcmpl-${j?.id ?? randomUUID()}`, model: 'm1-agent', created: Math.floor(Date.now() / 1000) };
    if (!data.stream) return reply(r, 200, { ...base, object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } });
    r.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    for (const c of [{ index: 0, delta: { role: 'assistant', content }, finish_reason: null }, { index: 0, delta: {}, finish_reason: 'stop' }]) r.write(`data: ${JSON.stringify({ ...base, object: 'chat.completion.chunk', choices: [c] })}\n\n`);
    r.end('data: [DONE]\n\n');
  } catch (e) { if (!r.headersSent) reply(r, e instanceof ContractError ? e.status : 500, { error: e instanceof ContractError ? e.message : 'request-failed' }); else r.end(); }
});
server.listen(Number(process.env.PORT ?? 8787), process.env.HOST ?? '0.0.0.0');
server.on('listening', () => console.log(JSON.stringify({ listening: server.address().port, contract: 'l01-v1' })));
server.on('error', () => { store.close(); process.exit(1); });
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => {
  // Stop serving before releasing the single-writer lock. Running tasks become
  // needs_review on next boot. No automatic replay, even for a normal restart.
  server.close(); server.closeAllConnections(); store.close(); process.exit(0);
});
