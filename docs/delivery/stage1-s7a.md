# S7a · Cloud deployment (Hong Kong VM)

> Language: English. Decision: [ADR 0021](../decisions/0021-pilot-host-self-managed-hong-kong-vm.md). Status: **in progress** (2026-11-06). Deployed on a Hong Kong VM at https://47-86-29-96.sslip.io. **Verified from a phone (21:41):** registration with an invite code, a pasted notice turned into a correct proposal by the real model, confirmation, task on the dashboard, usage counter. **Not yet verified:** backups and a restore, image upload and scanned PDF in the container, the 60 s Corepack download on first admin command, DR01 phone-speed measurements.

## Done in the repository (2026-11-06)

| Item | Where | Evidence |
| --- | --- | --- |
| `TRUST_PROXY` setting, on in Compose | `config.ts`, `app.ts`, `compose.yaml` | typecheck, 98 server tests pass |
| Model defaults from N09 (`deepseek-v4.1-flash`, `qwen3.8-omni-flash`, `enable_thinking:false`) | `config.ts`, `.env.example`, `compose.yaml` | not run against the model here |
| Caddy proxy: HTTPS, serves the web app, forwards `/api`; api no longer published on the host | `deploy/Caddyfile`, `compose.yaml` | `docker compose config` parses; **never run** |
| Image build in CI | `.github/workflows/check.yml` | first CI run pending |
| Deploy and backup scripts | `deploy/deploy.sh`, `deploy/backup.sh` | **never run** |

## Steps on the host (owner)

1. On the Alibaba Cloud Hong Kong instance (not the Hermes VM): install Docker, open ports 80 and 443 in the security group.
2. `git clone` the repository; copy `deploy/.env.example` to `deploy/.env`; fill in passwords, `SITE_ADDRESS` (for example `<public-ip>.sslip.io`), `PUBLIC_BASE_URL` and `MODEL_API_KEY`.
3. Run `./deploy/deploy.sh`.
4. Create an invite code with the admin CLI, register on a phone, run the happy path.
5. Add `deploy/backup.sh` to cron; restore one backup into a scratch database once.

## Updating the running host (added 2026-11-09)

**The cloud agent cannot do this step:** SSH on the host is open only to the owner's IP and Alibaba's console range, and the repository is private, so the host cannot `git pull`. The owner runs it, from Alibaba Cloud Workbench (browser) or from the Mac.

1. **Back up first.** In the deploy folder (the one holding `deploy/.env`; find it with `ls -d ~/*/deploy/.env`): `./deploy/backup.sh`, then `ls -la ~/backups`.
2. **Upload the code.** Make an archive of `main` (`git archive --format=tar.gz -o pa.tar.gz origin/main`), upload it, and extract it over the deploy folder: `tar xzf pa.tar.gz -C <deploy folder>`. The archive has no `deploy/.env`, so the secrets stay.
3. **Fill new settings** in `deploy/.env` (`nano deploy/.env`); empty means the feature is off:
   - `WEB_SEARCH_API_KEY`: a DeepSeek key (web search, ADR 0025).
   - `LUCKIN_MCP_TOKEN`, `LUCKIN_LOCATION`, `LUCKIN_USER_IDS`: see [LK01, "How the owner turns it on"](../experiments/LK01-luckin-mcp-order.md). The user id: `docker compose -f deploy/compose.yaml --env-file deploy/.env exec postgres psql -U pa -c "select id, login_identifier from users"`.
   - Replace `MODEL_API_KEY` (the old one was shown in a screenshot, plan item A1).
4. **Restart:** `./deploy/deploy.sh`. The `migrate` service applies new migrations on start (0004 Luckin orders, 0005 goals and events, 0006 memories).
5. **Check:** `docker compose -f deploy/compose.yaml --env-file deploy/.env ps` shows `migrate` exited 0 and the other four up; `... logs migrate | tail` ends with "migrations applied".

## Still open

Encrypted volume for uploads (ADR 0017), budget-breaker alert visibility, one-container limit for the in-memory rate limits (run exactly one `api`), model price check, DR01 phone measurements, ICP/registration questions (N05).
