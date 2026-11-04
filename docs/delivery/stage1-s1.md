# S1 · Identity, sessions and database-level isolation

> Language: English.

Task: second step of N04 ([Stage 1 architecture §12](../design/stage1-architecture.md#12-build-order-walking-skeleton)). Requirements: PRD F01, F12 (invite part). Decisions: [ADR 0013](../decisions/0013-pilot-invite-and-login.md), [ADR 0015](../decisions/0015-database-row-level-security.md).
Status: **Local acceptance passed** (2026-11-04). First GitHub Actions run and container run are unverified. See "Results".

## Goal

Students can register with an invite, log in with a phone number or email plus password, and stay logged in. Every later step gets a trusted `UserScope` from the session and a database that refuses cross-user reads and writes even if application code forgets a filter.

## Scope

Included: `users`, `sessions`, `password_resets`, `invites` tables; `pa_app` / `pa_system` roles and RLS policies; `identity` module (register, login, logout, session lookup, `/api/me`, password reset); in-memory rate limiting; admin CLI for invite codes and reset links; registration mode `invite` / `open` as config; boundary rule for the `pa_system` handle; two-user isolation test harness; minimal web pages (register, login, reset, logged-in home).

Not included: SMS or email verification codes (ADR 0013); account deletion (S7, F10); pilot metrics (S7); `TRUST_PROXY` / client IP behind Caddy (S7 deployment); moving the job queue off the owner role (before S7).

## Effort

No estimate existed in the plan before this step. Estimate given to the owner at the start: about 1.5–2 engineering days (12–16 h) for one developer, most of it in the RLS / role setup and the isolation tests. Actual: done in one agent session on 2026-11-04 (about one hour of wall time), including one bug found by the browser run (see below).

## Acceptance criteria

| ID | Criterion | How verified |
| --- | --- | --- |
| S1-1 | Registration needs a valid invite code; codes are single use, expire, stored only as sha256 hashes; two concurrent registrations with one code create one account; a taken login name does not consume the code | Integration tests |
| S1-2 | Login name is a phone number or email, normalized (phone: strip spaces / dashes / +86 / 0086; email: trim, lowercase) and unique; stored as unverified | Unit tests (domain) + integration tests |
| S1-3 | Passwords stored with argon2id; length 8–128 | Integration test reads the stored hash |
| S1-4 | Server-side sessions: random 256-bit token in the cookie, only its hash in the DB; cookie HttpOnly, Secure, SameSite=Lax; expiry; logout ends the session; a deleted user's sessions stop working | Integration tests + browser cookie check |
| S1-5 | Wrong password and unknown login name give the same answer; failed logins rate-limited per login name (5 / 15 min, even if the next password is right) and all logins per IP (30 / 15 min); registration and reset per IP (10 / h) | Integration + unit tests |
| S1-6 | Admin reset link: single use, expires, superseded by a newer link, ends all of the user's sessions; the token is in the URL fragment so it does not reach server logs | Integration tests + browser run |
| S1-7 | `REGISTRATION_MODE=open` registers without a code, no code change | Integration test |
| S1-8 | `user_id` comes only from the session: user ids in query, body or headers are ignored; every non-public route answers 401 without a session or with a forged cookie (routes discovered from the route tree) | `test/isolation/http.test.ts` |
| S1-9 | ADR 0015 validation, against real PostgreSQL: `pa_app` with no `app.user_id` reads zero rows from every user table; with A's scope `select *` returns only A's rows; inserting B's rows or moving a row to B is rejected, updating / deleting B's rows affects nothing; `pa_app` is not superuser, has no BYPASSRLS, owns no table; a pooled connection reused after A's transaction (also after a failed one) does not carry A's identity | `test/isolation/rls.test.ts` (user tables discovered from the schema) |
| S1-10 | Every table with user data has RLS enabled and forced with a `pa_app` policy; a new table with `user_id` and no RLS fails the tests | Same test file + mutation check |
| S1-11 | Importing the `pa_system` handle outside the allowlist fails `pnpm check` | Boundary unit tests + mutation check on a real file |
| S1-12 | The api refuses to start if `APP_DATABASE_URL` connects as a role that could bypass RLS (superuser, BYPASSRLS, table owner) | Integration test of `assertRlsEnforced` |
| S1-13 | Web app: register with invite, home, logout, login error, reset link, login with new password, reused link rejected; on a phone viewport | Playwright run, screenshots |
| S1-14 | No password, login name, session token or invite code in api logs | Grep of the api log after the browser run |

## How it works

- Three database roles. The owner (`DATABASE_URL`) runs migrations and the job queue. `pa_app` (`APP_DATABASE_URL`) handles every user-scoped query. `pa_system` (`SYSTEM_DATABASE_URL`, BYPASSRLS) is used only by `modules/identity/system-repo.ts` (pre-session paths) and the admin CLI. The migration creates both runtime roles `NOLOGIN`; `pnpm db:migrate` then enables LOGIN with the passwords from their URLs, so no password is in Git.
- `withUserScope(appDb, scope, fn)` (in `platform/db.ts`) runs `fn` in a transaction that first calls `set_config('app.user_id', <id>, true)`. Policies compare against `app_current_user_id()`, which maps the empty string that PostgreSQL leaves after a transaction on a pooled connection to NULL, so "no scope" matches no rows.
- `requireUser(identity)` is the preHandler for every user-data route; handlers read the scope with `scopeOf(req)`.
- Admin commands (print to the admin's terminal only):

```bash
pnpm admin invite --count 5 --days 14 --by pilot-week1
```

```bash
pnpm admin reset 13800138000 --minutes 60
```

## Results

Environment: cloud dev container, Node 22.23.4, pnpm 10.28.0, local PostgreSQL 16 (owner role `pa` is superuser, as in the `postgres` image used by Compose and CI). New dependencies pinned: `@node-rs/argon2` 2.2.2, `@fastify/cookie` 11.1.3.

| ID | Result | Evidence |
| --- | --- | --- |
| S1-1 | Pass | `identity.test.ts`: single use, concurrent use (one 201, one 400, one user row), unknown / expired / missing code, taken name keeps the code usable |
| S1-2 | Pass | `packages/domain/src/api/auth.test.ts` (5 tests); login with ` STU@x.CN` and `+86 138 0013 8000` |
| S1-3 | Pass | Stored hash starts with `$argon2id$` |
| S1-4 | Pass | Cookie `pa_session` 43 chars, HttpOnly, Secure, SameSite=Lax (tests and browser); stored `id_hash` is 64 hex chars, not the token; logout → 401; after 31 days → 401; `deleted_at` set → 401 and login refused |
| S1-5 | Pass | Five wrong passwords → sixth attempt with the right password gets 429; another student unaffected; after 16 min login works |
| S1-6 | Pass | Reset → old session 401, old password 401, new password 200, reuse 400; expired and superseded links 400 |
| S1-7 | Pass | Open-mode app registers without a code |
| S1-8 | Pass | `http.test.ts`: 3 tests, `/api/me` and `/api/auth/logout` discovered and checked |
| S1-9 | Pass | `rls.test.ts`: 9 tests on `users`, `sessions`, `password_resets` |
| S1-10 | Pass | Mutation checks: disabling RLS on `sessions` → 4 tests fail; dropping the `password_resets` policy → 3 fail; adding a table `probe (user_id uuid)` without RLS → 3 fail; all pass again after restoring |
| S1-11 | Pass | Adding `import type { SystemDb } from '../../platform/db-system.ts'` to `identity/repo.ts` → `pnpm boundaries` fails with `system-db`; reverted |
| S1-12 | Pass | `assertRlsEnforced` accepts `pa_app`, rejects the owner and `pa_system` |
| S1-13 | Pass | iPhone 13 viewport: [register](s1-web-register.png), [home](s1-web-home.png); wrong password shows "账号或密码不正确。"; reset → login with new password; reused link shows the "invalid or used" message. The first run found a bug: a reset link opened in an already-open tab only changes the fragment and the page ignored it; fixed with a `hashchange` listener and re-run |
| S1-14 | Pass | `grep -ciE "password|13900001111|pa_session=|<invite code>"` on the api log after the run: 0 |

`pnpm check`: Biome clean (61 files), strict type check in all three packages, boundaries ok (30 files), 72 tests pass (domain 23, server 49). `pnpm db:migrate` twice in a row: ok. `pnpm --filter @pa/web build`: ok. `docker compose config` with the new variables: ok.

Not verified: first GitHub Actions run with the new env variables; Docker image build and container run (no Docker daemon here, same as S0).

Known limitations:

- Rate-limit counters are in memory in the single api process and reset on restart. Enough for the pilot; move to a shared store if the api ever runs as more than one process.
- The job queue (pg-boss) still connects as the table owner because it creates tables per queue. Revisit before S7 deployment.
- `req.ip` is the direct peer. Behind Caddy in S7, set Fastify `trustProxy` so per-IP limits see the real client.
- `@node-rs/argon2` exports its algorithm enum as an ambient const enum, which `verbatimModuleSyntax` forbids; the code uses the numeric value `2` (Argon2id), checked by the stored-hash test.
