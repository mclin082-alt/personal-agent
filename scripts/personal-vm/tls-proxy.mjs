// Private-VPC TLS ingress. Provider credentials remain in the broker container.
import { createServer } from 'node:https';
import { request } from 'node:http';
import { readFileSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';

const token = process.env.BRIDGE_TOKEN;
if (!/^[a-f0-9]{64}$/.test(token ?? '')) throw Error('Strong bridge token required');
const expected = Buffer.from(`Bearer ${token}`);
const server = createServer({ key: readFileSync('/tls/server.key'), cert: readFileSync('/tls/server.crt'),
  minVersion: 'TLSv1.2' }, (req, res) => {
  const actual = Buffer.from(req.headers.authorization ?? '');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    res.writeHead(401); return res.end('unauthorized');
  }
  if (!((req.method === 'GET' && req.url === '/health') ||
    (req.method === 'POST' && req.url === '/v1/chat/completions'))) {
    res.writeHead(404); return res.end('not found');
  }
  const upstream = request({ hostname: 'broker', port: 8787, method: req.method, path: req.url,
    headers: { 'content-type': 'application/json', authorization: req.headers.authorization ?? '',
      'x-m1-user': req.headers['x-m1-user'] ?? '',
      'idempotency-key': req.headers['idempotency-key'] ?? '',
      accept: req.headers.accept ?? 'application/json' },
    timeout: 60000 }, reply => {
    res.writeHead(reply.statusCode ?? 502, { 'content-type': reply.headers['content-type'] ?? 'application/json',
      'cache-control': 'no-store' });
    reply.pipe(res);
  });
  upstream.on('timeout', () => upstream.destroy());
  upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  req.on('aborted', () => upstream.destroy());
  let bytes = 0;
  req.on('data', chunk => { bytes += chunk.length; if (bytes > 500000) { upstream.destroy(); req.destroy(); } });
  req.pipe(upstream);
});
server.requestTimeout = 65000;
server.headersTimeout = 10000;
server.listen(8443, '0.0.0.0');
