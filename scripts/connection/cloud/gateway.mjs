import http from 'node:http';
import { scryptSync, timingSafeEqual } from 'node:crypto';

// One invited operator per isolated container. Every request, including noVNC
// assets and WebSocket upgrades, must authenticate. Never log headers or URLs.
export async function gateway({ origin, access, secret, appPort, desktopPort = 6080, port = 8080, host = '0.0.0.0' }) {
  const expectedHost = new URL(origin).host;
  const valid = req => {
    if (req.headers.host !== expectedHost || (req.headers.origin && req.headers.origin !== origin)) return false;
    // A link opened from chat is a cross-site document navigation. Browsers
    // retain that metadata during a Basic auth retry, so rejecting it loops
    // the password prompt even with a valid invitation. Only admit a safe
    // top-level navigation to the product root; APIs and upgrades stay denied.
    if (req.headers['sec-fetch-site'] === 'cross-site' && !(
      req.method === 'GET' && req.url === '/' && !req.headers.origin &&
      req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document'
    )) return false;
    const value = req.headers.authorization;
    if (typeof value !== 'string' || value.length > 512 || !value.startsWith('Basic ')) return false;
    const decoded = Buffer.from(value.slice(6), 'base64').toString();
    const index = decoded.indexOf(':');
    if (decoded.slice(0, index) !== access.username) return false;
    const hash = scryptSync(decoded.slice(index + 1), access.salt, 32);
    return timingSafeEqual(hash, Buffer.from(access.hash, 'hex'));
  };
  const sockets = new Set(), upgrades = new Set();
  function proxy(req, res, desktop) {
    const upstream = http.request({ host: '127.0.0.1', port: desktop ? desktopPort : appPort, method: req.method,
      path: desktop ? req.url.slice('/desktop'.length) : req.url,
      headers: { host: expectedHost, ...(req.headers.origin ? { origin: req.headers.origin } : {}),
        ...(req.headers.cookie && !desktop ? { cookie: req.headers.cookie } : {}),
        ...(req.headers['content-type'] ? { 'content-type': req.headers['content-type'] } : {}),
        'x-connection-gateway': secret } }, response => {
      const headers = { ...response.headers, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };
      res.writeHead(response.statusCode, headers); response.pipe(res);
    });
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.on('aborted', () => upstream.destroy()); req.pipe(upstream);
  }
  const server = http.createServer((req, res) => {
    if (!valid(req)) { res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="R01 single-user experiment"', 'Cache-Control': 'no-store' }); res.end(); return; }
    if (req.url.startsWith('/desktop/')) {
      if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
      proxy(req, res, true);
    } else proxy(req, res, false);
  });
  server.on('connection', socket => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  server.on('upgrade', (req, socket, head) => {
    if (!valid(req) || req.headers.origin !== origin || req.url !== '/desktop/websockify' || req.headers.upgrade?.toLowerCase() !== 'websocket') { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
    const upstream = http.request({ host: '127.0.0.1', port: desktopPort, path: '/websockify',
      headers: { host: '127.0.0.1', connection: 'Upgrade', upgrade: 'websocket',
        'sec-websocket-key': req.headers['sec-websocket-key'], 'sec-websocket-version': '13',
        ...(req.headers['sec-websocket-protocol'] ? { 'sec-websocket-protocol': req.headers['sec-websocket-protocol'] } : {}) } });
    upgrades.add(upstream); socket.on('close', () => { upstream.destroy(); upgrades.delete(upstream); });
    upstream.on('upgrade', (response, remote, remoteHead) => {
      upgrades.add(remote); remote.on('close', () => upgrades.delete(remote));
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${Object.entries(response.headers).map(([k,v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
      if (head.length) remote.write(head); if (remoteHead.length) socket.write(remoteHead);
      socket.pipe(remote).pipe(socket);
      socket.on('close', () => remote.destroy()); remote.on('error', () => socket.destroy());
    });
    upstream.on('response', () => socket.destroy()); upstream.on('error', () => socket.destroy()); upstream.end();
  });
  server.headersTimeout = 10000; server.requestTimeout = 15000;
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, resolve); });
  return { server, async close() { for (const s of [...sockets, ...upgrades]) s.destroy(); await new Promise(resolve => server.close(resolve)); } };
}
