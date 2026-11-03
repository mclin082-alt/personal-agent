"""Per-owner Web OAuth preparation. Google tokens never enter a tenant or browser.

Real Web OAuth requires a separately configured Web application client with the
exact callback URI. E06 Desktop credentials are deliberately not imported here.
"""
import base64
import hashlib
import json
import os
import secrets
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

SCOPES = ('https://www.googleapis.com/auth/calendar.calendarlist.readonly',
          'https://www.googleapis.com/auth/calendar.events.readonly')


def google_post(url, data):
    request = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode(),
                                    headers={'Content-Type': 'application/x-www-form-urlencoded'})
    with urllib.request.urlopen(request, timeout=25) as response:
        return json.loads(response.read())


def google_get(token):
    request = urllib.request.Request(
        'https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250',
        headers={'Authorization': 'Bearer ' + token})
    with urllib.request.urlopen(request, timeout=25) as response:
        data = json.loads(response.read())
    return {'calendar_count': len(data.get('items', [])),
            'has_more': bool(data.get('nextPageToken')), 'read_only': True}


class CalendarConnection:
    def __init__(self, portal, client_path=None, post=google_post, get=google_get):
        self.portal, self.post, self.get = portal, post, get
        self.client = None
        self.locks = {}
        self.lock_guard = threading.Lock()
        self.redirect = portal.origin + '/oauth/callback'
        if client_path:
            if Path(client_path).stat().st_mode & 0o077:
                raise ValueError('OAuth client JSON must be private (0600)')
            self.client = json.loads(Path(client_path).read_text()).get('web')
            if (not self.client or not self.client.get('client_secret') or
                not self.client.get('client_id', '').endswith('.apps.googleusercontent.com') or
                self.redirect not in self.client.get('redirect_uris', [])):
                raise ValueError('Web OAuth client with exact redirect URI required')
        with portal.db() as db:
            db.executescript('''
                CREATE TABLE IF NOT EXISTS oauth_attempts (
                  state TEXT PRIMARY KEY, owner TEXT NOT NULL, session TEXT NOT NULL,
                  verifier TEXT NOT NULL, expires REAL NOT NULL);
            ''')

    def lock(self, owner):
        with self.lock_guard:
            return self.locks.setdefault(owner, threading.RLock())

    def path(self, owner):
        # owner is always a UUID from the trusted users table, never from request data.
        directory = self.portal.directory / 'calendar-vault' / owner
        directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        directory.parent.chmod(0o700)
        directory.chmod(0o700)
        return directory / 'token.json'

    def save(self, owner, data):
        if set(data.get('scope', '').split()) != set(SCOPES) or not data.get('access_token'):
            raise ValueError('Exact read-only scopes required')
        data = data | {'expires_at': time.time() + int(data.get('expires_in', 3600))}
        path = self.path(owner)
        temp = path.with_suffix('.tmp')
        fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, 'w') as stream:
            json.dump(data, stream)
        temp.chmod(0o600)
        os.replace(temp, path)

    def status(self, owner):
        connected = self.path(owner).exists()
        return {'name': 'Google Calendar', 'status': 'connected' if connected else
                ('not_connected' if self.client else 'setup_required'),
                'message': '已连接你的 Google Calendar，只读访问。' if connected else
                ('授权后可查询自己的日历数量。' if self.client else
                 '手机连接入口准备中，完成配置后可在这里授权自己的账号。')}

    def begin(self, owner, session):
        if not self.client:
            raise ValueError('Web OAuth is not configured')
        state, verifier = (secrets.token_urlsafe(32) for _ in range(2))
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
        with self.lock(owner), self.portal.db() as db:
            db.execute('DELETE FROM oauth_attempts WHERE owner=?', (owner,))
            db.execute('INSERT INTO oauth_attempts VALUES (?,?,?,?,?)',
                       (hashlib.sha256(state.encode()).hexdigest(), owner, session, verifier, time.time() + 600))
        return 'https://accounts.google.com/o/oauth2/v2/auth?' + urllib.parse.urlencode({
            'client_id': self.client['client_id'], 'redirect_uri': self.redirect,
            'response_type': 'code', 'scope': ' '.join(SCOPES), 'state': state,
            'code_challenge': challenge, 'code_challenge_method': 'S256',
            'access_type': 'offline', 'prompt': 'consent', 'include_granted_scopes': 'false'})

    def callback(self, query, owner, session):
        values = urllib.parse.parse_qs(query, keep_blank_values=True)
        if (set(values) - {'state', 'code', 'scope', 'authuser', 'prompt', 'iss', 'error', 'error_description'} or
            len(values.get('state', [])) != 1 or any(len(v) != 1 for v in values.values()) or
            ('iss' in values and values['iss'] != ['https://accounts.google.com'])):
            raise ValueError('Invalid callback')
        with self.lock(owner):
            with self.portal.db() as db:
                db.execute('BEGIN IMMEDIATE')
                attempt = db.execute('SELECT * FROM oauth_attempts WHERE state=? AND owner=? AND session=? AND expires>?',
                    (hashlib.sha256(values['state'][0].encode()).hexdigest(), owner, session, time.time())).fetchone()
                if not attempt:
                    raise ValueError('Expired or mismatched OAuth attempt')
                db.execute('DELETE FROM oauth_attempts WHERE state=?', (attempt['state'],))
            if values.get('error') or not values.get('code', [''])[0]:
                raise ValueError('Authorization declined')
            data = self.post('https://oauth2.googleapis.com/token', {
                'client_id': self.client['client_id'], 'client_secret': self.client['client_secret'],
                'code': values['code'][0], 'code_verifier': attempt['verifier'],
                'redirect_uri': self.redirect, 'grant_type': 'authorization_code'})
            self.save(owner, data)

    def disconnect(self, owner):
        with self.lock(owner), self.portal.db() as db:
            db.execute('DELETE FROM oauth_attempts WHERE owner=?', (owner,))
            self.path(owner).unlink(missing_ok=True)
        # This stops local access; it does not claim Google-side revocation.

    def query(self, owner):
        with self.lock(owner):
            path = self.path(owner)
            if not self.client or not path.exists():
                raise ValueError('Connection required')
            data = json.loads(path.read_text())
            if data['expires_at'] <= time.time() + 60:
                try:
                    refreshed = self.post('https://oauth2.googleapis.com/token', {
                        'client_id': self.client['client_id'], 'client_secret': self.client['client_secret'],
                        'refresh_token': data['refresh_token'], 'grant_type': 'refresh_token'})
                    refreshed.setdefault('scope', data['scope'])
                    data = data | refreshed
                    self.save(owner, data)
                except Exception:
                    self.disconnect(owner)
                    raise ValueError('Reconnection required') from None
            return self.get(data['access_token'])
