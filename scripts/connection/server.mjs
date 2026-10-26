import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { SafeError } from './core.mjs';

const html = await readFile(new URL('./ui.html', import.meta.url));
export async function serve(connections, port = 3091, remote = null) {
  const sessions = new Map();
  let origin;
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const reply = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); };
    try {
      if (remote && req.headers['x-connection-gateway'] !== remote.secret) return reply(403, { error: '请求未获授权' });
      if (req.headers.host !== new URL(origin).host) return reply(403, { error: '请求未获授权' });
      if (req.headers.origin && req.headers.origin !== origin) return reply(403, { error: '请求未获授权' });
      if (req.headers['sec-fetch-site'] === 'cross-site') return reply(403, { error: '请求未获授权' });
      const cookie = req.headers.cookie?.match(/(?:^|;\s*)connection_session=([^;]+)/)?.[1];
      let session = sessions.get(cookie);
      if (remote && req.method === 'GET' && req.url === '/' && (!session || session.expires < Date.now())) {
        const value = issueSession(remote.owner);
        session = sessions.get(value);
        res.setHeader('Set-Cookie', `connection_session=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=1800`);
      }
      if (!session || session.expires < Date.now()) return reply(401, { error: '请从本地实验启动器打开连接窗口' });
      if (req.method === 'GET' && req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); return;
      }
      if (req.method === 'GET' && req.url === '/ui.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }); res.end(await readFile(new URL('./ui.js', import.meta.url))); return;
      }
      if (req.method === 'GET' && req.url === '/api/environment') return reply(200, { remote: !!remote });
      if (req.method === 'POST') {
        if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return reply(403, { error: '请求未获授权' });
        let size = 0; for await (const chunk of req) { size += chunk.length; if (size > 1024) return reply(413, { error: '请求过大' }); }
      }
      if (req.method === 'POST' && req.url === '/api/connections') return reply(201, connections.begin(session.owner));
      const match = req.url?.match(/^\/api\/connections\/([a-f0-9-]{36})(\/disconnect)?$/);
      if (match && req.method === 'GET' && !match[2]) return reply(200, connections.status(session.owner, match[1]));
      if (match && req.method === 'POST' && match[2]) return reply(200, await connections.disconnect(session.owner, match[1]));
      reply(404, { error: '未找到' });
    } catch (e) { reply(e instanceof SafeError ? 403 : 500, { error: e instanceof SafeError ? e.message : '操作未完成' }); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  origin = remote?.origin ?? `http://127.0.0.1:${server.address().port}`;
  function issueSession(owner) { const value = randomBytes(32).toString('base64url'); sessions.set(value, { owner, expires: Date.now() + 30 * 60 * 1000 }); return value; }
  return { origin, server,
    // Called only by the local launcher/tests. No HTTP bootstrap or user selector.
    issueSession,
    async close() { sessions.clear(); await connections.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); },
  };
}
