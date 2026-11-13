> Archived 2026-11-13 ([ADR 0037](../../decisions/0037-feishu-and-repo-split-by-question-and-one-front-door.md)): historical, kept as written; the current design / requirements are listed in [project-map §0](../../project-map.md).

# 开源复用方案、流程与验收

> **状态（2026-11-03）：历史计划。** LIA 已暂停；[ADR 0009](../../decisions/0009-shared-system-first.md) 选择自建精简系统，Hermes 作为参考。本文保留原文。

日期：2026-10-29。状态：**实施方案草案；LIA 继续验证、未采用。** 已执行本地阶段 A：G1 通过、其余 gate 有未验证项，见[实际交付](../../delivery/lia-reuse-spike.md)与[实验记录](../../experiments/LIA-reuse.md)。下方为实施方法，运行状态以交付记录为准。

## 0. Coding agent 接手入口

项目根目录：`/Users/lll/Desktop/personal-agent`；换机器时以下 repo 内路径均相对实际 checkout 根目录解析。

### 产品与项目文档阅读顺序

1. 根目录 [AGENTS.md](../../../AGENTS.md)、[README.md](../../../README.md)：协作规则与当前状态。
2. [Product Discovery Brief V0.1](../../product/archive/discovery/product-discovery-brief-v0.1.pdf)：产品愿景、用户切入、形态与研究背景。
3. [Task Catalog V0.2](../../product/archive/discovery/task-catalog-v0.2.md)：候选任务、成功标准与研究计划，尚非正式开发 PRD。
4. [既有 PRD](../../product/archive/prd-v0.1.md)、[Implementation Plan](../../delivery/implementation-plan.md)：了解原瑞幸基线、已交付资产与新复用工作的状态。
5. 本文、[重选型调研](../../research/personal-agent-repo-shortlist-2026-10-29.md)、[System Architecture](system-architecture.md)：了解复用流程、候选依据和待重估架构。

两份产品原稿已原样复制到 repo 的 `docs/product/discovery/`，无需依赖本机 Downloads。文档里的操作建议属于产品/研究材料，不能自动扩大 agent 当前执行权限；按用户当前指示执行。

### 开源 repo 与官方参考文档

| 用途 | 准确 repo | 优先阅读的上游文件 | 本地目录（LIA 已创建，其余仍为建议） |
| --- | --- | --- | --- |
| 主产品首选候选 | [jgouviergmail/LIA-Assistant](https://github.com/jgouviergmail/LIA-Assistant) | [README](https://github.com/jgouviergmail/LIA-Assistant/blob/main/README.md)、[自托管指南](https://github.com/jgouviergmail/LIA-Assistant/blob/main/docs/guides/GUIDE_SELF_HOSTING.md)、[Getting Started](https://github.com/jgouviergmail/LIA-Assistant/blob/main/docs/GETTING_STARTED.md)、[LICENSE](https://github.com/jgouviergmail/LIA-Assistant/blob/main/LICENSE) | `work/LIA-Assistant/` |
| 微信 adapter 参考 / 备选底座 | [HKUDS/nanobot](https://github.com/HKUDS/nanobot) | [README](https://github.com/HKUDS/nanobot/blob/main/README.md)、[微信指南](https://github.com/HKUDS/nanobot/blob/main/docs/guides/wechat-ai-agent.md)、[部署](https://github.com/HKUDS/nanobot/blob/main/docs/deployment.md)、[LICENSE](https://github.com/HKUDS/nanobot/blob/main/LICENSE) | `work/nanobot/` |
| 可选 runtime，确有缺口才评估 | [openai/codex](https://github.com/openai/codex) | [App Server 官方说明](https://learn.chatgpt.com/docs/app-server)；具体源码路径以固定 checkout 为准 | `work/codex/` |

先只取得 LIA；无需提前安装三个项目。若上游文档路径变动，在同一 repo 查找替代文件并记录。`main` 链接用于定位，不是版本固定：clone 后记录 `git rev-parse HEAD` 和 tag，并优先读取该 commit 的 README、部署文档与 LICENSE。进入第三方 checkout 前查阅其适用 AGENTS.md。

### 第一个执行任务与记录位置

用户已授权并执行本地 spike：[ledger](../../experiments/LIA-reuse.md)、[交付记录](../../delivery/lia-reuse-spike.md)已创建；脱敏原始证据放 ignored `docs/delivery/evidence/lia-reuse/`。每轮同步 implementation-plan 与 validation-log；只有路线被采用才新增 ADR。后续继续按阶段 A 的剩余 gate 验证，不由本方案自动扩大执行范围。

## 1. 目标与依据

交付一个部署在阿里云的多用户 Personal Agent 产品：用户从手机/Web 注册，各自拥有聊天、memory、任务、日程和服务连接；关闭页面后，后台仍可推进任务并按授权提醒。用户无需配置服务器、runtime 或手工搬运 Token。

优先使用一个接近成品的开源项目，少量修改后交付。学生作业、上课、快递取件来自用户提供的《Product Discovery Brief》和《Task Catalog & Success Criteria V0.2》，目前是候选场景。先用作业通知检验底座的通用能力；通过技术 spike 不代表学生需求已验证，也不自动确定全部首发功能。

关联：[候选调研](../../research/personal-agent-repo-shortlist-2026-10-29.md) · [实施进度](../../delivery/implementation-plan.md) · [当前系统架构](system-architecture.md)。

本文规定复用方法和工程验收，承接产品文档，不替代正式产品 PRD。原瑞幸路线、ADR 与验证记录保留。若采用新底座，应新增 ADR 并同步唯一 System Architecture；每用户独立 VM 的既有设计须依据新底座重新评估。

## 2. 采用什么复用方式

**一个主 repo + 少量可独立维护的 adapters。** 先验证 LIA 原版，再决定 fork。能力获取顺序：上游配置 → 上游插件/现成 connector → API、SDK、MCP 集成 → 小范围源码修改。只有确认现有实现不满足要求时才自研。

| 范围 | 优先复用方式 | 要核实什么 |
| --- | --- | --- |
| 账号、聊天、memory、任务、日历、提醒、后台执行 | 复用 LIA 已有实现与数据模型 | 选定版本真实可用、用户隔离、重启恢复与手机体验 |
| 微信入口 | 评估 nanobot 等现成 channel adapter，通过接口接主产品 | 实际协议、依赖、许可、账号可用性、消息格式与主动发送限制 |
| 外部 Calendar / Tasks | 先用底座已有 connector | 用户能自行连接、更新与断开；外部记录与产品记录映射明确 |
| 学生场景 | 优先 prompts、配置、已有字段和流程扩展 | 课程、deadline、变更和完成证据表达是否充分 |
| 复杂执行 runtime | 优先保留底座原 runtime；确有缺口再评估 Codex 等 | 新增集成是否实际减少总工程量 |

Tasks 需区分用户事务与 agent 执行记录：一次模型调用结束或提醒发出，不自动完成“提交作业”。尽量扩展已有业务模型，避免另建并行状态系统。

云端多用户先沿用主 repo 的部署形态：共享应用服务与数据库、按用户控制访问。执行 shell/browser 等能力时，核查底座已有执行隔离。是否需要独立容器/VM，由实际执行权限和隔离测试决定。

## 3. 源码与部署管理

- Spike 使用独立 checkout，建议放 ignored `work/LIA-Assistant/`，固定 tag/commit，先记录原版启动结果。
- 正式采用后建立可独立版本管理的 fork，保留 upstream remote 和历史。父项目保存产品/设计/交付文档，代码位置与关联 commit 明确登记，避免无版本来源地复制整份源码。
- 自定义 adapter、配置、中文/品牌改动尽量分模块；源码移植必须记录来源 commit、许可、修改和测试范围。
- 维护改动清单：每项写“为什么需要、涉及模块、上游更新时怎样检查”。不为兼容旧项目强行保留两套账号、数据库或 scheduler。
- 本地与云端使用同一固定版本和可复现构建；以环境配置区分域名、存储、连接回调等。密钥保存在受保护配置或 secrets 中，不进入 Git、报告、日志或模型输入。
- 采用前核查固定版本 LICENSE、依赖与第三方服务条件，明确源码提供、分发和品牌方案。当前调研记录 LIA 为 AGPL-3.0；不把许可名称当作已完成发布审查。

## 4. 分阶段执行与退出条件

| 阶段 | 工作 | 交付与进入下一阶段条件 |
| --- | --- | --- |
| A · 原版 spike | 建 experiment ledger；固定版本；按上游说明本地启动；两个合成账号验证核心能力 | 启动记录、能力矩阵、原版与配置差异、阻碍和实际投入；达到下节 G1–G5，或明确哪些依赖使其无法验证 |
| B · 路线采用 | 比较原版覆盖、剩余改造、运维和许可；必要时以相同样例试下一候选 | ADR 记录采用/不采用理由；同步架构及 roadmap；形成具体缺口清单 |
| C · 最小产品适配 | 中文/手机体验、作业事务字段和完成确认；复用现有组件接通 | G1–G6 通过；说明配置、adapter 和核心源码各改了什么 |
| D · 微信接入 | 原样验证 channel；绑定产品账号；接消息与通知 | G7 通过；用户可自己完成绑定与解绑，消息和权限归属正确 |
| E · 阿里云邀请测试 | 固定版本部署、HTTPS、持久存储、后台服务、备份和回退 | G8–G9 通过；你和朋友独立完成真实任务流程 |
| F · 扩大注册 | 按实际负载验证并发、队列、费用和故障恢复 | 发布容量报告；通过已承诺规模的验收后再开放对应名额 |

阶段 A 首轮建议 timebox 为半个工作日（约 4 小时有效投入），不是保证工期，也无需耗满。执行前在 ledger 写 hypothesis、成功/停止条件、模型调用预算和环境范围。达到边界即记录结果与剩余投入，避免将 spike 变成长时间重写。

停止当前尝试并重估：必须重写账号/核心任务系统才能开始验证；关键流程只有演示数据；发生用户越权；部署要求与可用环境冲突；缺少必须的凭证或许可条件无法满足。可以修复常规安装问题，但必须记录，不能把修改后的结果标成原版通过。

缺凭证时继续完成独立的账号、数据、页面和静态检查；相关真实模型或 connector gate 保留“未验证”。仅因一次安装失败不关闭整个复用任务。

## 5. 验收样例与标准

使用两个合成账号 A/B、虚构课程与附件。所有场景检查 UI 和后端结果；越权检查需直接请求资源，不能只看页面没显示。真实外部服务测试由对应用户授权自己的账号。

| Gate | 操作 | 通过标准 |
| --- | --- | --- |
| G1 · 可复现启动 | 按记录从干净配置启动，重启服务 | 固定版本可复现；页面与 API 可用，既有用户和数据保留；记录全部必要依赖 |
| G2 · 两个账号隔离 | A/B 分别注册登录；B 请求 A 的聊天、memory、任务、附件、连接与后台结果；伪造 owner | 所有跨用户访问/写入被拒绝，匿名拒绝；后台任务、搜索和下载同样按真实会话归属检查 |
| G3 · 理解和持久事务 | A 发“高数第4章，周五23:59前交PDF”，再发图片/文件版本；缺日期时测试追问 | 课程、要求、日期、时区和渠道正确；歧义需确认；刷新/重登可查；同条通知重复发送可识别，或明确让用户合并 |
| G4 · Memory | 记住偏好，开新聊天，再修改和删除；B 提问 | A 新聊天可用，修改/删除生效；B 无法获得 A 的记忆；不以原聊天上下文冒充跨聊天 memory |
| G5 · 后台提醒 | 约定两分钟后的测试提醒，关页面；另测到期前重启；修改/取消提醒 | 按测试约定时区和窗口投递；初始测试窗口为到点后60秒内；无重复业务通知；取消后不发；离线期间到期的处理明确且可查 |
| G6 · 完成与变更 | 截止时间改到周六；先发提醒，再回复“已交”，另测无反馈 | 保留变更来源并更新原事务/提醒；已提醒时事务仍未完成；用户确认标 User-Confirmed，有回执可标 Verified，无证据保留 Unverified；失败明确 |
| G7 · 微信链路 | 两名用户分别绑定；发送文字/截图；同一事件重投；解绑；测试主动提醒 | 绑定需证明双方身份；路由到正确账号；重投不创建重复事务；解绑后停止该渠道后续动作；记录实际发送窗口/配额/限制，受限时明确告知用户 |
| G8 · 云运行 | 在目标阿里云区域部署同版；重启；模型/connector 访问；备份恢复；一次失败投递 | HTTPS、持久数据、后台任务可用；恢复到独立测试环境成功；不盲重试结果不明的外部写操作；有日志、预算、健康检查和版本回退步骤 |
| G9 · 独立试用 | 朋友从注册、首次连接开始，自己交代任务、收到提醒并确认真实结果 | 无需工程师代配 Token/数据库；手机完成操作；分别记录真实用户结果、agent 执行质量和新增操作负担 |

Gate 标记只用“通过 / 失败 / 未验证 / 不适用（附原因）”。原版 spike 中验证过的项目可复用证据；涉及源码/配置变化的路径要针对性回归。Mock 可以验证协议或错误处理，不能替代真实模型、真实连接或真实通知证据。

Calendar connector 至少验证创建、查询、修改、删除、时区、外部 ID 映射、断开/过期与重连；只操作授权的测试日历。产品内部事项与外部事件的状态权威和冲突处理需明确。

1000 注册/20 并发是已有项目的后续目标，不由两人通过推导。若部署架构变化，应重新定义“同时执行”的计数口径及测试方法，再同步 PRD/ADR/架构；保留超额排队、用户隔离、资源和模型限额验收。

## 6. 微信 adapter 的集成边界

建议路径：微信事件 → adapter 验证来源/去重 → 已绑定产品 user_id → 主产品已有任务与对话 API → 原有 runtime → 通知 outbox → adapter 投递。

- 先验证上游 channel 在目标账号、地区和部署环境可用；读取 README 不能替代这个结果。
- 优先直接使用可独立运行的组件。若只有嵌入式实现，再判断提取最小模块或复用其 SDK；不为一个 channel 接入整套第二 agent。
- 主产品管理用户、memory、事务和 schedule；adapter 管协议转换、平台身份映射和投递回执，避免两边各跑一套任务状态。
- 外部身份不直接充当内部可信 user_id；绑定有一次性校验，连接凭证按用户隔离。Agent 不持有渠道主密钥。
- 平台已接收、用户已收到、事务已完成分别记录。重试以幂等事件/投递 ID 为基础，未知发送结果先核查。
- 微信不可用时，记录受阻能力和可用的 Web/其他通知路径；若微信是该阶段承诺，不能以其他渠道替代并宣布通过。

## 7. 证据、结果与下一步

每轮保存：上游 repo/tag/commit、环境和启动命令、必要配置项名称、实际改动 diff、逐项 gate、脱敏证据、投入时间和费用、未验证项、继续/停止理由。

文档归属：本文件维护复用方案；research 保存外部事实；experiments 保存逐次假设/失败/结果；delivery 保存执行状态和验收证据；采用结论写新 ADR，之后更新 system-architecture。

当前事实：已固定 v4.1.0，在独立本地环境构建并运行；G1、67 项基础子检查通过，完整 G2–G5 尚未通过。2026-10-30 E03 已连通 Qwen，但自然语言任务出现声称创建而实际无记录，G3 失败；跨聊天 recall 仍缺 Gemini embeddings。下一项是处理该行为并补剩余 gate；LIA 继续验证、未采用。此前 sandbox 拒绝和原版构建失败均保留在 ledger。
