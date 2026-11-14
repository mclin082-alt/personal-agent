# L01 · Task foundation delivery

日期：2026-10-28。负责人：Codex。

状态：**已完成（2026-10-29）**。本地 acceptance 与既有云部署 / 最小 smoke 已通过，最终 ChatUI 原任务报告与 cancelled task 查询通过；新增真实模型调用0。下方保留先前本地交付与云端续接记录。

## 本轮交付

- `scripts/runtime-m1/task-store.mjs`：durable acceptance、单 writer lock、owner-scoped idempotency、atomic claim / lease、cancel、interruption → needs_review、旧 task 和预算保留。
- `broker.mjs`：可信 owner、查询 / 取消命令与 API、action grant、worker fencing、inference cancellation。
- `worker-contract.mjs` / `worker.mjs`：heartbeat、每步 action grant、取消后停止后续步骤、迟到 completion 拒绝。
- M1 / VM01 Compose 补齐新模块挂载；两套 ChatUI 配置生成器传递 generation messageId。原 worker 的 BROKER_URL 增量保留。
- [ADR 0006](../decisions/0006-l01-single-broker-task-contract.md) · [contract design](../design/platform/task-contract.md) · [experiment](../experiments/L01-task-foundation.md)。

## Acceptance results

| Gate | 实际验证 | 结果 / evidence |
| --- | --- | --- |
| Durable acceptance / duplicate submit | HTTP 8 个相同 key 并发返回同 ID；响应时磁盘已有 task；不同内容同 key 返回 409；无 key 拒绝 | PASS · `evidence/l01/local-smoke.json` |
| Atomic claim / fencing | 8 个并发 claim 仅一个获得 lease；错误 / 过期 / restart 前 lease 不可提交结果 | PASS · 同上 |
| Ownership | 匿名、wrong owner、body owner 伪造、bridge / worker credential 交叉使用拒绝 | PASS · 同上 |
| Query / restart | 同 ID / artifact / inference count 保留；SSE 与安全 Markdown fence 正确；查询不创建任务或推理 | PASS · 同上、`container-smoke.json` |
| Cancellation | queued 不执行；running 已开始动作收尾，后续动作拒绝；真实 LangGraph cancel 后没有 write_report | PASS · 同上、`container-smoke.json` |
| Interruption | running 在 restart / lease expiry 后进入 needs_review；不重新 claim；hard crash lock 阻止自动抢占 | PASS · `local-smoke.json` |
| Actual ChatUI integration | 临时真实 LibreChat / Mongo 注册和登录合成账号；UI 提交 → 后台完成 → refresh → 查询；API / broker / worker restart 后原 task 查询仍 complete，原 task 调用数保持4 | PASS · `chatui-result.png`、`chatui-after-restart.png`、`ui-smoke.json` |
| Original request retry | 通过实际 ChatUI HTTP ingress，并发同 clientRequestId 与 API restart 后重放只增加一个 broker task | PASS · `ui-api-smoke.json` |
| Deployment templates | M1 / VM01 Compose merge、新 module mounts、internal execution network、无执行区模型 key；配置生成器含 request key | PASS · focused config checks |
| Existing cloud deployment | 既有两机备份、增量部署；跨VM TLS acceptance / duplicate / ownership / queued cancel；两机正常restart保持结果与预算；实际ChatUI查询 | PASS · 2026-10-29，详见后续执行记录 |

本地固定镜像 digest 与既有 M1 / VM01 相同。LangGraph / ChatOpenAI 和三个 tools 实际运行；model transport 为 deterministic mock，真实模型调用为 **0**。UI 的报告为合成数据，不能作为真实消费成功证据。下载按钮显示 Downloaded；本次未单独核对浏览器下载文件字节，task artifact / workspace 字节一致由 container smoke 验证。

原先已有未提交的 roadmap / architecture / VM01 文件均保留。没有 commit、push、真实品牌连接、订单或付款。本机 Docker Desktop 为 smoke 启动；已有容器未被 L01 脚本重建或停止。

## 复现

```sh
node scripts/runtime-m1/l01-check.mjs
node scripts/runtime-m1/config-check.mjs
node scripts/personal-vm/config-check.mjs
```

固定镜像 integration smoke：

```sh
docker run --rm --pull never --network none --read-only --user 1000:1000 \
  --cap-drop ALL --security-opt no-new-privileges --env LOG_TO_FILE=false \
  --tmpfs /app/logs:uid=1000,gid=1000,mode=0700 \
  --tmpfs /tmp:uid=1000,gid=1000,mode=0700 \
  --tmpfs /workspace:uid=1000,gid=1000,mode=0700 \
  --mount type=bind,source="$PWD/scripts/runtime-m1",target=/smoke,readonly \
  --entrypoint node \
  registry.librechat.ai/librechat-ai/librechat:v0.8.8@sha256:5b706bcee1ca154a1e2987303aaeca0eb27f97919cccee4bb604226c2f8abf61 \
  /smoke/test/container-check.mjs
```

临时完整 ChatUI fixture：`node scripts/runtime-m1/test/ui-stack.mjs up`，浏览器访问 `http://localhost:3089`；仅使用脚本内的合成身份。创建后必须 `node scripts/runtime-m1/test/ui-stack.mjs down` 清理此独立 project；不使用现有云端账号或 production Compose。

## 云端应用前的最小步骤

1. 在现有 VM 运行时核查剩余预算、旧 task 均已结束、可恢复备份与镜像；原个人 VM 当前节省停机，需受控启动，结束后恢复节省停机。
2. 保留既有 credentials / owner / state / workspace。备份后停止旧 worker，再停止旧 broker。更新两个 modules、broker / worker、Compose mounts；更新共享 ChatUI 的独立 VM 配置 header。不要覆盖原聊天 env / Mongo 或更换 owner。
3. 先做 Compose config 和不创建任务的 health / owner / TLS 检查，再通过实际 ChatUI 运行一次受控合成 task，确认旧 task 仍可读、同 ID 查询 / cancel / restart 符合 contract。真实推理在原预算内，不重置计数。
4. 通过后补云端 evidence，才将 L01 标 `已完成`，进入 L02 真实连接。异常时保留 state；needs_review 不 replay。回退代码也不能将未知 task 重置为 queued。

hard crash recovery：先确认所有使用这份 state 的 broker 完全停止，再移除同目录 `tasks.json.lock`，启动后核查 needs_review。不要在运行中删除 lock。本轮选择人工恢复，依据 [ADR 0006](../decisions/0006-l01-single-broker-task-contract.md)。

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
