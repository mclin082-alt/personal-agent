# Status Log · 历史进度流水

本文件保存原 README 顶部与「当前状态」节按日期追加的进度条目（2026-11-03 从 README 原样迁出，仅调整相对链接）。条目按原顺序保留，新的在上；单条结论以对应 delivery / experiment 记录为准。

阶段划分与各编号含义见 [项目地图](../project-map.md)；当前任务状态见 [Implementation Plan](implementation-plan.md)。

> **Since 2026-11-05 this file is a digest.** The detailed plan, the time-ordered timeline and the review of each day live in [daily/](daily/README.md). Here, add one short entry per day (template at the bottom of this file) that links to the daily file. Entries from 2026-11-04 and earlier were written per session and stay as they are. Entries are append-only, newest on top.

## 2026-11-18 · Network down most of the day; bet standard set; screening voided

**中文摘要：** 网络坏了一天；晚上定了选 bet 的标准，筛选作废明天重做。你要做：明天判 bet。
**Done:** "Rule: how we pick a bet" on Feishu (https://jcn6q1v5652h.feishu.cn/wiki/Av0lwGL4qiLyrUk20XEcV7mInou); AGENTS.md rule "answer first, act on a go"; 11-17 record and review. Day: [daily/2026-11-18.md](daily/2026-11-18.md), [daily/2026-11-17.md](daily/2026-11-17.md)

## 2026-11-16 · Calendar redesign designed, built and released in one day; device check passed; post 03 text waiting

**中文摘要：** 日历改版（对话里写的事项直接进日历、按天显示、可撤销；「待办」页就是日历）当天设计、确认、做完并上了服务器，iPad 六步检查全过；「准点」提醒修好，换了新模型，加了版本号。你要做：确认小红书 post 03 第四版文案；在 iPhone 上测一次通知；11-19 判 bet（通知太弱 B26 一起看）。
**Done:** ADR 0039 accepted; N17 built and on the host (c0ab977) ([record](n17-calendar.md)); owner's 6-step iPad check passed; model `deepseek-v4.1-flash-1017`, output cap 2,500; version number and update bar; reminder-channel research; memory proposal written (waiting); post 03 text, fourth version (waiting). Day: [daily/2026-11-16.md](daily/2026-11-16.md)
**Evidence:** `pnpm check` passes; N17 owner-test simulation; screen check at four widths; real-model regression 9, 7, 8, 9 of 9 before the cap was raised, every run passing after; update-script test 30 checks; owner's device check on iPad.
**Not done / blocked:** notifications never tested on an iPhone; feedback B22 to B27 (later round); post 03 not posted; outward: warm-up only reported.

## 2026-11-14 · Chat round 2 built; Feishu and design documents reorganized; outward 0

**中文摘要：** chat round 2 和「不注册先试 3 条」都做完，还没上服务器；飞书和 repo 设计文档按新结构整理完；对外为零。你要做：下次更新服务器后做手机验收，再发 post 03。
**Done:** chat round 2 ([record](chat-r2.md)); guest trial ([ADR 0038](../decisions/0038-guest-trial-before-sign-up.md), [record](guest-trial.md)); ADR 0037 (Feishu by PM question, design in agent / features / platform, tools table checked by `pnpm check`); chat regression set rule; positioning decided; post 03 drafted. Day: [daily/2026-11-14.md](daily/2026-11-14.md)

## 2026-11-13 · Bet changed to remember and remind; notifications live on iPad; outward 0

**中文摘要：** 赌注换成「记住 + 按时提醒」，提醒做到第 2 版并在 iPad 上测通；对外为零。你要做：明天先对外；给 agent 环境一个能用的 DeepSeek key。
**Done:** bet changed (planning and B19 parked); RM01 C passed; notifications round 1 and round 2 on the host and accepted on iPad ([ADR 0035](../decisions/0035-web-push-notifications-for-home-screen-app.md)). New rules: document first; releases every 2–3 days; agent tests before the owner; posts every 2 days. Day: [daily/2026-11-13.md](daily/2026-11-13.md)
**Evidence:** `pnpm check` passes; round-2 owner test as a simulation; owner's iPad tests 20:55 and 22:15–22:20.
**Not done / blocked:** outward 0; B21 (hand-added task missed once); no iPhone yet; real-model tests here (DeepSeek key rejected).
**Next:** outward first on 11-14; post 03 (forgetting) on 11-15; B21.

## 2026-11-12 · First real user; B17 fixed; all live; one-week candidate bet
**中文摘要：** 第一个真实用户聊上了，B17 修好；下午的改动用一键更新上了服务器。晚上定了本周 candidate bet：帮人做计划（先测考试倒计时），11-19 判断。你要做：B19 开不开工、发第 2 帖。
**Done:** B17 on the host; feedback in one Feishu table ([ADR 0034](../decisions/0034-feedback-and-competitors-in-feishu.md)); B13, B02 About me, B05, example goals, Chinese labels; B12 `deploy/update.sh`, first host run passed; B19 prompt fix live; post 02 drafted. Day: [daily/2026-11-12.md](daily/2026-11-12.md)
**Evidence:** `pnpm check` passes (209 server tests with a local database); two host updates passed; owner's phone and laptop tests.
**Not done / blocked:** B19 weekend hours still wrong; B11 (needs Muse screenshots).
**Next:** candidate bet 11-13 to 11-19 (planning for people); B19 with code checking the hours, if the owner says go; post 02.

## 2026-11-11 · A1 passed on the host; first 小红书 post live
**中文摘要：** 上线门槛过了，小红书第一帖 21:30 发出，3 个注册但都不是大学生。你要做：确认 DeepSeek / 瑞幸 key 已换，改帖子标题正文，设宕机提醒。
**Done:** A1 on the host with the owner (restore drill PASS, backup cron, sign-up code capped at 100, live phone test); first 小红书 post; WeChat channel S6 ([ADR 0031](../decisions/0031-wechat-channel-per-student-connection.md)), Libraries reports (B10), computer layout; delete-user, WeChat allowlist, ¥300 budget ([ADR 0032](../decisions/0032-account-deletion-and-launch-safety-values.md)); `pnpm admin stats` ([ADR 0033](../decisions/0033-owner-stats-counts-only.md)). Day: [daily/2026-11-11.md](daily/2026-11-11.md).
**Evidence:** `pnpm check` passes; restore drill `RESULT: PASS` on the host; owner's phone test at about 21:30 passed after two understanding fixes. WeChat tested against a pretend server only; reports not run with the real model.
**Not done / blocked:** candidate team list, A2, idea card; DeepSeek / Luckin key replacement and Docker at boot unconfirmed; stats command not on the host.
**Next:** [daily/2026-11-12.md](daily/2026-11-12.md): B12 one-command update, B11 colours, B13.

## 2026-11-10 · Direction rethink and runtime step 1; A1 still not started
**中文摘要：** 想清楚了「把事办成」这条线并做了 runtime 第一步；对外卡在团队池只有两个，A1 没做。你要做：换新 model key，明天先 A1，再发小红书第一帖。
**Done:** "getting things done" thinking (four Feishu pages), errand test of two competitors, [ADR 0028](../decisions/0028-own-agent-runtime-shared-brain-per-task-hands.md) with research and design, runtime step 1 on `main`. Day: [daily/2026-11-10.md](daily/2026-11-10.md).
**Evidence:** runtime tests pass against a scripted model only; the DeepSeek key on the cloud environment is rejected, so no real-model run.
**Not done / blocked:** A1, A2, idea card. Outward: one post; both teams on the list used for this week.
**Next:** [daily/2026-11-11.md](daily/2026-11-11.md): add teams to the list, A1, first 小红书 post.

## 2026-11-09 · Four features deployed in one evening; A1/A2 not started
**中文摘要：** 瑞幸下单、Goals + 日历、联网搜索、咖啡 memory 都上线了（前两个已在手机验收）；本周计划里的 A1/A2 还没动，明天接上。你要做：给瑞幸真实下单准备新 token，并决定本周先做 A1/A2 还是 B 反馈项。
**Done:** LK01 Luckin order through the official MCP (preview card, one-tap confirm) and LK01-E03 coffee memory; Goals plus calendar appointments ([ADR 0024](../decisions/0024-goals-and-calendar-events.md)); web search on DeepSeek ([ADR 0025](../decisions/0025-web-search-via-deepseek.md)); all deployed to the Hong Kong host; acceptance record and backlog B01 to B09. Day: [daily/2026-11-09.md](daily/2026-11-09.md).
**Evidence:** 213 tests pass; phone acceptance of web search and Goals with screenshots; Luckin read-only calls against the real service. No real Luckin order yet; restore not tested.
**Not done / blocked:** A1 (key replacement, restore drill, data notice), A2 (README plus demo link), blog plus idea card.
**Next:** [daily/2026-11-10.md](daily/2026-11-10.md): outward quota, then A2, then A1.

## 2026-11-08 · Freeze replaced by "outward quota first"; W2 week plan
**中文摘要：** 冻结结束，改为每天先完成对外配额再做 repo（ADR 0023）；写了第二周计划。你不需要做什么。
**Done:** Week review; [ADR 0023](../decisions/0023-outward-first-daily-quota.md) replaces the freeze of ADR 0019 with a daily outward quota first; link rule in AGENTS.md; W2 week plan (Feishu, repository part in [daily/2026-11-09.md](daily/2026-11-09.md)). Day: [daily/2026-11-08.md](daily/2026-11-08.md) (Review written 2026-11-09).
**Evidence:** Documents only; no code run.
**Not done / blocked:** One-page README and demo link (now A2 in W2).
**Next:** [daily/2026-11-09.md](daily/2026-11-09.md).

## 2026-11-07 · Freeze lifted for the Muse-style UI; chat input paused
**Done:** Second freeze exemption (owner decision, no outside signal, no budget): Muse-style web UI (icon tab bar, Settings, Tasks with list, month and day views, sample Ideas and Library), designs [ui-muse-style](../design/features/ui.md) and [chat-input](../design/features/chat.md), tool calling for typed chat with a weather pilot, [ADR 0022](../decisions/0022-token-based-usage-limits.md) token-based limits. Paused by the owner. 11-06 addendum: first real end-to-end use on the Hong Kong host ([ADR 0021](../decisions/0021-pilot-host-self-managed-hong-kong-vm.md)). Day: [daily/2026-11-07.md](daily/2026-11-07.md).
**Evidence:** Lint and typecheck pass; 111 server tests pass with a local Postgres. No real model, no real-browser check on the server.
**Not done / blocked:** One-page README and public cleanup (the packaging items); S7a backup and restore, model key rotation; UI budget and stop line.
**Next:** [daily/2026-11-08.md](daily/2026-11-08.md): weekly review sets the UI budget or closes it.

## 2026-11-06 · Repository frozen to packaging; three homes for notes
**Done:** [ADR 0019](../decisions/0019-outward-first-four-weeks.md): four weeks (to 2026-12-06) with the repository frozen except for packaging; only outside signals change the plan. [ADR 0020](../decisions/0020-three-homes-feishu-planning-feishu-pa-repo.md) (Accepted, supersedes ADR 0008): Feishu Planning, Feishu Personal Agent and the repository each have one job; personal content stays out of this public repository. Feishu access now works through app credentials held as environment variables (read and write tested). Day: [daily/2026-11-06.md](daily/2026-11-06.md).
**Evidence:** Feishu API read and write calls on 2026-11-06; no code run.
**Not done / blocked:** DR01, S7a, N11, N12 paused, not changed. Open for the owner: credentials possibly left on two Feishu pages, one career page to move out of the Personal Agent subtree.
**Next:** [daily/2026-11-06.md](daily/2026-11-06.md).

## 2026-11-05 · Day digest (Muse standard, ADR 0018, interface inventory)
**Done:** Answered the owner's question "why not copy Muse and then find scenarios": wrote the [Muse standard](../product/muse-standard.md) (K1–K7); decided [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md) (cloud-resident agent, act through interfaces, no screen operation; first release unchanged); closed [MU01](../experiments/MU01-muse-clone-reuse.md) with the route shelved; N11 interface inventory, two passes plus Luckin's official platform read first-hand ([research](../research/china-service-agent-interfaces.md)); defined N12.
**Evidence:** Desk reviews and press only; nothing was run. Details in [daily/2026-11-05.md](daily/2026-11-05.md).
**Not done / blocked:** DR01, S7a (planned, not started); N11 remainder (Luckin agreement, DiDi, Feishu, Meituan food delivery, parcels); carried items (Alibaba Cloud check, Lark credential rotation, ADR 0008, repository visibility).
**Next:** N12 per-user cloud environment survey, in a new conversation; then DR01 and S7a.
**Addendum (evening):** N12 first pass done and stopped by the owner: [survey](../research/per-user-environment-survey-2026-11.md) (Manus sandbox posts and China sandbox prices read first-hand; choice by task type in section 8) and [PE01](../experiments/PE01-per-user-environment.md)-E01 (timer wake of a sleeping per-user container, passed on Docker). Proposal not adopted, no ADR. Next when resumed: PE01-E02, rent a sandbox trial (Tencent Agent Runtime, PPIO), owner opens the account.

## 2026-11-04 · Day digest (S1–S4 built, first real-model evaluation)
**Done:** Cost model and usage limits decided (ADR 0014); one plan view and database-level isolation (ADR 0015); Web phase without reminders (ADR 0016); S1 to S4 built locally with a mock model; N09: first real-model evaluation 21/21 after switching "thinking" off; price estimated; deployment-region experiment DR01 written; plan reordered (N09 → S7a → S5 → S6 → S7b). Full time-ordered account: [daily/2026-11-04.md](daily/2026-11-04.md).
**Evidence:** Per-session entries below; test counts and eval numbers are in the daily file and the step records.
**Not done / blocked:** Alibaba Cloud instance and cost check, Lark credential rotation, ADR 0008; real WeChat messages and the Bailian price (before the pilot).
**Tomorrow:** [daily/2026-11-05.md](daily/2026-11-05.md): region decision (DR01), then S7a cloud deployment.

## 2026-11-04 · Wrap-up of the N09 session
**Done:** Closed the session. Updated the S2 and S3 records and the plan rows, which still said the real model call was unverified: text extraction and image / scanned-PDF extraction now passed on invented samples in N09; the full app flow with a real model, and real-world accuracy, are still untested. Branch `claude/great-maxwell-idskmn` (4 commits ahead of `main`) is pushed; `main` is unchanged and a fast-forward merge is possible. Scanned the tracked files for keys: none found. Noted that the repository is **Public** and older docs contain two server public IPs and a `sslip.io` chat hostname.
**Evidence:** `git` state and a pattern scan of tracked files (keys, IP addresses, e-mails, phone numbers).
**Not done / blocked:** Merge to `main` (waits for the owner); decision on repository visibility; DR01, model route and Bailian price, N05, ADR 0008, Lark credential rotation.
**Tomorrow:**
1. ▶ Owner: decide the model route and read the Bailian price; check the Alibaba Cloud instances (read-only) for DR01

## 2026-11-04 · Model price estimated
**Done:** The owner pasted DeepSeek's own price list and asked for the price to be handled, with the image cost estimated by the agent. Wrote the [model pricing note](../research/model-pricing-2026-11-04.md): at an assumed ¥7.2 per US$ and peak price, a text message costs about 0.23 fen, a screenshot 0.34 fen (vision price estimated), a 2-page scanned PDF 0.62 fen; a student at the cap costs at most about ¥0.5–1.3 a month. The cost model in architecture §15 assumed about 5× more tokens per message and was revised (1,000 users: model calls about ¥100–300 a month, technical total about ¥450–1,050). N09 record and plan updated.
**Evidence:** The price list is the owner's paste (the agent could not open the site); tokens are measured totals from N09 result files, the input / output split is estimated.
**Not done / blocked:** The price we pay through Bailian has not been seen, and DeepSeek's own price applies only if we call its API directly (different account, USD balance, thinking on by default with a different switch). The vision model's price is unknown. `MODEL_PRICE_*` defaults unchanged. The exchange rate is an assumption.
**Tomorrow:**
1. ▶ Owner decides the model route and reads the Bailian console price; owner checks the Alibaba Cloud instances (read-only) for DR01

## 2026-11-04 · N09 latency measured; region experiment DR01 written
**Done:** Owner ran `pnpm eval` a fourth time with per-call timing: 21/21, median 1.2 s, p90 2.7 s, max 3.7 s (DeepSeek text 0.9–1.5 s, omni vision 2.4–3.7 s); the 30 s timeout stays. Wrote experiment [DR01](../experiments/DR01-deployment-region.md) for the deployment region (Hong Kong candidate, mainland fallback) with success, stop and spending conditions, and registered it in the project map. Reordered Now: instance check first, then DR01, N05 in parallel.
**Evidence:** Owner-pasted eval output. DR01 is a plan only; nothing measured.
**Not done / blocked:** Model prices: the owner gave DeepSeek's own price page, but calls go through Bailian, so the Bailian console price applies; the agent could not open the page (host not allowed). Instance check needs the owner's console access.
**Tomorrow:**
1. ▶ Owner checks the existing Alibaba Cloud instances and their cost (read-only)

## 2026-11-04 · N09 eval run with a real model; real messages deferred
**Done:** Merged `origin/main` into the branch (it was stale). Prepared N09 tooling (`pnpm model:check`, `MODEL_EXTRA_BODY`, nine WeChat-shaped samples w01–w09, per-call timing in `pnpm eval`). The owner ran `pnpm eval` in a GitHub Codespace with their own key (the agent container cannot reach DashScope): run 1 `qwen3.8-max-0902` 17/21 with four 30 s timeouts; run 2 with `MODEL_EXTRA_BODY={"enable_thinking":false}` 21/21 and 45–60% fewer tokens on text calls; run 3 `deepseek-v4.1-flash` (text) + `qwen3.8-omni-flash` (vision) 21/21. Vision on the omni model works for screenshots and scanned PDFs (S3-10 met on invented samples). Found and fixed a gap: `deploy/compose.yaml` did not pass `MODEL_EXTRA_BODY` or `MODEL_BASE_URL` to the containers. Details: [stage1-n09.md](stage1-n09.md).
**Evidence:** Owner-pasted `pnpm eval` tables and token counts from the three result files. Lint, typecheck and boundaries pass; 36 unit tests pass; the 7 database test files cannot run in the agent container (no PostgreSQL) and fail the same without these changes. Compose file parsed as YAML only (no Docker here).
**Not done / blocked:** Real WeChat messages (N09-2) not tested; the owner has none to hand and chose to do it before launch. Prices unchecked (free quotas hide cost). Latency never measured; the timeout cause is likely, not proven. Config defaults still name `qwen3.8-flash` / `qwen3-vl-plus`. Region decision, ADR 0008, Alibaba Cloud cost check and Lark credential rotation still pending.
**Tomorrow:**
1. ▶ Confirm the deployment region (Hong Kong staging recommended) and start N05 compliance advice
2. Run `pnpm eval` once more for latency numbers

## 2026-11-04 · Plan reordered: happy path first, then deployment
**Done:** The owner chose a new order: first a real-model happy path (paste real WeChat messages, get proposals, confirm, see the to-do list), then deployment pulled forward, then S5, S6 and the rest. The implementation plan now has N09 (real-model happy path, owner runs it in a separate chat), S7 split into S7a (cloud deployment) and S7b (deletion, privacy notice, pilot metrics), and the order N09 → S7a → S5 → S6 → S7b. Added a "Carried-over items" table to the plan: 30 things later steps depend on that were only in code or chat (model names and parameters, key and endpoint region, WeChat-copied text shape, missing Caddy and web serving, Docker image never built, backups, trustProxy, follow-up clock, free-text replies, WeChat credential key, deletion and files, retention, pilot metrics, provider disclosure). Architecture §12 and §13 synced (design questions 5–8). Checked one happy-path risk with a test: an 8 MB image and four images totalling 32 MB upload fine.
**Evidence:** Docs only, plus one throwaway upload test (removed). No product code changed.
**Not done / blocked:** Region decision pending; N09 not run yet; ADR 0008, Alibaba Cloud cost check and Lark credential rotation still pending.
**Tomorrow:**
1. ▶ N09: owner runs the happy path with a real key; the agent adds WeChat-format samples and fixes findings
2. Decide the deployment region; start N05 compliance advice
3. Check the running Alibaba Cloud instances and their cost (read-only)
4. Rotate the credentials that may be exposed on a Lark page (owner does this)

## 2026-11-04 · S4 dashboard and calendar; ADR 0016 merged
**Done:** Merged the owner's ADR 0016 branch (Web phase without reminders) and renumbered the S3 file-type ADR to [ADR 0017](../decisions/0017-s3-upload-file-types.md). Built N04 · S4 ([record](stage1-s4.md)): `/api/dashboard` (overdue / today / upcoming / no deadline in Shanghai days, proposals to confirm, follow-ups, recently done) and `/api/calendar`; web home page in a Reminders-like list style with summary cards and tick-to-complete with undo, a Calendar-like month view with dots and a day list. No reminders, per ADR 0016.
**Evidence:** `pnpm check` passes (142 tests: domain 46, server 96); live run with api + worker + mock model on an iPhone 13 viewport with the real clock; one calendar layout bug found and fixed; logs clean.
**Not done / blocked:** Real-model checks deferred by the owner until the MVP works end to end. Owner reports the GitHub Actions run is green.
**Tomorrow:**
1. ▶ N04 · S5: follow-up question after the deadline, answer handling, auto-archive
2. Check the running Alibaba Cloud instances and their cost (read-only)
3. Rotate the credentials that may be exposed on a Lark page (owner does this)

## 2026-11-04 · S3 image and PDF upload, evaluation set
**Done:** Recorded the user's file-type decision as [ADR 0017](../decisions/0017-s3-upload-file-types.md) (images and PDF up to 5 pages; other types rejected with a clear message) and updated PRD F02, the S3 row and architecture §7. Built N04 · S3 ([record](stage1-s3.md)): multipart upload, type detection by content, images re-encoded without metadata, text PDFs read as text, scanned PDFs as page images, separate text and vision models, 4-image cap with a note for skipped pages, owner-only attachment download, dedup including file contents, web file picker and thumbnails; 12 synthetic samples with a generator and `pnpm eval`.
**Evidence:** `pnpm check` passes (132 tests: domain 42, server 90); `pnpm eval --dry` built all 12 inputs; live run with api + worker + mock model on an iPhone 13 viewport (screenshot → vision model, PDF → text model, docx refused in browser and on the server); logs clean; RLS mutation check on `attachments`.
**Not done / blocked:** No real model call, so no accuracy numbers (DashScope blocked from this container, no key). Native dependencies in the Docker image and the first CI run unverified.
**Tomorrow:**
1. ▶ Owner: put a Qwen key in `.env`, send one real notice, run `pnpm eval`
2. N02 · RM01 parts A, C, D (needed before S4), then N04 · S4
3. Check the first GitHub Actions run
4. Check the running Alibaba Cloud instances and their cost (read-only)
5. Rotate the credentials that may be exposed on a Lark page (owner does this)

## 2026-11-04 · S2 notice to task, with usage limits
**Done:** Built N04 · S2 and N08 ([record](stage1-s2.md)): text messages saved and understood in the worker via the job queue (ids only in payloads); OpenAI-compatible model client (DashScope default) with JSON output, zod validation and one retry; proposals with per-field confidence and a follow-up question; confirm / edit / reject; task list with manual add, edit, done, cancel through the state machine; message- and task-level dedup; per-call metering in `llm_usage`, 15 / day and 50 / week caps, ¥3,000 monthly breaker, `/api/usage` and `pnpm admin usage`; web chat and task pages. Five new user tables, all under RLS.
**Evidence:** `pnpm check` passes (107 tests: domain 38, server 69); live run with api + worker + a local mock model server on an iPhone 13 viewport; logs held no notice text; RLS mutation check on `tasks`. Four bugs found and fixed (text normalization, Chinese whitespace dedup, update title merge, a React effect crash in new Chromium).
**Not done / blocked:** No real Qwen call: DashScope is blocked from this container (proxy 403) and no key was given. First CI run and container run unverified.
**Tomorrow:**
1. ▶ Owner: run one real notice with a Qwen key in `.env`
2. N04 · S3: write the S3 acceptance criteria record, then build it
3. Check the first GitHub Actions run
4. N02 · RM01: list devices for parts A–D with success and stop conditions
5. Check the running Alibaba Cloud instances and their cost (read-only)
6. Rotate the credentials that may be exposed on a Lark page (owner does this)

## 2026-11-04 · S1 identity and database-level isolation built
**Done:** Built N04 · S1 ([record](stage1-s1.md)): invite-only registration, phone or email + password login (argon2id), server-side sessions with HttpOnly / Secure / SameSite=Lax cookies, rate limiting, admin CLI for invite codes and single-use reset links, `REGISTRATION_MODE` config, and minimal web pages. Implemented ADR 0015: `pa_app` / `pa_system` roles, RLS enabled and forced on `users`, `sessions`, `password_resets`, `withUserScope` with `SET LOCAL`, a startup check that refuses an app URL able to bypass RLS, and a boundary rule that only allowlisted files may import the `pa_system` handle. Added the two-user isolation harness (`app/server/test/isolation/`), which discovers user tables and authenticated routes automatically.
**Evidence:** `pnpm check` passes (72 tests: domain 23, server 49) against local PostgreSQL 16; migrations run twice; web build ok; mutation checks show the RLS and boundary tests fail when protection is removed; Playwright run on an iPhone 13 viewport covered register, logout, wrong password, reset link and reuse; the api log held no password, login name, token or invite code. The browser run found and fixed one bug (reset link in an already-open tab).
**Not done / blocked:** First GitHub Actions run (now needs the new `APP_DATABASE_URL` / `SYSTEM_DATABASE_URL`, added to the workflow) and container run unverified. Job queue still connects as the owner role; `trustProxy` for real client IPs is left to S7.
**Tomorrow:**
1. ▶ N04 · S2: write the S2 acceptance criteria record, then build text → extraction → proposal → confirm → task list with N08 usage limits
2. Check the first GitHub Actions run
3. N02 · RM01: list devices for parts A–D with success and stop conditions
4. Check the running Alibaba Cloud instances and their cost (read-only)
5. Rotate the credentials that may be exposed on a Lark page (owner does this)
## 2026-11-04 · Web phase without reminders; RM01 not run
**Done:** User decided the Web phase is a dashboard that sends no reminders; reminders (F07, F08) move to the native App (N07). Recorded as [ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md), which partly supersedes ADR 0011 and keeps the native-App ideas (writing to the phone's Calendar / Reminders; Android-only, opt-in SMS reading for pickup codes; iOS cannot read SMS). [RM01](../experiments/RM01-reminders-and-channels.md) translated to English: A, C, D shelved without running; B not run separately (owner's prior WeChat agent experience; PDF, merged chat history and mini-program cards still unverified, to be recorded during S6). PRD v0.2: F07 / F08 marked deferred, F14 dashboard added, pilot metric on annoying reminders replaced by dashboard usage. Implementation plan: N02 closed, S4 is now dashboard + calendar, idea pool updated. Architecture, project map, ADR 0010 / 0011 status lines and README pointer synced.
**Evidence:** Docs only; no code changed and no checks run. The Web App platform limits cited in ADR 0016 are general knowledge, not tested here.
**Not done / blocked:** S1 not started; first GitHub Actions run of the S0 workflow unchecked; ADR 0008, Alibaba Cloud cost check and Lark credential rotation pending. Architecture diagrams still show reminders (noted in the doc, not redrawn).
**Tomorrow:**
1. ▶ N04 · S1: write the S1 acceptance criteria record, then build invite registration, login, sessions, RLS and isolation tests
2. Check the running Alibaba Cloud instances and their cost (read-only)
3. Rotate the credentials that may be exposed on a Lark page (owner does this)

## 2026-11-04 · One plan view and database-level isolation decided
**Done:** Made the plan structure explicit: one current plan (v0.2); N01–N08 are project tasks; S0–S7 are N04's build steps. Added an S0–S7 status table to the [implementation plan](implementation-plan.md#n04-build-steps-s) and translated its current-plan section to English; architecture §12 now defines order only and points there for status. Corrected the Now list (N03 was still listed first though done). User approved PostgreSQL Row-Level Security: recorded as [ADR 0015](../decisions/0015-database-row-level-security.md) and synced to architecture §5 / §12 / §13, the S0 record, the project map and AGENTS.md.
**Evidence:** Docs only, per the user's instruction; no code changed and no checks run.
**Not done / blocked:** S1 not started; N02 not started; first GitHub Actions run of the S0 workflow still unchecked; ADR 0008, Alibaba Cloud cost check and Lark credential rotation still pending.
**Tomorrow:**
1. ▶ N04 · S1: write the S1 acceptance criteria record, then build invite registration, login, sessions, RLS and isolation tests
2. N02 · RM01: list devices for parts A–D with success and stop conditions
3. Check the running Alibaba Cloud instances and their cost (read-only)
4. Rotate the credentials that may be exposed on a Lark page (owner does this)

## 2026-11-04 · Cost model and usage limits

**Done:** Researched public data on Meta Muse (usage, pricing, outside cost estimates) and Today AI (Shanghai, funding; no public user numbers) in a [research note](../research/personal-agent-scale-and-cost.md); most rows are from search summaries and marked to be verified, because several news hosts could not be fetched from the session. Added a cost model and estimates for 100 / 1,000 / 10,000 users to [Stage 1 architecture §15](../design/platform/architecture.md). User decided on usage limits: [ADR 0014](../decisions/0014-model-usage-limits.md) (Accepted), PRD F13, plan item N08 (built in S2).
**Evidence:** Documents only; no code changed. `pnpm check`: lint, type check and boundaries pass; 11 tests pass, and the DB integration tests fail because no PostgreSQL / `DATABASE_URL` was available in this session (same result without these changes).

## 2026-11-03 · Language switch to English

The project owner reads English faster, so new communication, docs, code comments and commit messages are now in English (rule added to AGENTS.md). Translated: PRD v0.2, Stage 1 architecture (diagrams re-rendered with English labels), ADR 0012, ADR 0013, the S0 record, and all code and config comments. Kept in Chinese on purpose: student-facing UI strings, the PWA manifest, and the sample student notice in the logger test (they are product data). Not translated yet: ADR 0009–0011, RM01, the project map, the implementation plan and this log's older entries, and all pre-2026-11-03 historical docs; they will be translated when next substantively edited. `pnpm check` re-run after the comment changes: 33 tests pass.

## 2026-11-03 · 登录决定与 S0 脚手架

用户决定：pilot 保持邀请制；登录名手机号或邮箱 + 密码；首版不发短信 / 邮件验证码。记录为 [ADR 0013](../decisions/0013-pilot-invite-and-login.md)（含「为什么 pilot 用邀请制」）；「为什么要状态机」写入 [Stage 1 架构 §4](../design/platform/architecture.md)。S0 脚手架本地验收通过：`pnpm check`（lint、strict 类型检查、边界检查、33 个测试）、migration、api / worker 实际运行与健康检查、PWA 构建与手机视口截图。Docker 镜像与 GitHub Actions 首跑未验证。[S0 记录](stage1-s0.md)。

## 2026-11-03 · ADR 0012 接受，补充架构图

用户以「满足当前需求，并能演进到 Muse 式个人 Agent」为条件接受 ADR 0012；评估写入 ADR 的 Fit 节。[Stage 1 架构](../design/platform/architecture.md) 新增 5 张 Mermaid 图（运行时、代码组成、通知 → 任务流程、任务状态、演进路线），PNG 渲染在 `docs/design/diagrams/`。注册门槛（邀请制或开放）与登录方式仍待用户决定。仅文档，未写代码。

## 2026-11-03 · Stage 1 代码架构草案（N03）

N03 草案完成，待用户确认：[Stage 1 架构](../design/platform/architecture.md)（模块化单体、状态机、数据模型、渠道适配器、目录、S0–S7 构建顺序）与 [ADR 0012](../decisions/0012-stage1-code-architecture.md)（Proposed，TypeScript + PostgreSQL）。PRD F09 补充跟进规则：只问一次，无回应自动归档为 Unverified。微信连接机制改为在 MVP S6 用真实账号验证。仅文档，未写代码、未执行检查。

## Daily digest template (since 2026-11-05)

Once per day, at the top of the entries (below the note at the head of this file). Append only. Three to five lines; detail belongs in the daily file. (The 2026-11-03 template with a "Tomorrow" snapshot is replaced: tomorrow's plan now lives in tomorrow's daily file.)

```markdown
## YYYY-MM-DD · One-line title
**Done:** ... Full account: [daily/YYYY-MM-DD.md](daily/YYYY-MM-DD.md).
**Evidence:** links; "none" if docs only or checks not run (say which)
**Not done / blocked:** ...
**Tomorrow:** [daily/YYYY-MM-DD.md](daily/YYYY-MM-DD.md): one line on the aim
```

## 2026-11-03 · 建立日志与滚动计划机制
**Done：** 确认 `status-log.md` 即项目日志，不另建文件；在 `implementation-plan.md` 加入 Now / Next / Later 滚动块；本文件加入每日条目模板。
**Evidence：** 仅文档改动，无代码、实验或部署；未执行任何检查。做法参考外部博客与厂商页（非权威标准），采纳的是「日志只追加、计划滚动覆盖、每日留 Tomorrow 快照」。
**Not done / blocked：** N02–N07 均未开始；ADR 0008 仍待确认；阿里云实例费用未核对；Lark 页面疑似暴露凭证尚未轮换。
**Tomorrow：**
1. ▶ N03 Stage 1 system design 起草（模块与数据模型、多微信连接承载、L01 规则复用、部署位置）
2. N02 RM01：逐项列出 A–D 的设备清单与每项的成功 / 停止条件
3. 核对阿里云运行中实例及费用（只读查看，不改资源）
4. 轮换 Lark 页面中疑似暴露的凭证（由本人操作，不进聊天或 Git）

## 2026-11-03 · 方向决定

用户确认：大学生事务（Q1）；共享系统、自建精简系统，Hermes 作参考（Q2 / Q3）；自有 App 为主场、微信官方 AI 渠道为输入之一、系统自动处理（Q4）；Web 先行、iPhone 后续、Android 待定，提醒用手机自带能力（Q5）。新增 [PRD v0.2](../product/prd-v0.2.md)、[ADR 0009](../decisions/0009-shared-system-first.md)–[0011](../decisions/0011-web-first-and-phone-native-reminders.md)、[research](../research/china-app-filing-and-notifications.md)、[RM01](../experiments/RM01-reminders-and-channels.md)（计划中）；旧计划顶部加状态行。仅文档，未执行实验或部署。

## 原 README 顶部条目（2026-10-30 — 2026-10-31，Hermes 阶段）

2026-10-31 Hermes E07 recorded: local invited-user portal, trusted A/B routing, two real browser chats and persistence checks passed; 11 automated cases passed. Local model budget 48/50. Web OAuth is prepared with synthetic checks; real client/consent, per-tenant MCP integration, physical-phone and friend onboarding remain open. [E07 record](hermes-reuse-spike.md#e07--local-trusted-portal-and-mobile-layout).

2026-10-31 Hermes personal cloud interface delivered: authenticated HTTPS web chat on the existing second VM, real qwen3.8-27b browser reply, automatic service startup and controlled restart verified. Phone-sized layout checked; physical phone use remains unverified. [Deployment record](hermes-cloud.md).

2026-10-30 Hermes E06完成：本人Google只读OAuth、真实token刷新、日历列表与未来7天事件查询通过；Hermes经MCP返回2个日历，另一tenant访问401、写方法405。累计46/50次模型调用。真实朋友首连和产品入口仍待验收。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes E05：官方同revision镜像双独立容器36项隔离检查及本人memory/合成MCP通过；总43/50次调用。E06 Google Calendar只读OAuth入口已在Chrome准备，待本人Google条款与Desktop client确认，真实Calendar尚未读取。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes E04：17/30次调用完成固定ISO时间自然语言创建/取消、取消到期零执行、gateway停机跨到期后补执行一次、重启前后幂等重放与冲突409；限定gate通过，路线继续验证、未采用。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes E03：正式gateway模型到期执行/本地结果通过，memory自然语言删除后新会话不再召回，Web中文聊天通过；90秒相对时间自然语言创建失败，手机布局粗糙，自然语言取消与双用户安全仍待验。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes：充值后qwen3.8-flash连通，真实文件、跨新进程memory保存/修改召回、自然语言cron创建通过；测试提醒已取消、memory已删除。原版安装、Dashboard HTTP200、no-agent定时脚本通过；完整模型到期投递/手机/双用户隔离仍未验证，路线继续验证、未采用。见[执行记录](hermes-reuse-spike.md)。

## 原 README「当前状态」条目（2026-10-25 — 2026-10-30）

2026-10-30 E04：LIA＋Qwen两条建任务请求均未创建，涉及工具选择与无效澄清。解析失败误报保护已局部修复，13项离线检查通过，完整G3仍失败；建议暂停当前组合，未采用。见[执行记录](lia-reuse-spike.md)。


2026-10-29：已完成 [开源复用方案、流程与验收](../design/platform/open-source-reuse-plan.md)，用户已授权 [LIA 本地验证](lia-reuse-spike.md)，本轮独立检查已完成、整体待验证。v4.1.0 已本地运行；G1、67 项基础子检查通过，完整 G2–G5 仍未验收，2026-10-30 Qwen 已连通，但自然语言建任务出现“声称成功、实际无记录”，G3 失败，下一步处理该问题及其余缺口；LIA 继续验证、未采用。候选对比见 [重选型调研](../research/personal-agent-repo-shortlist-2026-10-29.md)。

2026-10-29 L01：既有两机云部署、跨VM task contract与restart、实际ChatUI查询已通过，新增模型调用0；已完成。详见 [L01交付](task-foundation-l01.md)。L02未开始。

2026-10-28 L01：durable task contract、deduplication、claim lease、cancellation、ownership 和 interruption → needs_review 已实现；本地 HTTP、固定镜像 LangGraph 和实际 ChatUI smoke 通过，真实模型调用 0。用户选择先交付本地结果、cloud deployment 下一轮做；L01 保持待验证。刚刷新确认两台云 VM 均 stopped，未启动或修改云服务。[L01 交付](task-foundation-l01.md)；[当前计划](implementation-plan.md)。下方状态按历史日期保留。

2026-10-28 交付顺序更新：先可信任务基础，再单用户瑞幸连接 / 只读、本人取餐、朋友独立取餐，最后最小自动启停与 20 并发验收，通过后开放最多 1,000 人注册。允许排队、较长启动与人工故障恢复。下一工作包是 L01；任务状态、依赖与排期见 [当前开发路线图](implementation-plan.md#当前开发优先级与交付路线图2026-10-28)。本次仅文档更新。

2026-10-28：任务包①独立个人 VM 可行性验证通过。原 ChatUI → 独立 ECS 完成合成报告并实际下载；重启后相同任务、文件与结果保留，模型调用仍为4次。验收后已节省停机，磁盘保留，原共享聊天服务运行。自动唤醒与调度暂未实现。[交付与费用边界](personal-vm-vm01.md)、[操作入口](../../scripts/personal-vm/README.md)、[实验记录](../experiments/VM01-personal-vm.md)。

2026-10-26 M1本轮最小云链路已完成：用户明确授权后，ChatUI → 共享ECS独立Runtime → 原会话结果 / 实际下载通过；关网页后台继续、匿名 / 错用户拒绝、基本执行隔离和C01保留通过。真实千问4次调用生成50元合成报告，demo保持在线。每用户独立VM、原M1阶段其余gate及完整Runtime最终选型仍未验证。见[M1交付与操作入口](runtime-m1.md)、[M1 experiment与首次DNS失败](../experiments/M1-runtime.md)。下方为此前记录。

2026-10-26 本轮更新：M0-A位置文档完成；M0-B必要本地实验5组通过，采用LibreChat交互层 + 独立LangGraph JS runtime。真实千问4次调用完成3步工具与文件产物，基本鉴权 / 执行隔离和已完成结果重启恢复通过；费用模型与M1清单已交付。目标个人云VM、当前账号具体报价仍待验证，M0整体未关闭。见[M0交付](runtime-m0.md)、[ADR 0002](../decisions/0002-independent-runtime.md)、[当前计划](implementation-plan.md)。现有C01账号 / 历史及ECS未修改；下方“下一步联网搜索”为此前安排。

2026-10-26：C01 最基础云端多用户 Chatbot 已完成。发起者与朋友分别使用自己的账号完成真实千问聊天；朋友在真实手机上完成注册、登录、聊天并看到自己的 Chat History。云端 HTTPS、账号隔离、刷新与 API / Mongo 重启恢复均有证据。下一阶段是联网搜索。[执行记录](cloud-chat-c01.md)。下方瑞幸进度保留为对应业务线历史。

2026-10-25：D01 已完成：LibreChat v0.8.8（上游 Pre-release）源码与官方镜像已固定，本地注册、登录、mock 聊天、刷新与重启恢复通过。访问 <http://localhost:3080>；复现和限制见 [D01 记录](foundation-d01.md)。R01-E02 手动 Token 路线未通过 P02；R01-E03 已通过本地真实登录、自动 Token 交接与 MCP 协议检查，单用户远端部署包与本机 Linux 容器合成链路已通过，真实ECS私有部署与云端合成检查已通过；本次Android手机真实登录、自动交接、关闭context后的有效凭证门店只读已通过；断开删除凭证及退出清理已验证，账号归属仍待验证，见 [执行记录](connection-r01-e03.md)。D02 待开始；真实模型调用、朋友独立连接与订单尚未验证。

## 原 README「下一项任务」节（截至 2026-10-29）

**L01已完成；下一工作包为L02单用户真实连接与只读，本轮未开始。** 下方专项记录保留现有证据及历史安排；当前顺序以 [Implementation Plan](implementation-plan.md) 顶部为准。

C01已完成且保留。M1本轮最小云demo已交付，可[亲手操作验收](runtime-m1.md)；具体修改、实际可核实费用和回退均已记录。VM01已补齐独立VM和目录报价证据，原M1浏览器、memory等其余gate仍未通过。见[当前计划](implementation-plan.md)。

### 瑞幸工作线的下一步（保留）

下一步：优先 R01-E03 真实 cloud + 手机连接。单用户远端部署包与 Linux 容器合成检查已通过；真实ECS私有部署及云端合成检查已通过；用户已砍掉VPN接入并确认仅开放80/443，受鉴权保护的HTTPS入口、当前Android手机官方登录和真实门店只读已通过，已完成断开清理；继续补账号归属、官方撤销、托管许可与独立用户证据。见 [执行记录](connection-r01-e03.md) 和 [部署说明](../../scripts/connection/cloud/README.md)。D02 保持待开始。

R01：验证瑞幸首次账号连接。手动 Token 路线已因不满足 P02 而搁置；当前试验隔离云浏览器登录与安全凭证交接。逐次结果见 [R01 Experiment Ledger](../experiments/R01-connection.md)。

D01 的本地底座与 mock smoke 已通过。D02 需在固定版本上检查双用户、memory、MCP 凭证和 approval。开始真实消费之前完成订单确认、防重复提交和用户隔离。
