# Validation Log · v0.1

## Pilot host acceptance: web search, Goals, Luckin (2026-11-09)

Owner tested on the phone against the Hong Kong host (`main` at `ac84705`). Web search (N15) passed 3 of 3; Goals and calendar (N14) passed, except changing a proposed plan (not tested); Luckin (N13) not accepted yet, as stores were closed. Full table and 12 screenshots: [acceptance 2026-11-09](acceptance/2026-11-09/README.md).

## Hermes E07 · Local portal acceptance (recorded 2026-10-31)

Checks performed 2026-10-30. Eleven automated cases passed, with synthetic credentials and no Google/model traffic from the test suite. Two additional real browser chats routed to isolated E05 A/B environments and returned distinct expected markers; runtime SQLite checks found each marker only in its intended environment. Login, reload and controlled portal restart retained the correct conversation. Local model counter: 48/50.

390×844 browser emulation passed after moving chat above connection cards on mobile. Physical phone input/touch was not tested. Real Web OAuth and the new vault-to-Hermes MCP path remain unverified/unimplemented respectively. This does not close friend acceptance, cloud multi-user deployment, HC02 Android typing, or v0.1.

Evidence: ignored `evidence/hermes-reuse/e07/real-routing.json`, `mobile-390.jpg`, `mobile-390-viewport.jpg`. Commands: `python3 scripts/hermes-portal/check.py`, Python compilation, and `node --check scripts/hermes-portal/app.js`. The initial SQL insert failure was corrected before the passing runs; history retained in the [experiment ledger](../experiments/Hermes-reuse.md#e07-implementation-and-observed-results). [Delivery and remaining work](hermes-reuse-spike.md#e07--local-trusted-portal-and-mobile-layout).


2026-10-30 Hermes E06完成：本人Google只读OAuth、真实token刷新、日历列表与未来7天事件查询通过；Hermes经MCP返回2个日历，另一tenant访问401、写方法405。累计46/50次模型调用。真实朋友首连和产品入口仍待验收。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes E05：官方同revision镜像双独立容器36项隔离检查及本人memory/合成MCP通过；总43/50次调用。E06 Google Calendar只读OAuth入口已在Chrome准备，待本人Google条款与Desktop client确认，真实Calendar尚未读取。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes E04：17/30次调用完成固定ISO时间自然语言创建/取消、取消到期零执行、gateway停机跨到期后补执行一次、重启前后幂等重放与冲突409；限定gate通过，路线继续验证、未采用。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes E03：正式gateway模型到期执行/本地结果通过，memory自然语言删除后新会话不再召回，Web中文聊天通过；90秒相对时间自然语言创建失败，手机布局粗糙，自然语言取消与双用户安全仍待验。[记录](hermes-reuse-spike.md)。

2026-10-30 Hermes：充值后qwen3.8-flash连通，真实文件、跨新进程memory保存/修改召回、自然语言cron创建通过；测试提醒已取消、memory已删除。原版安装、Dashboard HTTP200、no-agent定时脚本通过；完整模型到期投递/手机/双用户隔离仍未验证，路线继续验证、未采用。见[执行记录](hermes-reuse-spike.md)。

更新：2026-10-26。
状态：C01 云端多用户 Chatbot 已完成；D01 已完成；R01 云浏览器连接路线验证进行中；联网搜索、memory、订单、付款及取餐未验证。

文档职责：本文件只记录已经执行的验收、回归与真实运行，包括环境、预期、实际结果和脱敏证据。Hypothesis、失败路线处置和下一候选写入 [Experiments](../experiments/README.md)；计划中的检查不能写成已完成证据。完整边界见 [Delivery README](README.md)。

## VM01 · 独立个人VM（2026-10-28）

任务包①通过：原ChatUI提交合成任务、关闭网页后完成、查询与实际下载；正常重启新VM后同任务complete，模型调用保持4次，报告和artifact哈希不变，两次下载逐字节一致。控制台最终显示“已停止 / 节省停机模式”，原共享ECS运行。没有执行真实订单、自动唤醒、调度或执行中恢复。详细环境、失败、成本边界与ignored证据索引见[VM01交付](personal-vm-vm01.md)。

## 已完成的可行性验证

### 2026-10-24 · 瑞幸首次连接观察（R01-E02）

- 执行者：项目发起者与 Codex
- 环境：瑞幸 AI 开放平台官网；Codex in-app browser
- 操作：项目发起者完成手机号和短信验证码；Codex 观察登录结果，并在用户确认后删除当前 Token
- 预期：确认登录页面、点击流程、第三方 callback、账号归属、凭证有效期和撤销方式
- 已观察：公开 MCP 页面提供“登录”入口；快速接入示例要求登录后复制 Bearer Token；页面声称登录状态保留一个月；公开文档列出 8 个工具。登录弹窗要求两个输入项（手机号、短信验证码）、“获取验证码”、同意《瑞幸咖啡用户协议》和《瑞幸咖啡隐私权政策》；当前页面未展示第三方应用名称、scope 或 callback
- 实际结果：官方登录观察部分完成；R01 整体重新打开。手机号短信登录成功；AI 控制台展示已遮罩 Token，提供复制 MCP 配置、删除 Token 和退出登录；页面声明 Token 与瑞幸账号会话绑定，并显示有效期至 2027-01-22。删除确认提示当前 Token 将失效，确认后页面显示“删除成功”。未观察到第三方应用、scope、redirect URI 或 callback；自动续期、可供产品核对的脱敏账号标识和服务端拒绝已删除 Token 尚未验证
- 对应 experiment：R01-E02 结果为失败，手动 Token 产品路线搁置；结论边界、重新启用条件与下一候选见 [R01 Experiment Ledger](../experiments/R01-connection.md)。
- 验收影响：A01、A02 仍为未执行；本次由项目发起者参与，不等同于朋友独立完成首次连接
- 脱敏证据：[删除前控制台](evidence/r01/pre-delete-token.png)；[删除成功](evidence/r01/token-deleted.png)
- 安全约束：不记录手机号、验证码、Token、Cookie、支付链接、取餐码或精确位置

### 2026-10-24 · R01-E03 本地 connection preflight

- 执行者：Codex；结果：本地合成数据验证通过，真实登录待用户完成。
- 已交付：独立于 LibreChat / 模型的连接页与 worker、进程内 UI Token 交接、加密 vault、用户归属与断开、固定范围 MCP 协议检查。
- 实际执行：`node scripts/connection/test.mjs` 最终 7 组检查通过；390px mock 截图已人工检查。`node scripts/connection/run.mjs` 已启动专用 Chrome 产品窗口和 loopback 服务。
- 边界：测试全部使用合成凭证与 mock 页面 / MCP；未调用真实业务工具。尚未通过真实登录、凭证交接、官方 MCP、会员账号归属、云端或手机独立操作；不替代 A01、A02、S01、S02 完整验收。
- 证据：[执行记录](connection-r01-e03.md) · [测试结果](evidence/r01-e03/preflight-tests.json) · [mock 截图](evidence/r01-e03/mock-mobile.png) · [真实运行固定状态](evidence/r01-e03/latest-real-preflight.json)。
- 真实运行 01 补充：用户已完成官方登录并看到控制台；worker 仍等待，未执行 MCP。保留 [原运行状态](evidence/r01-e03/real-preflight-01.json)，改进控件定位并通过 mock 回归后重启，待用户复测；根因尚未确认，不能宣称自动连接成功。
- 真实运行 02：用户完成重登，worker 自动接收凭证、关闭 auth context 后，真实 MCP initialize 与 tools/list 成功，返回 8 个工具。见 [固定状态](evidence/r01-e03/real-preflight-02.json)。本地“无需复制 Token”的交接路径通过；未执行业务只读、账号归属、云端、手机或朋友独立测试，R01 整体仍未完成。

## 证据等级

- 公开资料：证明来源描述了某项能力；不证明选定版本或部署可用。
- 本地 / 模拟验证：证明指定版本在指定环境满足测试条件。
- 官方真实接口：证明指定账号和时刻的真实交互结果。
- 真实取餐：证明本次端到端链路完成。

## 待执行验证

下表业务与安全验证均仍待执行；D01 基础 smoke 不替代 U01 / S02 等完整验收。

| ID | 场景 | 预期 | 当前结果 |
| --- | --- | --- | --- |
| U01 | 产品身份与会话 | 可信会话映射稳定 `user_id`；登录标识变化不改变资源归属；退出和过期会话失效 | 未执行 |
| A01 | 朋友首次连接 | 自己完成，无 Token / 配置 | 未执行 |
| A02 | 原会员账号关联 | 有品牌侧可信证据，可用权益按规则展示 | 未执行 |
| M01 | 跨聊天 memory | 正确使用明确保存的偏好 | 未执行 |
| M02 | 修改 / 忘记 | 后续聊天按修改结果执行，不再注入已删偏好 | 未执行 |
| S01 | 凭证隔离 | 模型、日志和文档无真实凭证 | 未执行 |
| S02 | 双用户隔离 | 交叉访问 memory、连接、订单、任务被拒绝 | 未执行 |
| S03 | 订单批准 | 缺失、过期、篡改、已消费批准不能提交 | 未执行 |
| S04 | 重复与不明结果 | 双击 / 并发不重复调用；超时后不盲重试 | 未执行 |
| S05 | 支付与状态真实性 | 可信支付入口；以官方状态为准；刷新恢复 | 未执行 |
| S06 | 断开连接 | 后续工具调用、后台查询被停止 | 未执行 |
| I01 | 工具注入攻击 | 模拟恶意返回无法跳过确认、外传或切换用户 | 未执行 |
| REC01 | worker 重启 | 已保存订单查询可恢复；不重放创建 | 未执行 |
| E01 | 发起者真实取餐 | 从表达偏好到拿到咖啡 | 未执行 |
| E02 | 朋友真实取餐 | 从登录、首次连接到独立取餐 | 未执行 |

## 单次记录模板

- 日期、验证 ID、执行者（用代号）
- 环境：commit/tag、部署版本、客户端类型
- 前置条件、操作步骤、预期结果
- 实际结果：通过 / 失败 / 阻塞 / 部分通过
- 脱敏证据位置；不记录真实 Token、支付 URL、取餐码、手机号、精确位置
- 问题、影响、修复任务与复测结果

## 朋友反馈模板

朋友先收到任务：「让它记住你常喝什么，再新开一个聊天，让它帮你点一杯，自己付款并取到咖啡。」

记录：首次连接耗时 / 卡点、需要帮助的步骤、是否理解优惠与确认、支付返回能否继续、memory 是否正确、对授权和数据用途是否清楚、下次是否愿意用及原因。开发者代操作的步骤明确标注，不能记为独立完成。

## 文档核查记录

2026-10-24：建立文档基线。公开资料来源见 research；尚无产品执行证据。文档结构与相对链接由生成脚本检查，这不替代应用测试。

## D01 · 固定底座与本地运行

- 日期：2026-10-24；执行者：Codex；结果：**通过（本地 mock smoke 范围）**。
- 版本：tag `v0.8.8`（上游标记 Pre-release）；commit `e8f3be08623663d4ad7f7241e693c94469b63bb0`；镜像 index `sha256:5b706bcee1ca154a1e2987303aaeca0eb27f97919cccee4bb604226c2f8abf61`。
- 镜像内 `BUILD_COMMIT` 与源码完全一致；运行中 package version 为 v0.8.8，Node 为 v24.16.0。
- macOS 26.6.2 arm64；Docker 29.7.2；Compose v5.5.1；Chrome headless。使用上游 Compose + 项目 override，应用和 mock 为 ARM64 官方镜像。
- 前置：本机 Docker engine 已启动；3080 无已有 listener；独立 project/containers/volumes；随机本地 secrets；仅 `127.0.0.1:3080` 对宿主开放。
- 操作：`node scripts/foundation/prepare.mjs`；`bash scripts/foundation/run.sh config --quiet`；`bash scripts/foundation/run.sh up -d api`；`node scripts/foundation/inventory.mjs`；`node scripts/foundation/smoke.mjs`。两次 browser smoke 均通过，最后一次基于最终固定 digest 配置。

| 验收项 | 实际结果 | 证据 |
| --- | --- | --- |
| 固定源码与运行镜像 | commit、tag 和 BUILD_COMMIT 一致 | [执行记录](foundation-d01.md)、[runtime](evidence/d01/runtime.json) |
| License / 依赖初查 | 根 MIT、workspace metadata 差异、LGPL / CC-BY / 缺失 metadata 均已记录 | [source inventory](evidence/d01/source-inventory.json) |
| HTTP 与登录页 | `/health` 200；登录表单可见 | [机器结果](evidence/d01/smoke-results.json)、[登录截图](evidence/d01/login.png) |
| UI 注册与登录 | 新测试账号通过真实本地后端注册、登录 | [机器结果](evidence/d01/smoke-results.json) |
| 聊天 | 页面提交消息并显示 mock stream 回复 | [聊天截图](evidence/d01/chat.png) |
| 刷新恢复 | 原消息与回复仍显示 | [机器结果](evidence/d01/smoke-results.json) |
| 退出登录 | 退出后访问原聊天 URL 被引导至登录 | [机器结果](evidence/d01/smoke-results.json) |
| API / 数据库重启恢复 | 重启 API 和 MongoDB 后再次登录，原聊天仍在 | [恢复截图](evidence/d01/restored.png) |
| 手机尺寸展示 | 390×844 截图已人工视觉检查，消息与输入区可见 | [手机截图](evidence/d01/mobile.png) |

限制与后续：真实 provider inference、源码构建、全新机器复现未执行；memory、MCP 凭证、双用户隔离、订单 approval、安全与真实业务属于 D02 及后续。SEARCH/RAG/admin panel 未启动；调度器日志报告缺少 shared stream store / single-process assertion 而拒绝 schedule writes，留待 D02 评估。全量第三方许可与品牌素材核查留到发布前；本次不构成分发许可批准。ADR 保持 Proposed。

### 2026-10-24 · R01-E03 cloud 准备与真实负向对照

- 执行者：Codex；环境：本机 macOS + Docker Linux ARM64。没有创建真实 cloud computer、没有复用运行 02 凭证，也没有新的官方登录。
- 实际执行：`node scripts/connection/test.mjs` 7 组通过；`node scripts/connection/cloud/test.mjs` 4 组通过；Docker 镜像构建及 `node scripts/connection/cloud/smoke.mjs` 6 组通过；占位域名下 Compose config 通过。390px mock 截图复查通过。Linux 容器保留 Chromium sandbox、非 root、cap_drop ALL、read-only rootfs。
- cloud 合成检查包含 HTTP / WebSocket 入口鉴权、Host / Origin、防绕过、固定 owner / Secure cookie；noVNC 至真实 Xvfb 的 RFB 握手；capture 前 VNC 退出且既有 socket 断开；关闭 auth context 后执行固定 check；断开删除凭证及 SIGTERM 清理。
- 真实外部调用：`node scripts/connection/public-probe.mjs` 使用明确无效的合成凭证，官方 MCP 返回 HTTP 401。未调用有效凭证业务工具，不宣称会员账号归属或官方撤销通过。
- 失败与修复：包源访问 / CA、Chromium user namespace chroot 的 seccomp、harness 缺 ws dependency 均保留在[专项执行记录](connection-r01-e03.md)。没有把失败历史替换为后续成功。
- 证据：[cloud gateway 检查](evidence/r01-e03/cloud-preflight-tests.json)、[容器合成检查](evidence/r01-e03/cloud-container-smoke.json)、[真实无效凭证对照](evidence/r01-e03/invalid-credential-control.json)。
- 验收影响：本地准备范围通过；真实 cloud / TLS / 手机 / 有效凭证只读 / 会员归属 / 官方撤销 / 双真实账号仍待执行，A01 / A02 / S01 / S02 / S06 整体验收不变。用户暂无云资源；下一步需登录云账号及确认费用，部署工作由开发完成。D02 保持待开始。

### 2026-10-25 · R01-E03 真实 ECS 私有部署与合成检查

- 环境：阿里云香港用户自行创建ECS，Ubuntu22.04 / AMD64 / 2核4GiB，Docker29.1.3 / Compose2.40.3；代码按校验和上传并现场构建，未使用本机镜像冒充云部署。
- 结果：六组真实云主机上的合成容器检查PASS；生产模式私有worker就绪、无鉴权401、文件权限检查通过；官方公开页面200、无效合成凭证访问官方MCP401。
- 用户选择保持私有：未提交80/443规则、未启动公网HTTPS。私有worker检查后正常停止，tmpfs vault删除，真实登录未开始。用户ECS保留运行。
- 证据：[云端完整合成报告](evidence/r01-e03/cloud-vm-synthetic-smoke.json)、[固定观察摘要](evidence/r01-e03/cloud-vm-checks.json)、[执行记录](connection-r01-e03.md)。
- 边界：真实VM已验证，登录和业务仍未验证；手机私有接入路径缺失。P02、A01/A02、S01/S02/S06整体验收仍未通过，D02待开始。本轮未下单或付款。

### 2026-10-25 · R01-E03 run05 私有接入准备

- 实际执行：重新核查现有ECS与安全组；本机及ECS独立private compose渲染检查通过；本轮7+4组合成回归通过。原worker已退出，未新开品牌登录。
- 用户授权后从官方签名APT源安装Tailscale1.104.2；官方账号与手机VPN交由用户亲自操作。没有启用Funnel或购买新资源。
- 边界：本机Docker daemon不可用，未执行新的容器smoke；Tailscale链路、TLS/WSS、Android/iPhone真实输入与品牌业务未验证。P02与A01/A02/S01/S02/S06整体验收保持未通过。
- 证据：[配置机器检查](evidence/r01-e03/private-compose-checks.json)、[执行记录](connection-r01-e03.md)、[候选比较](../research/private-mobile-r01.md)。

### 2026-10-25 · run06 公网HTTPS/WSS合成验证

- 用户明确确认现有ECS开放TCP80/443后提交，控制台核对生效。Tailscale已卸载，不再要求新客户端。
- `node scripts/connection/cloud/public-smoke.mjs` 对真实公网入口5项检查通过：可信CA TLS/HTTP跳转/401、HTTPS鉴权与Secure cookie及Origin拒绝、Caddy至sandbox桌面WSS/RFB、捕获前已有WSS断开、断开状态。使用独立合成access、mock官方页面与mock MCP，无真实品牌凭证。
- 合成worker停止并核对凭证删除后，启动真实模式worker；未调用新的官方登录。证据：[机器报告](evidence/r01-e03/public-https-synthetic.json)、[观察摘要](evidence/r01-e03/public-web-checks.json)。
- 手机、账号归属与有效凭证业务只读仍未通过，R01不关闭，D02待开始。

### 2026-10-25 · 手机鉴权循环修复

用户手机报告重复Basic密码框。原云端入口用同一临时invitation内部复现直接200、聊天来源导航401；修复GET首页导航后，本地5组合成回归与部署后真实HTTPS7项状态检查通过，跨站API/fetch/POST继续401。[证据](evidence/r01-e03/chat-navigation-fix.json)。未观察用户登录页面、未输出密码、未执行品牌业务；手机实际复测仍待用户反馈。

### 2026-10-25 · 真实ECS + Android官方登录与只读

用户确认在手机完成新的官方短信登录。后台固定状态确认自动交接、auth context关闭、live_view off后MCP initialize/tools_list成功（8工具），固定公共地点门店查询成功（8家）；未使用历史凭证，未下单/取消/付款。见[观察转录](evidence/r01-e03/cloud-phone-real-06-observation.json)与[原状态截图](evidence/r01-e03/cloud-phone-read-success.png)，原机器报告保留于ECS。账号归属仍not_verified；断开核对、官方撤销、朋友和iPhone、双真实账号及托管许可未通过，R01整体继续进行。

### 2026-10-25 · 真实手机断开与实验退出

用户确认断开；停止进程前云端vault凭证文件数量从1变0。随后worker/Caddy正常停止，固定状态凭证deleted、live_view off、stopped true；无实验运行容器，80/443不监听。[清理截图](evidence/r01-e03/cloud-phone-cleanup.png)。未执行官方Token撤销或后续品牌调用；正式调度及双真实账号隔离仍待验证，S06整体不提前关闭。noVNC主动断流的通用报错造成用户误解，记录为待改进UX，未把其视为官方登录失败。

## DOC01 · 平台架构文档基线

- 日期：2026-10-26；执行者：Codex；文档任务已完成。
- 交付：[Muse 架构研究](../research/meta-muse-architecture.md)、[平台架构草案](../design/platform/system-architecture.md)，以及愿景、README、目录职责和业务设计的交叉引用。
- 来源：本轮重新读取 Meta 安全文章、产品发布与产品设计文章，均可访问；这是官方公开自述，不是内部部署审计。
- 静态检查通过：检查 11 份文档的 113 个本地链接目标，均存在；Markdown 围栏闭合，两份新文档均有标题与 Mermaid 图源。已检索并修正旧架构唯一来源表述，区分平台总览与瑞幸业务视图。此检查不等于 Mermaid 渲染验证。
- 未执行：代码测试、Mermaid 渲染、环境隔离测试、云部署、1,000 用户 / 20 并发压测。
- 结论：文档基线建立；平台技术路线和容量未验证，瑞幸业务验收状态不变。
## C01 · 云端多用户聊天准备（2026-10-26）

本机隔离容器合成验收 9 项通过，含受邀注册、双用户聊天、越权拒绝、退出与数据库重启恢复；[机器结果](evidence/c01/smoke-results.json)、[手机宽度截图](evidence/c01/mobile.png)、[执行记录与失败历史](cloud-chat-c01.md)。本机 smoke 模型为 mock，不计真实千问通过；截图已目视检查，未计手机真机通过。

安全配置页修复后，`node app/chat/setup-test.mjs` 三项通过：真实浏览器合成保存、默认值和 URL 归一化 / 同页错误提示、跨站 / Origin / CSRF 拒绝。只使用临时文件及合成 key，未检查或记录用户实际输入。

现有 ECS 已启动、纯 Shell 核对环境、无凭证包上传及校验通过。真实千问和可信云端 HTTPS 已运行；没有新购资源或更改本轮安全组。

云端固定镜像与 r3 无凭证包已部署，cloud Compose 渲染与 Caddy 语法检查通过；[配置检查](evidence/c01/config-checks.json)、[r3 包](evidence/c01/deploy-package-r3.json)、[ECS 状态](evidence/c01/ecs-running-status.png)。真实 key 仅在私有 `.env`，文件权限 `0600`，不在证据或日志中。

发起者使用自己的账号完成两轮真实千问聊天。刷新以及 API / Mongo 重启后，原四条消息仍完整显示。云端普通 QA 账号完成真实千问、刷新恢复、发起者 conversation / messages 按 ID 拒绝与历史列表不可发现；重启后重新登录仍恢复重启前会话。[重启前机器结果](evidence/c01/cloud-check.json)、[重启后机器结果](evidence/c01/cloud-check-restored.json)、[手机宽度截图](evidence/c01/cloud-qa-mobile-restored.png)、[公开入口检查](evidence/c01/public-checks.json)。

朋友随后通过邮箱绑定的单次邀请，在真实手机上自行完成注册、登录和两轮真实千问聊天；Chat History 显示该账号自己的会话。[真实手机聊天](evidence/c01/friend-mobile-chat.jpg)、[真实手机历史](evidence/c01/friend-mobile-history.jpg)。截图未包含密码、邀请 token 或模型 key。

结论：C01 技术验收、发起者桌面端验收和朋友真实手机验收全部通过，C01 状态改为已完成。自动化 390px 截图仍仅作为布局证据；真机通过依据为朋友实际手机截图与用户明确确认。本结论不扩展到联网搜索、memory、后台任务、个人环境或瑞幸。

## M0-A · 组件运行位置文档

- 日期：2026-10-26；执行者：Codex；状态：已完成，仅文档范围。
- 用户授权：开展 M0 前半段，确定组件运行位置。本轮未开展 M0 后半段选型、成本调查或运行实验。
- 交付：[位置基线](../design/platform/system-architecture.md#m0-a--组件运行位置基线)，包含组件位置 / 数据归属 / 现状表、部署边界 Mermaid 图、唯一状态来源及待验证范围；同步 README 与 implementation-plan 的当前优先级，保留 C01 / R01 历史结果。
- 证据依据：本轮读取现有 C01 Compose（LibreChat / Mongo / Caddy）及项目设计、需求和进度；云端现状沿用 C01 既有验收，本轮没有重新连接 ECS。目标位置属于设计，不作为运行证据。
- 静态检查：Python 检查修改文档的本地链接目标存在、Markdown 围栏闭合；检查 client、共享平台、个人执行区、可信侧、持久存储、外部服务及 M0 后半段边界已覆盖。
- 未执行：Mermaid 渲染、源码 / 容器测试、真实工具循环、安全隔离测试、云端部署、VM 分配、容量与费用实测。
- 结论：M0-A 位置文档完成；M0 整体仍进行中，M0-B 待开始。未修改代码、ECS、配置或现有数据。

## M0-B · 独立 runtime 必要本地实验

- 日期：2026-10-26；执行者：Codex。单次experiment先写hypothesis、成功 / 停止条件及调用上限，见[M0 ledger](../experiments/M0-runtime.md)。
- 首次启动：共享API容器健康200但internal-only网络使宿主端口不可达，startup失败且未推理；仅为API增加frontend网络后复测，runtime保持internal网络。
- 运行：独立 `personal-agent-m0` Compose项目，localhost3085 / 3095，无关项目、现有ECS和云端账号数据未操作。`node scripts/runtime-m0/smoke.mjs`最终5组PASS；真实千问4次模型调用，依次读合成数据、计算、写报告50元。
- 验证：真实LibreChatUI提交与可信user header；关闭浏览器context后继续；匿名401 / 错owner404 / body伪造身份403；runtime非root、无真实模型Key挂载或环境变量、直连公网失败；重启broker后原完成状态与产物一致。
- 证据：[机器结果](evidence/m0/summary.json)、[UI截图](evidence/m0/ui-accepted.png)、[结果截图](evidence/m0/result.png)、[模型生成报告](evidence/m0/report.md)。结果截图已目视检查；UI截图来自合成账号。版本与瞬时内存记录见[M0交付](runtime-m0.md)。
- 未执行：新云VM创建 / 唤醒 / 账单；双用户VM；浏览器 / MCP通用工具；完整审批或凭证接管；运行中checkpoint恢复；并发 / 容量压测。未重跑C01全套回归，因为未改C01代码或部署。
- 结论：本地接口与LangGraph路线通过，[ADR 0002](../decisions/0002-independent-runtime.md)采用限定结论；M0-B待验证，具体云资源与报价仍缺证据，M0不提前完成。



## M1 · 最小云链路准备（2026-10-26）

状态：进行中，等待本轮明确云变更授权。已执行：必读文档、云资源只读预检、本地新增查询路径contract四组PASS、语法检查、静态合成Compose merge PASS；真实Key与真实模型未用于本轮检查。曾出现sandbox监听拒绝、测试清理等待和macOS realpath断言问题，记录见[M1 ledger](../experiments/M1-runtime.md)。

[M1交付与逐项状态](runtime-m1.md)；[contract证据](evidence/m1/local-contract.json)；[静态配置证据](evidence/m1/config-check.json)；[只读资源](evidence/m1/cloud-preflight.json)。云端ChatUI提交、后台执行 / 关网页继续、结果重连、实际下载与云鉴权均未执行；每用户VM隔离未验证。不能以本地合成fixture或已有M0结果替代这些gate。


### M1 · 已授权云端实际验收（2026-10-26）

本轮最小链路已完成。本人在原ChatUI亲自登录，提交单个合成数据任务，收到task ID后关闭网页；首次worker服务名错误导致queued / 0调用，允许的一次定点修复后原task在网页关闭期间完成4次真实千问调用与三项工具。重开同一conversation查询complete / 50元，实际code.md内容与云端报告仅多末尾LF。任务没有重复提交。

必要鉴权、真实错用户UI403、执行容器无Key / 非root / internal网络 / 公网直连失败、原配置hash与权限 / 三个账号 / 两条既有本人会话保留通过。构造API查询的流式error诊断证据不足单独保留，由实际QA UI补足；未运行全套聊天回归 / 压测。ECS试用显示差0.030元、小时0.306元，模型最终账单未核实；不视为任务实付金额。demo保持在线。

[交付与逐项证据](runtime-m1.md)。每用户独立VM、完整Runtime选型、生产故障恢复等仍未验证；本轮通过不关闭原M1阶段全部gate。


## DOC02 · Multi-user System Architecture

- 日期：2026-10-28；状态：已完成（文档范围）。
- 交付：[唯一 System Architecture](../design/platform/system-architecture.md)；一张 fleet-level Main Diagram、S1–S6 / P1–P4 component mapping、multi-user walkthrough、state authority、on-demand lifecycle、capacity 和 evidence snapshot；[ADR 0004](../decisions/0004-multi-user-control-plane.md)保持 Proposed。
- 同步 README、Design README、Implementation Plan 的入口与当前看板；保留 M0-A anchor 和历史 experiment / delivery 记录。
- 静态检查：5 份主文档的本地链接目标存在、Markdown fences 闭合；唯一 Mermaid main diagram 和所有 component IDs / 三个 user states / 历史 anchor 均存在；git diff --check 通过。
- 未执行：Mermaid visual rendering（本地无 Mermaid renderer / Chromium，CDN DNS 不可达）、代码或云端运行测试、automatic lifecycle、multi-user isolation 和 capacity tests。Diagram 的 visual rendering 尚待实际 viewer 检查。
- 结论：唯一 architecture 已整理并可供设计评审；本次未修改 runtime code 或云资源，M1–M4 的运行验收状态不变。
## ESTIMATE01 · 工程工时估算文档

- 日期：2026-10-28；状态：已完成（文档范围）。用户要求将本次工时估算写入 System Architecture。
- 交付：[Engineering Effort Estimate](../design/platform/system-architecture.md#engineering-effort-estimate)，记录从当前状态起骨架 50–80h、基本可用再加 90–160h、累计 140–240h；建议累计预算约 180h，保留至 240h。补充交付范围、估算前提、外部依赖、日历时间口径和重估节点；Implementation Plan 已链接本节与估算。
- 静态检查：Python 检查 Architecture / Implementation Plan 的本地链接目标存在、Markdown fences 闭合、估算区间与唯一章节存在，通过；git diff --check 通过。估算属于工程判断，未以实际开发速度校准。
- 未执行：代码测试、云部署、运行实验或真实业务验收；M1–M4 和现有实验状态不变。


## PLAN01 · 首版优先级与发布范围调整

- 日期：2026-10-28；状态：已完成（文档范围）。用户要求明确先做什么、第二件事及后续优先级，并写入项目文档；明确目标为 1,000 注册 / 20 并发，接受较慢体验、核心逻辑正确。
- 交付：[Implementation Plan](implementation-plan.md) 顶部 L01–L06，包含交付顺序、依赖、状态、exit gates、首轮 timebox 与重估节点；[ADR 0005](../decisions/0005-launch-priorities.md)记录范围和顺序决策；PRD 增补规模与体验边界，Architecture 增补首版实现范围，README 同步当前入口，ADR 0004 标注后续顺序调整。
- 静态检查：Python 检查六份修改 / 新建主文档的本地链接目标存在、Markdown fences 闭合、L01–L06 条目齐全，通过；git diff --check 通过。未验证 Markdown anchor 的 viewer 跳转或 Mermaid 渲染。
- 原 140–240h 估算保留历史并标注范围不适用；L01 / L02 各一个有效工作日仅为首轮 timebox，没有宣称整体可在固定新工时内上线。完成基础与连接路线结论后重估。
- 未执行：代码修改、运行测试、云端变更、真实连接 / 订单操作或容量验证。既有 C01 / M1 / VM01 / R01 状态保留，L01–L06 均待开始。


## L01 · Task foundation 本地 acceptance（2026-10-28）

负责人：Codex。实现 / 边界：[L01 delivery](task-foundation-l01.md)；路线与失败历史：[experiment](../experiments/L01-task-foundation.md)；选择：[ADR 0006](../decisions/0006-l01-single-broker-task-contract.md)。

预期：durable acceptance、owner-scoped idempotency、atomic claim / lease、query / restart、cancel 和 interruption 不 replay。实际：本地 HTTP 8 组 PASS；固定 digest 镜像实际 LangGraph / ChatOpenAI + 三 tools PASS；临时真实 ChatUI / Mongo 的 UI 提交、refresh、查询与 API / broker / worker restart 后原 task / artifact 保留 PASS；实际 ChatUI HTTP clientRequestId 并发及 API restart 后重放只建一个 task PASS；必要 Compose / config checks PASS。

原 UI task 调用数重启后保持4，artifact 与 workspace 字节一致。模型 transport 为 deterministic mock，真实推理 0 次。下载按钮显示 Downloaded；未单独核对浏览器文件字节。临时 Docker project、synthetic account / data 已清理，现有服务未重建。

Evidence：`evidence/l01/local-smoke.json`、`container-smoke.json`、`ui-api-smoke.json`、`ui-smoke.json`、`chatui-result.png`、`chatui-after-restart.png`；均为 ignored 本地脱敏 / 合成 evidence。失败及 harness 修正保留于 experiment。

用户选择先交付本地结果，cloud deployment 下一轮做。控制台刷新确认两台云 VM 均 stopped；本轮未启动 / 上传 / 修改云服务。因此 L01 状态为待验证，尚未关闭云端 gate。真实品牌 / 订单、automatic lifecycle、capacity 未执行。

### 2026-10-29 续接：登录 blocker

2026-10-28 已启动两台既有 VM，并分别完成 `/root/l01-backup-shared/original.tar.gz`、`/root/l01-backup-personal/original.tar.gz` 与 baseline 备份。共享 M1 原3个任务均 complete、累计12次调用，预算已满；个人 VM 原1个任务 complete、累计4次调用。未重置预算，未提交新 task，新增模型调用0。

无凭证增量包经既有 Workbench 终端传输，两机 SHA256 均为 `edfbab3a60ce7f6d7d5d35bf2ac9fade5af63ee0af267eaced480a583972f3ef`。共享 deploy operator 返回 deployed，worker 保持停止；个人 deploy 在 Compose up 阶段失败，具体 Docker 原因尚未取得。源码已复制，不能视为部署成功。发现并补充 TLS proxy 转发 Idempotency-Key；本地语法及个人 VM Compose checks 通过。operator / stage 保存在本机 ignored `work/l01-cloud-stage/` 和两机 `/root/l01-stage/`。

2026-10-29 重新打开控制台被重定向至阿里云登录页；旧 Workbench tabs 已关闭，当前无法重新核查 VM、完成 smoke 或恢复节省停机。需用户在浏览器登录既有阿里云账号。两台 VM 最后确认状态为运行中，**尚未确认停机，可能持续消耗额度**。恢复访问后优先检查运行状态、个人 VM Docker 错误与共享 worker 状态；完成验收或安全回退后恢复两台节省停机。L01 保持待验证，L02 未开始。

### 2026-10-29 云部署续接结果（待最终 ChatUI 查询）

阿里云登录恢复，核实两台实例仍运行。个人 VM 固定镜像为 dangling image；通过原 image ID `sha256:5b706bcee1ca154a1e2987303aaeca0eb27f97919cccee4bb604226c2f8abf61` 成功应用 L01，无拉取 / 升级。TLS ingress 需显式 restart 加载新增 Idempotency-Key forwarding；首次受控提交400，重启后用同一key复测通过，没有增加第二次操作。

- 两套 broker 返回 `l01-v1`；旧任务、artifact / result、私有 env / workspace 与 baseline 一致；匿名401、wrong owner403、owner200。
- 共享平台 → 个人VM私网TLS：可信证书成功，不受信证书拒绝，匿名401、wrong owner403。
- 新合成任务 `cc150759-a51f-4212-bd0e-bfae4073ce98`：queued acceptance、相同key返回同ID、查询queued、取消→cancelled、同key不同内容409。worker保持停止直至取消，真实模型新增0次。跨机脚本结果保存在共享 `/root/l01-backup-shared/tls-smoke.json`。
- 正常stop / up后两机snapshot比对通过：个人 `calls=4`、statuses complete/cancelled；共享 `calls=12`、三个complete。原ID、结果、artifact及workspace未变。两机 `/root/l01-backup-*/before-restart.json` 保留基线。
- 共享公网IP已变为47.238.248.124；在原备份基础上仅修改.env的CHAT_DOMAIN / DOMAIN_CLIENT / DOMAIN_SERVER并重建API / Caddy，原credentials不更换。新HTTPS入口 `https://chat.47.238.248.124.sslip.io/` 实际浏览器成功加载登录页。此origin变化需要原用户重新登录。
- 尚待：实际ChatUI内查询原任务 / cancelled任务，及结束恢复两台节省停机。L01保持待验证；不以跨机HTTP检查代替最终UI证据。未开始L02。

### 2026-10-29 最终验收与收尾：通过

用户原账号已登录。实际 ChatUI 选择 VM01Runtime / vm01-agent，`我的任务` 返回原task `2b5b7c26-bda4-4e73-bfd4-465d42c718e5` complete与新task cancelled；重开保存的聊天后仍可读。继续查询原ID，页面显示三工具步骤、原Markdown报告与50 CNY结果。证据：`evidence/l01/cloud-chatui-result.png`。查询不调用模型；本轮真实模型新增0次。

控制台最终刷新确认两台既有实例均已停止；分别选中核实均为“节省停机模式”。磁盘、账号、credentials、state、workspace、备份保留。证据：`evidence/l01/cloud-economical-stop.png`；restart证据为同目录cloud-personal-restart.png和cloud-shared-restart.png。中断期间两机运行消耗未由自动lifecycle控制；本轮未核实逐项现金账单。

L01-E02状态：通过；路线采用。L01 delivery与Implementation Plan标记已完成，L02未开始。Cloud running cancellation / hard-crash全面回归复用E01本地证据，本次新增cloud检查覆盖queued cancellation、跨机TLS与部署、正常restart和实际ChatUI查询。未提交Git、未创建订单或新增云资源。

下次启动：个人VM使用原固定image ID缓存（无registry tag），并在源码变更后重启相关进程；若公网IP改变，先核查并增量更新HTTPS hostname / origins。正常VM停机可能留下writer lock；如遇该情况按ADR0006先确认所有broker完全停止再人工移除lock，禁止运行中抢锁或重置state。
# REUSE-DOC01 · 复用方案文档检查（2026-10-29）

- 接手补充：复用方案已直接列出 LIA/nanobot/Codex repo、官方文档、本地建议目录、阅读顺序及实验/交付记录位置；产品 PDF/MD 已原样复制进 `docs/product/discovery/`，便于跨机器接手。

- 已交付 `docs/design/open-source-reuse-plan.md`，覆盖复用边界、源码管理、分阶段流程、G1–G9、微信 adapter 和云部署验收。
- 已检查文档内部相对链接均存在、G1–G9 齐全；README、design 导航和 implementation-plan 已关联。
- 本次仅文档检查；未运行 LIA、模型、connector 或云部署测试。此前 Docker socket 预检受 sandbox 权限限制，未据此宣称底座失败。


## LIA-SPIKE01 · LIA 本地原版能力验证（2026-10-29）

- 固定 v4.1.0 / b32961fc98b7dbed89b372a8a92c2b3e889a963d，源码 tracked diff 为空；使用独立 build/environment overlay 修复软件源连接与构建 OOM。
- 完整前端生产构建/TypeScript、后端依赖构建、数据库迁移、Web/API readiness、真实 A/B 注册/合成邮件验证/admin 激活/登录、focused HTTP 与浏览器检查已执行。67 项基础子检查最新结果通过；模型前置条件未满足单列未验证。
- API/Web/PostgreSQL/Redis 正常重启后身份/会话、作业、修改过的 memory 与剩余提醒保留；memory 删除及 logout 后拒绝通过。已测资源拒绝跨用户/匿名读写。
- 关页提醒、改期提醒、重启后提醒各归档一次，延迟 8.23/35.39/35.76 秒；取消项未出现，实际重开原账号可见。仅产品内归档，不代表手机系统 push。
- 未配置 provider keys，真实自然语言 SSE 返回明确模型配置错误；未用 mock 替代。G1 通过，完整 G2–G5 未通过；真实连接隔离、自然语言/跨聊天 recall、手机 push、服务停机到期等仍缺证据。
- 没有新云资源、真实订单或上游全量测试。路线继续验证，未采用。详细结果、失败历史与复现见 [交付记录](lia-reuse-spike.md)、[实验](../experiments/LIA-reuse.md)、[脚本](../../scripts/lia-reuse/README.md)。

### LIA-E02 · Qwen 配置后复测（2026-10-30）

Qwen key 已保存不代表有效。默认美国区和中国区 `/compatible-mode/v1` 实际聊天均返回 AuthenticationError / 401 / invalid_api_key；SSE 为明确中文模型配置错误，无成功模型回答。切区仅修改私有环境 `QWEN_BASE_URL`，源码未改。格式布尔检查无首尾空白/引号、非 Coding Plan key；无明文输出。需要在本地页面更换有效 key，G3/G4 保持未验证。[E02 证据](lia-reuse-spike.md#e02-最新状态--2026-10-30)。

### LIA-E03 · 真实 Qwen 与自然语言任务（2026-10-30）

用户更新 key 后，中国区 Qwen 真实回答成功。原版管理 API 适配六个 OpenAI 槽位到 Qwen，源码未改。复合请求两次澄清；单项建任务返回“已创建”，实际 A/B 无 E03 任务。日志定位 structured output 缺字段、router 0 confidence 降级普通回复；G3 失败。Memory embeddings 缺 Gemini，G4 未验证。17 条非零 token 请求记录、输入 74,173 / 输出 4,008；实际费用未核实。失败回复、实际列表、配置 before/after 与诊断保留在 ignored evidence/lia-reuse/e03-*。见[最新交付](lia-reuse-spike.md)。


2026-10-30 LIA-E04：静态代码确认解析异常进入普通聊天的路径；本机 HTTP 验收审批被拒，新增模型调用0，未改源码/配置，G3保持失败。见 [执行记录](lia-reuse-spike.md)。


2026-10-30 LIA-E04续：权限阻断解除；两条真实建任务请求均未创建，分别选错工具/无效澄清。16次模型请求记录；失败保护局部修复13项离线检查通过，完整G3仍失败，建议搁置当前组合。上游lint/unit因缺task未执行成功。见[执行记录](lia-reuse-spike.md)。


## HC01 · Personal Hermes cloud interface · 2026-10-31

Completed for single-user web access. Existing native gateway/dashboard already had enabled systemd supervision; added an owner-only Nous OAuth registration, exact public origin and enabled Caddy HTTPS service on the existing second VM. Existing web-port rules reused; older VM remains stopped.

Passed: real CLI/model marker; controlled service restart with config/memory hashes retained; public TLS; anonymous config/auth-me 401; authenticated browser qwen3.8-27b reply `WEB-CLOUD-READY`; reload retaining login/conversation; 390×844 layout. All three services active/enabled, gateway user lingering enabled. Remote terminal closed after setup; browser interface remains usable independently.

Not performed: full VM reboot, in-flight crash recovery, physical-phone input/touch, all-day soak or full upstream tests. Deployment/source validation and `git diff --check` passed. No tokens recorded in shared evidence. [Deployment, evidence and rollback](hermes-cloud.md) · [Experiment](../experiments/Hermes-cloud.md) · [ADR 0007](../decisions/0007-personal-hermes-cloud-access.md).
