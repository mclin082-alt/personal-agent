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

## Still open

Encrypted volume for uploads (ADR 0017), budget-breaker alert visibility, one-container limit for the in-memory rate limits (run exactly one `api`), model price check, DR01 phone measurements, ICP/registration questions (N05).
