# Validation Log · v0.1

更新：2026-10-26。
状态：C01 云端多用户 Chatbot 已完成；D01 已完成；R01 云浏览器连接路线验证进行中；联网搜索、memory、订单、付款及取餐未验证。

文档职责：本文件只记录已经执行的验收、回归与真实运行，包括环境、预期、实际结果和脱敏证据。Hypothesis、失败路线处置和下一候选写入 [Experiments](../experiments/README.md)；计划中的检查不能写成已完成证据。完整边界见 [Delivery README](README.md)。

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
- 交付：[Muse 架构研究](../research/meta-muse-architecture.md)、[平台架构草案](../design/system-architecture.md)，以及愿景、README、目录职责和业务设计的交叉引用。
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
- 交付：[位置基线](../design/system-architecture.md#m0-a--组件运行位置基线)，包含组件位置 / 数据归属 / 现状表、部署边界 Mermaid 图、唯一状态来源及待验证范围；同步 README 与 implementation-plan 的当前优先级，保留 C01 / R01 历史结果。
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
