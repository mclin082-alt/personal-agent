# 项目地图 · Project Map

更新：2026-11-03（含方向决定）。用途：回答「我在做什么、做过什么、现在停在哪里、下一步要先决定什么」。本文只做**导航与归纳**，不新增需求或决定；细节和证据以链接到的原文档为准。

## 0. Front door: the repo documents the owner should know (ADR 0037, 2026-11-13)

> Language note: this section is in English; sections 1 to 7 below are historical and in Chinese. This list lives only here. Feishu pages are found through the 地图 page of the main-work space, then the tree (ADR 0047): https://jcn6q1v5652h.feishu.cn/wiki/VfJQwlfxqiWlPSkbZ7gcXtS0noc

Why and for whom lives in Feishu; what exactly, how and is it proven lives here. These are the ones to know; everything else is the agent's working set or a record.

| # | Title | What it answers | Path |
| --- | --- | --- | --- |
| 1 | PRD v0.2 | What we promise to build | `docs/product/prd-v0.2.md` |
| 2 | Implementation plan | Now / Next / Later, task status, backlog (B-IDs) | `docs/delivery/implementation-plan.md` |
| 3 | Daily file (today's) | What happened today and why | `docs/delivery/daily/YYYY-MM-DD.md` |
| 4 | Design: agent | How the AI thinks and acts: loop, **tools**, prompts, memory, models, guardrails, evals | `docs/design/agent/` |
| 5 | Design: features | What the student gets: chat, items, notifications, goals, libraries, WeChat, sign-up, UI | `docs/design/features/` |
| 6 | Design: platform | What it runs on: architecture, data, security, deployment | `docs/design/platform/` |
| 7 | ADR list | Every decision and its reason | `docs/decisions/` |

Design documents state the current design only (ADR 0037 §6). Historical files stay in the folder of their question with `Status: Replaced` on the first line. Evidence and sourced facts: `docs/research/`, `docs/experiments/`, `docs/delivery/`.

## 1. 一句话：我在做什么

**North Star（各阶段一直没变）：** 一个中国版 Meta Muse——长期记住用户、代表用户把真实事务推进到完成的 Personal Agent。用户用自己的账号；涉及外部动作时先确认，付款由本人完成；状态必须有证据。

**一直在变的是两件事：**

| 维度 | 变化轨迹 |
| --- | --- |
| 首个验证场景（wedge） | 瑞幸到店自取 → 基础云端聊天 → Muse 式个人云平台 → 大学生事务（Submit / Attend / Collect） → 本人自用的 Hermes 助理 |
| 构建方式（build vs reuse） | LibreChat 做底座 → LibreChat 交互层 + 自建 LangGraph runtime + 每用户 VM → 整套复用开源产品（LIA） → 复用 Hermes |

所以 repo 里曾有多套「当前计划」并存：新阶段开始时没有正式关闭旧阶段。**2026-11-03 起，方向已确定（第 4 节），且只有一个当前计划（第 5 节）。**

**当前方向：** 面向中国大学生的 Muse 式事务助理。自有 App 为主场，微信是输入渠道之一；共享系统、自建精简系统；手机 Web 先行，提醒使用手机自带日历 / 提醒能力。见 [PRD v0.2](product/prd-v0.2.md)。

**Update 2026-11-04:** the Web phase is a dashboard with no reminders; reminders come with the native App ([ADR 0016](decisions/0016-web-phase-dashboard-without-reminders.md)).

## 2. 六个阶段

| # | 日期 | 阶段 | 当时要回答的问题 | 结果 | 主要文件 |
| --- | --- | --- | --- | --- | --- |
| 1 | 10-24 — 10-25 | **瑞幸 v0.1 + LibreChat 底座** | 能否用开源底座让本人和朋友通过 agent 真实点瑞幸 | D01 本地底座通过；R01 手动 Token 路线失败，隔离云浏览器登录 + 手机只读门店通过；账号归属未证实。**从未下过真实订单**；D02 未开始 | [vision](product/vision.md)、[PRD v0.1](product/prd-v0.1.md)、[ADR 0001](decisions/0001-agent-foundation.md)、[D01](delivery/foundation-d01.md)、[R01 ledger](experiments/R01-connection.md)、[瑞幸调研](research/luckin-integration.md) |
| 2 | 10-26 | **C01 云端多用户聊天** | 先交付一个能用的多用户 Chatbot | **已完成**：本人与朋友各用自己账号在 HTTPS 上和千问聊天，朋友用真实手机 | [C01 里程碑](product/chat-milestone.md)、[C01 交付](delivery/cloud-chat-c01.md)、[ADR 0002 · cloud chat](decisions/0002-cloud-chat-deployment.md)、`app/chat/` |
| 3 | 10-26 — 10-29 | **Muse 式个人云平台** | 每人一台云电脑、后台执行、1,000 注册 / 20 并发怎样设计 | M0 独立 LangGraph runtime、M1 云端最小链路、VM01 单用户独立 VM、L01 可信任务契约均通过；**L02–L06 未开始** | [System Architecture](design/platform/system-architecture.md)、[ADR 0002 · runtime](decisions/0002-independent-runtime.md)、[0003](decisions/0003-personal-vm-feasibility.md)、[0004](decisions/0004-multi-user-control-plane.md)、[0005](decisions/0005-launch-priorities.md)、[0006](decisions/0006-l01-single-broker-task-contract.md)、[L01](delivery/task-foundation-l01.md) |
| 4 | 10-29 — 10-30 | **转向学生场景 + 复用完整开源产品** | 新的产品发现（学生事务）下，能否少改一个现成开源产品直接交付 | 写了 Discovery Brief 与 Task Catalog V0.2；LIA 原版跑起来，但自然语言建任务「声称成功、实际无记录」，**G3 失败，建议暂停，未采用** | [Task Catalog V0.2](product/discovery/task-catalog-v0.2.md)、[Discovery Brief PDF](product/discovery/product-discovery-brief-v0.1.pdf)、[复用方案](design/platform/open-source-reuse-plan.md)、[候选调研](research/personal-agent-repo-shortlist-2026-10-29.md)、[LIA ledger](experiments/LIA-reuse.md) |
| 5 | 10-30 — 10-31 | **Hermes** | Hermes 能否提供 memory、定时、工具、多用户入口；能否作为本人的云端助理 | 本地 E01–E07：memory、cron、幂等、双容器隔离、Google 日历只读、受邀门户 A/B 路由通过；**路线继续验证，未采用**。云端个人 Hermes：HC01 HTTPS 网页可用；HC02 安卓键盘问题、HC03 iCloud 401 阻塞、HC04 微信与既有 TODAY 绑定冲突，均未完成 | [Hermes ledger](experiments/Hermes-reuse.md)、[Hermes 本地交付](delivery/hermes-reuse-spike.md)、[Hermes cloud](delivery/hermes-cloud.md)、[ADR 0007](decisions/0007-personal-hermes-cloud-access.md) |
| 6 | 11-02 — 11-03 | **战略复盘 + 知识管理** | 退一步看：到底该怎样做、文档怎样管 | 外部 AI 讨论形成 [Strategy Brief](product/Personal%20Agent%20for%20China%20Product%20and%20Technical%20Strategy%20Brief.md)（工作草稿，**未参考 repo**）；[ADR 0008](decisions/0008-repo-lark-boundary.md) 提出 Repo / Lark 分工（Proposed） | 同左 |

每天的细节（计划、按时刻的时间线、复盘）见 [daily 文件](delivery/daily/README.md)，每天一段摘要见 [Status Log](delivery/status-log.md)。

## 3. 现在实际有什么

### 已证实可用的资产（可被下一阶段复用）

| 资产 | 证据 | 可复用于 |
| --- | --- | --- |
| 多用户登录、邀请、聊天历史、账号隔离（LibreChat v0.8.8） | [C01](delivery/cloud-chat-c01.md) | 任何需要账号与 Web 聊天入口的方案 |
| 可信任务契约：持久接收、去重、claim lease、取消、owner 校验、中断 → needs_review | [L01](delivery/task-foundation-l01.md)，代码在 `scripts/runtime-m1/` | Strategy Brief 中的「task store and state machine」 |
| 独立 runtime + 模型代理（执行区不持有 key） | [M0](delivery/runtime-m0.md)、[M1](delivery/runtime-m1.md) | 以后的 agent runtime / sandbox |
| 单用户独立 VM 部署与恢复 | [VM01](delivery/personal-vm-vm01.md) | Tier 2/3 隔离 |
| 瑞幸隔离云浏览器登录 + 只读门店查询 | [R01-E03](delivery/connection-r01-e03.md) | 瑞幸路线（若继续） |
| Hermes 受邀门户：邀请激活、稳定 user UUID、tenant 路由、Google OAuth（合成检查） | [E07](delivery/hermes-reuse-spike.md#e07--local-trusted-portal-and-mobile-layout)，代码在 `scripts/hermes-portal/` | Hermes 多用户路线（若继续） |
| 本人云端 Hermes 网页 | [HC01](delivery/hermes-cloud.md) | 本人日常使用 / 观察需求 |

### 云资源（按最后记录，未重新核查）

- **第二台阿里云 VM（香港，2 vCPU / 4 GiB）**：运行原生 Hermes + HTTPS 网页（HC01），持续计费。
- **原共享 VM**（C01 聊天与 M1 demo）：已停机，磁盘保留，仍有存储费用。因此 C01 网址目前不可用。
- 具体费用与当前状态以阿里云控制台为准。

### 没有做到的事

- 没有任何一次真实瑞幸下单、付款或取餐（PRD v0.1 的验收终点）。
- 没有学生用户访谈或试点（Discovery Brief / Task Catalog 的研究计划）。
- 没有 1,000 / 20 容量验证、自动启停或双用户独立环境的业务闭环。
- LIA、Hermes 都未被 ADR 采用为底座。

## 4. 方向决定（2026-11-03）

原先的冲突已由用户在 2026-11-03 讨论中决定：

| # | 问题 | 决定 | 记录 |
| --- | --- | --- | --- |
| Q1 | 首个验证场景 | 大学生事务：Submit / Attend / Collect | [PRD v0.2](product/prd-v0.2.md) |
| Q2 | 首批用户的架构 | 一个共享系统；每用户独立环境留作后续分层 | [ADR 0009](decisions/0009-shared-system-first.md) |
| Q3 | 底座 | 自建精简系统（AI coding agent 编写），复用 L01 等已验证资产；Hermes 作为本人助理与参考 | [ADR 0009](decisions/0009-shared-system-first.md) |
| Q4 | 渠道 | 自有 App 为主场；微信官方 AI 渠道是输入之一，消息进同一收件箱；系统自动处理，不做人工审核 | [ADR 0010](decisions/0010-wechat-as-one-channel.md) |
| Q5 | 平台与提醒 | 手机 Web 先行 → pilot 后 iPhone App → Android 待定；提醒用手机自带日历 / 提醒事项 / 闹钟的副本。2026-11-04: Web phase has no reminders; reminders start with the native App | [ADR 0011](decisions/0011-web-first-and-phone-native-reminders.md)、[ADR 0016](decisions/0016-web-phase-dashboard-without-reminders.md) |
| Q6 | 长期形态（2026-11-05） | 云端驻留的 agent，而非用户设备上的 agent；通过接口行动，不用 GUI 操作第三方 App；首版计划不变 | [ADR 0018](decisions/0018-cloud-resident-agent-no-gui.md)、[Muse standard](product/muse-standard.md) |
| Q7 | 工作模式（2026-11-06） | 每天先完成对外配额，之后 repo 随便做（2026-11-08 取代仓库冻结），2026-12-06 复盘 | [ADR 0023](decisions/0023-outward-first-daily-quota.md)、[ADR 0019](decisions/0019-outward-first-four-weeks.md)（部分取代） |
| Q9 | Goals（2026-11-09） | 照抄 Muse 的 Goals 页 + 日历打勾闭环；不发提醒（只显示）；日程可有开始 / 结束时间 | [ADR 0024](decisions/0024-goals-and-calendar-events.md) |
| Q10 | 联网搜索（2026-11-09） | chat 加通用 `web_search`，用最便宜的 DeepSeek Search，不做对比，不好再换；来源由服务器从结果生成；每人每天 10 次 | [ADR 0025](decisions/0025-web-search-via-deepseek.md) |
| Q8 | 知识分工（2026-11-06） | 三处：飞书 Planning、飞书 Personal Agent、repo；一个三问判断；只放链接 | [ADR 0020](decisions/0020-three-homes-feishu-planning-feishu-pa-repo.md) |
| Q11 | Agent runtime (2026-11-10) | We write our own runtime: a shared brain (append-only run log in PostgreSQL, one step per job, a gate the model cannot change) with per-task hands (tools, connectors, browser, sandbox). Replaces LangGraph and "a VM per user first". ADR 0018's ban on operating third-party sites is unchanged | [ADR 0028](decisions/0028-own-agent-runtime-shared-brain-per-task-hands.md) · [design](design/agent/loop.md) · [research](research/agent-runtimes-2026-11.md) |
| Q12 | Sign-up for the 小红书 launch (2026-11-11) | One public sign-up code per post, capped (default 100 accounts), switchable off; personal invite codes stay; a required data notice at sign-up. Replaces ADR 0013's invite-only rule; 备案 still unverified | [ADR 0029](decisions/0029-public-signup-code-with-cap.md) |
| Q13 | More use after the free allowance (2026-11-11) | The owner gives reset cards by hand in the 小红书 group (`pnpm admin reset-card`); the limit message points there; a public contact line on the login page, notice and Settings | [ADR 0030](decisions/0030-reset-cards-and-contact-line.md) |
| Q14 | How WeChat connects (2026-11-11) | One connection per student by QR scan, through WeChat's personal AI-contact channel; text and images only; logins stored sealed; tasks confirmed in the App (this last point is a default, the owner has not decided). Built, not yet tested with a real account | [ADR 0031](decisions/0031-wechat-channel-per-student-connection.md) |
| Q15 | How a student's data is deleted, and launch safety values (2026-11-11) | Admin command `pnpm admin delete-user` removes the account and everything it owns, including files; cost rows stay without the account. WeChat only for students on `WECHAT_USER_IDS` (empty = nobody). First public batch: ¥300 monthly budget | [ADR 0032](decisions/0032-account-deletion-and-launch-safety-values.md) |
| Q16 | What the owner can see about users, and how a crash is noticed (2026-11-11) | `pnpm admin stats`: health, cost, sign-ups, activity, message-to-task path, failures, per-account rows; counts only, text columns not granted to `pa_system`. Crash alert from an outside uptime monitor on `/api/healthz` | [ADR 0033](decisions/0033-owner-stats-counts-only.md) |
| Q17 | Where feedback and competitor features live (2026-11-12) | One Feishu Base "Feedback & Competitors": tables Competitor Features and User Feedback (own tests, our users, other products' users). Thinking and decisions there; the repo backlog keeps B-ID, one line, link, build status | [ADR 0034](decisions/0034-feedback-and-competitors-in-feishu.md) |
| Q18 | Notifications in the Web phase (2026-11-13) | Web Push notifications to home-screen iPhone / iPad students before each confirmed task; defaults changed by chat; Android none yet. Replaces ADR 0016's "no reminders" | [ADR 0035](decisions/0035-web-push-notifications-for-home-screen-app.md) |
| Q19 | Notification time as a field (2026-11-13) | Each item stores its own alert (default 10 min); one chat write tool `write_items` creates or edits items; asked-for edits apply at once, new items still need a confirm | [ADR 0036](decisions/0036-alert-as-a-field-and-one-write-tool.md) |
| Q20 | Try before sign-up (2026-11-14) | Open registration without a code (cap 200); a visitor taps 「开始试用」 and sends 3 messages as a guest; sign-up keeps them; notifications need an account | [ADR 0038](decisions/0038-guest-trial-before-sign-up.md) |
| Q21 | Job hunting pages in Feishu (2026-11-30) | One question per page, current state only; the job hunting page is the owner's working page; decisions and history only in 决策记录; tracker is the owner's Base 目标公司与岗位; plus 通用材料, one page per company, PA 底子. Amends ADR 0037 §5 for this branch | [ADR 0040](decisions/0040-job-hunting-pages-one-question-current-state-only.md) |
| Q22 | The proactive loop (2026-12-02) | The problem is judgment, not reminding: with nobody asking, appear only when one finished thing is worth it. Three looks a day plus one after a conversation; a prepare call and a skeptical gate call; hard gates in code; one decision row per look. The model may now write three memory files (近况, 没办完的事, 偏好) through `remember`. The engine first, travel as its first test | [ADR 0041](decisions/0041-proactive-loop-judgment-first.md) · [design](design/agent/proactive.md) |
| Q23 | The main-work Feishu space (2026-12-05) | Top level: 地图 (read first by owner and agent), 求职, Personal Agent, Roadmap, archived projects, and one archive node for the old May–November system moved whole; project card on top of each project page; `feishu.py map / find / recent`. Amends ADR 0037 §3 and §5 | [ADR 0047](decisions/0047-main-work-wiki-live-vs-archive-one-door-per-project.md) |

仍未决定：微信回复是否直接完成确认；对外开放前的合规主体；Stage 1 系统架构（含多微信连接承载）；ADR 0008（Repo / Lark 分工，Proposed）。Decided 2026-11-10: [ADR 0027](decisions/0027-feishu-and-repo-what-and-structure.md) (what Feishu and the repo each hold, and the structure of each; Accepted; [ADR 0026](decisions/0026-feishu-repo-one-writer-per-fact.md) rejected).

## 5. 计划登记表

**规则：同一时间只有一个「当前计划」。** 其他计划都标明状态和替代者，文件保留原位、正文不改，只在顶部加一行状态。新计划替代旧计划时，用 ADR 记录，并更新本表与旧文件顶部状态行。

| 计划 | 状态 | 替代者 | 相关文档 | 相关代码 |
| --- | --- | --- | --- | --- |
| **学生事务助理 v0.2** | **当前** | — | [PRD v0.2](product/prd-v0.2.md)、[ADR 0009](decisions/0009-shared-system-first.md)–[0011](decisions/0011-web-first-and-phone-native-reminders.md)、[Stage 1 架构](design/platform/architecture.md) 与 [ADR 0012](decisions/0012-stage1-code-architecture.md)（Accepted）、[RM01](experiments/RM01-reminders-and-channels.md)、[research](research/china-app-filing-and-notifications.md)、[ADR 0013](decisions/0013-pilot-invite-and-login.md)、[ADR 0014](decisions/0014-model-usage-limits.md)、[ADR 0015](decisions/0015-database-row-level-security.md)、[ADR 0016](decisions/0016-web-phase-dashboard-without-reminders.md)、[ADR 0017](decisions/0017-s3-upload-file-types.md)、[ADR 0022 token limits](decisions/0022-token-based-usage-limits.md)、[ADR 0018 long-term direction](decisions/0018-cloud-resident-agent-no-gui.md)、[S0](delivery/stage1-s0.md)、[S1](delivery/stage1-s1.md)、[S2](delivery/stage1-s2.md)、[S3](delivery/stage1-s3.md)、[S4](delivery/stage1-s4.md)、[Implementation Plan 顶部](delivery/implementation-plan.md) | `app/web/`、`app/server/`、`packages/domain/`、`deploy/` |
| 瑞幸 v0.1（PRD v0.1、P01–P10、D / R / V 任务） | Superseded | PRD v0.2 | [PRD v0.1](product/prd-v0.1.md)、[技术设计](design/platform/technical-design.md)、[ADR 0001](decisions/0001-agent-foundation.md)、[R01](experiments/R01-connection.md)、[D01](delivery/foundation-d01.md) | `scripts/foundation/`、`scripts/connection/` |
| C01 云端聊天 | 已完成（历史资产） | — | [C01](delivery/cloud-chat-c01.md)、[ADR 0002 · cloud chat](decisions/0002-cloud-chat-deployment.md) | `app/chat/` |
| 个人云平台 M0–M4 / L01–L06（每用户环境、1,000 / 20） | Superseded（L01 规则复用） | ADR 0009 | [System Architecture](design/platform/system-architecture.md)、[ADR 0002](decisions/0002-independent-runtime.md)–[0006](decisions/0006-l01-single-broker-task-contract.md)、[M0](delivery/runtime-m0.md)、[M1](delivery/runtime-m1.md)、[VM01](delivery/personal-vm-vm01.md)、[L01](delivery/task-foundation-l01.md) | `scripts/runtime-m0/`、`scripts/runtime-m1/`、`scripts/personal-vm/` |
| 开源复用 LIA | 暂停 | ADR 0009 | [复用方案](design/platform/open-source-reuse-plan.md)、[LIA](experiments/LIA-reuse.md) | `scripts/lia-reuse/` |
| Hermes 多用户底座（E01–E07） | 不作为底座；保留参考 | ADR 0009 | [Hermes ledger](experiments/Hermes-reuse.md)、[交付](delivery/hermes-reuse-spike.md) | `scripts/hermes-reuse/`、`scripts/hermes-portal/` |
| 本人云端 Hermes（HC01–HC04） | 进行中（个人使用，非产品） | — | [Hermes cloud](delivery/hermes-cloud.md)、[ADR 0007](decisions/0007-personal-hermes-cloud-access.md) | `scripts/hermes-cloud/` |
| Strategy Brief 建议 | 部分采纳 | ADR 0009–0011 | [Brief](product/Personal%20Agent%20for%20China%20Product%20and%20Technical%20Strategy%20Brief.md) | — |
| Repo / Feishu 分工（ADR 0037，2026-11-13，按问题分，一个入口页） | **当前** | — | [ADR 0037](decisions/0037-feishu-and-repo-split-by-question-and-one-front-door.md) | — |
| Repo / Lark 分工 | Superseded | — | [ADR 0008](decisions/0008-repo-lark-boundary.md) → [ADR 0020](decisions/0020-three-homes-feishu-planning-feishu-pa-repo.md)（Accepted 2026-11-06） | — |

## 6. 编号速查

| 编号 | 含义 | 所属阶段 |
| --- | --- | --- |
| P01–P10 | PRD v0.1 功能需求（身份、连接、memory、选品、确认、下单、支付、恢复、控制、邀请） | 1 |
| D01 / D02 | LibreChat 固定版本与本地 smoke / 双用户、memory、MCP 检查（D02 未执行） | 1 |
| R01-E01…E03 | 瑞幸首次账号连接实验 | 1 |
| C01 | 云端多用户聊天 | 2 |
| M0 / M1 | 架构与 runtime 验证 / 单用户云端 agent 最小链路 | 3 |
| M0–M4 | 10-26 版能力里程碑（被 L01–L06 重新排序，保留追踪） | 3 |
| VM01 | 单用户独立 VM 可行性 | 3 |
| L01–L06 | 10-28 版交付路线图：任务基础 → 连接只读 → 本人闭环 → 朋友闭环 → 20 并发 → 容量验收（仅 L01 完成） | 3 |
| DOC02 / GH01 | 多用户架构文档 / GitHub 上传 | 3 |
| REUSE-DOC01 | 开源复用方案文档 | 4 |
| LIA-SPIKE01、G1–G5 | LIA 原版验证及其五个 gate | 4 |
| H01-E01…E07 | Hermes 本地验证各轮 | 5 |
| HC01–HC04 | 本人云端 Hermes：网页、安卓键盘、iCloud 日历、微信 | 5 |
| F01–F14 | PRD v0.2 功能需求（F07 / F08 deferred to native App） | 当前 |
| T01–T03 | Submit / Attend / Collect 任务类型 | 当前 |
| RM01 | 提醒与输入渠道实验（not run; A / C / D shelved 2026-11-04） | 当前 |
| DR01 | [Deployment region for the pilot](experiments/DR01-deployment-region.md) (Hong Kong candidate, mainland fallback; planned 2026-11-04) | 当前 |
| MU01 | [Start from an open-source Muse clone (nanoMuse), then find scenarios](experiments/MU01-muse-clone-reuse.md) (owner request, opened 2026-11-05) | 当前 |
| PE01 | [Per-user cloud environment: lifecycle manager and runtime](experiments/PE01-per-user-environment.md) (N12; E01 passed 2026-11-05) | 当前 |
| RT01 | [Our own agent runtime, tested on form filling](experiments/RT01-agent-runtime-form-filling.md) (N16; ladder for the browser hand, not run) | 当前 |
| MV01 | [One model for text and images](experiments/MV01-one-model-for-text-and-images.md) (DeepSeek Flash instead of the Qwen vision model; planned for after the first post, not run) | 当前 |
| N01–N12 | 当前交付任务（Implementation Plan 顶部）；N10 MU01 closed, N11 interface inventory, N12 cloud environment survey | 当前 |

注意：`docs/decisions/` 中有两个 ADR 0002（cloud chat 与 independent runtime），是当时编号重复，均保留。

## 7. 文件放在哪里

| 想找 | 位置 |
| --- | --- |
| 产品方向与需求；Muse 标准 | `docs/product/`（`archive/discovery/` 为学生方向原稿，非 PRD；`muse-standard.md` 为长期标准） |
| 试过什么、失败原因 | `docs/experiments/` |
| 外部事实 | `docs/research/` |
| 为什么这样选 | `docs/decisions/` |
| 目标设计 | `docs/design/` |
| 做到哪里、证据 | `docs/delivery/`；任务总表 [Implementation Plan](delivery/implementation-plan.md) |
| 代码 | `app/chat/`（C01）与 `scripts/`，各目录所属阶段见 [scripts/README](../scripts/README.md) |
| 未入库的本地内容 | `work/`（上游 clone）、`private/`、`docs/delivery/evidence/` 均被 `.gitignore` 排除，只在原开发机上 |
