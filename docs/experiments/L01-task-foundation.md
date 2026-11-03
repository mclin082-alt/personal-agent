# L01 · Task foundation

日期：2026-10-28。负责人：Codex。Delivery：[L01](../delivery/task-foundation-l01.md)。

## L01-E01 · 最小 durable task contract

- 状态：进行中；路线处置：候选。
- 用户授权：实施 L01；随后要求缩短投入，采用最小 implementation + 一轮 smoke，遇实际问题再修。首轮目标 60–90 分钟；原计划 6–8h timebox 保留为此前工程预算，不作为本轮强制耗时。
- Hypothesis：复用 M1 / VM01 的单 broker 与现有文件存储，增加 fsync + atomic rename、exclusive writer lock、owner-scoped idempotency key、claim lease、cancel / interruption 状态，即可满足 L01，无需新增 scheduler、VM 或数据库服务。
- 成功条件：acceptance 前任务已持久化；同一请求及并发 claim 只产生一次执行；查询 / 正常 restart 保留同 ID / artifact；匿名 / 错 owner / body 伪造拒绝；取消阻止后续 action；执行中断进入 needs_review 且不 replay；旧任务 / 调用预算保留。
- 停止条件：需要购买资源、暴露凭证、覆盖原聊天或原 task 数据时停止对应变更；固定镜像或 ChatUI 不支持稳定 message ID 时先记录具体 blocker，不用 prompt hash 猜测一次操作。
- 投入边界：单 owner、单 broker、原有三个合成 tools；一套 focused contract smoke + 固定镜像集成 smoke；不做 capacity test、扩展平台、真实订单或重跑所有历史 checks。真实模型仅在必要且原授权预算允许时执行，优先 deterministic mock 验证协议。

### Code review

现有 M1 是单进程 JSON demo：有 atomic rename 和 owner 校验，缺少 fsync、request idempotency、claim fencing、完整取消与 running task recovery。VM01 复用同一 broker / worker；已有未提交文件保留，包括 worker 的 BROKER_URL 适配。

固定 LibreChat commit e8f3be0 的 `packages/api/src/utils/env.ts` 支持 `LIBRECHAT_BODY_MESSAGEID`；配置通过此 header 给 broker 传 request key。运行镜像是否具备同一行为仍需实际 smoke，source evidence 不替代 runtime evidence。

单 broker 的 writer lock 不自动抢占。正常 SIGTERM / SIGINT 释放 lock；SIGKILL / 宿主机中断留下 lock，operator 必须先核实所有 broker 已停止再移除 lock。随后启动将 running / cancel_requested 标为 needs_review。首版允许人工恢复；不宣称 crash 后自动恢复服务。

### 执行结果

本地 acceptance 通过，路线采用（仅 single broker，见 ADR 0006）；L01-E01 状态：通过（本地范围）。Cloud deployment 保持未执行。用户明确选择本轮先交付本地结果，下一轮再做云端应用。

- 本机 HTTP smoke 8 组通过：durability、deduplication、atomic claim、ownership、query / SSE / artifact、cancellation、restart / legacy state、lease expiry / hard-crash lock。
- 固定镜像实际 Node v24.16.0；真实 LangGraph / ChatOpenAI 与三个 tools 运行通过，4 次 mock inference；running cancellation 后无 write_report。
- 临时真实 ChatUI / Mongo：合成注册 / 登录、UI 提交与原 ID 查询、refresh、API / broker / worker restart 后 fresh query、报告展示通过。浏览器下载按钮变为 Downloaded；未另做下载字节核对。
- 实际 ChatUI HTTP ingress：同 clientRequestId 并发及 API restart 后重放只增加一个 broker task。实际 header 为 assistant generation ID；originating clientRequestId 的去重由 LibreChat 处理。
- M1 / VM01 Compose 和安全配置必要检查通过。临时 project 与合成 state / workspace 已清理；本机 Docker Desktop 保留，未修改原服务。
- Control-plane 只读核查：控制台刷新后两台云 VM 均 stopped；未启动或改配置。云端部署所需 code / mounts / config 已准备，步骤见 delivery。

### 失败与修正记录

1. 首次本机 HTTP smoke 在 sandbox 中无法监听，startup failed；获本机监听执行后同套 smoke 通过，未降低服务鉴权。
2. 本机 Docker daemon 最初未启动；启动既有 Docker Desktop。首次镜像探针使用了不存在的源码路径，改查实际 bundled API 后确认 header resolver 能力。
3. 首次 container smoke 因测试 parent 导入 LibreChat API 尝试写 read-only logs 而失败；为 test harness 增加临时日志目录并关闭 file logging，随后通过。production runtime 的隔离设置不变。
4. API helper 初始缺少 browser User-Agent，ChatUI middleware 返回 Illegal request；修正后实际返回 async started / resumed JSON，helper 原先期待 SSE receipt 而报错。更新 harness 按真实 protocol 判断后通过。该过程中一个合成 task 已被接受并运行，保留在临时 fixture 的预算中，未通过清空 state 重置预算；清理时总 mock calls 8、真实 calls 0。

证据：delivery/evidence/l01/{local-smoke,container-smoke,ui-api-smoke,ui-smoke}.json 与两张 ChatUI 截图（ignored 本地 evidence）；可追踪摘要见 L01 delivery / Validation Log。Cloud acceptance、真实品牌和订单能力不能由这些结果代替。

## L01-E02 · 既有云部署与最小 smoke（2026-10-28）

- 状态：进行中；路线处置：继续验证。
- 授权：启动必要既有 VM、备份后增量应用 L01，结束恢复本轮起始节省停机；不新增资源，不开始 L02。
- Hypothesis：本地已验证的 modules / mounts / request header 可直接应用既有 ChatUI、共享 M1 与独立 VM01，并保留原账号、凭证、task、workspace 与累计预算。
- 成功条件：旧 task 可读；新 task durable acceptance、查询、duplicate、ownership、cancel 通过；正常 restart 后同 ID / 结果与预算保留；两台 VM 恢复节省停机。
- 停止条件：需新增资源、重置预算、覆盖其他工作或无法安全保留凭证 / state 时停止对应变更；登录 blocker 明确交接。
- 投入边界：预计45–75分钟，只补 cloud integration；优先0次模型调用，必要时核查预算后最多一个受控合成任务，不自动重提。复用 E01 本地 evidence。
- 起始核查：未提交 tracked / untracked 改动已检查并保留；控制台刷新确认两台既有 VM 均已停止且为节省停机模式，随后按授权启动。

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
