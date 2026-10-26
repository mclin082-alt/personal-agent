import { createServer } from 'node:http';

// Deterministic local transport fixture. No inference, tools, or external requests.
createServer(async (req, res) => {
  if (req.url === '/v1/models') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ object: 'list', data: [{ id: 'foundation-smoke', object: 'model' }] }));
    return;
  }
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') {
    res.writeHead(404).end();
    return;
  }
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 1024 * 1024) { res.writeHead(413).end(); return; }
  }
  let request;
  try { request = JSON.parse(body); } catch { res.writeHead(400).end(); return; }
  const content = 'Foundation smoke response. Local mock only; no model inference.';
  const base = { id: 'chatcmpl-foundation', created: Math.floor(Date.now() / 1000), model: 'foundation-smoke' };
  if (!request.stream) {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ...base, object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
  for (const choice of [
    { index: 0, delta: { role: 'assistant', content }, finish_reason: null },
    { index: 0, delta: {}, finish_reason: 'stop' },
  ]) res.write(`data: ${JSON.stringify({ ...base, object: 'chat.completion.chunk', choices: [choice] })}\n\n`);
  res.end('data: [DONE]\n\n');
}).listen(8080, '0.0.0.0');
