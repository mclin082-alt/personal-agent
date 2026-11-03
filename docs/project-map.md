# 项目地图 · Project Map

更新：2026-11-03。用途：回答「我在做什么、做过什么、现在停在哪里、下一步要先决定什么」。本文只做**导航与归纳**，不新增需求或决定；细节和证据以链接到的原文档为准。

## 1. 一句话：我在做什么

**North Star（各阶段一直没变）：** 一个中国版 Meta Muse——长期记住用户、代表用户把真实事务推进到完成的 Personal Agent。用户用自己的账号；涉及外部动作时先确认，付款由本人完成；状态必须有证据。

**一直在变的是两件事：**

| 维度 | 变化轨迹 |
| --- | --- |
| 首个验证场景（wedge） | 瑞幸到店自取 → 基础云端聊天 → Muse 式个人云平台 → 大学生事务（Submit / Attend / Collect） → 本人自用的 Hermes 助理 |
| 构建方式（build vs reuse） | LibreChat 做底座 → LibreChat 交互层 + 自建 LangGraph runtime + 每用户 VM → 整套复用开源产品（LIA） → 复用 Hermes |

所以 repo 里有多套「当前计划」并存。它们不是互相矛盾的错误，而是不同阶段留下的记录；问题在于**新阶段开始时没有正式关闭或替代旧阶段**（见第 4 节）。

## 2. 六个阶段

| # | 日期 | 阶段 | 当时要回答的问题 | 结果 | 主要文件 |
| --- | --- | --- | --- | --- | --- |
| 1 | 10-24 — 10-25 | **瑞幸 v0.1 + LibreChat 底座** | 能否用开源底座让本人和朋友通过 agent 真实点瑞幸 | D01 本地底座通过；R01 手动 Token 路线失败，隔离云浏览器登录 + 手机只读门店通过；账号归属未证实。**从未下过真实订单**；D02 未开始 | [vision](product/vision.md)、[PRD v0.1](product/prd-v0.1.md)、[ADR 0001](decisions/0001-agent-foundation.md)、[D01](delivery/foundation-d01.md)、[R01 ledger](experiments/R01-connection.md)、[瑞幸调研](research/luckin-integration.md) |
| 2 | 10-26 | **C01 云端多用户聊天** | 先交付一个能用的多用户 Chatbot | **已完成**：本人与朋友各用自己账号在 HTTPS 上和千问聊天，朋友用真实手机 | [C01 里程碑](product/chat-milestone.md)、[C01 交付](delivery/cloud-chat-c01.md)、[ADR 0002 · cloud chat](decisions/0002-cloud-chat-deployment.md)、`app/chat/` |
| 3 | 10-26 — 10-29 | **Muse 式个人云平台** | 每人一台云电脑、后台执行、1,000 注册 / 20 并发怎样设计 | M0 独立 LangGraph runtime、M1 云端最小链路、VM01 单用户独立 VM、L01 可信任务契约均通过；**L02–L06 未开始** | [System Architecture](design/system-architecture.md)、[ADR 0002 · runtime](decisions/0002-independent-runtime.md)、[0003](decisions/0003-personal-vm-feasibility.md)、[0004](decisions/0004-multi-user-control-plane.md)、[0005](decisions/0005-launch-priorities.md)、[0006](decisions/0006-l01-single-broker-task-contract.md)、[L01](delivery/task-foundation-l01.md) |
| 4 | 10-29 — 10-30 | **转向学生场景 + 复用完整开源产品** | 新的产品发现（学生事务）下，能否少改一个现成开源产品直接交付 | 写了 Discovery Brief 与 Task Catalog V0.2；LIA 原版跑起来，但自然语言建任务「声称成功、实际无记录」，**G3 失败，建议暂停，未采用** | [Task Catalog V0.2](product/discovery/task-catalog-v0.2.md)、[Discovery Brief PDF](product/discovery/product-discovery-brief-v0.1.pdf)、[复用方案](design/open-source-reuse-plan.md)、[候选调研](research/personal-agent-repo-shortlist-2026-10-29.md)、[LIA ledger](experiments/LIA-reuse.md) |
| 5 | 10-30 — 10-31 | **Hermes** | Hermes 能否提供 memory、定时、工具、多用户入口；能否作为本人的云端助理 | 本地 E01–E07：memory、cron、幂等、双容器隔离、Google 日历只读、受邀门户 A/B 路由通过；**路线继续验证，未采用**。云端个人 Hermes：HC01 HTTPS 网页可用；HC02 安卓键盘问题、HC03 iCloud 401 阻塞、HC04 微信与既有 TODAY 绑定冲突，均未完成 | [Hermes ledger](experiments/Hermes-reuse.md)、[Hermes 本地交付](delivery/hermes-reuse-spike.md)、[Hermes cloud](delivery/hermes-cloud.md)、[ADR 0007](decisions/0007-personal-hermes-cloud-access.md) |
| 6 | 11-02 — 11-03 | **战略复盘 + 知识管理** | 退一步看：到底该怎样做、文档怎样管 | 外部 AI 讨论形成 [Strategy Brief](product/Personal%20Agent%20for%20China%20Product%20and%20Technical%20Strategy%20Brief.md)（工作草稿，**未参考 repo**）；[ADR 0008](decisions/0008-repo-lark-boundary.md) 提出 Repo / Lark 分工（Proposed） | 同左 |

每次进度的逐条原文见 [Status Log](delivery/status-log.md)。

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

## 4. 目前悬而未决、需要你决定的事

以下冲突在 repo 中均可查到，目前**没有一份文档给出最终答案**。决定之后，用新的 PRD / ADR 记录，并把被替代的文档标为 Superseded。

| # | 问题 | 选项 A（repo 现有正式记录） | 选项 B（较新的讨论） |
| --- | --- | --- | --- |
| Q1 | 首个验证场景 | 瑞幸到店自取（[PRD v0.1](product/prd-v0.1.md)，AGENTS.md 项目目标） | 大学生事务：Submit / Attend / Collect（[Task Catalog](product/discovery/task-catalog-v0.2.md)、Strategy Brief） |
| Q2 | 首批用户的架构 | 每人一台持久个人环境 + 按需计算，首版 1,000 注册 / 20 并发（[ADR 0004](decisions/0004-multi-user-control-plane.md)、[0005](decisions/0005-launch-priorities.md)） | 共享多租户 control plane，前 10–100 人不分配 VM / agent 实例（Strategy Brief D2、D3） |
| Q3 | 底座 | LibreChat 交互层 + 自建 LangGraph runtime（[ADR 0002](decisions/0002-independent-runtime.md)，已有 L01） | Hermes（继续验证中）；或 Brief 建议的自建 thin control plane，开源 agent 只作参考与以后的 runtime |
| Q4 | 渠道 | 手机 Web | 微信。Brief 要求不用非官方自动化；HC04 使用 Hermes 自带 Weixin 插件，是否属于官方允许渠道**尚未核实** |
| Q5 | 文档分工 | 现有六类目录 | [ADR 0008](decisions/0008-repo-lark-boundary.md)：Lark 为思考层、repo 为承诺层（Proposed，待确认后迁移） |

**Strategy Brief 与 repo 的事实出入：** Brief 写「No code has been written」，与 repo 中 C01、M1、L01、Hermes 等代码和验收证据不符。Brief 的 Section 7 模块（channel adapter、task store、approval gate、audit log…）大多能在已有资产中找到起点，见第 3 节。

## 5. 编号速查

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

注意：`docs/decisions/` 中有两个 ADR 0002（cloud chat 与 independent runtime），是当时编号重复，均保留。

## 6. 文件放在哪里

| 想找 | 位置 |
| --- | --- |
| 产品方向与需求 | `docs/product/`（`discovery/` 为学生方向原稿，非 PRD） |
| 试过什么、失败原因 | `docs/experiments/` |
| 外部事实 | `docs/research/` |
| 为什么这样选 | `docs/decisions/` |
| 目标设计 | `docs/design/` |
| 做到哪里、证据 | `docs/delivery/`；任务总表 [Implementation Plan](delivery/implementation-plan.md) |
| 代码 | `app/chat/`（C01）与 `scripts/`，各目录所属阶段见 [scripts/README](../scripts/README.md) |
| 未入库的本地内容 | `work/`（上游 clone）、`private/`、`docs/delivery/evidence/` 均被 `.gitignore` 排除，只在原开发机上 |
