> Archived 2026-11-13 ([ADR 0037](../../decisions/0037-feishu-and-repo-split-by-question-and-one-front-door.md)): historical, kept as written; the current design / requirements are listed in [project-map §0](../../project-map.md).

# Personal Agent · System Architecture

> **状态（2026-11-03）：不再是首版目标架构。** [ADR 0009](../../decisions/0009-shared-system-first.md) 确定首版为共享系统；本文描述的每用户个人环境保留为后续 Tier 2 / 3 参考。Stage 1 system design 尚未编写。见 [项目地图 · 计划登记表](../../project-map.md#5-计划登记表)。

**Update 2026-11-05:** [ADR 0018](../../decisions/0018-cloud-resident-agent-no-gui.md) makes the per-user cloud environment the long-term target again (the first release stays the shared system). The new section [Direction update 2026-11-05](#direction-update-2026-11-05-adr-0018) at the end of this file adds the four-layer view and the open questions. The VM-based design below remains one option for the environment, not the requirement.

更新：2026-10-28。Status：**Target architecture / implementation in progress**。

**本文件是整个产品 System Architecture 的 single source of truth。** Main diagram、component boundaries、state ownership 和 deployment direction 都在这里维护。README 只提供入口；[Implementation Plan](../../delivery/implementation-plan.md)维护 task status；[Validation Log](../../delivery/validation-log.md)维护验证证据。

阅读顺序：先看 Main Diagram，再看 Multi-user Walkthrough 和 Implementation Status。Diagram 表示 target，所有 component 的完成程度以下方 evidence 为准。

2026-10-31 personal deployment: the existing second Alibaba VM also hosts the user's native Hermes installation. Browser → Caddy HTTPS → loopback Hermes dashboard; owner-only Nous OAuth controls dashboard access, Qwen provides inference, and Hermes state remains under the dedicated VM user. Gateway, dashboard and HTTPS frontend use systemd supervision. This personal always-on deployment is scoped by [ADR 0007](../../decisions/0007-personal-hermes-cloud-access.md); its [delivery evidence](../../delivery/hermes-cloud.md) does not establish the multi-user target below.

## Architecture Decision

我们建设一个面向 100–1,000 用户的 Personal Agent Cloud：

- **Shared Control Plane** 持续接收所有用户的 request，管理 identity、routing、queue、schedule、environment lifecycle 和 quota。
- **Per-user Environment** 长期属于一个用户。需要执行时启动 dedicated VM；VM 内区分 Runtime Cell 与 Trusted Services。
- **Persistent Storage** 在 compute 停止后保留。每个用户的 workspace、memory、task state、browser profile 和 credentials 有明确 ownership 与 access boundary。
- **Shared Model Gateway / Operations** 提供 model access、budget、health、audit、release 和 recovery 管理。

初期复用 LibreChat 作为 Web Client / identity / chat history，沿用独立 LangGraph JS runtime 路线；单用户 ECS 可行性已有证据。**On-demand lifecycle 是本次 target design，automatic start/stop、multi-user routing 和 fleet capacity 尚未验证。** 具体 VM / microVM provider、storage product、queue implementation 和 idle timeout 保持待选。

依据：[ADR 0002](../../decisions/0002-independent-runtime.md)、[ADR 0003](../../decisions/0003-personal-vm-feasibility.md)；新增设计与 trade-offs 见 [ADR 0004 · Proposed](../../decisions/0004-multi-user-control-plane.md)。

## 首版实现范围与交付顺序

2026-10-28 范围调整，依据 [ADR 0005](../../decisions/0005-launch-priorities.md)：首版真实支持 1,000 注册 / 20 个 active environments；接受排队、较长 cold start 和人工故障恢复。下方 Main Diagram 与 walkthrough 保留长期 target；scheduled work、external triggers、通用自动恢复、高可用及复杂调度属于后续能力。

首版 shared modules 合并部署，复用现有数据库实现 durable task / queue / registry，单 dispatcher、FIFO、每用户一项执行。保留 per-user ECS / persistent storage 候选与受限 runtime / trusted services 边界；账号注册时不创建 VM。20 个容量名额覆盖 starting / running / warm idle，超额任务排队。最小自动启停仍是开放注册前的 gate。

先完成可信任务基础、本人真实业务与朋友独立使用，再做最小 lifecycle 与容量验收。原 Delivery Gates 用于追踪能力依赖，编号不再表示执行顺序；single-user lifecycle 的首版验收为 stop → wake → 原 state 可读 → 接收任务 → idle stop，scheduled execution 后移。详细任务、状态和排期只维护在 [Implementation Plan](../../delivery/implementation-plan.md)。

权限、approval、操作去重、未知外部结果和必要并发控制随能力实现。故障可显示失败 / 待核查，由人工处理；不得自动重放结果不明的外部操作。20 真实并发 / 1,000 owners、overflow、隔离与基本恢复 / 成本验证仍是规模发布门槛。原 production gate 中完整 SLO / fleet HA 等要求留待后续，不以延期部分为由免除首版这些验收。

## Main Diagram

这是唯一维护的 platform-level diagram。它同时展示所有用户共用的服务，以及三个用户处于不同 lifecycle state 的例子。**User A / B / C 的状态是设计示例，非实际部署清单。** A 展开内部结构；B / C 启动后采用相同结构。

```mermaid
flowchart TB
    USERS["Web Clients · User A / B / C / ... / 1000"]
    EVENTS["Scheduled Triggers / External Events"]

    subgraph SHARED["Shared Platform · available while personal VMs are stopped"]
        subgraph CP["Shared Control Plane"]
            API["S1 · API / Identity / Router<br/>Chat · Tasks · Approvals · Results"]
            QUEUE["S2 · Task Inbox / Scheduler<br/>Queue · Fairness · Execution Leases"]
            ENV["S3 · Environment Manager<br/>Provision · Wake · Stop · Recover"]
            DB[("S4 · Platform Store<br/>Accounts · Chat · Directory<br/>Dispatch · Schedules · Status Views")]
        end
        MODEL["S5 · Model Gateway<br/>Provider Keys · Rate Limits · Budgets"]
        OPS["S6 · Operations<br/>Health · Audit · Usage · Backup · Release"]
    end

    subgraph FLEET["Personal Environment Fleet · one owner per environment · bounded active capacity"]
        subgraph A["User A · Running"]
            subgraph AVM["Dedicated VM A · on-demand compute"]
                TRUST["P1 · Trusted Services<br/>Task State · Policy · Approval<br/>Credential Broker · Egress"]
                RUNTIME["P2 · Runtime Cell<br/>Agent Loop · Shell · Tools"]
                BROWSER["P3 · Browser Service<br/>Controlled Interface · User Takeover"]
            end
            ASTORE[("P4 · Persistent Storage A<br/>Workspace / Memory<br/>Task State / Browser Profile / Credential Store")]
        end
        subgraph B["User B · Stopped"]
            BVM["Dedicated VM B<br/>Compute released"]
            BSTORE[("Persistent Storage B<br/>Retained")]
        end
        subgraph C["User C · Queued"]
            CVM["Dedicated VM C<br/>Waiting for capacity"]
            CSTORE[("Persistent Storage C<br/>Retained")]
        end
    end

    CLOUD["Cloud Provider API<br/>Compute / Volumes / Snapshots"]
    LLM["Model Providers"]
    SERVICES["External Services<br/>Websites / Connector APIs / MCP"]

    USERS <-->|HTTPS| API
    EVENTS --> QUEUE
    API -->|Durable submission| QUEUE
    API <--> DB
    QUEUE <--> DB
    QUEUE -->|Admit / dispatch| ENV
    ENV <--> DB
    ENV -->|Infrastructure operations| CLOUD
    ENV -.->|Wake / readiness / lease| TRUST
    ENV -.->|Lifecycle| BVM
    ENV -.->|Lifecycle| CVM
    API <-->|Authenticated route · owner checked| TRUST
    TRUST <--> RUNTIME
    RUNTIME <-->|Restricted commands| BROWSER
    BROWSER -->|All egress| TRUST
    TRUST <--> ASTORE
    RUNTIME <-->|Workspace mount only| ASTORE
    BROWSER <-->|Browser profile only| ASTORE
    BVM -.- BSTORE
    CVM -.- CSTORE
    TRUST -->|Authorized inference| MODEL
    MODEL --> LLM
    TRUST -->|Authorized actions| SERVICES
    TRUST -->|Versioned status / result events| API
    TRUST -.->|Redacted telemetry| OPS
    ENV -.->|Fleet health / usage| OPS
    MODEL -.->|Inference usage| OPS

    classDef shared fill:#e8f0fe,stroke:#4263eb,color:#172554
    classDef personal fill:#e6f6ec,stroke:#2b8a3e,color:#143c23
    classDef durable fill:#fff4d6,stroke:#b7791f,color:#573b0a
    classDef inactive fill:#f1f3f5,stroke:#868e96,color:#343a40
    class API,QUEUE,ENV,MODEL,OPS shared
    class TRUST,RUNTIME,BROWSER personal
    class DB,ASTORE,BSTORE,CSTORE durable
    class BVM,CVM inactive
```

Blue 表示 shared services；green 表示 active personal compute；yellow 表示 durable state；gray 表示当前未运行的 compute。实线表示 request / data path，虚线表示 management / telemetry / retained association；颜色不表示 implementation status。

### How to Read the Diagram

1. 所有用户连接同一个产品入口 S1。S1 从可信 session 取得 `user_id`，查 S4，找到该用户的 `environment_id`。
2. S2 / S3 为所有用户管理 pending work 和 compute capacity。User A 运行时，User B 可以停止、User C 可以排队。
3. 每个 active environment 内运行自己的 P1 / P2 / P3；任何用户的 runtime 都不能访问其他用户的 environment 或 storage。
4. 每个用户的 P4 在 VM 停止后仍保留。下一次启动继续使用同一份 personal state，Agent 可以在执行时自行查找相关 files。
5. Shared Platform 持续可用。个人 VM 停止期间，接收任务、展示已发布结果和保留 schedule 都由平台处理。

Shared 表示服务多位用户，所有 private records 仍按 owner 校验。一个 box 是一个 logical responsibility，不要求独占一台服务器。初期 shared modules 可以合并部署；进入规模化前再按 workload 拆分和增加 replicas。

## Multi-user Walkthrough

### User A sends a task

1. S1 验证 session，生成 `task_id`，将 request 写入 durable Task Inbox；写入成功后才返回 accepted。
2. S2 检查 quota 和 active capacity；S3 取得该 environment 的 lifecycle lock，启动或复用 VM。重复 request 不会创建第二个 environment。
3. VM 完成 boot、storage attachment、service health 和 ownership check 后，S2 发出带 execution lease 的 task delivery。
4. P1 按 `task_id` 去重并保存 task；P2 推进 Agent loop，P1 检查 action / inference permission，P3 提供受控 browser access。
5. P1 持久化 progress / result，再通过可重试 event delivery 更新 S1 的 status view。用户关网页后继续执行，重开后读取同一任务。
6. 没有 active task、takeover 或未安全保存的工作时，等待 idle timeout，保存 state 后由 S3 停止 compute。P4 保留。

### User B is offline, but a scheduled task is due

Schedule 在 S2 / S4 中长期保存。S2 到点生成可去重的 trigger，申请 capacity，S3 唤醒 B 的 VM；P2 读取 B 原来的 workspace / memory 并执行。完成后发布结果，按用户允许的 notification channel 通知，再进入 idle stop。

External event 使用同一路径：先验证 webhook signature / connection ownership，保存 event 并去重，再安排执行。仅靠 VM 内的 cron 无法唤醒已停止的 VM。需要持续 connection 或高频 polling 的 workload，要单独预算 running time。

### User C arrives when capacity is full

C 的 task 已进入 durable queue，UI 显示 queued。S2 采用 per-user fairness，限制同一用户占用的 active work；有 capacity 后再启动 C。Queued task 可以取消。Capacity 同时统计 starting、running 和 idle-but-warm compute，只有确认资源释放后才归还名额。

用户数量、打开的 Web connections、queued tasks、active environments 和 model requests 分开计数。一个用户的多个 task 初期顺序执行；以后增加 parallelism 时再处理 workspace writes、browser ownership 和 credential scope。

## Component Boundaries

| ID | Component | Scope / responsibility |
| --- | --- | --- |
| S1 | API / Identity / Router | Shared。登录、可信 user identity、task submission、approval transport、result access；将请求路由到本人 environment |
| S2 | Task Inbox / Scheduler | Shared。durable acceptance、schedule / event trigger、fair queue、dispatch、lease 和 retry；不运行用户的 Agent loop |
| S3 | Environment Manager | Shared。user → environment → instance / volume mapping、provision、wake、readiness、idle stop、recovery；持有受限 cloud management identity |
| S4 | Platform Store | Shared infrastructure，owner-scoped records。accounts、现有 chat history、environment directory、dispatch records、schedules、status projections |
| S5 | Model Gateway | Shared。platform provider keys、model allowlist、rate limits、per-user usage / budget；由 P1 访问，runtime 不取得真实 keys |
| S6 | Operations | Shared。health、redacted audit、usage、image / schema rollout、backup / restore 与 incident handling；operator access 需独立授权和审计 |
| P1 | Trusted Services | Per-user VM 内、Runtime Cell 外。task authority、action policy、approval consumption、credential access、controlled egress；这些职责可以先分模块部署 |
| P2 | Runtime Cell | Per-user。context、planning、model/tool loop、shell、workspace；不能修改 P1 policy、读取 credential store 或调用 cloud management API |
| P3 | Browser Service | Per-user，Runtime Cell 外，由 broker 管理。受限 commands、profile isolation、secure sign-in 和 user takeover；网络也经过 P1 |
| P4 | Persistent Storage | Per-user ownership。workspace / memory、task records / checkpoints、browser profile、credential store 分区；只对对应 service 开放所需部分 |

P4 的一个 storage symbol 表示同一用户的 durable data，不表示上述 partitions 向所有 processes 一起挂载。Runtime 仅访问允许的 workspace / memory；browser profile 只开放给 P3；credentials 只开放给可信 credential service；task / approval authority 由 P1 管理。

Browser 放在个人 VM 内的独立受限 service 是本项目当前 target；是否需要单独 VM 属于后续 threat-model / cost experiment。Muse 的 implementation primitives 是参考，未直接指定必须使用 systemd-nspawn、eBPF 或特定数据库。

## State Ownership and Offline Behavior

| State | Authoritative owner / durable location | Personal VM stopped 时 |
| --- | --- | --- |
| Product identity / chat history | S1 / S4；初期保留 LibreChat + Mongo | 仍可登录和读取本人历史 |
| Environment directory / lifecycle | S3 / S4；包含 owner、instance、volume、version、observed state | 可查状态、排队和唤醒 |
| Accepted input / dispatch / schedule | S2 / S4；pending input 是受保护的 owner-scoped record，含最小必要 payload 或 protected reference | 接收新任务，保留取消、schedule 和待投递 event |
| Execution state / checkpoint / side-effect record | P1 / P4 | 保留；唤醒后恢复，S4 只展示带 version / timestamp 的 last-known projection |
| Approval / action grant | P1 / P4；绑定 user、task、action snapshot、scope、expiry | S1 可展示已发布卡片；用户 response durable 排队，唤醒后由 P1 重新验证并消费 |
| Workspace / memory | P4，受 owner / service ACL 保护 | 保留；新编辑需唤醒或走明确实现的 storage API |
| Published result / artifact | 原始 artifact 在 P4；发布后可在 shared object storage 保存 owner-scoped delivery copy，其 metadata 归 S4 | 仅已成功发布的 copy 可直接下载；仅存在 P4 的文件需唤醒后访问 |
| Browser profile / service credentials | P4 的受保护 partitions，P3 / P1 分别管理 | 保留保存的数据；process / RAM 不保留，session validity 以外部服务为准 |

S4 中的 published result / artifact delivery copy 是 target extension，尚未实现。其删除、访问授权、retention 和备份传播需与原 artifact 一致。Shared object storage 的 provider / encryption / key management 仍待选。

当前 C01 chat history 已存 shared Mongo，pending task input 和 delivery copies 也可能含 personal data。因此 shared services 属于受信任的产品后端，必须按用户授权、加密和脱敏；当前设计不提供 operator-blind confidentiality 承诺。

### Consistency and Recovery Rules

- `user_id` 来自可信 session；background jobs、download、approval、event ingestion 和 storage access 同样检查 ownership。
- Dispatch 使用 at-least-once delivery + `task_id` deduplication；P1 的 durable acknowledgement 后才推进 delivery state。S4 的 dispatch state 与 P1 的 execution state 各有明确 authority。
- S2 / S3 通过 lease 和 fencing generation 防止旧 worker 与新 worker 同时提交外部动作；P1 在 action boundary 校验 lease，失效时 fail closed。
- Policy / credential / browser egress 必须覆盖 shell、connector、browser、inference 等路径；runtime 不能直接访问 S4、其他用户 VM、cloud metadata 或 cloud management API。
- Approval card / response 经可信 S1 transport，P1 检查实际 action 和当前权限；模型生成的“用户同意”无效。Approval expiry、订单变化或撤权后不继续使用旧 grant。
- Cancel / revoke 在 S1 接收后阻止新 dispatch，并可靠投递 P1；active environment 未确认时显示 pending，不能提前声称已停止。恢复执行前先处理 revoke / cancel。已经发生的外部操作不能自动撤回。
- Idle stop 需要保存 checkpoint、flush durable state、确认无 active takeover / in-flight action，再进入 stopping；期间新 request 保留排队，待 reconcile 后执行，不能丢失。
- Unknown external outcome 保留为独立状态，先查证。重启或重复 trigger 不直接重放创建订单、发信等 side effect。
- Shared service failure 时 queue / directory / schedule 依靠 durable storage 恢复；active worker 在 lease 到期后停止新的 side effects。Production 需验证 replicas、backup restore 和 rollout failure recovery。

## Capacity and Deployment

| Dimension | Target / design assumption |
| --- | --- |
| Registered users | 1,000 份 identity、environment ownership 和 personal state |
| Initial active capacity | 20 个 active environments，含 foreground / background 和 warm idle；先定义 workload 再压测 |
| Excess work | Durable queue + fairness + cancellation + visible state |
| Small pilot | 现有 shared ECS 承载入口；逐用户 dedicated ECS + persistent disk；automatic lifecycle 待验证 |
| 100–1,000 users | 按负载扩展 shared API / scheduler workers / storage；personal compute 只启动所需容量 |
| Cost direction | 按 running time + retained storage + inference + shared overhead 预算；更轻 VM / microVM、shared base image + per-user writable storage 为候选 |

20 是 initial capacity target，不是 1,000 用户的充分容量证明。若 1,000 人每天各运行 2 小时，平均 concurrency 约 83.3，peak 更高。注册数、DAU、每次 runtime、idle timeout 和 deadline 共同决定资源需求。

Per-user environment 是稳定的 product identity；provider instance ID 可以因故障或升级变化。S3 负责只向正确 VM 挂载正确 storage，并以 fencing 防止两个 active writers。初期先复用同一 ECS 的 start/stop，replacement / migration 另行验收。

Provisioning、startup latency、provider inventory shortage、storage attachment、VM quota、model rate limit 和 cost cap 都需要 admission / failure handling。进入 1,000-user production 前，不能仅通过增加一千条 directory record 宣称容量通过。

## Implementation Status

下表是 2026-10-28 的 evidence snapshot，component ID 对应 Main Diagram。具体 task status 的唯一来源是 [Implementation Plan](../../delivery/implementation-plan.md#当前看板)；更新交付状态时同步本摘要。

| Components | Evidence today | Remaining work / milestone |
| --- | --- | --- |
| S1 / S4 · Identity / chat | C01：两人独立登录、聊天、history 与基础隔离通过 | 通用 environment routing、durable task intake、status / approval UI、offline artifacts；M1–M3 |
| S2 · Scheduler | 未实现 | Queue、schedule、fairness、leases、cancel / retries；M3，durable intake 为 lifecycle 前置 |
| S3 · Environment Manager | VM01：单用户 independent ECS、正常重启、手动 economical stop 通过 | Registry、automatic wake / idle stop、readiness、recovery、双用户 routing；M2–M3 |
| P1 · Trusted Services | M0 / M1 / VM01：基本 owner check、模型 proxy 与完成结果保存通过；[L01](task-contract.md) single-broker durable contract / lease / cancel / interruption 本地通过，云端待应用 | L01 cloud smoke；approval、vault、全路径 egress、通用 side-effect recovery；M1–M3 |
| P2 · Runtime Cell | LangGraph JS 最小真实 model / tool loop；网页关闭后完成合成报告 | 通用 tools、durable checkpoints、memory 与完整 runtime 验收；M1 |
| P3 · Browser Service | R01：单用户手机登录、credential handoff、门店只读和清理的独立 experiment | 平台集成、account ownership、双用户隔离、受限 browser control / takeover；M1–M2 |
| P4 · Persistent Storage | VM01：正常重启后同一 completed task / artifact 不变 | StopCharging 后 wake、running-task recovery、memory、browser profile、backup / delete；M1–M3 |
| S5 · Model Gateway | 现有 LibreChat 后端及个人 broker 可以真实调用模型 | Shared gateway、per-user quota / budget、可靠 metering；M3 |
| S6 · Operations | 手动部署、实验 evidence 和目录报价 | Fleet health、alerting、redacted audit、backup restore、release / rollback；M3 + production gate |
| Fleet capacity | 单用户 VM 可行性通过；双账号聊天通过 | 双用户独立 environment、100 / 1,000 ownership scale、20 active capacity 和负载测试；M2 + production gate |

Evidence：[C01](../../delivery/cloud-chat-c01.md) · [M0](../../delivery/runtime-m0.md) · [M1](../../delivery/runtime-m1.md) · [VM01](../../delivery/personal-vm-vm01.md) · [R01](../../delivery/connection-r01-e03.md)。

### Current Deployment

目前只有原 shared ECS 与新增的单用户 personal ECS 获得相关证据。Shared ECS 承载 Caddy、LibreChat、Mongo 和历史 M1 demo；personal ECS 承载 VM01 broker / runtime，当前已 economical stop。Routing 仍是固定单 owner / endpoint 配置；S2 / S3 的自动化尚未实现。当前状态以 VM01 交付为准。

## Delivery Gates

1. **Architecture baseline：** Main Diagram、component boundaries、state ownership、multi-user walkthrough 与 status mapping 齐全。本轮 DOC02 只完成文档范围。
2. **Durable task foundation：** 接收后不丢 task；可查同一 task、cancel、重复投递去重；checkpoint 与 side-effect state 分开。
3. **On-demand single-user lifecycle：** experiment 验证 stop → wake → 原 files / task 可读 → scheduled execution → idle stop；记录 cold start、运行费用和失败分支。
4. **Two-user isolation：** 两个真实用户动态 route 到各自 VM，files / memory / credentials / approvals 互不可见；取消、撤权和接管正确。
5. **Personal Agent capability：** Browser、memory、connectors 与真实业务结合；按 PRD 完成本人和朋友取餐。M1–M4 的既有 gate 继续有效。
6. **Production capacity / operations：** 定义 workload、SLO、RPO / RTO 和预算；验证 1,000 synthetic owners、20 active environments、overflow queue、restart / restore、rollout / rollback、tenant isolation 与实际成本。

这些 gate 表达依赖，相关任务在 Implementation Plan 细化。运行实验前建立 ledger；本轮未启动新 VM、未执行云端变更或 capacity test。

## Engineering Effort Estimate

**范围提示（2026-10-28）：以下保留原较广范围估算，尚未按 ADR 0005 的精简首版重新拆解。140–240h 不作为当前上线排期；也没有证据承诺更小的新总工时。当前顺序、首轮 timebox 与重估节点见 [Implementation Plan](../../delivery/implementation-plan.md)。**

估算日期：2026-10-28。依据本文件 Implementation Status、[Implementation Plan](../../delivery/implementation-plan.md)、M1 / VM01 / R01 现有实验记录。以下均为**从当前状态起的增量有效工程小时**，包含 AI 辅助实现、人工 review、测试、部署和 Debug；外部等待另计。属于工程判断，尚未用项目实际开发速度校准，区间没有统计置信度含义。

| 阶段 | 交付范围 | 新增投入 | 从现在起累计 |
| --- | --- | --- | --- |
| 阶段一：10 个模块基本骨架 | S1–S6 / P1–P4 的最小实现，打通 durable intake → routing / wake → execution → result；覆盖基本 owner check、持久化、去重和可见失败状态 | **50–80h** | **50–80h** |
| 阶段二：少量真实用户基本可用 | Browser / memory / connector 与真实业务结合；双用户独立环境、订单确认、关键失败恢复和端到端验收，目标承接 PRD 的本人及朋友真实取餐 | **90–160h** | **140–240h** |

**建议排期：骨架按 60–70h 安排，基本可用按累计约 180h 做预算，保留到 240h 的空间。** 以上阶段用于工时估算；实际交付继续按既有 M1–M4 和 Delivery Gates 验收。安全前置条件随相应能力一起交付。

### Assumptions and Scope

- 继续复用 LibreChat、LangGraph JS、既有 ECS 与部署脚本；shared modules 初期合并部署，个人环境沿用同一 ECS 的 start / stop，暂不扩展 replacement / migration。
- Coding Agent 高效承担常规实现和检查；发起者及时参与架构决策、登录授权、真实业务确认与验收。人工 review 和联调计入工程时间。
- “基本可用”指受邀少量用户可完成一个真实业务闭环，task state 可保存，关键权限和用户隔离有效，常见故障有明确恢复方式。具体产品验收以 [PRD](../../product/archive/prd-v0.1.md) 为准。
- 1,000-user production、20 active environments 容量测试、完整安全加固、生产级备份恢复与运维另行估算；在这些 gate 通过前保留相应规模与可靠性边界。

### Main Uncertainties

1. **VM lifecycle / recovery：** VM01 已验证单用户 VM 与正常重启后 completed task / artifact 保留；StopCharging 后 wake、running-task checkpoint、自动 idle stop 和启停期间新任务仍待验证。基础启停接线之后，还需处理 readiness、reconcile 和失败分支。
2. **跨模块一致性：** Durable acceptance、重复投递去重、lease / fencing、approval 单次消费、cancel / revoke 和 unknown external outcome 横跨 S1–S4 / P1–P4；需联合验证，单独完成各模块无法证明整体可靠。
3. **Browser / runtime 集成：** 现有 LangGraph 证据来自固定工具的合成报告；R01 是独立连接实验。通用 browser control、user takeover、profile 持久化、memory 与任务权限的结合仍待实现和验收。
4. **真实瑞幸闭环的外部依赖：** 账号归属、托管规则、朋友首次连接、手机支付与订单恢复仍存在未知。140–240h 以连接路线成立、外部能力可支持验收为条件；若触发 R01 停止条件，应记录阻碍并重新评估路线，不能保证追加固定小时即可通过。

此前讨论的骨架 40–70h、累计 90–160h 可作为顺利情况下的乐观目标，累计 125h 暂不作为预算基准。每天若有 8 小时有效工程时间，140–240h 对应约 18–30 个工作日；朋友测试、登录授权和外部依赖等待会增加日历时间。

### Re-estimation Point

完成 durable task foundation 与首个 on-demand lifecycle experiment（stop → wake → 原 state 可读 → scheduled execution → idle stop）后，按实际投入、失败分支和剩余 gate 重新估算。后续更新保留本次估算日期与调整理由，避免将预估工时写成已完成证据。

## Document Ownership and Maintenance

- 本文件维护唯一 platform architecture 和 Main Diagram。其他文档链接它；导出的 SVG / PNG / HTML 是可再生 view，不另建手工维护的 architecture。
- [Technical Design](technical-design.md#system-architecture) 是瑞幸业务 detail view；[Security Design](../security-design.md) 是专项 threat / control detail，后续需要补齐 platform threat model。
- [Muse Research](../../research/meta-muse-architecture.md)保存外部事实；本文件中的 Shared Control Plane 是我们自己的 design。
- Architecture change 写 ADR；候选实现写 experiment；实现进展写 delivery，并更新上面的 component evidence snapshot。重大变更时保留旧 ADR / experiment 的历史。

<a id="m0-a--组件运行位置基线"></a>
### M0-A · Historical Baseline Reference

2026-10-26 的 M0-A 建立了 Client / Shared Platform / Per-user VM / Trusted Services / Persistent Storage 的位置基线；原证据见 [M0-A validation](../../delivery/validation-log.md#m0-a--组件运行位置文档)。2026-10-28 DOC02 将该基线统一为本文件的 fleet-level Main Diagram 和 Component Boundaries，保留本 anchor 兼容原链接。M0-B / M1 / VM01 的失败与结果分别保留在原 experiment / delivery 文档中。

## Direction update 2026-11-05 (ADR 0018)

Status: **target design, nothing built, nothing verified.** Source: [ADR 0018](../../decisions/0018-cloud-resident-agent-no-gui.md), [Muse standard](../../product/muse-standard.md). The sections above were written for the earlier per-user VM plan (ADR 0004) and are not rewritten; read them as one candidate for layer L2 below.

### Four layers

| Layer | What it is | Muse equivalent | State in the products we studied |
| --- | --- | --- | --- |
| L1 Agent runtime | The loop, tools, memory, goals, task plans | Hatch | Good open-source parts exist (nanoMuse, OpenMuse, Hermes); our own task state machine and L01 rules ([task-contract](task-contract.md)) |
| L2 Environment per user, and the fleet platform | A persistent isolated environment for each user, plus the platform that creates, sleeps, wakes on schedule or event, upgrades and recovers many of them, with a cost per idle user | Secure VM and the shared management behind it | **Missing in every open-source copy, or rented** (Volcano Ark, Maritime). The hard layer |
| L3 Trust services | Permission authority outside the agent, credential handling the agent cannot read, controlled model and network egress, activity log | Sentinel, authd, browser broker, inference proxy | Usually inside the agent's own process in the copies (K5 partly) |
| L4 Terminals and accounts | Web, phone, chat apps, later glasses; sign-in; the user's confirmation key | Clients | Easy; we have S1 sign-in and row-level isolation |

### What the terminal keeps

Input capture and display, the user's own confirmation (login codes, payment, approving risky actions), notifications, and data that exists only on the device. The cloud holds everything else.

### Environment form (open, N12)

Requirements: one persistent environment per user; isolated from others; woken by schedule or event; affordable when idle. Candidates to compare: full VM (the earlier VM01 design), microVM (reported for Claude Duet), container with a sandbox runtime, a rented managed-agent service, and a lighter "state plus short-lived workers" design where the long-lived part is data and a scheduler, and compute starts only when there is work. With actions going through interfaces and no screen operation (ADR 0018), a desktop is probably not needed, which makes the lighter forms realistic. Not decided.

Where to look for L2: **not in the Muse clones** (they lack this layer or rent it, see the [desk review](../../research/muse-clone-repos-2026-11.md)). Open-source platforms built to run one isolated sandbox per user or session are the natural source, for example E2B, Daytona, and setups built on Firecracker or Kata Containers. These names come from general knowledge; their licences, maturity, wake-on-schedule support and cost have **not been checked**. That check is the first part of N12.

How heavy the environment must be depends on how the agent acts: if most actions are API or MCP calls and public-page reads, a light sandbox is enough; if many need a full browser, it is heavier. N11 (interface inventory) informs this.

### How this relates to the first release

The shared system (S0–S4) already has the pieces that belong to L1 (task state machine), L4 (sign-in, row-level isolation) and part of L3 (usage metering and caps, ADR 0014). The first step toward the target is therefore additive: a scheduler that does work when the user is away, and credentials held per user. Neither is designed yet.

### Open questions (tracked as tasks, not here)

| Question | Task |
| --- | --- |
| Which services can an agent act through, with what qualification, and why would they connect to us? | N11 |
| Which form of per-user environment meets the wake and cost requirements, and build or rent? | N12 |
| Where does Today (the Chinese product) run its agent? Not found in public sources | folded into N12 |
