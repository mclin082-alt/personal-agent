import { DATA_NOTICE_VERSION } from '@pa/domain';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from '../../../test/db.ts';
import { buildTestApp, inviteCode, sessionCookie } from '../../../test/isolation/harness.ts';
import { normalizeInviteCode } from './crypto.ts';
import {
  createIdentitySystemRepo,
  createInviteCodes,
  createResetToken,
  createSignupCode,
  DEMO_LOGIN_IDENTIFIER,
  disableAllSignupCodes,
  disableSignupCode,
  listSignupCodes,
} from './index.ts';

const PASSWORD = 'correct horse battery';

describe('identity (F01, F12; ADR 0013)', () => {
  let dbs: TestDatabases;
  let app: FastifyInstance;
  let clock: Date;

  // Sign-up requests carry the accepted data-notice version, as the web form sends it (ADR 0029).
  const withNotice = (url: string, payload: object) =>
    url === '/api/auth/register' ? { dataNoticeVersion: DATA_NOTICE_VERSION, ...payload } : payload;
  const post = (url: string, payload: object, cookie?: string) =>
    app.inject({
      method: 'POST',
      url,
      payload: withNotice(url, payload),
      ...(cookie ? { headers: { cookie } } : {}),
    });
  const me = (cookie: string) => app.inject({ method: 'GET', url: '/api/me', headers: { cookie } });

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    clock = new Date();
    app = await buildTestApp(dbs, { now: () => clock });
  });
  afterEach(async () => {
    await app.close();
  });
  afterAll(async () => {
    await dbs.close();
  });

  describe('registration', () => {
    it('registers with an invite and a phone number, sets a secure session cookie, stores argon2id', async () => {
      const res = await post('/api/auth/register', {
        inviteCode: await inviteCode(dbs),
        loginIdentifier: '+86 138-0013-8000',
        password: PASSWORD,
        displayName: '小林',
      });
      expect(res.statusCode).toBe(201);
      const setCookie = String(res.headers['set-cookie']);
      expect(setCookie).toMatch(/^pa_session=[\w-]{43};/);
      expect(setCookie).toMatch(/HttpOnly/);
      expect(setCookie).toMatch(/Secure/);
      expect(setCookie).toMatch(/SameSite=Lax/);
      const profile = await me(sessionCookie(res.headers['set-cookie']));
      expect(profile.json()).toMatchObject({
        displayName: '小林',
        loginIdentifier: '13800138000',
        identifierKind: 'phone',
        identifierVerified: false,
      });
      const stored = await dbs.owner.db.execute<{ password_hash: string }>(
        sql`select password_hash from users`,
      );
      expect(stored.rows[0]?.password_hash).toMatch(/^\$argon2id\$/);
      // Only hashes are stored for sessions and invites.
      const token = setCookie.split(';')[0]?.split('=')[1] ?? '';
      const sessionRows = await dbs.owner.db.execute<{ id_hash: string }>(sql`select id_hash from sessions`);
      expect(sessionRows.rows[0]?.id_hash).not.toContain(token);
      expect(sessionRows.rows[0]?.id_hash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('accepts a hand-typed invite code (lowercase, no dashes, look-alike letters)', async () => {
      const code = await inviteCode(dbs);
      const typed = code.toLowerCase().replace(/-/g, ' ').replace(/1/g, 'l').replace(/0/g, 'o');
      expect(normalizeInviteCode(typed)).toBe(code.replace(/-/g, ''));
      const res = await post('/api/auth/register', {
        inviteCode: typed,
        loginIdentifier: 'a@x.cn',
        password: PASSWORD,
      });
      expect(res.statusCode).toBe(201);
    });

    it('invite codes are single use', async () => {
      const code = await inviteCode(dbs);
      expect(
        (
          await post('/api/auth/register', {
            inviteCode: code,
            loginIdentifier: 'a@x.cn',
            password: PASSWORD,
          })
        ).statusCode,
      ).toBe(201);
      const second = await post('/api/auth/register', {
        inviteCode: code,
        loginIdentifier: 'b@x.cn',
        password: PASSWORD,
      });
      expect(second.statusCode).toBe(400);
      expect(second.json()).toEqual({ error: 'invite_invalid' });
    });

    it('two concurrent registrations with one invite create one account', async () => {
      const code = await inviteCode(dbs);
      const results = await Promise.all([
        post('/api/auth/register', { inviteCode: code, loginIdentifier: 'a@x.cn', password: PASSWORD }),
        post('/api/auth/register', { inviteCode: code, loginIdentifier: 'b@x.cn', password: PASSWORD }),
      ]);
      expect(results.map((r) => r.statusCode).sort()).toEqual([201, 400]);
      const count = await dbs.owner.db.execute<{ n: number }>(sql`select count(*)::int as n from users`);
      expect(count.rows[0]?.n).toBe(1);
    });

    it('rejects missing, unknown and expired invites', async () => {
      const noCode = await post('/api/auth/register', { loginIdentifier: 'a@x.cn', password: PASSWORD });
      expect(noCode.json()).toEqual({ error: 'invite_invalid' });
      const unknown = await post('/api/auth/register', {
        inviteCode: 'AAAA-BBBB-CCCC',
        loginIdentifier: 'a@x.cn',
        password: PASSWORD,
      });
      expect(unknown.json()).toEqual({ error: 'invite_invalid' });
      const code = await inviteCode(dbs, 1);
      clock = new Date(Date.now() + 2 * 86_400_000);
      const expired = await post('/api/auth/register', {
        inviteCode: code,
        loginIdentifier: 'a@x.cn',
        password: PASSWORD,
      });
      expect(expired.json()).toEqual({ error: 'invite_invalid' });
    });

    it('rejects a taken login name without consuming the invite', async () => {
      await post('/api/auth/register', {
        inviteCode: await inviteCode(dbs),
        loginIdentifier: 'A@X.cn',
        password: PASSWORD,
      });
      const code = await inviteCode(dbs);
      const taken = await post('/api/auth/register', {
        inviteCode: code,
        loginIdentifier: ' a@x.CN ',
        password: PASSWORD,
      });
      expect(taken.statusCode).toBe(409);
      expect(taken.json()).toEqual({ error: 'identifier_taken' });
      const retry = await post('/api/auth/register', {
        inviteCode: code,
        loginIdentifier: 'c@x.cn',
        password: PASSWORD,
      });
      expect(retry.statusCode).toBe(201);
    });

    it('validates the login name and password length', async () => {
      const code = await inviteCode(dbs);
      expect(
        (
          await post('/api/auth/register', { inviteCode: code, loginIdentifier: '12345', password: PASSWORD })
        ).json(),
      ).toEqual({
        error: 'identifier_invalid',
      });
      expect(
        (
          await post('/api/auth/register', { inviteCode: code, loginIdentifier: 'a@x.cn', password: 'short' })
        ).json(),
      ).toEqual({
        error: 'invalid_request',
      });
    });

    it('open mode registers without an invite (config only)', async () => {
      const open = await buildTestApp(dbs, { config: { ...testConfig, REGISTRATION_MODE: 'open' } });
      const res = await open.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { loginIdentifier: 'o@x.cn', password: PASSWORD, dataNoticeVersion: DATA_NOTICE_VERSION },
      });
      expect(res.statusCode).toBe(201);
      await open.close();
    });
  });

  describe('data notice (ADR 0029)', () => {
    it('refuses sign-up without the current notice version and stores the accepted version', async () => {
      const code = await inviteCode(dbs);
      const base = { inviteCode: code, loginIdentifier: 'n@x.cn', password: PASSWORD };
      const none = await app.inject({ method: 'POST', url: '/api/auth/register', payload: base });
      expect(none.json()).toEqual({ error: 'invalid_request' });
      const stale = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { ...base, dataNoticeVersion: '2000-01-01' },
      });
      expect(stale.json()).toEqual({ error: 'invalid_request' });
      // The refused attempts did not use the invite.
      expect((await post('/api/auth/register', base)).statusCode).toBe(201);
      const rows = await dbs.owner.db.execute<{ v: string }>(
        sql`select data_notice_version as v from users where login_identifier = 'n@x.cn'`,
      );
      expect(rows.rows[0]?.v).toBe(DATA_NOTICE_VERSION);
    });
  });

  describe('shared sign-up code (ADR 0029)', () => {
    const later = () => new Date(Date.now() + 30 * 86_400_000);
    const signup = (code: string, login: string) =>
      post('/api/auth/register', { inviteCode: code, loginIdentifier: login, password: PASSWORD });

    it('admits accounts up to the cap, then answers invite_full', async () => {
      const repo = createIdentitySystemRepo(dbs.system.db);
      expect(await createSignupCode(repo, 'muse-2026', 'xhs post 1', 3, later())).toEqual({
        ok: true,
        normalized: 'MUSE2026',
      });
      expect((await signup('MUSE2026', 'a@x.cn')).statusCode).toBe(201);
      expect((await signup('muse 2026', 'b@x.cn')).statusCode).toBe(201);
      expect((await signup('Muse-2026', 'c@x.cn')).statusCode).toBe(201);
      const full = await signup('MUSE2026', 'd@x.cn');
      expect(full.statusCode).toBe(403);
      expect(full.json()).toEqual({ error: 'invite_full' });
      expect(await listSignupCodes(repo)).toMatchObject([{ label: 'xhs post 1', useCount: 3, maxUses: 3 }]);
    });

    it('a failed sign-up (login taken) does not use a place', async () => {
      const repo = createIdentitySystemRepo(dbs.system.db);
      await createSignupCode(repo, 'ONEPLACE', 'test', 2, later());
      expect((await signup('ONEPLACE', 'a@x.cn')).statusCode).toBe(201);
      expect((await signup('ONEPLACE', 'a@x.cn')).json()).toEqual({ error: 'identifier_taken' });
      expect((await signup('ONEPLACE', 'b@x.cn')).statusCode).toBe(201);
    });

    it('concurrent sign-ups never pass the cap', async () => {
      const repo = createIdentitySystemRepo(dbs.system.db);
      await createSignupCode(repo, 'RACE', 'test', 2, later());
      const results = await Promise.all(['a', 'b', 'c', 'd', 'e'].map((n) => signup('RACE', `${n}@x.cn`)));
      expect(results.filter((r) => r.statusCode === 201)).toHaveLength(2);
      const count = await dbs.owner.db.execute<{ n: number }>(sql`select count(*)::int as n from users`);
      expect(count.rows[0]?.n).toBe(2);
    });

    it('turned off (one code or all) or expired codes refuse new sign-ups; existing accounts keep working', async () => {
      const repo = createIdentitySystemRepo(dbs.system.db);
      await createSignupCode(repo, 'FIRST', 'test', 10, later());
      await createSignupCode(repo, 'SECOND', 'test', 10, later());
      await createSignupCode(repo, 'THIRD', 'test', 10, new Date(Date.now() + 60_000));
      expect((await signup('FIRST', 'a@x.cn')).statusCode).toBe(201);
      expect(await disableSignupCode(repo, 'first')).toBe(true);
      expect(await disableSignupCode(repo, 'FIRST')).toBe(false);
      expect((await signup('FIRST', 'b@x.cn')).json()).toEqual({ error: 'invite_invalid' });
      const login = await post('/api/auth/login', { loginIdentifier: 'a@x.cn', password: PASSWORD });
      expect(login.statusCode).toBe(200);

      // A personal invite is not touched by "off --all".
      const personal = await inviteCode(dbs);
      expect(await disableAllSignupCodes(repo)).toBe(2);
      expect((await signup('SECOND', 'c@x.cn')).json()).toEqual({ error: 'invite_invalid' });
      expect((await signup(personal, 'd@x.cn')).statusCode).toBe(201);

      clock = new Date(Date.now() + 120_000);
      await createSignupCode(repo, 'FOURTH', 'test', 10, new Date(Date.now() + 60_000));
      expect((await signup('FOURTH', 'e@x.cn')).json()).toEqual({ error: 'invite_invalid' });
    });

    it('rejects badly formed or duplicate codes at creation', async () => {
      const repo = createIdentitySystemRepo(dbs.system.db);
      expect(await createSignupCode(repo, 'ab', 'test', 10, later())).toEqual({ ok: false, error: 'format' });
      expect(await createSignupCode(repo, '注册码', 'test', 10, later())).toEqual({
        ok: false,
        error: 'format',
      });
      await createSignupCode(repo, 'SAME', 'test', 10, later());
      expect(await createSignupCode(repo, 'same', 'test', 10, later())).toEqual({
        ok: false,
        error: 'exists',
      });
    });
  });

  describe('login and sessions', () => {
    beforeEach(async () => {
      await post('/api/auth/register', {
        inviteCode: await inviteCode(dbs),
        loginIdentifier: 'Stu@X.cn',
        password: PASSWORD,
      });
      await post('/api/auth/register', {
        inviteCode: await inviteCode(dbs),
        loginIdentifier: '13800138000',
        password: PASSWORD,
      });
    });

    it('logs in with a normalized email or phone', async () => {
      const email = await post('/api/auth/login', { loginIdentifier: ' STU@x.CN', password: PASSWORD });
      expect(email.statusCode).toBe(200);
      expect((await me(sessionCookie(email.headers['set-cookie']))).json().loginIdentifier).toBe('stu@x.cn');
      const phone = await post('/api/auth/login', {
        loginIdentifier: '+86 138 0013 8000',
        password: PASSWORD,
      });
      expect(phone.statusCode).toBe(200);
    });

    it('gives the same answer for a wrong password and an unknown login name', async () => {
      const wrong = await post('/api/auth/login', {
        loginIdentifier: 'stu@x.cn',
        password: 'not the password',
      });
      const unknown = await post('/api/auth/login', { loginIdentifier: 'nobody@x.cn', password: PASSWORD });
      expect([wrong.statusCode, unknown.statusCode]).toEqual([401, 401]);
      expect(wrong.json()).toEqual(unknown.json());
      expect(wrong.headers['set-cookie']).toBeUndefined();
    });

    it('rate-limits failed logins per login name, even when the password is then right', async () => {
      for (let i = 0; i < 5; i++) {
        expect(
          (await post('/api/auth/login', { loginIdentifier: 'stu@x.cn', password: `wrong-${i}` })).statusCode,
        ).toBe(401);
      }
      const blocked = await post('/api/auth/login', { loginIdentifier: 'stu@x.cn', password: PASSWORD });
      expect(blocked.statusCode).toBe(429);
      expect(blocked.json()).toEqual({ error: 'rate_limited' });
      // Other students are not affected.
      expect(
        (await post('/api/auth/login', { loginIdentifier: '13800138000', password: PASSWORD })).statusCode,
      ).toBe(200);
      // The window passes.
      clock = new Date(clock.getTime() + 16 * 60_000);
      expect(
        (await post('/api/auth/login', { loginIdentifier: 'stu@x.cn', password: PASSWORD })).statusCode,
      ).toBe(200);
    });

    it('logout ends the session; expired sessions are rejected', async () => {
      const login = await post('/api/auth/login', { loginIdentifier: 'stu@x.cn', password: PASSWORD });
      const cookie = sessionCookie(login.headers['set-cookie']);
      expect((await me(cookie)).statusCode).toBe(200);
      expect((await post('/api/auth/logout', {}, cookie)).statusCode).toBe(204);
      expect((await me(cookie)).statusCode).toBe(401);

      const again = sessionCookie(
        (await post('/api/auth/login', { loginIdentifier: 'stu@x.cn', password: PASSWORD })).headers[
          'set-cookie'
        ],
      );
      clock = new Date(clock.getTime() + 31 * 86_400_000);
      expect((await me(again)).statusCode).toBe(401);
    });

    it('a deleted user cannot use an existing session or log in', async () => {
      const cookie = sessionCookie(
        (await post('/api/auth/login', { loginIdentifier: 'stu@x.cn', password: PASSWORD })).headers[
          'set-cookie'
        ],
      );
      await dbs.owner.db.execute(
        sql`update users set deleted_at = now() where login_identifier = 'stu@x.cn'`,
      );
      expect((await me(cookie)).statusCode).toBe(401);
      expect(
        (await post('/api/auth/login', { loginIdentifier: 'stu@x.cn', password: PASSWORD })).statusCode,
      ).toBe(401);
    });
  });

  describe('admin password reset', () => {
    const repo = () => createIdentitySystemRepo(dbs.system.db);

    beforeEach(async () => {
      await post('/api/auth/register', {
        inviteCode: await inviteCode(dbs),
        loginIdentifier: 'stu@x.cn',
        password: PASSWORD,
      });
    });

    it('a reset link works once, sets the new password and ends existing sessions', async () => {
      const old = sessionCookie(
        (await post('/api/auth/login', { loginIdentifier: 'stu@x.cn', password: PASSWORD })).headers[
          'set-cookie'
        ],
      );
      const token = await createResetToken(repo(), 'STU@x.cn', new Date(Date.now() + 3_600_000));
      expect(token).toBeTruthy();
      const reset = await post('/api/auth/reset', { token, newPassword: 'a brand new password' });
      expect(reset.statusCode).toBe(200);
      expect((await me(old)).statusCode).toBe(401);
      expect(
        (await post('/api/auth/login', { loginIdentifier: 'stu@x.cn', password: PASSWORD })).statusCode,
      ).toBe(401);
      expect(
        (await post('/api/auth/login', { loginIdentifier: 'stu@x.cn', password: 'a brand new password' }))
          .statusCode,
      ).toBe(200);
      const reuse = await post('/api/auth/reset', { token, newPassword: 'yet another password' });
      expect(reuse.json()).toEqual({ error: 'reset_invalid' });
    });

    it('expired and superseded reset links are rejected', async () => {
      const expiring = await createResetToken(repo(), 'stu@x.cn', new Date(Date.now() + 60_000));
      clock = new Date(Date.now() + 120_000);
      expect(
        (await post('/api/auth/reset', { token: expiring, newPassword: 'a brand new password' })).json(),
      ).toEqual({
        error: 'reset_invalid',
      });
      clock = new Date();
      const first = await createResetToken(repo(), 'stu@x.cn', new Date(Date.now() + 3_600_000));
      const second = await createResetToken(repo(), 'stu@x.cn', new Date(Date.now() + 3_600_000));
      expect(
        (await post('/api/auth/reset', { token: first, newPassword: 'a brand new password' })).statusCode,
      ).toBe(400);
      expect(
        (await post('/api/auth/reset', { token: second, newPassword: 'a brand new password' })).statusCode,
      ).toBe(200);
    });

    it('returns null for an unknown login name', async () => {
      expect(await createResetToken(repo(), 'nobody@x.cn', new Date(Date.now() + 60_000))).toBeNull();
    });

    it('createInviteCodes stores only hashes', async () => {
      const codes = await createInviteCodes(repo(), 3, 'test', new Date(Date.now() + 60_000));
      expect(codes).toHaveLength(3);
      for (const c of codes)
        expect(c).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
      const stored = await dbs.owner.db.execute<{ code_hash: string }>(sql`select code_hash from invites`);
      for (const row of stored.rows)
        for (const c of codes) expect(row.code_hash).not.toContain(c.replace(/-/g, ''));
    });
  });

  describe('today demo (ADR 0042)', () => {
    it('is off until the demo account exists, then signs a visitor in as demo', async () => {
      const off = await post('/api/auth/demo', {});
      expect(off.statusCode).toBe(403);
      expect(off.json()).toEqual({ error: 'demo_off' });

      await post('/api/auth/register', {
        inviteCode: await inviteCode(dbs),
        loginIdentifier: DEMO_LOGIN_IDENTIFIER,
        password: PASSWORD,
      });
      const on = await post('/api/auth/demo', {});
      expect(on.statusCode).toBe(201);
      const profile = await me(sessionCookie(on.headers['set-cookie']));
      expect(profile.json()).toMatchObject({
        loginIdentifier: DEMO_LOGIN_IDENTIFIER,
        guest: false,
        demo: true,
      });
      // Already in the demo account: no new session is issued.
      const again = await post('/api/auth/demo', {}, sessionCookie(on.headers['set-cookie']));
      expect(again.statusCode).toBe(200);
      expect(again.headers['set-cookie']).toBeUndefined();
    });

    it('does not mark other accounts as demo', async () => {
      const res = await post('/api/auth/register', {
        inviteCode: await inviteCode(dbs),
        loginIdentifier: 'stu@x.cn',
        password: PASSWORD,
      });
      expect((await me(sessionCookie(res.headers['set-cookie']))).json().demo).toBe(false);
    });
  });
});
