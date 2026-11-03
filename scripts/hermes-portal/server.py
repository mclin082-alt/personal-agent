"""Local invited-user portal. All tenant authority stays on the trusted host.

No generic reverse proxy: browser input cannot select an owner, target URL, API key,
Hermes session, model, toolset, or upstream request headers.
"""
import argparse
import fcntl
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
import urllib.error
import urllib.request
import uuid
from contextlib import contextmanager
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from calendar_connection import CalendarConnection

ROOT = Path(__file__).resolve().parents[2]
ASSETS = Path(__file__).parent
COOKIE = 'pa_session'
TTL = 12 * 3600


class Denied(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384,
                          r=8, p=1, dklen=32).hex()


class Portal:
    def __init__(self, directory, tenants, origin, transport=None, google_client=None, recover=True):
        self.directory = Path(directory)
        self.directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.directory.chmod(0o700)
        self.path = self.directory / 'portal.sqlite'
        self.tenants, self.origin = tenants, origin
        self.transport = transport or self.upstream
        with self.db() as db:
            db.executescript('''
                CREATE TABLE IF NOT EXISTS users (
                  id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL,
                  tenant TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, password TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS invites (
                  hash TEXT PRIMARY KEY, tenant TEXT UNIQUE NOT NULL, expires REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS sessions (
                  hash TEXT PRIMARY KEY, owner TEXT NOT NULL, csrf TEXT NOT NULL, expires REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS conversations (
                  id TEXT PRIMARY KEY, owner TEXT NOT NULL, created REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS turns (
                  id TEXT PRIMARY KEY, conversation TEXT NOT NULL, owner TEXT NOT NULL,
                  content TEXT NOT NULL, reply TEXT, state TEXT NOT NULL, created REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS login_limits (
                  source TEXT PRIMARY KEY, failures INTEGER NOT NULL, reset REAL NOT NULL);
            ''')
            # A crashed request may have reached Hermes; do not replay it on restart.
            if recover:
                db.execute("UPDATE turns SET state='needs_review' WHERE state='running'")
        self.path.chmod(0o600)
        self.calendar = CalendarConnection(self, google_client)

    @contextmanager
    def db(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()

    def invite(self, tenant):
        if tenant not in self.tenants:
            raise ValueError('Unknown tenant')
        token = secrets.token_urlsafe(32)
        with self.db() as db:
            if db.execute('SELECT 1 FROM users WHERE tenant=?', (tenant,)).fetchone():
                raise ValueError('Tenant is already owned')
            db.execute('INSERT OR REPLACE INTO invites VALUES (?,?,?)',
                       (digest(token), tenant, time.time() + 86400))
        return token

    def new_session(self, db, owner):
        token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        db.execute('INSERT INTO sessions VALUES (?,?,?,?)',
                   (digest(token), owner, csrf, time.time() + TTL))
        return token

    def activate(self, data):
        if set(data) != {'invite', 'username', 'password'}:
            raise Denied(400, '激活信息无效。')
        username, password = data['username'], data['password']
        if not re.fullmatch(r'[a-zA-Z0-9_-]{3,40}', username):
            raise Denied(400, '用户名需为 3–40 位英文字母、数字、下划线或连字符。')
        if not 12 <= len(password) <= 128:
            raise Denied(400, '密码需为 12–128 个字符。')
        salt = secrets.token_hex(16)
        hashed = password_hash(password, salt)
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            invite = db.execute('SELECT * FROM invites WHERE hash=? AND expires>?',
                                (digest(data['invite']), time.time())).fetchone()
            if not invite:
                raise Denied(403, '邀请已失效，请联系邀请人。')
            owner = str(uuid.uuid4())
            try:
                db.execute('INSERT INTO users VALUES (?,?,?,?,?)',
                           (owner, username.lower(), invite['tenant'], salt, hashed))
            except sqlite3.IntegrityError:
                raise Denied(409, '用户名或个人环境已被使用。')
            db.execute('DELETE FROM invites WHERE hash=?', (digest(data['invite']),))
            return self.new_session(db, owner)

    def login(self, data, source):
        if set(data) != {'username', 'password'}:
            raise Denied(400, '登录信息无效。')
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            limit = db.execute('SELECT * FROM login_limits WHERE source=?', (source,)).fetchone()
            if limit and limit['reset'] > time.time() and limit['failures'] >= 10:
                raise Denied(429, '尝试次数过多，请 15 分钟后再试。')
            user = db.execute('SELECT * FROM users WHERE username=?',
                              (data['username'].lower(),)).fetchone()
            hashed = password_hash(data['password'], user['salt'] if user else '00' * 16)
            ok = bool(user and hmac.compare_digest(hashed, user['password']))
            if ok:
                db.execute('DELETE FROM login_limits WHERE source=?', (source,))
                return self.new_session(db, user['id'])
            if not limit or limit['reset'] <= time.time():
                db.execute('INSERT OR REPLACE INTO login_limits VALUES (?,1,?)',
                           (source, time.time() + 900))
            else:
                db.execute('UPDATE login_limits SET failures=failures+1 WHERE source=?', (source,))
        raise Denied(401, '用户名或密码有误。')

    def session(self, token):
        with self.db() as db:
            user = db.execute('''SELECT users.*, sessions.csrf FROM sessions JOIN users
                ON users.id=sessions.owner WHERE sessions.hash=? AND sessions.expires>?''',
                              (digest(token), time.time())).fetchone()
        if not user:
            raise Denied(401, '请先登录。')
        return dict(user)

    def conversation(self, user, cid):
        with self.db() as db:
            found = db.execute('SELECT 1 FROM conversations WHERE id=? AND owner=?',
                               (cid, user['id'])).fetchone()
        if not found:
            raise Denied(404, '会话不存在。')

    def upstream(self, tenant, cid, turn, messages):
        target = self.tenants[tenant]
        key = next(line.split('=', 1)[1] for line in Path(target['env_file']).read_text().splitlines()
                   if line.startswith('API_SERVER_KEY='))
        request = urllib.request.Request(target['url'] + '/v1/chat/completions',
            data=json.dumps({'model': 'hermes-agent', 'messages': messages, 'stream': False}).encode(),
            headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json',
                     'X-Hermes-Session-Key': 'portal-' + cid, 'Idempotency-Key': 'portal-' + turn})
        # No inherited HTTP proxy, redirects, retries, or forwarded browser headers.
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *args, **kwargs):
                return None
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        with opener.open(request, timeout=150) as response:
            result = json.loads(response.read(2_000_000))
        if result['choices'][0]['finish_reason'] != 'stop':
            raise ValueError('Incomplete upstream response')
        reply = result['choices'][0]['message']['content']
        if not isinstance(reply, str):
            raise ValueError('Invalid upstream response')
        return reply

    def chat(self, user, data):
        if set(data) != {'conversation', 'text', 'request_id'}:
            raise Denied(400, '消息字段无效。')
        cid, content, tid = data['conversation'], data['text'], data['request_id']
        if not content.strip() or len(content) > 12000 or not re.fullmatch(r'[a-f0-9-]{36}', tid):
            raise Denied(400, '消息或请求编号无效。')
        self.conversation(user, cid)
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            prior = db.execute('SELECT * FROM turns WHERE id=?', (tid,)).fetchone()
            if prior:
                if (prior['owner'], prior['conversation'], prior['content']) != (user['id'], cid, content):
                    raise Denied(409, '请求编号已被使用。')
                return dict(prior)
            if db.execute("SELECT 1 FROM turns WHERE owner=? AND state IN ('running','needs_review')",
                          (user['id'],)).fetchone():
                raise Denied(409, '已有任务执行中或结果待核查，请勿重复提交。')
            history = []
            for row in db.execute("SELECT content,reply FROM turns WHERE conversation=? AND owner=? AND state='completed' ORDER BY created",
                                  (cid, user['id'])):
                history.extend([{'role': 'user', 'content': row['content']},
                                {'role': 'assistant', 'content': row['reply']}])
            db.execute('INSERT INTO turns VALUES (?,?,?,?,?,?,?)',
                       (tid, cid, user['id'], content, None, 'running', time.time()))
        try:
            reply = self.transport(user['tenant'], cid, tid,
                                   history + [{'role': 'user', 'content': content}])
            state = 'completed'
        except Exception:
            # The request may have executed. Raw exceptions may contain secrets: never log.
            reply, state = None, 'needs_review'
        with self.db() as db:
            db.execute('UPDATE turns SET reply=?,state=? WHERE id=? AND owner=?',
                       (reply, state, tid, user['id']))
            return dict(db.execute('SELECT * FROM turns WHERE id=? AND owner=?', (tid, user['id'])).fetchone())


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    @property
    def app(self):
        return self.server.app

    def send(self, status, data, kind='application/json; charset=utf-8', cookie=None):
        body = json.dumps(data, ensure_ascii=False).encode() if not isinstance(data, bytes) else data
        self.send_response(status)
        for key, value in {'Content-Type': kind, 'Content-Length': str(len(body)),
            'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
            'Content-Security-Policy': "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'"}.items():
            self.send_header(key, value)
        if cookie is not None:
            secure = '; Secure' if self.app.origin.startswith('https:') else ''
            self.send_header('Set-Cookie', f'{COOKIE}={cookie}; HttpOnly; SameSite=Lax; Path=/; Max-Age={TTL if cookie else 0}{secure}')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.handle_request()

    def do_POST(self):
        self.handle_request()

    def handle_request(self):
        try:
            if self.headers.get('Host') != urlsplit(self.app.origin).netloc:
                raise Denied(400, '无效访问地址。')
            if ((urlsplit(self.path).query and urlsplit(self.path).path != '/oauth/callback')
                or urlsplit(self.path).fragment):
                raise Denied(400, '不接受 URL 参数。')
            self.route()
        except Denied as error:
            self.send(error.status, {'error': error.message})
        except (ValueError, TypeError, KeyError, json.JSONDecodeError):
            self.send(400, {'error': '请求格式无效。'})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            self.send(500, {'error': '服务暂时不可用，请稍后查看原任务。'})

    def route(self):
        if self.command == 'GET' and self.path in ('/', '/app.js', '/style.css'):
            filename, kind = {'/': ('index.html', 'text/html; charset=utf-8'),
                '/app.js': ('app.js', 'text/javascript; charset=utf-8'),
                '/style.css': ('style.css', 'text/css; charset=utf-8')}[self.path]
            self.send(200, (ASSETS / filename).read_bytes(), kind)
            return
        data = {}
        if self.command == 'POST':
            if self.headers.get('Origin') != self.app.origin:
                raise Denied(403, '请从本产品页面提交。')
            length = int(self.headers.get('Content-Length', 0))
            if self.headers.get('Content-Type') != 'application/json' or not 0 < length <= 65536:
                raise Denied(400, '请求格式无效或内容过长。')
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict) or any(not isinstance(v, str) for v in data.values()):
                raise Denied(400, '请求字段无效。')
            if self.path in ('/api/activate', '/api/login'):
                token = (self.app.activate(data) if self.path.endswith('activate')
                         else self.app.login(data, self.client_address[0]))
                self.send(200, {'ok': True}, cookie=token)
                return
        cookies = SimpleCookie()
        cookies.load(self.headers.get('Cookie', ''))
        token = cookies[COOKIE].value if COOKIE in cookies else ''
        user = self.app.session(token)
        if self.command == 'POST' and not hmac.compare_digest(self.headers.get('X-CSRF-Token', ''), user['csrf']):
            raise Denied(403, '会话校验失败，请刷新页面。')
        if self.command == 'GET' and urlsplit(self.path).path == '/oauth/callback':
            try:
                self.app.calendar.callback(urlsplit(self.path).query, user['id'], digest(token))
            except Exception:
                raise Denied(400, '连接未完成或授权已失效，请返回首页重新连接。') from None
            self.send_response(303)
            self.send_header('Location', '/')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.send_header('Content-Length', '0')
            self.end_headers()
        elif self.command == 'GET' and self.path == '/api/me':
            self.send(200, {'user_id': user['id'], 'username': user['username'], 'csrf': user['csrf'],
                'connection': self.app.calendar.status(user['id'])})
        elif self.command == 'POST' and self.path.startswith('/api/calendar/'):
            if data:
                raise Denied(400, '连接归属由登录会话确定。')
            if self.path == '/api/calendar/connect':
                try:
                    url = self.app.calendar.begin(user['id'], digest(token))
                except ValueError:
                    raise Denied(409, '连接服务尚未完成配置。') from None
                self.send(200, {'url': url})
            elif self.path == '/api/calendar/disconnect':
                self.app.calendar.disconnect(user['id'])
                self.send(200, {'ok': True})
            elif self.path == '/api/calendar/query':
                try:
                    result = self.app.calendar.query(user['id'])
                except Exception:
                    raise Denied(409, '日历暂时无法读取，请检查连接或重新授权。') from None
                self.send(200, result)
            else:
                raise Denied(404, '页面不存在。')
        elif self.command == 'POST' and self.path == '/api/logout':
            with self.app.db() as db:
                db.execute('DELETE FROM sessions WHERE hash=?', (digest(token),))
            self.send(200, {'ok': True}, cookie='')
        elif self.path == '/api/conversations':
            with self.app.db() as db:
                if self.command == 'POST':
                    if data:
                        raise Denied(400, '会话由服务器创建。')
                    cid = str(uuid.uuid4())
                    db.execute('INSERT INTO conversations VALUES (?,?,?)', (cid, user['id'], time.time()))
                    self.send(201, {'id': cid})
                else:
                    rows = db.execute('SELECT id,created FROM conversations WHERE owner=? ORDER BY created DESC', (user['id'],))
                    self.send(200, {'items': [dict(row) for row in rows]})
        elif self.command == 'GET' and re.fullmatch(r'/api/conversations/[a-f0-9-]{36}', self.path):
            cid = self.path.rsplit('/', 1)[1]
            self.app.conversation(user, cid)
            with self.app.db() as db:
                rows = db.execute('SELECT id,content,reply,state,created FROM turns WHERE conversation=? AND owner=? ORDER BY created', (cid, user['id']))
                self.send(200, {'items': [dict(row) for row in rows]})
        elif self.command == 'POST' and self.path == '/api/chat':
            result = self.app.chat(user, data)
            self.send(200, {k: result[k] for k in ('id', 'content', 'reply', 'state', 'created')})
        else:
            raise Denied(404, '页面不存在。')


def serve(app, port):
    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    server.app = app
    return server


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--state', type=Path, default=ROOT / 'private/hermes-portal')
    parser.add_argument('--config', type=Path, required=True)
    parser.add_argument('--port', type=int, default=9170)
    parser.add_argument('--origin', help='Exact external HTTPS origin behind a local reverse proxy')
    parser.add_argument('--google-web-client', type=Path, help='Private Google Web OAuth client JSON')
    parser.add_argument('--invite', help='Write a private invitation file for a configured tenant')
    args = parser.parse_args()
    config = json.loads(args.config.read_text())
    for target in config['tenants'].values():
        parsed = urlsplit(target['url'])
        if parsed.scheme != 'http' or parsed.hostname != '127.0.0.1' or parsed.path or parsed.query or parsed.fragment or parsed.username:
            raise ValueError('Only fixed loopback tenant origins are allowed')
    origin = args.origin or f'http://127.0.0.1:{args.port}'
    parsed_origin = urlsplit(origin)
    if args.origin and (parsed_origin.scheme != 'https' or not parsed_origin.hostname or
        parsed_origin.username or parsed_origin.password or parsed_origin.path or parsed_origin.query or parsed_origin.fragment):
        raise ValueError('External origin must be an exact HTTPS origin')
    args.state.mkdir(parents=True, exist_ok=True, mode=0o700)
    if not args.invite:
        server_lock = (args.state / 'server.lock').open('a')
        fcntl.flock(server_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    app = Portal(args.state, config['tenants'], origin,
                 google_client=args.google_web_client, recover=not bool(args.invite))
    if args.invite:
        path = args.state / f'invite-{args.invite}.json'
        path.write_text(json.dumps({'url': origin + '/#invite=' + app.invite(args.invite)}))
        path.chmod(0o600)
        print('Invitation saved privately; no credential printed.')
    else:
        print(f'PORTAL_READY {origin}', flush=True)
        serve(app, args.port).serve_forever()


if __name__ == '__main__':
    main()
