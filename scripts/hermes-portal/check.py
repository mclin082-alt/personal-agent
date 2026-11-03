"""HTTP behavior checks with synthetic owners. No real credential/model/provider calls."""
import concurrent.futures
import http.cookiejar
import json
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
import uuid
from urllib.parse import urlsplit, parse_qs, urlencode
from pathlib import Path

from server import Portal, serve, digest
from calendar_connection import CalendarConnection, SCOPES


class Check(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.calls = []
        self.fail = False
        self.block = None

        def transport(tenant, cid, tid, messages):
            self.calls.append((tenant, cid, tid, messages))
            if self.block:
                self.block.wait(3)
            if self.fail:
                raise TimeoutError('do not expose synthetic upstream details')
            return 'SYNTHETIC-' + tenant

        self.transport = transport
        self.app = Portal(Path(self.temp.name), {'a': {}, 'b': {}}, '', transport)
        self.server = serve(self.app, 0)
        self.origin = f'http://127.0.0.1:{self.server.server_port}'
        self.app.origin = self.origin
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.a, self.b = self.client(), self.client()
        self.anonymous = self.client()
        self.tokens = {}
        for owner, client in [('a', self.a), ('b', self.b)]:
            token = self.app.invite(owner)
            self.tokens[owner] = token
            code, _, headers = self.request(client, '/api/activate',
                {'invite': token, 'username': 'synthetic-' + owner, 'password': 'Synthetic-password-2026'})
            self.assertEqual(code, 200)
            self.assertIn('HttpOnly', headers['Set-Cookie'])
            self.assertIn('SameSite=Lax', headers['Set-Cookie'])
        self.ua = self.request(self.a, '/api/me')[1]
        self.ub = self.request(self.b, '/api/me')[1]

    def tearDown(self):
        if self.block:
            self.block.set()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.temp.cleanup()

    def client(self):
        return urllib.request.build_opener(urllib.request.ProxyHandler({}),
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def request(self, client, path, data=None, csrf=None, origin=None, headers=None):
        request_headers = {'Content-Type': 'application/json'}
        if data is not None:
            request_headers['Origin'] = self.origin if origin is None else origin
            if csrf:
                request_headers['X-CSRF-Token'] = csrf
        request_headers.update(headers or {})
        request = urllib.request.Request(self.origin + path, headers=request_headers,
            data=None if data is None else json.dumps(data).encode())
        try:
            response = client.open(request, timeout=5)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            raw = response.read()
            result = json.loads(raw) if 'application/json' in response.headers['Content-Type'] else raw
            return response.status, result, response.headers

    def create(self, client=None, csrf=None):
        status, data, _ = self.request(client or self.a, '/api/conversations', {}, csrf or self.ua['csrf'])
        self.assertEqual(status, 201)
        return data['id']

    def test_identity_invite_and_credentials(self):
        self.assertNotEqual(self.ua['user_id'], self.ub['user_id'])
        self.assertEqual(self.app.path.stat().st_mode & 0o777, 0o600)
        self.assertEqual(Path(self.temp.name).stat().st_mode & 0o777, 0o700)
        self.assertEqual(self.request(self.anonymous, '/api/me')[0], 401)
        self.assertEqual(self.request(self.anonymous, '/api/activate', {'invite': self.tokens['a'],
            'username': 'other', 'password': 'Synthetic-password-2026'})[0], 403)
        with self.assertRaises(ValueError):
            self.app.invite('a')
        text = json.dumps(self.ua)
        for key in ('tenant', 'salt', 'password', 'env_file', 'url'):
            self.assertNotIn('"' + key + '"', text)
        with self.app.db() as db:
            user = db.execute('SELECT * FROM users WHERE id=?', (self.ua['user_id'],)).fetchone()
            self.assertNotEqual(user['password'], 'Synthetic-password-2026')
            self.assertEqual(db.execute('SELECT count(*) FROM invites').fetchone()[0], 0)

    def test_cross_owner_and_forged_authority(self):
        cid = self.create()
        self.assertEqual(self.request(self.b, '/api/conversations/' + cid)[0], 404)
        status, data, _ = self.request(self.b, '/api/conversations')
        self.assertEqual(data['items'], [])
        forged = {'owner': self.ua['user_id']}
        self.assertEqual(self.request(self.b, '/api/conversations', forged, self.ub['csrf'])[0], 400)
        payload = {'conversation': cid, 'text': 'SYNTHETIC', 'request_id': str(uuid.uuid4())}
        self.assertEqual(self.request(self.b, '/api/chat', payload, self.ub['csrf'])[0], 404)
        for field in ('owner', 'tenant', 'url', 'model', 'session_id'):
            self.assertEqual(self.request(self.a, '/api/chat', payload | {field: 'forged'}, self.ua['csrf'])[0], 400)
        self.assertEqual(self.calls, [])
        self.assertEqual(self.request(self.a, '/v1/sessions')[0], 404)

    def test_origin_csrf_host_and_xss(self):
        self.assertEqual(self.request(self.a, '/api/conversations', {})[0], 403)
        self.assertEqual(self.request(self.a, '/api/conversations', {}, self.ub['csrf'])[0], 403)
        self.assertEqual(self.request(self.a, '/api/conversations', {}, self.ua['csrf'], 'https://evil.invalid')[0], 403)
        self.assertEqual(self.request(self.a, '/api/me', headers={'Host': 'evil.invalid'})[0], 400)
        self.assertEqual(self.request(self.a, '/api/me?owner=x')[0], 400)
        _, _, headers = self.request(self.a, '/')
        self.assertIn("default-src 'self'", headers['Content-Security-Policy'])
        self.assertEqual(headers['Cache-Control'], 'no-store')

    def test_dispatch_history_replay_and_conflict(self):
        for owner, client, user in [('a', self.a, self.ua), ('b', self.b, self.ub)]:
            cid = self.create(client, user['csrf'])
            payload = {'conversation': cid, 'text': '<script>synthetic</script>', 'request_id': str(uuid.uuid4())}
            status, result, _ = self.request(client, '/api/chat', payload, user['csrf'], headers={
                'Authorization': 'Bearer attacker', 'X-Hermes-Session-Key': 'forged', 'X-Owner': 'other'})
            self.assertEqual(status, 200)
            self.assertEqual(result['reply'], 'SYNTHETIC-' + owner)
            self.assertEqual(self.calls[-1][0], owner)
            count = len(self.calls)
            self.assertEqual(self.request(client, '/api/chat', payload, user['csrf'])[1], result)
            self.assertEqual(len(self.calls), count)
            self.assertEqual(self.request(client, '/api/chat', payload | {'text': 'different'}, user['csrf'])[0], 409)
            turns = self.request(client, '/api/conversations/' + cid)[1]['items']
            self.assertEqual(len(turns), 1)
            self.assertEqual(turns[0]['state'], 'completed')
            self.assertEqual(self.request(client, '/api/chat', payload | {'request_id': str(uuid.uuid4()), 'text': 'second'}, user['csrf'])[0], 200)
            self.assertEqual(len(self.calls[-1][3]), 3)
        self.assertNotEqual(self.calls[0][1], self.calls[-1][1])

    def test_logout_expiry_and_stable_login(self):
        cid = self.create()
        self.assertEqual(self.request(self.a, '/api/logout', {}, self.ua['csrf'])[0], 200)
        self.assertEqual(self.request(self.a, '/api/me')[0], 401)
        self.assertEqual(self.request(self.a, '/api/conversations/' + cid)[0], 401)
        self.assertEqual(self.request(self.a, '/api/login', {'username': 'synthetic-a', 'password': 'wrong'})[0], 401)
        self.assertEqual(self.request(self.a, '/api/login', {'username': 'SYNTHETIC-A', 'password': 'Synthetic-password-2026'})[0], 200)
        self.assertEqual(self.request(self.a, '/api/me')[1]['user_id'], self.ua['user_id'])
        self.assertEqual(self.request(self.a, '/api/conversations/' + cid)[0], 200)
        with self.app.db() as db:
            db.execute('UPDATE sessions SET expires=0 WHERE owner=?', (self.ua['user_id'],))
        self.assertEqual(self.request(self.a, '/api/me')[0], 401)
        self.assertEqual(self.request(self.b, '/api/me')[0], 200)

    def test_unknown_result_no_retry_and_restart(self):
        cid = self.create()
        self.fail = True
        payload = {'conversation': cid, 'text': 'SYNTHETIC', 'request_id': str(uuid.uuid4())}
        self.assertEqual(self.request(self.a, '/api/chat', payload, self.ua['csrf'])[1]['state'], 'needs_review')
        self.assertEqual(self.request(self.a, '/api/chat', payload, self.ua['csrf'])[1]['state'], 'needs_review')
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(self.request(self.a, '/api/chat', payload | {'request_id': str(uuid.uuid4())}, self.ua['csrf'])[0], 409)
        with self.app.db() as db:
            db.execute("UPDATE turns SET state='running'")
        restored = Portal(Path(self.temp.name), {'a': {}, 'b': {}}, self.origin, self.transport)
        self.server.app = restored
        self.assertEqual(self.request(self.a, '/api/conversations/' + cid)[1]['items'][0]['state'], 'needs_review')
        self.assertEqual(self.request(self.a, '/api/me')[1]['user_id'], self.ua['user_id'])
        self.assertEqual(len(self.calls), 1)

    def test_concurrent_admission(self):
        cid = self.create()
        self.block = threading.Event()
        payload = {'conversation': cid, 'text': 'SYNTHETIC', 'request_id': str(uuid.uuid4())}
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            future = pool.submit(self.request, self.a, '/api/chat', payload, self.ua['csrf'])
            deadline = time.monotonic() + 2
            while not self.calls and time.monotonic() < deadline:
                time.sleep(.01)
            self.assertEqual(len(self.calls), 1)
            replay = self.request(self.a, '/api/chat', payload, self.ua['csrf'])
            self.assertEqual(replay[1]['state'], 'running')
            other = payload | {'request_id': str(uuid.uuid4())}
            self.assertEqual(self.request(self.a, '/api/chat', other, self.ua['csrf'])[0], 409)
            self.block.set()
            self.assertEqual(future.result()[1]['state'], 'completed')
        self.assertEqual(len(self.calls), 1)

    def test_login_rate_limit_and_connection_honesty(self):
        for _ in range(10):
            self.assertEqual(self.request(self.anonymous, '/api/login', {'username': 'missing', 'password': 'synthetic'})[0], 401)
        self.assertEqual(self.request(self.anonymous, '/api/login', {'username': 'missing', 'password': 'synthetic'})[0], 429)
        self.assertEqual(self.ua['connection']['status'], 'setup_required')
        self.assertEqual(self.ub['connection']['status'], 'setup_required')
        self.assertEqual(self.request(self.a, '/api/connection/token')[0], 404)

    def calendar_fixture(self):
        client = Path(self.temp.name) / 'web-client.json'
        client.write_text(json.dumps({'web': {'client_id': 'synthetic.apps.googleusercontent.com',
            'client_secret': 'SYNTHETIC-SECRET', 'redirect_uris': [self.origin + '/oauth/callback']}}))
        client.chmod(0o600)
        calls = []
        def post(url, data):
            calls.append(data)
            return {'access_token': 'SYNTHETIC-TOKEN', 'refresh_token': 'SYNTHETIC-REFRESH',
                    'scope': ' '.join(SCOPES), 'expires_in': 3600}
        calendar = CalendarConnection(self.app, client, post,
            lambda token: {'calendar_count': 3, 'has_more': False, 'read_only': True})
        self.app.calendar = calendar
        return calendar, calls

    def test_calendar_owner_session_pkce_and_readonly(self):
        calendar, calls = self.calendar_fixture()
        owner = self.ua['user_id']
        params = parse_qs(urlsplit(calendar.begin(owner, 'session-a')).query)
        self.assertEqual(set(params['scope'][0].split()), set(SCOPES))
        self.assertEqual(params['code_challenge_method'], ['S256'])
        query = urlencode({'state': params['state'][0], 'code': 'synthetic-code', 'iss': 'https://accounts.google.com'})
        with self.assertRaises(ValueError):
            calendar.callback(query, self.ub['user_id'], 'session-a')
        with self.assertRaises(ValueError):
            calendar.callback(query, owner, 'session-b')
        with self.assertRaises(ValueError):
            calendar.callback(query + '&iss=https://evil.invalid', owner, 'session-a')
        self.assertEqual(calls, [])
        calendar.callback(query, owner, 'session-a')
        self.assertEqual(len(calls), 1)
        self.assertIn('code_verifier', calls[0])
        self.assertEqual(calendar.status(owner)['status'], 'connected')
        self.assertEqual(calendar.status(self.ub['user_id'])['status'], 'not_connected')
        self.assertEqual(calendar.path(owner).stat().st_mode & 0o777, 0o600)
        self.assertEqual(calendar.query(owner)['calendar_count'], 3)
        self.assertEqual(self.request(self.a, '/api/calendar/query', {}, self.ua['csrf'])[1]['calendar_count'], 3)
        self.assertEqual(self.request(self.b, '/api/calendar/query', {}, self.ub['csrf'])[0], 409)
        self.assertEqual(self.request(self.b, '/api/calendar/query', {'owner': owner}, self.ub['csrf'])[0], 400)
        with self.assertRaises(ValueError):
            calendar.callback(query, owner, 'session-a')
        self.assertEqual(len(calls), 1)
        # Another pending flow must be invalidated by disconnect.
        params = parse_qs(urlsplit(calendar.begin(owner, 'session-a')).query)
        self.assertEqual(self.request(self.a, '/api/calendar/disconnect', {}, self.ua['csrf'])[0], 200)
        with self.assertRaises(ValueError):
            calendar.callback(urlencode({'state': params['state'][0], 'code': 'new'}), owner, 'session-a')
        with self.assertRaises(ValueError):
            calendar.query(owner)
        self.assertFalse(calendar.path(owner).exists())

    def test_calendar_expiry_denial_refresh_and_scope_rejection(self):
        calendar, calls = self.calendar_fixture()
        owner = self.ua['user_id']
        params = parse_qs(urlsplit(calendar.begin(owner, 'session-a')).query)
        with self.app.db() as db:
            db.execute('UPDATE oauth_attempts SET expires=0')
        with self.assertRaises(ValueError):
            calendar.callback(urlencode({'state': params['state'][0], 'code': 'synthetic'}), owner, 'session-a')
        params = parse_qs(urlsplit(calendar.begin(owner, 'session-a')).query)
        denied = urlencode({'state': params['state'][0], 'error': 'access_denied'})
        with self.assertRaises(ValueError):
            calendar.callback(denied, owner, 'session-a')
        with self.assertRaises(ValueError):
            calendar.callback(denied, owner, 'session-a')
        self.assertEqual(calls, [])
        with self.assertRaises(ValueError):
            calendar.save(owner, {'access_token': 'synthetic', 'scope': 'https://www.googleapis.com/auth/calendar'})
        self.assertFalse(calendar.path(owner).exists())
        calendar.save(owner, {'access_token': 'synthetic', 'refresh_token': 'synthetic',
                              'scope': ' '.join(SCOPES), 'expires_in': -100})
        self.assertEqual(calendar.query(owner)['calendar_count'], 3)
        self.assertEqual(calls[-1]['grant_type'], 'refresh_token')
        data = json.loads(calendar.path(owner).read_text())
        self.assertGreater(data['expires_at'], time.time())
        calendar.save(owner, data | {'expires_in': -100})
        calendar.post = lambda url, data: (_ for _ in ()).throw(ValueError('synthetic revocation'))
        with self.assertRaises(ValueError):
            calendar.query(owner)
        self.assertFalse(calendar.path(owner).exists())

    def test_calendar_http_callback_bound_to_login(self):
        calendar, calls = self.calendar_fixture()
        status, data, _ = self.request(self.a, '/api/calendar/connect', {}, self.ua['csrf'])
        self.assertEqual(status, 200)
        params = parse_qs(urlsplit(data['url']).query)
        query = urlencode({'state': params['state'][0], 'code': 'SYNTHETIC-CODE'})
        callback = '/oauth/callback?' + query
        self.assertEqual(self.request(self.anonymous, callback)[0], 401)
        self.assertEqual(self.request(self.b, callback)[0], 400)
        self.assertEqual(calls, [])
        # The opener follows the clean 303 to /; authorization code is not rendered.
        status, body, _ = self.request(self.a, callback)
        self.assertEqual(status, 200)
        self.assertNotIn(b'SYNTHETIC-CODE', body)
        self.assertEqual(len(calls), 1)
        self.assertEqual(self.request(self.a, '/api/me')[1]['connection']['status'], 'connected')
        self.assertEqual(self.request(self.a, callback)[0], 400)



if __name__ == '__main__':
    unittest.main(verbosity=2)
