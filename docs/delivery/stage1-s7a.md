# S7a · Cloud deployment (Hong Kong VM)

> Language: English. Decision: [ADR 0021](../decisions/0021-pilot-host-self-managed-hong-kong-vm.md). Status: **in progress** (2026-11-06). Deployed on a Hong Kong VM at https://47-86-29-96.sslip.io. **Verified from a phone (21:41):** registration with an invite code, a pasted notice turned into a correct proposal by the real model, confirmation, task on the dashboard, usage counter. **Not yet verified:** backups and a restore, image upload and scanned PDF in the container, the 60 s Corepack download on first admin command, DR01 phone-speed measurements.

## Server command cheat sheet (added 2026-11-12)

**This is the owner's one place to look up server commands.** Run them on the host, in the deploy folder (`cd ~/personal-agent`), in the real shell, not in Workbench's AI input box. Every admin command starts with the same prefix:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec api pnpm admin <command>
```

| What you want | `<command>` | Notes |
| --- | --- | --- |
| **Test accounts for yourself** | `invite --count 3 --by "owner test"` | Prints 3 single-use codes, valid 14 days (`--days N`, up to 90). Shown once only; the server keeps just a hash. `stats` counts them under "owner test", apart from real users |
| Public sign-up code for a post | `signup-code create <CODE> --cap 100 --by "xhs post N"` | One code, up to 100 accounts |
| Uses per public code | `signup-code list` | used / cap / on, off, full or expired |
| Stop a public code | `signup-code off <CODE>` (or `off --all`) | New sign-ups with it are refused |
| Daily look | `stats` | Health, sign-ups per code, activity, failures, cost |
| Model use per account | `usage` | |
| More use for a student | `reset-card <phone or email>` | |
| Password reset link | `reset <phone or email>` | Single use, 60 min |
| Delete an account | `delete-user <phone or email> --yes` | All its data and files |

`../../.env not found. Continuing without it.` is harmless: in the container, settings come from `deploy/.env` through Compose.

**Where the codes go:** keep the codes themselves in your password manager or Feishu, never in this repository. Test codes made on 2026-11-12: 3, expire 2026-11-26.

Other host commands: status `docker compose -f deploy/compose.yaml --env-file deploy/.env ps`; worker log `... logs --tail 100 worker`; restart worker `... restart worker`; backup `./deploy/backup.sh`; **update the code: `~/personal-agent/deploy/update.sh`** (see "Updating the running host"); undo the last update `~/personal-agent/deploy/update.sh --rollback`.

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

## Updating the running host (added 2026-11-09; one command since 2026-11-12, B12)

**One command (B12, `deploy/update.sh`).** The agent sends a code package `pa-<date>-<commit>.tar.gz` (made with `pnpm pack:host`, committed files only, never `deploy/.env`). The owner:

1. Uploads it to the home folder on the host (Workbench: file upload; it lands in `~`).
2. Runs, in the real shell:

```bash
~/personal-agent/deploy/update.sh
```

**The very first time only** (the host's code is older than the script), take the script out of the package first:

```bash
cd ~/personal-agent && tar xzf ~/pa-*.tar.gz deploy/update.sh && ./deploy/update.sh
```

This works only when one package is in `~`: with several, `tar` reads the others as file names and stops ("Not found in archive", 2026-11-16). Since the package of 2026-11-17, a successful update deletes the older `pa-*.tar.gz` and keeps the one just installed (rollback uses `~/personal-agent.prev`, not a package).

What it does, in six numbered steps with Chinese messages: (1) checks Docker, disk space and that the package is whole and ours; (2) runs `deploy/backup.sh`; (3) unpacks into `~/personal-agent.new` while the site keeps running; (4) checks `deploy/.env` (line format, Windows line ends, required settings; adds settings new in this version with their example defaults, empty = off; asks only for what is missing, the model key typed hidden; values are never printed); (5) swaps folders (old code kept in `~/personal-agent.prev`), builds, restarts; (6) waits until all four services run, the database answers and the new worker has reported, and the home page loads. If the build fails it puts the old folder back and the old version keeps running. If the start or the check fails it offers to roll back. Log: `~/backups/update-logs/`. Undo: `~/personal-agent/deploy/update.sh --rollback` (code only; the database keeps new tables, which old code ignores). The database is not rolled back automatically; a restore uses the backup from step 2.

Status: tested with a fake Docker (`bash scripts/pack-host/update.test.sh`, 29 checks); **first real host run passed 2026-11-12 17:30** (all six steps, 1 minute, version 583543b; the old version showed as 未知 because it had no `deploy/VERSION`). The hand steps below stay as the fallback.

### By hand (fallback)

**The cloud agent cannot do this step:** SSH on the host is open only to the owner's IP and Alibaba's console range, and the repository is private, so the host cannot `git pull`. The owner runs it, from Alibaba Cloud Workbench (browser) or from the Mac.

1. **Back up first.** In the deploy folder (the one holding `deploy/.env`; find it with `ls -d ~/*/deploy/.env`): `./deploy/backup.sh`, then `ls -la ~/backups`.
2. **Upload the code.** Make an archive of `main` (`git archive --format=tar.gz -o pa.tar.gz origin/main`), upload it, and extract it over the deploy folder: `tar xzf pa.tar.gz -C <deploy folder>`. The archive has no `deploy/.env`, so the secrets stay.
3. **Fill new settings** in `deploy/.env` (`nano deploy/.env`); empty means the feature is off:
   - `WEB_SEARCH_API_KEY`: a DeepSeek key (web search, ADR 0025).
   - `LUCKIN_MCP_TOKEN`, `LUCKIN_LOCATION`, `LUCKIN_USER_IDS`: see [LK01, "How the owner turns it on"](../experiments/LK01-luckin-mcp-order.md). The user id: `docker compose -f deploy/compose.yaml --env-file deploy/.env exec postgres psql -U pa -c "select id, login_identifier from users"`.
   - Replace `MODEL_API_KEY` (the old one was shown in a screenshot, plan item A1).
4. **Restart:** `./deploy/deploy.sh`. The `migrate` service applies new migrations on start (0004 Luckin orders, 0005 goals and events, 0006 memories).
5. **Check:** `docker compose -f deploy/compose.yaml --env-file deploy/.env ps` shows `migrate` exited 0 and the other four up; `... logs migrate | tail` ends with "migrations applied".

## Before the first public post (A1, added 2026-11-11)

Owner runs these on the host, in the deploy folder, in this order. Built and tested locally on 2026-11-11 ([ADR 0029](../decisions/0029-public-signup-code-with-cap.md)); **none run on the host yet.**

1. **Update the host** as in "Updating the running host" above. In `deploy/.env`: replace `MODEL_API_KEY` with the new key, and set `SUPPORT_CONTACT` to how students reach you, e.g. `小红书 @name（私信）` ([ADR 0030](../decisions/0030-reset-cards-and-contact-line.md)). Launch values ([ADR 0032](../decisions/0032-account-deletion-and-launch-safety-values.md)): the monthly budget is ¥300 unless `LLM_MONTHLY_BUDGET_FEN` says otherwise; set `MODEL_PRICE_INPUT_FEN_PER_MTOK` and `MODEL_PRICE_OUTPUT_FEN_PER_MTOK` from the Bailian console (fen per million tokens, the higher of the two models); leave `WECHAT_USER_IDS` empty. `migrate` must report 0008 to 0012 applied. The first build after 2026-11-11 installs a Chinese font for PDF reports, so it takes longer.
2. **Restore drill:** `./deploy/backup.sh`, then `./deploy/restore-check.sh`. It restores the newest backup into a scratch database `pa_restore_check`, compares row counts with live, checks every uploaded file is in the archive, drops the scratch database, and prints `RESULT: PASS` or `FAIL`. Live data is only read.
3. **Nightly backup in cron:** `crontab -l` must show `30 3 * * * <deploy folder>/deploy/backup.sh`; add it with `crontab -e` if missing.
4. **Stays up around the clock:** `systemctl is-enabled docker` must say `enabled` (all services use `restart: unless-stopped`, so they come back after a crash or reboot only if Docker starts at boot). Check `docker compose -f deploy/compose.yaml --env-file deploy/.env ps`.
5. **Create the sign-up code:** `docker compose -f deploy/compose.yaml --env-file deploy/.env exec api pnpm admin signup-code create <CODE> --cap 100 --by "xhs post 1"`. Put `<CODE>` and the site address in the post.
6. **Check from a phone:** sign up with the code, read the notice, send one message, see a reply.
7. **Reset cards:** when someone in the group asks for more use, `... exec api pnpm admin reset-card <their phone or email>`. `... exec api pnpm admin usage` shows cards given per account.
8. **Watch and stop:** `... exec api pnpm admin signup-code list` (used / cap per code); stop new sign-ups with `... exec api pnpm admin signup-code off <CODE>` (or `off --all`).
9. **Delete an account on request** (the data notice promises it): `... exec api pnpm admin delete-user <their phone or email> --yes`. Removes the account, all its data and its uploaded files; backups expire on their own after about a week. Without `--yes` it only warns.

## Daily check and crash alert (added 2026-11-11)

[ADR 0033](../decisions/0033-owner-stats-counts-only.md). Available after the next host update (migration 0013 must be applied).

**When to look: twice a day, about 2 minutes each.**

- **Morning, around 9:00:** did anything break overnight? Then check yesterday's sign-ups.
- **Evening, around 21:00:** students use it most in the evening. Check today's activity and cost.
- **Also 30 to 60 minutes after each 小红书 post or group message:** sign-ups arrive in bursts.

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec api pnpm admin stats
```

Read the lines that start with `!!` first:

| Line | Meaning | What to do |
| --- | --- | --- |
| `!! 后台 worker ... 没报到` | The background worker stopped, so messages are saved but not answered | `docker compose ... ps`, then `docker compose ... logs --tail 100 worker`, then `docker compose ... restart worker` |
| `!! 近 7 天失败` | Some messages, model calls or agent runs failed | `docker compose ... logs --tail 200 worker`; send the agent the lines with `warn` or `error` (they hold no student text) |
| `!! 本月模型花费 ... 80%` | Near the monthly budget; at 100% every model call stops | Decide: raise `LLM_MONTHLY_BUDGET_FEN` in `deploy/.env` and restart, or turn off the sign-up code |

**Crash alert (backlog B16). Set it up once, about 10 minutes.** The check must run outside the server: if the server is down, it cannot report itself.

1. Make a free account at an uptime-monitoring service that can push to a phone (for example UptimeRobot) and install its phone app.
2. Add a **keyword** monitor: URL `https://<your site address>/api/healthz`, keyword `"status":"ok"`, alert when the keyword is **missing**, every 5 minutes.
3. Test it once: `docker compose ... stop worker`, wait about 5 minutes for the alert (the health page says `degraded` after 3 minutes), then `docker compose ... start worker`.

When an alert comes:

1. Open the site on the phone. If it does not load, the server or Docker is down: log in to the host and run `docker compose ... ps`. If the host itself does not answer, restart the instance in the Alibaba Cloud console. All services start again on their own (Docker at boot, `restart: unless-stopped`).
2. If the site loads, run `pnpm admin stats` and follow the table above.
3. Write one line in the group if students were affected for more than about 30 minutes.

## Still open

Encrypted volume for uploads (ADR 0017), budget-breaker alert visibility, one-container limit for the in-memory rate limits (run exactly one `api`), model price check, DR01 phone measurements, ICP/registration questions (N05).
