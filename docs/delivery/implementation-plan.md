# Implementation Plan

> Language: the current-plan section below is English (translated 2026-11-04). Everything after the `---` line is the historical log in its original language and is not edited.
>
> **Reading note:** this file used to hold several plans side by side (L01–L06 roadmap of 10-28, M0–M4 milestones of 10-26, P0–P6 / D / R / V Luckin checklist). The direction was settled on 2026-11-03; only the section below is current. The status of every plan is in the [project map · plan register](../project-map.md#5-计划登记表).

## Current plan · University Student Errand Assistant v0.2

**This is the only current plan.** Product scope: [PRD v0.2](../product/prd-v0.2.md).

How to read it:

- **N01–N08** are project-level tasks. Their status lives in the table below.
- **S0–S7** are the build steps inside N04 (Web App MVP). Their order and content are defined in [architecture §12](../design/platform/architecture.md); their status lives in the S table below, not in the design doc.
- **Now / Next / Later** is the rolling short list of what to work on, using N and S IDs.

### Project tasks (N)

| ID | Deliverable | Done when | Dependencies / status |
| --- | --- | --- | --- |
| N01 | Record the direction decisions | PRD v0.2, ADR 0009–0011, research and the RM01 plan committed; old plans marked with their status | **Done** (2026-11-03, docs only) |
| N02 | RM01 reminders and channels experiment | Device-level results for parts A–D, including failures and insufficient evidence; ADR 0011 details updated | **Closed without running** (2026-11-04): A, C, D shelved; B not run separately, message types recorded during S6. See [RM01](../experiments/RM01-reminders-and-channels.md), [ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md) |
| N03 | Stage 1 system design | Modules, data model, hosting of multiple WeChat connections, how L01 rules are reused, deployment location; written to design, with ADRs as needed | **Done** (2026-11-03): [Stage 1 architecture](../design/platform/architecture.md) with 5 diagrams; [ADR 0012](../decisions/0012-stage1-code-architecture.md), [0013](../decisions/0013-pilot-invite-and-login.md), [0014](../decisions/0014-model-usage-limits.md), [0015](../decisions/0015-database-row-level-security.md) Accepted. Deployment region still open (decide before S7) |
| N04 | Web App MVP | PRD F01–F06 and F09–F14 acceptance criteria pass (F07 / F08 deferred to N07, ADR 0016); isolation and dedup checks have evidence | **In progress**: S0–S4 done locally. Order changed 2026-11-04: N09 (real-model happy path), then S7a (cloud deployment), then S5, S6, S7b. See the S table below |
| N05 | Pilot preparation | Recruit 10–30 students; consent form and data notice; compliance advice (generative-AI registration, whether a company entity is needed) | Not started; can run in parallel |
| N06 | Pilot run and report | 2–4 weeks; report on PRD metrics; decide whether to continue and the next stage's scope | Not started; depends on N04, N05 |
| N07 | iPhone native App | App filing (备案, about one month, start early); reminders F07 / F08 (writing to the system calendar / reminders, local notifications); share menu; review the native-App ideas in [ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md#native-app-phase-ideas-to-carry-forward) (incl. Android-only SMS reading) | After the pilot; Android decided after the pilot |
| N08 | Model usage metering and limits (F13) | `llm_usage` table; per-user daily / weekly caps; per-call limits; global monthly budget breaker; capped users still see their dashboard and follow-ups; tests for isolation and resets ([ADR 0014](../decisions/0014-model-usage-limits.md), [architecture §15](../design/platform/architecture.md)) | **Done** locally in S2 (2026-11-04): metering, daily / weekly caps, breaker, admin usage report; capped students keep the task list and manual tasks (S2-11); the dashboard part passed in S4 (S4-7). See [stage1-s2.md](stage1-s2.md) |
| N09 | Real-model happy path (added 2026-11-04) | The owner pastes 3–5 real WeChat messages into the Web App with a real Qwen key; each gives a sensible proposal; one `pnpm eval` run recorded with per-kind numbers; model names, parameters and prices confirmed; fixes recorded | **Eval part done** (2026-11-04), owner-run in a Codespace: 21/21 on invented samples with `qwen3.8-max-0902` and with `deepseek-v4.1-flash` (text) + `qwen3.8-omni-flash` (vision); a 30 s timeout problem was fixed with `MODEL_EXTRA_BODY={"enable_thinking":false}`; latency median 1.2 s, max 3.7 s. **Deferred to before the pilot:** real WeChat messages (N09-2) and the price check. See [stage1-n09.md](stage1-n09.md) |
| N10 | MU01: test the owner's "start from an open-source Muse clone" strategy (added 2026-11-05) | Desk review of candidates; decision whether a clone can be the base | **Closed, route shelved** (2026-11-05): two desk reviews found no candidate with a per-user cloud environment that wakes on a schedule as code we could own; Attempt 1 cancelled before running; superseded in effect by [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md), N11, N12. See [MU01](../experiments/MU01-muse-clone-reuse.md) and the [desk review](../research/muse-clone-repos-2026-11.md) |
| N11 | Interface inventory for services in society (added 2026-11-05; scope set by the owner the same day) | A table of the consumer services a personal agent can act through (food, coffee, rides, travel, shopping, payment, maps, WeChat): for each, the official interface and where it is documented, how the user authorizes it, what it can do, the terms for third-party agents, limits and cost, and which scenarios it enables. Each row has a source and "what it does not prove". School systems, calendar and mail are last (the owner expects them to be easy). Also finds the open projects that already combine these interfaces into scenarios | **Two passes done** (2026-11-05): [china-service-agent-interfaces](../research/china-service-agent-interfaces.md) (Luckin: official MCP / Skill / CLI platform since 9 June 2026, with a Feishu example; Meituan: official Paotui Skill, 2026-05-26; DiDi: MCP since 2025-09-26; Alipay AI Pay; Taobao via desktop MCP and Qianwen; three map platforms; WeChat AI-ecosystem programme). Three ways services let an agent in are recorded. Luckin's official site was then read first-hand (8 tools, preview before create, user-paid, personal token the user pastes by hand, "multi-user independent sessions" endpoint, no developer terms on the page). **Not done:** the Luckin user agreement text (owner to paste), DiDi / Feishu pages retried with open network, Meituan food delivery, parcel collection. Informs the scenarios after the first release **and how heavy the cloud environment must be** |
| N12 | Per-user cloud environment survey (added 2026-11-05) | Where to look (insight, 2026-11-05): the environment layer is not in the Muse clones, which lack it or rent it; look at open-source **one-sandbox-per-session platforms**, which are built for exactly this layer, for example E2B, Daytona, and setups built on Firecracker or Kata Containers (names from the agent's general knowledge; **licences, maturity and fit not checked yet**). A comparison of ways to give each user a persistent isolated environment that wakes on a schedule or event while the user's devices are off: full VM, microVM, container with a sandbox runtime, rented managed-agent services, and a light "state plus short-lived workers" design. For each: licence, isolation, wake and sleep, cost per idle and per active user, availability in China, what we would build. One small test: two users' environments, one woken by a timer with no device connected, measured cost. Result written as an experiment and a recommendation; adoption needs an ADR. Also try to find how Today runs its agent | **Paused after first pass** (owner, 2026-11-05): survey written ([per-user environment survey](../research/per-user-environment-survey-2026-11.md), incl. the Manus sandbox posts read first-hand); [PE01](../experiments/PE01-per-user-environment.md)-E01 passed (two users, timer wake with no client and a manager restart, on Docker); proposal: own the lifecycle manager, rent or self-host the runtime through the E2B protocol, wake a sandbox only for work that needs a computer. Open: PE01-E02 on a KVM runtime (owner chooses rent or self-host); China service prices; Today's architecture not found. Adoption needs an ADR. Builds on [VM01](../experiments/VM01-personal-vm.md), [ADR 0004](../decisions/0004-multi-user-control-plane.md), [desk review](../research/muse-clone-repos-2026-11.md) |
| N13 | LK01: real Luckin order through the official MCP (added 2026-11-09, owner request; outside PRD v0.2 and the W2 plan, run as an experiment) | One sentence in chat gives a preview card from Luckin; one tap creates exactly that order and opens payment; status read back from Luckin; double taps, other users and unclear outcomes cannot create a second order. Owner only. Adding ordering to the product needs an ADR | **In progress** (2026-11-09): E01 read-only calls with the owner's token passed; E02 built (chat tool, `luckin` module with RLS table, confirm-once endpoint, web card), `pnpm check` passes, client checked read-only against the real endpoint. E03 coffee memory built (2026-11-09): paid orders write a `coffee` memory file (RLS table `memories`), "老样子" gives the usual card, Settings shows and deletes memory files; `pnpm check` passes. Deployed to the pilot host with token, user id and location (2026-11-09 21:50). First phone try at 22:04: "来杯冰美式" answered "no open store nearby" (the Luckin call itself succeeded; likely stores closed at night, or the location is wrong). **Open:** retry in daytime and place one real order (closes E02 and checks E03); reword the no-store reply. See [LK01](../experiments/LK01-luckin-mcp-order.md) |
| N14 | Goals and calendar appointments (added 2026-11-09, owner request; [ADR 0024](../decisions/0024-goals-and-calendar-events.md)) | Chat turns a goal into a confirmed plan of timed, repeating tasks shown in Calendar and Tasks; ticks drive the Goals tab's Tracking; no reminders; an appointment with start and end is drawn as a block. Owner accepts on the phone | **Done** (2026-11-09): deployed to the pilot host; **owner accepted on the phone (22:00 to 22:03), [record](acceptance/2026-11-09/README.md)** with the real model: goal "六级500分" became 4 repeating tasks in Calendar and Tasks, two ticks moved Tracking to 2/11, "明天下午2点到2点半 coffee chat" became a 14:00 to 14:30 block. The model did ask a follow-up question before proposing (owner, 22:15). Not tested: changing a proposed plan ("修改"). Follow-up (not blocking): a 30-minute block clips its title and time. See [goals design](../design/features/goals.md) |
| N15 | Web search in chat (added 2026-11-09, owner decision "肯定要做"; outside the W2 plan; [ADR 0025](../decisions/0025-web-search-via-deepseek.md)) | Tool `web_search`: results go back to the model, the answer cites numbered sources built from the results; provider behind an interface; 10 searches per student per day | **Done** (2026-11-09): deployed to the pilot host; **owner accepted on the phone (21:56 to 21:57), [record](acceptance/2026-11-09/README.md)**: CET-6 date right with 3 sources, today's tech news with sources, weather still answered by the weather tool. See [WS01](../experiments/WS01-web-search-provider.md) |
| N16 | Agent runtime (added 2026-11-10; owner accepted the design the same day, [ADR 0028](../decisions/0028-own-agent-runtime-shared-brain-per-task-hands.md); outside the week plan) | Five build steps ([design](../design/agent/loop.md)): 1 run log, step worker, gate and context builder with today's chat tools; 2 browser hand on the [RT01](../experiments/RT01-agent-runtime-form-filling.md) form ladder; 3 pause for the student and resume; 4 timer and event wake; 5 per-task sandbox | **Step 1 built** (2026-11-10): tables `agent_runs` and `agent_events` (migration 0007, row-level security, log append-only for the app role), module `agent`, rules in `packages/domain/src/agent.ts`, chat tools as hands, switch `AGENT_RUNTIME_USER_IDS` (off by default). `pnpm check` passes: 156 server tests (14 new) and 90 domain tests (19 new), with a scripted model. **Not done:** no run with a real model (the DeepSeek key available to the session was rejected); not deployed to the pilot host; not tried by the owner. Steps 2 to 5 not started; step 2 needs the owner's effort limit. Touching real third-party sites still needs an ADR against [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md) decisions 5 and 7 |
| N17 | Calendar redesign: one record, two writers (added 2026-11-16; [ADR 0039](../decisions/0039-write-first-and-show-the-day.md) Accepted) | New items from chat are saved at once and shown day by day with 「撤销」; an edit strikes the old item and shows only what changed; the form and the assistant save through one function; the 待办 tab is the calendar (日 / 周 / 月) with tasks below; add by hand with the 日程 / 待办 switch; all-day, repeat and a second alert. `pnpm check`, the owner-test simulation, the chat regression set (scripted and real model) and a screen check at phone, iPad and computer widths pass; owner accepts on a device | **Built 2026-11-16, not on the host** ([record](n17-calendar.md)). `pnpm check`, owner-test simulation, scripted regression and screen check at four widths pass; real-model regression 9, 7, 8, 9 of 9 in four runs (no case failed twice). Also fixed: 「准点」 reminders never sent. Owner's device check after the next host update. Design: [items](../design/features/items.md), [UI layout](../design/features/ui.md). Replaced part of chat round 2 (several cards per message, editing a waiting card), which never reached the host |

Also pending: confirm ADR 0008; check the running Alibaba Cloud instances and their cost; rotate the credentials that may be exposed on a Lark page.

### Backlog (from feedback)

**Since 2026-11-12 ([ADR 0034](../decisions/0034-feedback-and-competitors-in-feishu.md)) feedback is recorded, discussed and decided in the Feishu Base "Feedback & Competitors", table User Feedback: https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe . Status of B-items is kept there (column Status: To do / Fixed = live on the host / Not now); this table holds only B-ID, one line and the link. Read the Feishu view "To do" before choosing work. Rows B01–B17 keep their longer text as history.**

Original purpose: one place for every product request and defect found in use, so the next session sees them before choosing work. Triage per item: worth doing, doable within budget, safe. A "do" item is **not scheduled** until it appears in a daily file Plan; when work starts it gets an N or S id here or is done inside an existing one. Status is kept only in this table. Add new items at the bottom; never delete one, close it with a status.

| ID | Source, date | Item | Decision and reason | Estimate | Status |
| --- | --- | --- | --- | --- | --- |
| B01 | Owner, 11-09 acceptance | Luckin: choose the store from a list of nearby stores (phone location, then name, address, hours, open now; tap to choose; remembered), like Luckin's own app. No coordinates in a server file. Show it under Settings, Connectors, Luckin | **Do.** A real student cannot type coordinates; needed before anyone else can use N13 | 3 h | Not started |
| B02 | Owner, 11-09 | Settings, Memory, "About me": a text box saved as a memory file and given to the model in chat | **Do.** The memory files from LK01-E03 already exist; this is one more topic file | 2 h | **Built** 2026-11-12: Settings → Memory → About me, a text box (up to 1000 characters) the student saves; it goes with every chat message, marked as data; empty text deletes it. Tests: `memory-about.test.ts`. Not yet on the host |
| B03 | Owner, 11-09 | Settings, Memory, "Timetable": enter the class timetable; the calendar reads it | **Park.** Needs structured data (weeks, periods, rooms) and calendar display; bigger than it looks. Revisit after B02 | half a day or more | **Dropped from Settings** 2026-11-12 (owner): one memory item only; a student can write the timetable into About me |
| B04 | Owner, 11-09 | Chat: the menu and settings button scroll away; keep the header fixed at the top | **Do.** Small, used on every visit | 30 min | **Done** 2026-11-11 (checked in a phone-size browser; on the host since 2026-11-11 evening) |
| B05 | Owner, 11-09 | Tasks and Goals tabs feel like one thing | **Do** (owner agreed 11-09): move the Goals Tracking card to the top of the Tasks page and remove the Goals tab. Goals answer "why and how far", Tasks "what now"; one page shows both | 1.5 h | **Built** 2026-11-12: Goals tab removed; a "目标" section sits at the top of Tasks → 待办 (goals being tracked, "＋ 新目标" opens the categories). Checked in a phone-size browser. Not yet on the host |
| B06 | Owner, 11-09 | Ideas tab: real example prompts; tapping one opens chat with the text filled in | **Do.** Small; teaches students what to ask | 1 h | **Done** 2026-11-11 (checked in a phone-size browser; on the host since 2026-11-11 evening) |
| B07 | Owner, 11-09 (bug) | Calendar and task items can only be changed through the agent; the student cannot edit time or title, or delete, by hand | **Do.** Expected behaviour of any calendar. First check what the Tasks page already allows | 2 to 3 h | Not started |
| B08 | Agent, 11-09 acceptance | A 30-minute calendar block clips its title and time ([screenshot](acceptance/2026-11-09/10-calendar-appointment-block.jpg)) | **Do.** Small UI defect | 20 min | **Done** 2026-11-11 (checked in a phone-size browser; on the host since 2026-11-11 evening) |
| B09 | Agent, 11-09 acceptance | Luckin reply when no store is open says "try another store name"; it should say nearby stores are closed now, with the next opening time if known | **Do.** Wrong advice to the user | 15 min | Not started |
| B10 | Owner, 11-11 | Libraries: artifacts like Claude's. The assistant researches a question, writes a report, shows a card in chat; Libraries lists every document with Word, PDF and Markdown downloads ([design](../design/features/libraries.md)) | **Do** (owner asked to build it). Not in PRD v0.2; a product experiment | half a day | **Done locally** 2026-11-11: tests pass, UI checked in a phone-size browser. On the host since 2026-11-11 evening; no real-model run yet |
| B11 | Owner, 11-11 launch test | The colours look heavy and dull (the dark theme follows the computer's dark mode; the light one is plain white and blue). Wanted: light and airy, like Muse. Default to a light theme and choose a softer palette of our own; borrow the feel, never copy Muse's look | **Do.** First impression of every new student. Needs 2–3 Muse screenshots from the owner (chat page and a list page) | 1 h for colours only | Not started |
| B12 | Owner, 11-11 ("下次能不能别让我配置了") | Updating the host took many hand steps and a broken settings file. Build `deploy/update.sh`: backup, unpack, check, restart, verify in one command, with Chinese messages saying what failed and what to do; it asks only for settings that are missing, with secrets typed hidden. The agent builds the code package and sends it, so the owner's computer needs nothing. Later option: deploy automatically from `main` (needs SSH from GitHub and a stored server key; decide after the post) | **Do.** Every future update depends on it | 1.5 h | **Built** 2026-11-12: `deploy/update.sh` (backup, unpack beside the live folder, settings check, swap, build, restart, verify, rollback) and `pnpm pack:host`; tested with a fake Docker (29 checks, `scripts/pack-host/update.test.sh`). **On the host** since 2026-11-12 17:30: first real run passed, all six steps in 1 minute ([runbook](stage1-s7a.md#updating-the-running-host-added-2026-11-09-one-command-since-2026-11-12-b12)) |
| B13 | Owner, 11-11 launch test | After sending, the text sometimes stayed in the input box (possibly late speech-recognition results written back) | **Do.** Small; check whether the owner used the microphone first | 30 min | **Built** 2026-11-12: cause was the example text (Ideas, Goals, Libraries) never being cleared, so it refilled the box each time Chat was opened again; now cleared once used. Not yet on the host; owner to check on the phone |
| B14 | Owner, 11-11 ("我是不是该有后台数据") | Owner stats: sign-ups per day and per code, active accounts, the path message → proposal → confirmed → completed, failures, tokens and cost, worker heartbeat. Counts only, never message text | **Do** (owner said "可以做"). A command first (`pnpm admin stats`); a web admin page waits, it needs its own login and is a new attack surface. Pulls forward the counting part of S7b "pilot metrics" | 1.5 h | **Done** 2026-11-11 (see the daily file); on the host and checked by the owner 2026-11-12 18:11 |
| B15 | Owner, 11-11, after the first 小红书 sign-ups | **User analysis and positioning.** The owner saw that none of the first three users are college students, so none is our target user. Owner's hunch: the target may be busy people, or anyone who must keep track of many things, with students as the core group, not the only one. Work: find out who signs up and why (a one-question "你是做什么的" at sign-up or in the group, plus B14 activity), then decide whether PRD v0.2's target user changes | **Do, as research first.** Three people is too few to change the PRD; positioning changes only by a new ADR with evidence (for example after about 20 sign-ups). The notes and impressions belong in Feishu `02 Users` (ADR 0027). 2026-11-12: first 5 reactions profiled in Feishu ([02 Users](https://jcn6q1v5652h.feishu.cn/wiki/YK1uwoCgSiHd8rkupGvcaazjnze)); owner's hypothesis "busy people, schedule loop first" in [04 Direction](https://jcn6q1v5652h.feishu.cn/wiki/CZIdwTGrQiGqBZkstj0c2Q4wnec) | 1 h to set up the question; the decision later | Not started |
| B16 | Owner, 11-11 ("万一崩了都不知道") | Crash alert: an outside uptime monitor checks `https://<host>/api/healthz` every 5 minutes for `"status":"ok"` and alerts the owner's phone. Catches the whole server down, the api down, the database down, and a stuck worker. A check on the server itself cannot report the server being down | **Do.** The owner sets it up (free account, about 10 min); the agent writes the steps in the runbook | 10 min (owner) | Steps written 2026-11-11; owner has not set it up |
| B17 | First real user, 11-12 (小红书 group) | **First message still fails on the live site.** The user sent a message "following the example" on the evening of 11-11 (after the 21:30 fix was live) and got "我没能理解这条消息"; a message on 11-12 worked. Same symptom the owner saw at 20:15 on 11-11; the 21:10 fix did not remove it. 11-12 13:14, her screenshots: the same notice failed then worked, and both report requests (`write_document`) failed too, so the cause is likely in the model call (timeout, cut-off output, thinking, rate limit), not in reading one message shape. Next: read the worker warnings from that evening (they list argument names only, no student text), find the cause, fix, test on the host | **Do, first.** It breaks the first impression of every new user | 1 to 2 h, after the log | **Done 2026-11-12: fixed and verified on the host.** Cause from the worker log: (1) `propose_task` arguments were not valid JSON, and the retry repeated the identical request (temperature 0), so it got the identical bad reply; (2) the report call was sent in JSON mode with a Markdown prompt, so the provider rejected it (HTTP error). Fix: repair broken arguments (`jsonrepair`); when they still cannot be used, extract the message once through the JSON-mode notice prompt (now with `start_at`); report call in plain-text mode; the log records where arguments break (no student text) and the HTTP status of a failed report. Evidence: `pnpm check` passes (304 tests, 6 new). Host check (owner, after the update): the three messages that failed in her screenshots all worked: the 2:00–3:00 time block, the scholarship notice, and the Shandong exam report (saved to Libraries) |
| B18 | Owner, 11-12 | Chinese / English switch: Chinese by default, English selectable in Settings. Step 1 done 2026-11-12: every visible label is Chinese (tabs, page titles, Settings, goal categories). [Feishu row](https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe) | **Not now.** All users so far write Chinese; a full switch touches every page | about half a day | Step 1 built, not on the host; switch parked |
| B19 | Owner phone test, 11-12 17:47 | Goal plan ignored the stated availability: "工作日每天 4 小时，周末休息" got Saturday and Sunday blocks and only 2 h per weekday; correct only after the owner repeated it | **Do.** The goal example is the first thing a new student tries | 15 min | **Partly fixed, rest not now** (owner 2026-11-12): prompt fix on the host since 18:11; days are now respected, hours per day can still be short (weekend 3 h for 6 h asked). Owner reads this as a limit of the cheap model; no code check for now. Students can reply to adjust the plan |
| B20 | Owner iPad test, 11-13 18:12 | Tapping a notification opens the app's home screen, not the page it names; a reminder must open its task. [Feishu row](https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe) | **Do** with the reminder feature | 1 h | **Built 2026-11-13** with notifications round 1: the app opens the task itself (iOS ignores the service worker's navigate). On the host, accepted on iPad 2026-11-13 ([record](notifications-r1.md)) |
| B21 | Owner iPad test, 11-13 22:10 | A hand-added task got no notification on the first try (second try worked); cause not confirmed, likely an alert time already past at save, skipped silently. [Feishu row](https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe) | **Look** once the owner retests or says when it was saved | 1 h | Open; design first (owner rule 2026-11-13) |
| B22 | Owner iPad test, 11-16 20:12 | After a message is written into the calendar there is no moment of success (「bingo」); the confirm tap used to give one. [Feishu row](https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe) | Next round, with B24 | — | Open |
| B23 | Owner iPad test, 11-16 20:12 | Opening the app stayed on 「加载中…」 for a long time. Cause not measured; likely the first open after an update downloading the new app. [Feishu row](https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe) | Measure first | — | Open |
| B24 | Owner iPad test, 11-16 20:12 | Ticking a task's circle gives no clear sign that it is done. [Feishu row](https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe) | Next round, with B22 | — | Open |
| B25 | Owner, 11-16 20:12 | Show 「这次更新了什么」 once after an update, beside the version number. [Feishu row](https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe) | Next round | — | Open |
| B26 | Owner iPad test, 11-16 20:12 | Lock-screen notification too weak: shows only 「Notification」 (iOS hides previews by default; the Settings hint for it was removed on 11-16) and is easy to miss. Direction (Apple Calendar or dashboard only) is a bet question for 11-19. [Feishu row](https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe) | Judge with the bet on 11-19 | — | Open |
| B27 | Owner iPad test, 11-16 20:12 | 「上午十点的健身去不了了」 got today's list instead of help; the assistant should say how to delete it or offer to move it. Becomes a chat regression case when fixed. [Feishu row](https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe) | Next round | — | Open |

### N04 build steps (S)

**Order since 2026-11-04:** N09 → S7a → S5 → S6 → S7b. S7 of the architecture §12 table is split into S7a (deployment) and S7b (the rest); S0–S4 are done.

| Step | Content | Requirements | Status | Record |
| --- | --- | --- | --- | --- |
| S0 | Scaffold: workspace, TypeScript, lint, tests, compose, migration, CI checks | — | **Done** locally (2026-11-03). Container run and first CI run unverified | [stage1-s0.md](stage1-s0.md) |
| S1 | Invite registration; login with phone or email + password; sessions; `UserScope`; PostgreSQL RLS with `pa_app` / `pa_system` roles; two-user isolation test framework | F01, F12 (invite) | **Done** locally (2026-11-04): S1-1 to S1-14 pass. First CI run with the new DB roles and container run unverified | [stage1-s1.md](stage1-s1.md) |
| S2 | App sends text → model extraction → proposal → confirm → task list; usage metering and limits (N08) | F02, F04, F05, F06, F13 | **Done** locally (2026-11-04) with a scripted / mock model: S2-1 to S2-15 pass. Real model: text extraction passed in N09 (`pnpm eval`, invented samples, owner's Codespace); the full app flow (api + worker + database) with a real model was not run | [stage1-s2.md](stage1-s2.md) |
| S3 | Image and PDF upload (max 5 pages; other types rejected with a clear message, [ADR 0017](../decisions/0017-s3-upload-file-types.md)); vision extraction; extraction evaluation script | F02, F04, F11 | **Done** locally (2026-11-04) with a scripted / mock model: S3-1 to S3-12 pass; S3-10 (accuracy) met in N09 on invented samples with `qwen3.8-omni-flash` (4/4 screenshots, 2/2 scanned PDFs); real screenshots untested | [stage1-s3.md](stage1-s3.md) |
| S4 | Dashboard (overdue / today / upcoming, pending follow-ups); calendar view. No reminders (ADR 0016) | F06, F14 | **Done** locally (2026-11-04): S4-1 to S4-9 pass, live run with a mock model | [stage1-s4.md](stage1-s4.md) |
| S5 | Follow-up question, answer handling, auto-archive | F09 | Not started; after N09 and S7a. Open design points in "Carried-over items" | — |
| S6 | WeChat adapter: QR connect, inbound, reply, disconnect, tested with real accounts | F03, F10 | **Built** (2026-11-11), tested against a scripted WeChat (192 server tests pass); real WeChat returned a QR code for our request. **Not run:** a real scan, real messages and replies, the host (S6-12 to S6-14, owner steps in the record). Mechanism, key and confirmation default in [ADR 0031](../decisions/0031-wechat-channel-per-student-connection.md); confirmation by WeChat reply still waits for the owner | [stage1-s6.md](stage1-s6.md) |
| S7a | Cloud deployment, pulled forward (2026-11-04): one host, Docker Compose, HTTPS, web app served, backups, secrets | F12 (pilot use), F11 | **In progress** (2026-11-06): owner chose Hong Kong ([ADR 0021](../decisions/0021-pilot-host-self-managed-hong-kong-vm.md)); live at https://47-86-29-96.sslip.io; phone happy path with the real model passed (2026-11-06); backups, restore test and upload checks still open. Checklist in "Carried-over items" | [stage1-s7a.md](stage1-s7a.md) |
| S7b | Deletion (messages, tasks, files, connections, account), privacy notice, pilot metrics | F10, F11, F12 | Not started; after S6 | — |

### Carried-over items (added 2026-11-04)

Things later steps depend on that were only in code or in conversation, not in a document. "Needed by" says which task must settle it. Remove a row when it is done or decided (the decision goes to an ADR or the design doc).

| Needed by | Item | Why it matters |
| --- | --- | --- |
| S7a | The deployment host must reach the model endpoint; N09 only proved it from a Codespace outside China | Measured in DR01-3 |
| Before pilot | Test 3–5 real WeChat pastes (shapes: group notice, merged record, parcel, `[图片]`, screenshot) and record shape and outcome only (N09-2); add invented samples for any failure | 21/21 was on invented samples; real copy formats are unknown |
| Before pilot | Price (2026-11-11: owner decided to keep two models for launch and read both prices in the Bailian console; one-model test planned as [MV01](../experiments/MV01-one-model-for-text-and-images.md)): the estimate uses DeepSeek's own list ([note](../research/model-pricing-2026-11-04.md)): about 0.2–0.6 fen per message, at most about ¥0.5–1.3 per student per month. Still to do: decide the route (Bailian or DeepSeek's own API; the price differs and the privacy notice names the provider), read the Bailian console price for both models, then set `MODEL_PRICE_*` (one pair covers both models today, so different text and vision prices need a per-model setting) and run `pnpm admin usage` | The breaker and the cost model depend on it; the defaults (600 / 2000 fen per M) are about 3× too high for DeepSeek's list, which is safe for the breaker |
| S7a | Region, domain, HTTPS: no Caddy service or Caddyfile exists; mainland host needs ICP filing | Nothing is reachable from a phone without it; also decides whether the model endpoint is reachable |
| S7a | Nothing serves the web app: `api` serves only `/api`, `app/web` builds static files | The proxy must serve `app/web/dist` and forward `/api`; not in Compose yet |
| S7a | The Docker image has never been built (no Docker daemon in the dev container) and CI does not build it; `sharp`, `@napi-rs/canvas` and `pdfjs-dist` must work in `node:22-bookworm-slim` | First deploy may fail; add an image build to CI and run an upload and a scanned-PDF check in the container |
| S7a | Behind a proxy `req.ip` is the proxy; set Fastify `trustProxy` | Per-IP login and registration limits would otherwise count everyone as one client |
| S7a | Backups: nothing is recorded for the PostgreSQL data or the uploads volume | Losing either loses all students' tasks and files; need a schedule and one tested restore |
| S7a | Files are stored unencrypted on local disk (ADR 0017) | Use an encrypted volume or private object storage; student screenshots hold third-party information |
| S7a | Secrets: `POSTGRES_PASSWORD`, `PA_APP_PASSWORD`, `PA_SYSTEM_PASSWORD`, `MODEL_API_KEY` in `deploy/.env`; first migration needs a superuser owner (it creates the BYPASSRLS role) | Keep them out of Git and logs; document where they live |
| S7a | The job queue connects as the table owner (it creates tables per queue) | Acceptable for the pilot; revisit if the queue gets its own role |
| S7a | The budget breaker alert is one error-level log line | The owner needs a way to see it (log access or a notification) once the app runs unattended |
| S7a | Login rate limits are in memory | Run exactly one `api` container, or move them to a shared store |
| S5 | No column records when "Did you finish?" was asked; auto-archive needs it | Use the `deadline_reached` row in `task_events`, or add `follow_up_asked_at`; decide before S5 |
| S5 | A free-text reply such as "done" must not let the model change state (the model is not an actor) | Decide the rule: the model may classify the reply as data, and the student confirms with a button; record it in architecture §13 |
| S5 | The dashboard has "已完成" for follow-ups but no "没做成" (mark failed) button | The state machine allows `mark_failed` from follow-up; the UI does not offer it |
| S5 | Tasks without a deadline never reach follow-up, so they stay open forever | Decide whether to leave them (the student can cancel) or add a cleanup |
| S5 | The scheduler that finds due tasks across students must use the allowlisted `pa_system` path, then process each task under its owner's scope (ADR 0015) | Add the file to the boundary allowlist with a reason |
| S6 | PRD open question 1: can a WeChat reply complete the confirmation? | Default built: confirm in the App ([ADR 0031](../decisions/0031-wechat-channel-per-student-connection.md) point 6); the owner has not answered yet |
| S6 | `CHANNEL_CREDENTIAL_KEY` must be set in `deploy/.env` on the host; no rotation tool | Decided in ADR 0031 point 5; without the key the WeChat connector is off |
| S6 | Which shapes WeChat delivers (forwarded group notice, merged chat history, mini-program cards, PDF) is unknown; RM01 B was not run | Owner's real-account test, [stage1-s6.md](stage1-s6.md) steps 5 and 8; text and images are taken, the rest gets a fixed reply |
| S5 / S6 | WeChat cannot send first, so follow-up questions wait for the student's next message | Already in architecture §8; not built in S6 (there is no follow-up yet); S5 must attach the question to the next WeChat reply |
| S7b | Deleting a message must also remove its stored files, and `llm_usage.message_id` becomes null on delete, which drops it from the per-student count | Decide what deletion keeps (cost history without text) and test that counts and the breaker stay right |
| S7b | Messages keep the original text, which can contain pickup codes and third-party names; F11 asks for minimization | Decide retention (for example delete message text after N days) and say so in the privacy notice |
| S7b | Pilot metrics are "to be calibrated" in the PRD; `pilot_events` is not built | Define each metric and the event that produces it; the annoying-reminders metric is replaced by dashboard usage (ADR 0016) |
| S7b / N05 | The privacy notice must say student content is sent to the model provider (Alibaba Cloud) | Consent form and data notice text belong to N05; S7b shows it in the App |
| N05 | Generative-AI registration and whether a company entity is needed may decide whether a pilot is allowed, and the deployment region | Start early; its answer can change S7a |

### Now / Next / Later (rolling)

**Overwritten as work moves; no history is kept here.** Next and Later show order and confidence, not dates. The day-by-day plan with time estimates is **not kept here**: it lives in the [daily files](daily/README.md) (changed 2026-11-05) so that this file stays stable.

**Update 2026-11-08 ([ADR 0023](../decisions/0023-outward-first-daily-quota.md)):** the freeze below is replaced by a daily rule: outward quota first (defined in Feishu), then repository work with a one-line budget. Nothing below is paused by a freeze any more; the remaining packaging items (one-page README, public cleanup) come first among repository work.

**Also now (2026-11-11, owner decision the same day):** S6 WeChat adapter and a tablet / computer layout for the web app were built ([stage1-s6.md](stage1-s6.md), [ADR 0031](../decisions/0031-wechat-channel-per-student-connection.md)); left for the owner: the key on the host and the real-account test.

**Launch checklist (2026-11-11 evening):** one list in the [daily file](daily/2026-11-11.md#launch-checklist-consolidated-in-the-evening-re-planned). Agent rows 1 to 3 built ([ADR 0032](../decisions/0032-account-deletion-and-launch-safety-values.md)): `pnpm admin delete-user`, WeChat behind `WECHAT_USER_IDS` (empty = nobody), ¥300 monthly budget for the first batch, reports switchable. Not on the host. The rest is the owner's.

**Candidate bet (owner decision 2026-11-13, replaces "planning for people" of 11-12):** remember and remind (notice → task → reminder on time); judged on 11-19 against 10 returning users ([Feishu hypothesis](https://jcn6q1v5652h.feishu.cn/wiki/A9lywh3xniDWdrkphcGcMa9pnhc)). Planning and B19 are parked. [RM01](../experiments/RM01-reminders-and-channels.md) part C passed on the owner's iPad 2026-11-13. **Notifications round 1 built, on the host and accepted on the owner's iPad 2026-11-13 evening (RR-21 passed)** ([ADR 0035](../decisions/0035-web-push-notifications-for-home-screen-app.md), [design](../design/features/notifications.md), [record](notifications-r1.md)): a Web Push notification before each confirmed event or task, timing changed by chat, tap opens the task (B20), home-screen guide, Apple-style task pills. **Round 2 built 2026-11-13 night, on the host and tested on the owner's iPad 22:15–22:20** ([record](notifications-r2.md)): the alert is an ordinary field of each item (default 10 min, changed in Settings or by chat), one chat write tool `write_items` replaces `propose_task` and `set_reminder`, and a notification set a few minutes ahead is no longer dropped. A hand-added task missed its notification once (B21, open). **Next:** outward first on 11-14 (ask the real user to try notifications); post 03 on the forgetting angle on 11-15; B21; an iPhone when convenient. iCloud Calendar is step 2, only after students come back.

**Now (2026-11-18, night):** **No build.** 11-19: bet judgement with the Feishu rule "how we pick a bet" (https://jcn6q1v5652h.feishu.cn/wiki/Av0lwGL4qiLyrUk20XEcV7mInou); the current bet is one candidate. Nothing is built until a bet is chosen and its design confirmed. After the judgement: update the AGENTS.md bet line and project goal (students are a focus group, not a filter).

**Now (2026-11-16, night):** **Calendar redesign built, not on the host** (N17, [ADR 0039](../decisions/0039-write-first-and-show-the-day.md), [record](n17-calendar.md)); 「准点」 reminders fixed. Package of 2026-11-16 evening also changes the model to `deepseek-v4.1-flash-1017`, raises the chat output cap (800 cut off five items), tidies Settings → 提醒 and adds a version number with an update bar. **Deployed 2026-11-16 19:54 (c0ab977); the owner's 6-step device check passed on iPad at 20:12.** Feedback from that test: B22 to B27 (feeling of success, slow first load, tick feedback, release notes, weak lock-screen notification, a chat answer that did not help); B26 goes to the bet judgement on 11-19. Day: [daily/2026-11-16.md](daily/2026-11-16.md)

**Now (2026-11-14, afternoon):** **Guest trial built, not on the host** ([ADR 0038](../decisions/0038-guest-trial-before-sign-up.md), [record](guest-trial.md)): no sign-up code, try 3 messages first, sign-up keeps them; the next host update turns it on. Post 03 waits for it. Next: one host update with chat round 2 and the guest trial, then the owner's phone check (both records), then post 03.

**Now (2026-11-14):** **Chat round 2 built, not on the host** ([record](chat-r2.md), [design](../design/features/chat.md)): events with a start only, follow-ups change the same card, several requests per message, no badge on the Chat page. Real-model regression passed 4/4 twice (2026-11-14). Next: the package with the next host update, then the owner's iPad check.

**Now (2026-11-12, evening):** **First real user** (most likely a graduating student in Shandong); B17 fixed on the host. On the host since 17:30 (first run of `deploy/update.sh`, passed): B13, B02 About me, B05 Goals inside Tasks, example goal per category, nothing unbuilt shown, Chinese labels (B18 step 1) ([2026-11-12 daily file](daily/2026-11-12.md)). B12 one-command host update **built** (`deploy/update.sh`, tested with a fake Docker; [runbook](stage1-s7a.md#updating-the-running-host-added-2026-11-09-one-command-since-2026-11-12-b12)). Next in order: owner's phone test of the new build, then B11 lighter colours (needs Muse screenshots) and B07 (edit and delete by hand). Owner, open: replace the DeepSeek key and Luckin token, Docker at boot, crash alert B16, WeChat real-account test (S6). Target user (students vs busy people, B15) decided at about 20 sign-ups.

**Earlier Now (2026-11-06 to 2026-11-08, [ADR 0019](../decisions/0019-outward-first-four-weeks.md), now partly superseded):** the repository was **frozen except for packaging** until the 2026-12-06 review: a locally runnable happy path, a demo, a one-page README, removing what should not be public. Today's plan is in the [2026-11-06 daily file](daily/2026-11-06.md); the owner's own plan lives in Feishu ([ADR 0020](../decisions/0020-three-homes-feishu-planning-feishu-pa-repo.md)). DR01, S7a, N11 and N12 are **paused, status unchanged**. N12 first pass: [survey](../research/per-user-environment-survey-2026-11.md), [PE01](../experiments/PE01-per-user-environment.md)-E01 passed. The day-by-day record is in the [daily files](daily/README.md).

**Exception (2026-11-06, owner decision, see the [daily file](daily/2026-11-06.md); host choice in [ADR 0021](../decisions/0021-pilot-host-self-managed-hong-kong-vm.md)):** S7a cloud deployment on a self-managed Hong Kong VM is allowed during the freeze. Then the README rewrite.

**Next (after the freeze ends, or earlier on an outside signal):** DR01 deployment region and S7a cloud deployment of the first release; finish N11 (Luckin agreement, DiDi, Feishu, Meituan food delivery, parcels); then S5 follow-up; confirm ADR 0008.

**Later:** S7b deletion, privacy notice, pilot metrics; N05 recruiting and consent; N06 pilot run and report; N07 iPhone native App (start the filing early, see N07).

**Maybe later (idea pool, not committed):** native App: write task reminders into the phone's own Calendar / Reminders, and (Android only, opt-in) read SMS for pickup codes; details and platform limits in [ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md#native-app-phase-ideas-to-carry-forward). Web phase: plain ICS download button if the pilot shows students forget to check the dashboard.

---

2026-10-31 HC03 · Personal cloud iCloud Calendar: blocked on Apple authentication. User confirmed a fresh app-specific password; direct server PROPFIND returned HTTP 401 on both endpoints. No known verified alternate email; retries stopped and sanitized Apple Support draft prepared. Connector remains disabled; full read/write and Mac-offline acceptance remain open. [Record](hermes-cloud.md#hc03-latest-result--fresh-password-rejected-2026-10-31).

2026-10-31 HC04 · Personal cloud WeChat connection: in progress, native Weixin QR login requested on the existing VM; waiting for the user's scan/confirmation. Browser safety policy blocked automatic opening of the QR page. Owner access settings and real DM/reply remain unverified. [Record](hermes-cloud.md#wechat-connection--hc04).

2026-10-31 Hermes E07 recorded: local invited-user portal, trusted A/B routing, two real browser chats and persistence checks passed; 11 automated cases passed. Local model budget 48/50. Web OAuth is prepared with synthetic checks; real client/consent, per-tenant MCP integration, physical-phone and friend onboarding remain open. [E07 record](hermes-reuse-spike.md#e07--local-trusted-portal-and-mobile-layout).

2026-10-31 HC01 · Hermes personal cloud interface: completed for single-user web access. Existing second VM now has authenticated HTTPS, actual browser/model reply, retained conversation, enabled services and controlled restart evidence. Phone-sized layout checked; physical phone use and full VM reboot unverified. [Record](hermes-cloud.md).

2026-10-30 Hermes E06完成：本人Google只读OAuth、真实token刷新、日历列表与未来7天事件查询通过；Hermes经MCP返回2个日历，另一tenant访问401、写方法405。累计46/50次模型调用。真实朋友首连和产品入口仍待验收。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes E05：官方同revision镜像双独立容器36项隔离检查及本人memory/合成MCP通过；总43/50次调用。E06 Google Calendar只读OAuth入口已在Chrome准备，待本人Google条款与Desktop client确认，真实Calendar尚未读取。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes E04：17/30次调用完成固定ISO时间自然语言创建/取消、取消到期零执行、gateway停机跨到期后补执行一次、重启前后幂等重放与冲突409；限定gate通过，路线继续验证、未采用。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes E03：正式gateway模型到期执行/本地结果通过，memory自然语言删除后新会话不再召回，Web中文聊天通过；90秒相对时间自然语言创建失败，手机布局粗糙，自然语言取消与双用户安全仍待验。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes：充值后qwen3.8-flash连通，真实文件、跨新进程memory保存/修改召回、自然语言cron创建通过；测试提醒已取消、memory已删除。原版安装、Dashboard HTTP200、no-agent定时脚本通过；完整模型到期投递/手机/双用户隔离仍未验证，路线继续验证、未采用。见[执行记录](hermes-reuse-spike.md)。

## LIA-SPIKE01 · LIA 原版本地验证（2026-10-29）

状态：**待验证**。LIA v4.1.0 已在本地构建/运行，G1 通过；67 项基础子检查通过，覆盖双账号基础隔离、数据重启保留、memory CRUD 与后台提醒归档。G2/G4/G5 仍有未覆盖项，G3 因模型未配置而未验证；完整 G1–G5 未通过。软件源连接/OOM 与测试输入修正均有记录，源码 tracked diff 为空。2026-10-30 E03：用户更新 key 后 Qwen 真实回答通过；六项槽位配置适配后自然语言任务仍失败：重复澄清，或宣称创建但后台无任务。G3 标失败，G4 仍缺 Gemini embeddings；阶段 A 未通过，路线未采用。见[实验记录](../experiments/LIA-reuse.md)、[交付记录](lia-reuse-spike.md)。下一步以本项为准，既有瑞幸路线记录保留。

## REUSE-DOC01 · 开源复用方案（2026-10-29）

状态：**已完成（文档范围）**。用户要求先交付复用方法、实施流程和验收标准，见 [开源复用方案](../design/platform/open-source-reuse-plan.md)。下一项是 LIA 原版本地 spike：仅做过本机预检，Docker socket 访问受 sandbox 限制；尚未 clone/构建/启动 LIA，候选未采用。当前新方向先按此方案验证；下方瑞幸路线与既有交付保留，正式采用后通过 ADR 同步路线和架构。

## Prioritized Roadmap · 当前开发优先级与交付路线图（2026-10-28）

本节是当前执行顺序，优先于下方历史“下一步”与 M0–M4 的排列。专业名称：**Prioritized Roadmap（按优先级排列的交付路线图）**。任务依赖决定先后；原 milestone 用于能力与证据追踪，不要求先完成整个平台骨架再做业务。

**上线目标：真实支持 1,000 用户注册、20 个用户环境同时执行。** 首版允许排队、较长 cold start、明确失败及人工恢复；用户归属、凭证保护、订单确认与防重复外部操作保持正确。先完成本人及朋友闭环，再通过容量验收开放注册。依据：[ADR 0005](../decisions/0005-launch-priorities.md)；产品范围见 [PRD](../product/prd-v0.1.md#上线规模与体验边界)。

| 顺序 / ID | 交付内容 | 完成条件 | 依赖 / 当前状态 |
| --- | --- | --- | --- |
| 1 · L01 可信任务基础 | 在现有 ChatUI / broker / runtime 上补持久任务契约；可信 user_id、稳定 task_id、原子领取与去重、查询、取消及明确失败状态 | 接收确认前已落盘；刷新 / 正常重启可查同一任务；重复提交 / 领取不重复执行；匿名和错用户拒绝；取消阻止后续动作；中断任务标记待核查，不盲目重放 | 已完成；2026-10-29本地与云端最小acceptance、实际ChatUI查询通过，新增模型0次；见 [L01执行记录](task-foundation-l01.md) |
| 2 · L02 单用户真实连接与只读 | 补 R01 账号归属、托管规则等路线证据；将专用连接入口接入可信会话和凭证存储；查询真实门店 / 商品，支持断开 | 用户手机自行登录，无需 Token / 配置；归属有证据；凭证不进入模型；只读成功；断开后停止后续调用。官方撤销能力与限制有结论 | L01；待开始；R01 本身仍进行中，停止条件沿用原 ledger |
| 3 · L03 本人真实业务闭环 | 基础 memory 的记住 / 修改 / 删除与跨聊天使用；选店选品、订单预览、快照确认、单次提交、本人支付、官方查单与结果恢复 | P03–P09 相关安全检查通过；订单变化重新确认；超时不明保留待核查；本人完成真实取餐并留脱敏证据 | L02；待开始；承接 D04–D07 / S01–S06 / V01 |
| 4 · L04 朋友独立闭环 | 可信用户到本人 environment 的映射；两人独立连接、files / memory / credentials / approval 隔离；朋友手机首次使用与取餐 | 错用户访问和伪造 owner 拒绝；朋友从首次注册 / 连接独立完成，不代配凭证；目标手机适配有记录 | L03；待开始；承接 M2 / V02；本人阶段也必须拒绝所有其他账号访问 |
| 5 · L05 最小 20 并发平台 | Lazy provisioning、持久 queue、单 dispatcher、每用户一项执行、20 个 active 名额、按需启停、owner routing、基础预算 / 健康检查 / 备份 | stop → wake 后原数据可读；启动 / 停机期间任务不丢；starting / running / warm idle 都计入容量；容量满时排队 / 可取消；失败不串用户、不产生双 active writer | L04；待开始；先写 lifecycle experiment，沿用 dedicated ECS 候选 |
| 6 · L06 容量与发布验收 | 1,000 synthetic owners、20 个真实独立环境同时执行代表性任务、overflow、重启 / 备份恢复、费用和 provider quota / 模型限流验证 | 第 21 个正确排队，释放后继续；资源归属 / 下载 / 凭证 / approval 隔离；故障后无重复外部操作；有资源预算、部署版本和人工恢复说明；容量测试不批量创建真实订单 | L05；待开始；通过后才开放最多 1,000 人注册 |

**L01已完成（2026-10-29）**：既有云部署、跨VM contract / restart和实际ChatUI查询通过。L02未开始。历史执行安排保留在专项记录。

### 排期与重估

L01 本轮按用户要求缩短为最小 implementation + focused smoke；本地结果已交付。以下 6–8h 是此前首轮 timebox，不要求耗满；云端应用已于2026-10-29完成，包含登录等待与跨对话中断。

当前采用依赖驱动排期，暂不写未经拆解的上线日期。L01、L02 各以 **一个工作日的有效工程投入（约 6–8h）为首轮 timebox**，用于形成可审查交付或明确阻碍；这不是保证在 timebox 内完成的工期。到边界保留结果、更新剩余任务，不为赶时间跳过 gate。需要新 experiment 时执行前记录 hypothesis、成功 / 停止条件及投入边界。

完成 L01 并取得 L02 的路线结论后，按实际投入拆解 L03–L06，更新剩余工程小时、用户参与点与日历排期。连接路线不成立时先记录阻碍、重审业务路线；不继续堆平台能力来替代业务验证。原架构累计 140–240h 是较广范围的历史估算，不能直接套用本轮精简发布范围，也未被新的已验证估算替代。

### 首版实现边界

- Shared modules 合并部署；先复用现有数据库保存 queue / registry / task state，具体原子性与恢复通过实现检查；一个 dispatcher，按 FIFO 调度，每用户一项执行。
- 保留每用户独立 execution boundary、持久 workspace / memory、受保护的 credentials / browser profile；注册时仅创建账号，首次任务才分配环境。磁盘保留成本单独预算。
- 自动唤醒和空闲停机在 L05 实现；定时任务、外部 event trigger、复杂 fairness / priority、自动迁移 / 替换、无感升级、多副本高可用及通用执行中自动恢复后移。
- 首版中断后允许显示失败 / 待核查并由人工恢复；持久任务、操作记录、审批单次消费、并发锁及必要 fencing / ownership 校验随能力交付，不能后移。
- 备份、基本告警 / 健康、脱敏日志、model budget / rate limit 和发布回退保留最小实现；复杂运营后台与精细计费后移。

当前L01本地与云端acceptance均已通过，两台VM恢复节省停机；L02–L06尚未开工。C01、M1、VM01、R01 的既有运行证据与未通过项保留。

## DOC02 · Multi-user System Architecture（2026-10-28）

状态：**已完成（文档范围）**。检查记录见 [DOC02 validation](validation-log.md#doc02--multi-user-system-architecture)。唯一 architecture 入口为 [System Architecture](../design/platform/system-architecture.md)。本轮重组为一张 fleet-level Main Diagram，明确 Shared Control Plane、User A / B / C 的不同 lifecycle、Persistent Storage、state authority、component evidence 和 production gates；新增 [ADR 0004 · Proposed](../decisions/0004-multi-user-control-plane.md)。

本轮范围为设计和文档；没有执行新云实验。Automatic start/stop、multi-user routing、scheduler 和 capacity 仍未实现或验证。当前 runtime milestone 进度见下方 Roadmap；DOC02 不关闭 M1–M4。

2026-10-28 补充：工程工时估算已写入 [Architecture · Engineering Effort Estimate](../design/platform/system-architecture.md#engineering-effort-estimate)，包含阶段范围、预算、前提、外部依赖与重估节点；本次文档更新已完成，运行验收状态不变。检查见 [估算文档记录](validation-log.md#estimate01--工程工时估算文档)。

## 当前执行：VM01 独立个人 VM（2026-10-28）

任务包①状态：**已完成**。独立ECS通过原ChatUI完成一次合成任务，4次真实模型调用，实际下载通过；正常重启后原任务complete、报告和artifact哈希不变，调用数保持4次。随后对新VM执行节省停机，保留40GiB磁盘，原共享ECS运行。

[交付与验收证据](personal-vm-vm01.md) · [操作入口](../../scripts/personal-vm/README.md) · [实验与失败记录](../experiments/VM01-personal-vm.md)。本轮只关闭独立VM可行性任务，自动唤醒、调度、执行中恢复、浏览器、memory及原M0/M1其余gate未验收。

## GitHub 交付（2026-10-27）

GH01 已完成：项目已初始化 Git 并上传 private repository [mclin082-alt/personal-agent](https://github.com/mclin082-alt/personal-agent)，默认分支 main；凭证、private / work、原始 evidence 与部署包留本地。检查、范围及云端接手限制见 [GitHub 交付](github-handoff.md)。Codex Cloud environment 尚未配置，夜间开发任务尚未启动；M0—M4 状态不变。

## Roadmap 总览

更新：2026-10-28。这里是当前路线与进度总览；下方专项执行章节按日期保留历史，当前状态以上方最新交付及本节为准。

**我们要做什么：** 用户通过网页 ChatUI 发任务，Personal Agent 在云端个人环境里使用工具、操作浏览器、后台执行，并保存结果。v0.1 的终点是你先完成瑞幸真实取餐，再让朋友用自己的账号，从首次连接开始独立完成。

**已经做了什么：** LibreChat 登录、聊天、历史记录和双账号聊天隔离已验证；ChatUI → 云端 runtime → 后台执行 → 重开查结果 → 下载报告的最小链路已通过。当前 demo 使用共享 ECS 中的独立容器，任务是合成数据报告；单用户独立VM已由VM01补证；双用户独立环境和真实业务执行仍待验证。

| Milestone | 要交付什么 | 怎么验收 | 当前进度 |
| --- | --- | --- | --- |
| M0 · 架构与复用验证 | 明确 Client / Server、组件位置、LibreChat 与 runtime 的复用方式、资源与成本 | 架构边界清楚；最小模型 / 工具循环跑通；个人 VM 和正常价格有证据 | 进行中：位置文档、本地循环与成本模型已交付；VM01补齐单用户独立VM和目录报价；完整 Runtime 最终选型待验证 |
| M1 · 单用户云端 Agent | ChatUI 接入个人云 VM，支持工具 / 受限浏览器、任务结果与文件、基础 memory | 网页发任务，离开后继续，重开看同一结果并下载；个人 VM 的执行区与可信侧隔离；明确保存的偏好在新聊天生效 | 进行中：最小云端链路及单用户独立VM已通过；浏览器、基础 memory 及正式任务契约等原阶段 gate 未完成 |
| M2 · 双用户与真实服务 | 两个独立个人环境、各自服务连接、凭证管理、操作确认与用户接管 | 两人分别连接自己的服务并完成只读任务，数据 / 文件 / 凭证互不可见；需确认的操作受后端约束，接管期间 Agent 暂停观察和控制 | 待开始；已有 R01 云浏览器登录与只读实验可复用，完整连接验收尚未通过 |
| M3 · 可靠后台与成本控制 | 环境启停、持久化、任务调度、故障恢复、取消和用量记录 | VM 停止 / 重启后数据保留；中断任务按状态恢复且不重复外部动作；取消后停止后续执行；空闲费用与用量可核实 | 待开始 |
| M4 · 两人真实瑞幸闭环 | 选店选品、订单确认、本人付款、结果恢复与取餐 | 你先真实取餐；朋友从首次登录 / 连接自己的账号开始独立完成，全程不接触 Token 或配置 | 待开始 |

安全校验、持久化和基础恢复从 M1 开始，M2 / M3 逐步补齐；表中阶段不会推迟必要的安全前置条件。每阶段以实际证据验收，最小 demo 通过不等于整个阶段完成。M0 / M1 存在交叉验证，剩余 gate 继续保留。

**下次继续从哪里开始：** 按顶部 [当前开发优先级与交付路线图](#当前开发优先级与交付路线图2026-10-28)L01已完成，下一工作包是L02单用户真实连接与只读。自动 lifecycle 与 20 并发在两人业务验收后实施；原 M0–M4 能力缺口保留追踪。

证据入口：[C01 基础聊天](cloud-chat-c01.md) · [M0 验证](runtime-m0.md) · [M1 云端 demo 与剩余项](runtime-m1.md) · [R01 服务连接实验](connection-r01-e03.md)。下方 P0—P6 与 D / R / V 任务保留为瑞幸业务的细化清单，整体推进顺序以顶部 L01–L06 为准。

## 当前执行：M1 · 最小云端链路（2026-10-26）

本轮以用户最新范围为准：单用户合成任务、ChatUI接收与最终结果、关网页后台继续、重新打开找回同任务和下载、可信身份拒绝越权。沿用LangGraph候选，不重新做完整选型。搜索、memory、浏览器、定时、瑞幸、支付和multi-agent不在本轮。

| 任务 | 状态 | 实际进度与下一步 |
| --- | --- | --- |
| M1 最小云端端到端验证（本轮限定范围） | 已完成 | 用户明确授权后，真实ChatUI → 共享ECS独立Runtime → 原会话结果 / 下载通过；关网页后台继续、匿名与真实错用户403、基本执行限制和C01保留通过。首次DNS失败一次修复后继续原task，4次模型调用。demo在线；独立VM与原阶段其余gate未通过。见[M1交付](runtime-m1.md)与[M1 ledger](../experiments/M1-runtime.md) |

已在现有2核4GiB共享ECS部署两个独立容器并通过本轮云链路，个人独立VM仍未验证；M0-B云VM与正常报价gate保持未完成。下方M0 / C01章节保留历史，当前动作以上述M1为准。

## M0 · 架构与复用方案记录（2026-10-26）

用户在 C01 完成后要求先理解 Muse 架构、复核 M0—M4，再开展 M0 前半段的组件位置设计。本节保留该阶段记录；下一步以上方 roadmap 为准。下方 C01 的“下一步联网搜索”保留为此前安排。C01 的已完成结果及瑞幸任务状态不变。

| 任务 | 范围 | 状态 | 完成条件与证据 |
| --- | --- | --- | --- |
| M0-A 组件位置 | Client / Server、共享平台 / 个人 VM、执行区 / 可信侧、持久存储及外部服务；标明现有资源与目标差距 | 已完成（文档范围） | [位置基线](../design/platform/system-architecture.md#m0-a--组件运行位置基线)；[静态验证](validation-log.md#m0-a--组件运行位置文档) |
| M0-B 选型与最小验证 | LibreChat 适配、runtime / 模型工具循环、VM 与持久化、接口、安全及资源成本 | 待验证 | 本机必要5组检查通过，独立LangGraph路线已记ADR；成本模型与M1清单已交付，云VM与当前账号具体报价未验证；见[M0交付](runtime-m0.md)与[ledger](../experiments/M0-runtime.md) |

M0 整体状态：进行中。M0-A文档完成，M0-B本地接口 / runtime必要实验通过；云VM与具体报价待验证。M1本轮最小云链路已完成（见顶部），原阶段其余gate待验证，M2—M4尚未开工；不以本机容器代替个人VM，不把预算假设当作实际账单。

## C01 云端多用户聊天记录（2026-10-26）

用户确认先交付最基础的云端多用户 Chatbot，再加搜索、memory 与瑞幸。C01 已于 2026-10-26 完成：本人和朋友各自登录 HTTPS 网页完成真实千问对话，聊天隔离与历史恢复通过。下一优先级为联网搜索；本轮不依赖 R01 完成。

当前任务、执行与验收入口：[C01 执行记录](cloud-chat-c01.md)；路线实验：[C01 ledger](../experiments/C01-cloud-chat.md)。下方瑞幸阶段和历史状态保留，原“下一动作”属于瑞幸工作线。

状态：C01 已完成；D01 已完成；联网搜索待拆分；R01 云浏览器连接路线验证进行中，D02 与其余实施任务待开始。
更新：2026-10-26。

## 当前看板

| 你想知道什么 | 现在的答案 | 去哪里看 |
| --- | --- | --- |
| 唯一 System Architecture 在哪里？ | Main Diagram、component boundaries、multi-user flows 与 evidence snapshot 都在同一文件 | [System Architecture](../design/platform/system-architecture.md) |
| 我现在应该做什么？ | L01 本地通过；下一轮 cloud deployment / smoke 后进入 L02；按 L01–L06 推进 | [Roadmap 总览](#roadmap-总览) |
| 我现在在哪个阶段？ | M1 进行中：最小云任务链路、单用户 VM 已通过；M0 完整 runtime 验收仍未关闭 | [Roadmap 总览](#roadmap-总览) |
| 我已经做了什么？ | C01 双账号聊天、M0 本地循环、M1 云任务链路、VM01 独立 ECS / 正常重启保留 / 手动 economical stop | [C01](cloud-chat-c01.md)；[M0](runtime-m0.md)；[M1](runtime-m1.md)；[VM01](personal-vm-vm01.md) |
| 我还要做什么？ | M1 剩余能力、multi-user routing / isolation、automatic lifecycle、可靠后台、两人真实瑞幸闭环及 production capacity / operations | [Architecture gates](../design/platform/system-architecture.md#delivery-gates)；[Roadmap](#roadmap-总览) |
| 什么阻碍了下一步？ | C01 没有剩余阻碍；瑞幸工作线的账号归属、官方撤销、托管规则及朋友独立连接仍缺证据，订单恢复也待后续 | [当前主要阻碍](#当前主要阻碍) |

使用方法：日常进度以本文件为入口。任务开始时把状态改为 `进行中`；实现完成后改为 `待验证`；完成条件通过并在 Validation Log 留下证据后改为 `已完成`。探索性任务的每次尝试写入 experiments；一次尝试失败时，若仍有合理候选，本任务保持 `进行中`。阶段表的状态随所属任务和 exit gate 更新。

## Delivery Lifecycle

本文件是“要做什么、做到哪里、还缺什么”的 single source of truth。需求是否成立看 PRD，逐次路线与失败历史看 Experiments，系统如何设计看平台整体架构与瑞幸业务 Technical Design，实际验证证据看 Validation Log；本文件只维护阶段、任务、依赖、状态、gate 和入口链接。完整职责见 [Delivery README](README.md)。

阶段可以在依赖允许时并行推进。进入下一阶段以 exit gate 和证据为准，文档已写、代码已提交或界面可演示都不自动代表阶段完成。

| Phase | 目标 | 包含工作 | Exit gate | 当前状态 |
| --- | --- | --- | --- | --- |
| P0 · Feasibility & Foundation | 消除外部接入与底座的关键未知 | R01、D01、D02 | 瑞幸连接路线有结论；固定底座版本可运行；可复用能力有源码与本地证据 | 进行中 |
| P1 · Identity & Connection | 建立可信用户身份和独立品牌连接 | ID01、D03 | 可信会话映射稳定 `user_id`；朋友可用的连接流程已确定；真实只读查询成功 | 待开始 |
| P2 · Core Experience | 完成 memory、选店选品与订单预览 | D04、D05 | 新聊天偏好可用；真实门店、规格、报价和预览满足验收 | 待开始 |
| P3 · Transaction & Recovery | 完成安全确认、创建、支付和状态恢复 | D06、D07、S01—S06 | 安全 gate 全部通过；创建结果和恢复路径可保守处理 | 待开始 |
| P4 · Founder Dogfood | 发起者完成一次真实闭环 | V01 | 从偏好到本人付款、查询和真实取餐，有脱敏证据 | 待开始 |
| P5 · Limited Pilot | 朋友从首次使用开始独立完成 | V02 | HTTPS 受限部署可用；朋友无需开发者代操作完成真实取餐 | 待开始 |
| P6 · v0.1 Closeout | 固化可交付版本及后续问题 | REL01 | 验收结果、部署版本、遗留问题和后续决策均可追溯 | 待开始 |

任务状态统一使用：`待开始`、`进行中`、`阻塞`、`待验证`、`已完成`。只有完成条件满足且 Validation Log 有对应证据时，才标为 `已完成`。

## 依赖关系

```text
R01 首次连接可行性 ──────────┐
D01 源码与环境 → D02 底座核实 ├→ ID01 身份会话 → D03 服务连接 → D05 订单预览
                 └─────────────┴→ D04 memory ────────────────┘
D05 → D06 确认 / 提交 / 本人支付 → D07 结果恢复
D03—D07 的安全检查 → V01 本人取餐 → V02 朋友独立取餐 → REL01 v0.1 收尾
```

R01 与 D01 / D02 可以推进独立部分；未解决授权时可用模拟接口或开发凭证验证内部链路，不将其记为朋友连接通过。每步按证据推进，当前不承诺未经环境检查的工期。

## 工作清单

| ID | 工作 | 具体交付与完成条件 | 依赖 | 状态 |
| --- | --- | --- | --- | --- |
| R01 | 瑞幸首次连接验证 | 找到满足 P02 的连接路线；R01-E01 证据不足、R01-E02 产品验收失败均已搁置，R01-E03真实ECS+Android登录、自动交接、只读及断开清理已验证，归属和独立用户等条件未通过；完成条件含手机独立操作、账号归属、凭证隔离、只读 MCP、过期 / 撤销与托管规则；见 [Experiment Ledger](../experiments/R01-connection.md) | 用户参与真实登录；官方文档；隔离浏览器环境 | 进行中 |
| D01 | 固定底座与准备环境 | 已固定 v0.8.8 / e8f3be0 与镜像 digest；license 初查、运行与 mock smoke 通过；见 [执行记录](foundation-d01.md) | 本机环境检查 | 已完成 |
| D02 | 核实可复用能力 | 登录 / 历史 / 双用户、MCP 用户凭证、memory、审批检查；更新 ADR | D01 | 待开始 |
| ID01 | 产品身份与会话 | 选择适合两人试用的 authentication method；可信会话映射唯一、稳定的内部 `user_id`；登录标识可更换；退出与过期失效 | D02 | 待开始 |
| D03 | 服务连接 | 专用连接入口、后端凭证、可信 `user_id` 归属、过期 / 断开处理；只读瑞幸工具跑通 | R01、ID01 | 待开始 |
| D04 | 个人 memory | 明确记住 / 修改 / 删除、新聊天召回、双用户隔离 | D02 | 待开始 |
| D05 | 选店选品和预览 | 位置入口、真实规格、报价、可选优惠、订单卡和内容变更 | D03；可先 mock | 待开始 |
| D06 | 确认、提交、本人支付 | 快照批准、单次消费、持久化订单、不明结果分支；真实支付入口适配 | D05；安全前置检查 | 待开始 |
| D07 | 结果查询和恢复 | 持久化查询任务、官方状态与取餐码、刷新 / 重启恢复、终态停止 | D06 | 待开始 |
| S01—S06 | 安全验证 | 对应 security-design 的六项门槛均有记录；高风险缺陷修复 | 随 D03—D07 执行 | 待开始 |
| V01 | 本人真实取餐 | 自己完成偏好、新聊天点单、确认、本人付款、查询、取餐 | 相关安全检查通过 | 待开始 |
| V02 | 朋友受邀测试 | HTTPS、受限访问、自己的登录和瑞幸账号；全过程独立操作，记录帮助点 | V01；全部试用门槛 | 待开始 |
| REL01 | v0.1 交付收尾 | 固定部署版本；核对 PRD、架构、计划和验证记录；记录 known issues、运行边界与下一阶段决策 | V02 | 待开始 |

## 任务执行格式

每项实施时补：负责人、开始 / 完成日期、具体修改、验证命令或操作、预期 / 实际结果、证据链接、剩余问题。只有完成条件通过才标为完成。

D01：负责人 Codex；开始 / 完成日期均为 2026-10-24。具体配置、复现、许可初查、边界与遗留项见 [D01 执行记录](foundation-d01.md)，验证证据见 [Validation Log 的 D01 记录](validation-log.md#d01--固定底座与本地运行)。

R01：负责人 Codex，开始日期 2026-10-24。项目发起者完成手机号和短信验证码操作；真实登录、Token 有效期和删除流程已观察并脱敏记录。逐次尝试、结论边界和重启条件统一保存在 [R01 Experiment Ledger](../experiments/R01-connection.md)。当前 task 仍为 `进行中`，不会因 E01 / E02 未通过而删除其历史，也不会在 E03 未验证前宣称路线成立。

## 用户参与点

用户负责实际身份验证、验证码 / 登录授权、选定真实门店及偏好、确认真实订单、本人付款、邀请朋友和反馈。开发承担环境、实现和可执行验证；避免让用户处理开发者 Token 或配置来满足产品验收。

## 当前主要阻碍

| 编号 | 问题 | 解除条件 |
| --- | --- | --- |
| B01 | 已观察的手动 Token 体验不满足验收；云浏览器自动连接可行性和托管规则尚未确认 | 验证用户官方登录、服务端安全凭证交接及 MCP 使用，核查接入规则，再以朋友账号独立复测；也保留官方 OAuth / 合作路线 |
| B02 | 底座已固定并运行，可复用能力待核实 | D01 已有证据；D02 补齐能力结论 |
| B03 | 创建不明结果恢复能力未知 | 官方幂等 / 查单能力确认，或形成保守停单与人工核查策略 |
| B04 | 产品 authentication method 尚未选择 | D02 核实底座后，为两人试用选定并验证一种可信登录方式；不限定手机号或邮箱 |
| B05 | 瑞幸连接或手机支付是否要求手机号、目标手机环境是否适配未知 | 在 R01 与 D06 分别记录外部要求并用目标环境实测 |

## 瑞幸工作线历史下一动作（2026-10-25）

当前执行顺序见顶部 L01–L06。以下保留当时记录。

2026-10-25当前结果：真实ECS公网HTTPS/WSS、Android官方登录、自动凭证交接、auth context关闭后的真实门店只读及断开清理已验证。Tailscale路线已搁置卸载；worker/Caddy已停止，ECS保留运行。优先补品牌侧账号归属、官方撤销与托管许可；修正主动关闭登录窗口后noVNC误报，再安排独立用户与iPhone复测。R01整体仍进行中，D02待开始；未创建订单、取消或付款。见[执行记录](connection-r01-e03.md)。

以下为历史执行更新，按日期保留。

### 云资源选择更新（2026-10-24）

用户要求暂停 DigitalOcean 注册与付费推进，优先核对人民币支付的国内方案。当前优先候选为阿里云中国站 ECS 中国香港试用，腾讯轻量备选；AgentBay 单独核查。公开规则已核实，个人资格 / 无预充值 / 具体订单仍未验证。用户批准前不注册付费服务、不领取会开通后付费的权益、不充值、不创建可能收费的实例。完整比较见 [云资源复核](../research/cloud-selection-r01.md)。R01 进行中，真实 cloud 尚未部署；D02 待开始。

### 真实云执行更新（2026-10-25）

已有用户创建的阿里云香港ECS；源码校验、AMD64构建、六组云端合成测试、私有worker无鉴权401、官方页面200与无效合成凭证MCP401已验证。用户选择保持私有入口，未提交80/443规则，未启动公网HTTPS；临时worker检查后正常停止、tmpfs vault清理，ECS保留运行。下一步先明确手机到私有环境的访问通道；目标手机、有效凭证只读、账号归属与双真实账号仍待验证。详见 [执行记录](connection-r01-e03.md)。R01进行中，D02待开始。

### 私有手机接入准备更新（2026-10-25）

用户批准本次Tailscale私网方案；ECS官方客户端1.104.2已安装，独立loopback部署配置在本机及ECS检查通过；本轮7+4组本地合成回归通过，新容器smoke因本机Docker daemon不可用未执行。当前等待本人登录Tailscale电脑/手机与VPN，之后开发者配置节点限制并验证TLS/WSS，再进行新的官方登录。产品面向Android与iPhone浏览器，本轮Android仅为测试设备。R01仍进行中，D02待开始；[执行记录](connection-r01-e03.md)。

### 当前方向更新：run06（2026-10-25）

用户明确砍掉Tailscale流程并在安全组提交时确认开放现有ECS公网80/443。客户端已卸载，改用受invitation保护的HTTPS网页；无需安装新客户端。正在执行真实云基础设施上的公网TLS/WSS合成预检，尚未启动新的真实品牌登录；完成后由用户浏览器亲自输入短信验证码。R01进行中，D02待开始。此前run05记录保留为已搁置历史。

### 真实手机连接进展（2026-10-25，run06）

当前Android手机官方登录、自动凭证交接、画面/context关闭后真实MCP协议与queryShopList已通过（8工具、8家门店）。用户无需复制品牌Token或安装VPN；入口鉴权循环已修复并手机确认。待完成真实断开核对、账号归属、官方撤销、朋友独立连接/iPhone与托管许可。R01仍进行中，D02待开始；[证据](connection-r01-e03.md)。

### run06收尾（2026-10-25）

用户断开后云端凭证记录1→0，worker与HTTPS正常停止，tmpfs凭证删除，80/443不再监听。当前保留已批准安全组规则、VM与镜像；ECS继续消耗试用额度。下阶段限制见当前看板与下一动作，D02未开始。

### 平台架构文档基线（2026-10-26）

本轮完成范围为文档整理：新增 [Muse 整体架构研究](../research/meta-muse-architecture.md) 和 [Personal Agent 平台架构草案](../design/platform/system-architecture.md)，同步愿景、目录导航与瑞幸业务设计职责。平台方向与 1,000 注册用户 / 20 并发环境目标已获用户确认；具体技术选择、workload、容量与平台能力均未验收。

文档任务 DOC01 已完成，静态检查与边界见 [验证记录](validation-log.md#doc01--平台架构文档基线)。本轮没有代码、云部署或运行测试；R01、D02 及业务阶段状态保持原有口径。平台建设的任务拆分及与瑞幸 v0.1 的阶段映射待后续规划。


2026-10-30 LIA-E04：静态代码确认解析异常进入普通聊天的路径；本机 HTTP 验收审批被拒，新增模型调用0，未改源码/配置，G3保持失败。见 [执行记录](lia-reuse-spike.md)。


2026-10-30 LIA-E04续：权限阻断解除；两条真实建任务请求均未创建，分别选错工具/无效澄清。16次模型请求记录；失败保护局部修复13项离线检查通过，完整G3仍失败，建议搁置当前组合。上游lint/unit因缺task未执行成功。见[执行记录](lia-reuse-spike.md)。
