# Hermes trusted portal · local E07 experiment

Recorded 2026-10-31. This directory contains the local two-account product-entry experiment. Results and pending acceptance: [delivery](../../docs/delivery/hermes-reuse-spike.md#e07--local-trusted-portal-and-mobile-layout) and [experiment](../../docs/experiments/Hermes-reuse.md#e07-implementation-and-observed-results).

It is separate from the [owner-only native cloud dashboard](../../docs/delivery/hermes-cloud.md). The local experiment uses E05's fixed Hermes revision `92213f976785c3582502d84495cb4e5aad5833c8`; tests do not automatically transfer to the cloud installation.

## Components

- `server.py`: invited activation, salted scrypt password hashes, expiring server-side sessions, CSRF/Origin/Host checks, stable user UUID → fixed tenant mapping, owned conversations and durable request admission.
- `calendar_connection.py`: prepared Google Web OAuth with PKCE, owner/session-bound single-use state, exact Calendar read-only scopes and private per-owner token storage. Local disconnect removes local access and pending authorization attempts. Google-side revocation is a separate action and acceptance check.
- `index.html`, `app.js`, `style.css`: responsive login/chat/history/connection interface. Content is rendered as text. No attachment upload support yet.
- `check.py`: 11 HTTP/concurrency/persistence/OAuth behavior tests using synthetic data. OAuth responses and agent transport are mocked; no real provider calls.

## Local checks

Run from the repository root with Python 3 (standard library only):

```sh
python3 scripts/hermes-portal/check.py
python3 -m py_compile scripts/hermes-portal/server.py scripts/hermes-portal/calendar_connection.py scripts/hermes-portal/check.py
node --check scripts/hermes-portal/app.js
git diff --check
```

The E07 runtime checks already consumed two model requests: local budget is 48/50. Tests above do not consume model requests. Do not reset the model proxy counter or run unbounded live chats.

## Private configuration and startup

Store configuration and state outside tenant mounts, under ignored `private/`, with directory mode 0700 and file mode 0600. A configuration contains `tenants`, mapping operator-selected names to fixed loopback `url` and private `env_file` paths. The env file is read only by the trusted portal for its `API_SERVER_KEY`. Browser requests cannot choose these values.

Example structure (replace placeholder paths locally; never insert actual key values in this README):

```json
{
  "tenants": {
    "a": {"url": "http://127.0.0.1:9152", "env_file": "/absolute/private/path/a/.env"},
    "b": {"url": "http://127.0.0.1:9153", "env_file": "/absolute/private/path/b/.env"}
  }
}
```

Observed E07 QA startup used the existing private configuration and synthetic accounts:

```sh
python3 scripts/hermes-portal/server.py \
  --config private/hermes-portal/config.json \
  --state private/hermes-portal-qa \
  --port 9171
```

The listener binds only to `127.0.0.1`. `http://127.0.0.1:9171` was verified on 2026-10-30; continued availability is not guaranteed. Current A/B homes and accounts are QA fixtures. Do not hand them to actual users or expose this QA entry publicly.

For a clean, preconfigured tenant, operator-side `--invite TENANT` creates a 24-hour single-use invitation in a private JSON file. One tenant can belong to only one account. Invitation material must not be pasted into chat, logs, Git, or a model prompt. Actual users set their own passwords; do not reuse synthetic passwords for real accounts. No friend invitation has been sent.

## Web OAuth and deployment prerequisites

Use `--google-web-client /absolute/private/web-client.json` only with a Google **Web application** client JSON of mode 0600 and the exact registered redirect URI. The E06 Desktop client and founder token are not imported. For a configured client the UI supports connect, read calendar count and disconnect; without it the UI displays setup required.

An eventual trusted HTTPS reverse proxy can use `--origin https://your-portal-host` while the backend stays loopback-only. It must preserve the exact configured Host, keep the backend port private, and avoid logging callback query strings, credentials or request bodies. The HTTPS origin enables Secure cookies; cookies also use HttpOnly and SameSite=Lax to support the Google top-level callback. State is additionally bound to the authenticated session and every ordinary POST checks Origin and CSRF.

This deployment path is **prepared, not cloud-accepted**. Real Web OAuth consent/refresh/disconnect/reconnect/revocation remain untested. The portal vault is not yet wired to a per-tenant Hermes MCP bridge. Only synthetic protocol tests cover these new paths. Reference: [Google Web server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), checked 2026-10-30.

## Operational limits

One trusted portal process owns each SQLite state directory; startup acquires a local process lock. Invitations can be prepared without marking running turns interrupted. A restarted server marks formerly running requests `needs_review`; incomplete/upstream-failed requests are not automatically retried, and further sends by that owner are blocked pending operator investigation. No operator reconciliation UI or automated recovery is implemented.

The portal owns only its own conversation API. It exposes no generic upstream proxy, raw runtime session API, file download, task-management API or memory-management API. Conversation-isolation checks do not establish product-wide ownership for endpoints not yet implemented. Account rename/recovery is also pending.

Physical Android/iPhone input and upload testing, real friend activation/connection, cloud multi-user routing, backup/restore, production capacity, external notification delivery and Luckin transactions remain separate gates. Stop only the portal's recorded process when cleaning up; preserve other experimental or cloud services and their counters.
