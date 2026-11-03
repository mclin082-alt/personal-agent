# Stage 1 代码架构 · 学生事务助理 v0.2

日期：2026-11-03。状态：**目标设计（ADR 0012 Accepted）**，尚无代码。对应任务：[N03](../delivery/implementation-plan.md#当前计划--学生事务助理-v022026-11-03)。
依据：[PRD v0.2](../product/prd-v0.2.md)、[ADR 0009](../decisions/0009-shared-system-first.md)–[0011](../decisions/0011-web-first-and-phone-native-reminders.md)；技术栈与 repo 结构的选择理由见 [ADR 0012](../decisions/0012-stage1-code-architecture.md)（Accepted）。

文档职责：说明 v0.2 系统准备怎样落地（模块、数据、状态、目录、构建顺序）。本文所有内容均为**建议**；实现与验证状态以 delivery 为准。

## 1. 设计原则

1. **一个共享系统、一个代码库、两个进程。** 模块化单体（modular monolith）：`api` 进程处理请求，`worker` 进程处理后台任务（理解、提醒、跟进、渠道连接）。pilot 规模（10–30 人）不需要微服务。
2. **模型提议，状态机决定。** 模型只产出 `TaskProposal`（数据）。任务的创建与状态变更只能经过 `domain` 中的状态机，并标明执行者（user / system）。模型不能直接写任务状态。
3. **不要求用户点「完成」。** 状态机约束系统，不增加用户负担。学生不回应时，任务按规则自动归档为 Unverified，不再提醒（见 §4）。
4. **每次读写都带 `UserScope`。** `user_id` 只来自服务器会话；所有 repository 函数的第一个参数是 `UserScope`，没有不带 scope 的查询入口（F01）。
5. **渠道只是适配器。** 微信与 App 都把消息转换成同一种 `InboundMessage`，之后的流程完全相同（ADR 0010）。微信的具体连接机制被封装在适配器内，不影响其他模块（§6）。
6. **敏感内容不进日志。** 日志只记 ID、状态和耗时；消息正文、截图、取件码、渠道凭证不写入日志（F03、F11）。
7. **方便 AI coding agent 修改。** TypeScript 全栈、类型共享；领域规则集中在一个无 IO 的包里，测试最密；每个模块有固定的文件结构。

## 2. 总体结构

图的 PNG 版本在 [diagrams/](diagrams/)；以下 Mermaid 为源文件，修改时两者同步。

### 2.1 运行时：系统由哪些部分组成

```mermaid
flowchart TB
  subgraph STU["学生的手机"]
    direction LR
    WX["微信 AI 联系人"]
    PWA["手机 Web App（PWA）"]
    CAL["手机自带日历"]
  end
  subgraph HOST["云主机（Docker Compose）"]
    CADDY["Caddy（HTTPS）"]
    subgraph API["api 进程"]
      R["HTTP 路由<br/>会话 → user_id"]
    end
    subgraph WORKER["worker 进程"]
      GW["微信连接管理器"]
      J["后台 job<br/>理解 / 提醒 / 跟进"]
    end
    PG[("PostgreSQL<br/>业务数据 + 任务队列")]
    FS[("文件存储<br/>截图 / 文件")]
  end
  subgraph EXT["外部服务"]
    direction LR
    QWEN["通义千问 Qwen-VL"]
    APNS["Apple 推送服务"]
  end
  PWA -->|HTTPS JSON| CADDY --> R
  WX <-->|官方 AI 渠道| GW
  PWA -.->|下载 ICS| CAL
  R --> PG
  R --> FS
  GW --> PG
  J --> PG
  J -->|提取任务| QWEN
  J -->|Web Push| APNS
```

### 2.2 代码：仓库里的代码怎样组成

```mermaid
flowchart LR
  subgraph WEB["app/web（React PWA）"]
    PAGES["pages<br/>登录 · 对话 · 任务 · 日历 · 设置"]
  end
  subgraph SERVER["app/server（Node + Fastify）"]
    ENTRY["入口<br/>main-api.ts · main-worker.ts"]
    subgraph IN["入口模块"]
      identity["identity<br/>邀请 · 登录 · UserScope"]
      channels["channels<br/>App / 微信适配器"]
    end
    subgraph CORE["核心流程模块"]
      inbox["inbox<br/>收件 · 去重 · 对话"]
      understanding["understanding<br/>提取 → proposal"]
      tasks["tasks<br/>确认 · 列表 · 日历"]
      reminders["reminders<br/>调度 · ICS · Push"]
      followup["followup<br/>完成了吗 · 归档"]
    end
    subgraph SUP["支撑模块"]
      privacy["privacy<br/>删除"]
      pilot["pilot<br/>指标"]
    end
    PLATFORM["platform/<br/>config · db · logger（脱敏）<br/>auth · jobs · storage · llm"]
  end
  DOMAIN["packages/domain<br/>状态机 · 证据等级 · zod schema<br/>（无 IO）"]
  PAGES -->|HTTP JSON| ENTRY
  ENTRY --> identity
  ENTRY --> channels
  channels --> inbox --> understanding --> tasks --> reminders
  followup --> tasks
  followup --> channels
  tasks --> DOMAIN
  CORE --> PLATFORM
  SUP --> PLATFORM
  PAGES -.->|共享类型| DOMAIN
```

箭头表示「调用」。依赖规则：模块可以用 `platform` 与 `domain`；`domain` 不依赖任何东西；模块之间只调用对方的 `index.ts`；任务状态只能经 `tasks` → `domain` 状态机改变。

### 2.3 一条通知怎样变成任务

```mermaid
sequenceDiagram
  autonumber
  actor S as 学生
  participant CH as channels（微信 / App）
  participant IN as inbox
  participant UN as understanding
  participant Q as Qwen-VL
  participant TK as tasks + 状态机
  participant RM as reminders / followup
  S->>CH: 转发「高数作业周五 23:59 交」
  CH->>IN: InboundMessage（user_id 来自会话 / 连接）
  IN->>IN: 去重 → 保存（Captured）
  IN-->>UN: job（只带 message_id）
  UN->>Q: 文字 / 图片
  Q-->>UN: JSON
  UN->>UN: 校验 → TaskProposal（Understood）
  UN->>CH: 回复「高数作业，周五 23:59 截止，对吗？」
  S->>CH: 对
  CH->>TK: 确认（actor = user）
  TK->>TK: 状态机 → Planned
  TK->>RM: 安排提醒
  RM-->>S: 截止前提醒（App / Push / 手机日历）
  RM-->>S: 截止后问一次「完成了吗」
  alt 学生回「好了」
    S->>TK: actor = user → Completed（User-Confirmed）
  else 3 天无回应
    RM->>TK: actor = system → Archived（Unverified）
  end
```

## 3. 模块

| 模块 | 职责 | 对应需求 |
| --- | --- | --- |
| `identity` | 邀请、注册、登录、会话；生成 `UserScope` | F01、F12 |
| `inbox` | 接收各渠道消息，保存正文与附件引用；按内容 hash 去重；记录系统回复，组成统一对话 | F02、F03、F06 |
| `understanding` | 调用模型，从文字 / 图片提取任务类型、截止时间、地点、要求与逐字段置信度；低置信度生成追问；输出 `TaskProposal` | F04 |
| `tasks` | 确认 proposal 后创建或更新任务；列表、日历、修改、延期、取消；所有变更写 `task_events` | F05、F06 |
| `reminders` | 计算提醒时间并调度；App 内提醒、Web Push；生成 ICS 日历文件（同一任务固定 UID） | F07、F08 |
| `followup` | 截止后询问一次「完成了吗」；处理回答；到期自动归档 | F09 |
| `channels` | `ChannelAdapter` 接口；`webapp` 与 `wechat` 两个实现；连接、断开、凭证加密保存 | F03、F10 |
| `privacy` | 删除消息、任务、连接与账号数据 | F10、F11 |
| `pilot` | 记录产品事件，计算 pilot 指标 | F12 |
| `system` | 健康检查与 worker 心跳；只访问无 `user_id` 的系统表（S0 已实现） | — |

**模块边界规则：**

- 模块之间只通过对方 `index.ts` 导出的 service 调用，不直接访问对方的表。
- 跨模块的后台工作通过任务队列（job）传递，job payload 只带 ID，不带正文。
- 外部内容（消息、截图文字、模型输出）一律视为数据：先经 zod schema 校验，才能进入业务逻辑。

## 4. 生命周期与状态

**为什么要状态机（2026-11-03 讨论）：** 状态机约束的是系统和模型，不是学生。学生做完不点「完成」是常态；没有状态机时，系统可能在截止时间到、或提醒发出后「顺手」把任务标成完成，模型也可能凭一句模糊的话改状态（LIA 的 G3 失败就是「声称成功、实际无记录」）。有了状态机：

- 状态只能按下表变化；未列出的转移一律拒绝；
- 每次变化记录执行者（user / system），模型不是合法执行者；
- 学生不回应时，任务停在「未确认」，到期自动归档为 Unverified，不假装完成，也不继续打扰。

PRD 生命周期跨越三个实体，不全在 `tasks` 表里：

| 阶段 | 实体 | 说明 |
| --- | --- | --- |
| Captured | `messages` | 消息已持久保存 |
| Understood | `task_proposals` | 模型提取结果，等待学生确认；可被修改或否认 |
| Planned → … | `tasks` | 学生确认后才创建（PRD F05） |

**任务状态机**（`packages/domain`，纯函数）：

| 当前状态 | 事件 | 执行者 | 下一个状态 | 证据等级 |
| --- | --- | --- | --- | --- |
| （无） | 确认 proposal | user | Planned | — |
| Planned | 修改 / 延期 | user | Planned（重新计算提醒） | — |
| Planned | 学生说「开始了」（可选） | user | In Progress | — |
| Planned / In Progress | 到达截止时间 | system | Follow-up（发出一次询问） | — |
| Planned / In Progress / Follow-up | 学生说「做完了」 | user | Completed | User-Confirmed |
| Follow-up | 学生说「没做成」 | user | Failed | — |
| Follow-up | 询问后 N 天无回应（默认 3 天，可配置） | system | Archived | Unverified |
| 任一非终止状态 | 取消 | user | Cancelled | — |

```mermaid
stateDiagram-v2
  [*] --> Planned: 学生确认 proposal
  Planned --> Planned: 修改 / 延期
  Planned --> InProgress: 学生说开始了（可选）
  Planned --> FollowUp: 到截止时间（system）
  InProgress --> FollowUp: 到截止时间（system）
  Planned --> Completed: 学生说做完了
  InProgress --> Completed: 学生说做完了
  FollowUp --> Completed: 学生说做完了
  FollowUp --> Failed: 学生说没做成
  FollowUp --> Archived: N 天无回应（system）
  Planned --> Cancelled: 学生取消
  InProgress --> Cancelled: 学生取消
  FollowUp --> Cancelled: 学生取消
  Completed --> [*]
  Failed --> [*]
  Archived --> [*]
  Cancelled --> [*]
```

- Verified Success 需要可核验的外部证据（例如提交成功截图），首版只预留字段，不自动判定。
- `Archived` 是对 Task Catalog 生命周期的补充，表示「已过期、未确认」，不等于完成（见 PRD F09）。
- 终止状态（Completed / Failed / Cancelled / Archived）不再产生提醒；进入终止状态时取消所有待发提醒。
- 状态机拒绝未列出的转移；model 不是合法执行者。

## 5. 数据模型（主要表）

所有业务表带 `user_id`，并对 `user_id` 建索引。

| 表 | 关键字段 |
| --- | --- |
| `users` | id、display_name、login_identifier（规范化后唯一）、identifier_kind（phone / email）、identifier_verified_at（首版为空）、password_hash（argon2id）、created_at、deleted_at |
| `password_resets` | user_id、token_hash、expires_at、used_at（管理员生成，一次性） |
| `invites` | code_hash、created_by、used_by、expires_at |
| `sessions` | id_hash、user_id、expires_at |
| `channel_connections` | user_id、channel（`wechat`）、status、credential_ciphertext、external_account_ref、connected_at、disconnected_at |
| `messages` | user_id、direction（in / out）、channel、external_message_id、content_hash、text、received_at |
| `attachments` | user_id、message_id、storage_key、mime、size |
| `task_proposals` | user_id、message_id、extracted（JSON）、field_confidence（JSON）、status（pending / accepted / edited / rejected）、target_task_id（更新已有任务时） |
| `tasks` | user_id、type（submit / attend / collect）、title、due_at、location、requirements、state、evidence_level、source_message_id、dedupe_key |
| `task_events` | user_id、task_id、actor（user / system）、event、from_state、to_state、at |
| `reminders` | user_id、task_id、fire_at、kind（app / push）、status（scheduled / sent / cancelled） |
| `push_subscriptions` | user_id、endpoint、keys |
| `pilot_events` | user_id、event、at（不含正文） |

**去重（F06）：**

- 消息层：同一用户、同一 `content_hash` 在设定时间窗内重复到达时，复用已有消息与 proposal，不新建。
- 任务层：提取结果与该用户未结束任务的 `dedupe_key`（类型 + 规范化标题 + 截止日期）相同时，proposal 标记为「更新已有任务」，而不是新建。

**隔离（F01）：** 应用层由 `UserScope` 保证；PostgreSQL Row-Level Security 作为第二道防线，是否在首版启用在 S1 决定。

## 6. 渠道适配器与微信

```ts
interface ChannelAdapter {
  channel: 'webapp' | 'wechat';
  startConnect(scope: UserScope): Promise<ConnectChallenge>; // 例如二维码
  disconnect(scope: UserScope, connectionId: string): Promise<void>;
  reply(target: ReplyTarget, text: string): Promise<ReplyResult>;
}
// 入站：适配器把各自格式转换为 InboundMessage，交给 inbox.receive()
```

- `webapp` 适配器：App 内直接发送，由 `api` 调用 `inbox.receive()`。
- `wechat` 适配器：微信官方个人 AI 渠道。连接机制尚未在本项目验证（ADR 0010）。两种可能都能放进这个接口：
  - **每个学生一条连接（类似登录会话）：** 在 `worker` 中运行一个连接管理器，为每个 `channel_connections` 维持接收循环，断线重连，过期时标记为需重新扫码。
  - **一个机器人身份、消息带发送者：** 在 `api` 中提供 webhook 路由。
- 无论哪种，其余模块只看到 `InboundMessage`，不受影响。
- 微信的真实行为在 MVP 构建阶段（S6）直接用真实账号测试，结果记录到 [RM01](../experiments/RM01-reminders-and-channels.md) B 部分；不单独做脱离系统的原型。
- 凭证只以密文存入 `channel_connections`，解密只发生在适配器内；不进入模型、日志或 job payload。
- 微信只用于接收与即时回复；提醒不依赖微信主动推送（ADR 0010、0011）。

## 7. 理解（understanding）

- 输入：消息正文、图片（经签名 URL 或 base64 传给模型）、消息到达时间、用户时区（默认 Asia/Shanghai）。
- 调用：`platform/llm` 统一封装 Qwen（含视觉），要求 JSON 输出；输出经 zod 校验，失败重试一次，仍失败则回复「没看懂，请补充」。
- 规则：相对时间（「下周五」）以消息到达时间换算；缺失字段为空，不编造；任一关键字段置信度低于阈值时生成追问，而不是猜测。
- 评测：`app/server/eval/` 放合成通知样本（作业、调课、快递，文字与截图），用脚本统计截止时间 / 地点的提取准确率，作为 pilot「提取错误率」的基线。样本只用合成内容。

## 8. 提醒与跟进

- 调度：基于 PostgreSQL 的持久任务队列；`reminders` 表是事实来源，队列只负责到点唤醒；重启后不丢、不重复发送（发送前检查状态）。
- App 内提醒：任务列表与对话中显示。
- Web Push：iPhone 主屏 Web App 作为第二渠道（RM01 C 验证）。
- ICS：每个任务一个日历文件，`UID` 固定为任务 ID，带 VALARM；截止变更后提示学生重新加入（RM01 A 验证同 UID 是更新还是重复）。
- 跟进：截止后通过最近使用的渠道问一次「完成了吗」。微信不能主动发送，所以微信只在学生下次发消息时附带询问；App 内显示在任务和对话中。

## 9. 目录结构

```text
package.json                 # pnpm workspace 根
pnpm-workspace.yaml          # app/web、app/server、packages/*（不含 app/chat）
tsconfig.base.json
app/
  chat/                      # C01 历史资产，不改动、不加入 workspace
  web/                       # React + Vite PWA
    src/pages/               # 登录、对话、任务列表、日历、任务详情、设置
    src/api/                 # 调用 server 的类型安全 client
  server/
    src/
      main-api.ts            # api 进程入口
      main-worker.ts         # worker 进程入口
      platform/              # config、db、logger（脱敏）、auth、jobs、storage、llm、errors
      modules/
        identity/ inbox/ understanding/ tasks/ reminders/
        followup/ channels/ privacy/ pilot/
          index.ts           # 对外 service（唯一入口）
          routes.ts          # HTTP 路由（如有）
          jobs.ts            # 后台 job（如有）
          repo.ts            # 数据访问，第一个参数是 UserScope
          *.test.ts
    db/migrations/
    eval/                    # 提取质量评测（合成样本）
    test/isolation/          # 双用户隔离测试
packages/
  domain/                    # 状态机、证据等级、任务类型、proposal / API schema（zod）；无 IO
deploy/
  compose.yaml               # postgres、migrate、api、worker（Caddy 在 S7 加入）
  Dockerfile
```

## 10. 测试与检查

| 层 | 内容 |
| --- | --- |
| `domain` 单元测试 | 状态机所有合法 / 非法转移；终止状态不再提醒；model 不能作为执行者 |
| 隔离测试 | 两个用户；每个 HTTP 路由与 service 都验证无法读写对方的消息、任务、提醒、连接（F01） |
| 去重测试 | 同一通知重复到达只产生一个任务（F06） |
| 提醒测试 | 重启 worker 后不丢、不重发；取消 / 完成后不再发送（F07） |
| 提取评测 | `eval/` 脚本，记录准确率；不作为 CI 门槛，作为质量基线 |
| 端到端 | Playwright：登录 → 发送通知 → 确认 → 任务出现 → 下载 ICS |
| 日志检查 | 测试中扫描日志输出，确认不含消息正文、凭证、取件码样式文本 |

## 11. 部署

- 一台云主机，Docker Compose：PostgreSQL、`api`、`worker`、Caddy（HTTPS）。
- 文件存储：`platform/storage` 抽象；开发用本地磁盘，部署用私有对象存储或加密卷。
- 模型 key 只在 `server` 环境变量中，不进入前端。
- **部署地区待定：** 大陆机房的域名需 ICP 备案，影响 pilot 时间；香港机房无需备案，但大陆访问质量需实测。在 S7 部署前决定（PRD 待定问题 3）。

## 12. 构建顺序（walking skeleton）

每一步都可运行、可测试、可演示；先打通最薄的完整链路，再逐项补齐。

| 步骤 | 内容 | 覆盖需求 |
| --- | --- | --- |
| S0 | 脚手架：workspace、TypeScript、lint、测试、compose、migration、CI 检查 | — |
| S1 | 邀请注册、登录、会话、`UserScope`；隔离测试框架 | F01、F12（邀请） |
| S2 | App 发送文字 → 模型提取 → proposal → 确认 → 任务列表 | F02、F04、F05、F06 |
| S3 | 图片与文件上传；视觉提取；提取评测脚本 | F02、F04、F11 |
| S4 | 日历视图；提醒调度；ICS；Web Push | F06、F07、F08 |
| S5 | 跟进询问、回答处理、自动归档 | F09 |
| S6 | 微信适配器：扫码连接、入站、回复、断开（真实账号测试，结果写入 RM01 B） | F03、F10 |
| S7 | 删除、隐私说明、pilot 指标；云端部署 | F10、F11、F12 |

## 13. 待定

1. ~~登录方式~~：已决定，见 [ADR 0013](../decisions/0013-pilot-invite-and-login.md)（邀请制；手机号或邮箱 + 密码；不发验证码）。
2. 微信回复能否直接完成确认（PRD 待定问题 1）：架构两种都支持（确认是一个 user 事件，可来自任何渠道）；S6 前决定。
3. 部署地区与合规主体：S7 前决定。
4. PostgreSQL RLS 是否首版启用：S1 决定。

## 14. 向 Muse 式个人 Agent 演进

本架构为后续阶段预留了扩展点；以下是方向，不是已接受的计划。

```mermaid
flowchart LR
  S1["Stage 1（现在）<br/>通知 → 任务 → 提醒 → 跟进<br/>Web + 微信"]
  S2["Stage 2<br/>+ memory 模块：长期偏好、课表、常用地点<br/>+ iPhone 原生 App（复用同一 API）"]
  S3["Stage 3<br/>+ agent 模块：模型调用工具<br/>代办 Book / Pay 等（确认 + action grant）"]
  S4["Stage 4（Tier 2 / 3）<br/>+ 每用户隔离执行环境<br/>独立 runtime 服务，由 worker 调度"]
  S1 --> S2 --> S3 --> S4
```

| 未来能力 | 在本架构中的位置 | 需要保持的前提 |
| --- | --- | --- |
| 长期 memory | 新增 `memory` 模块；同一 PostgreSQL（可用 pgvector） | 所有 memory 读写同样带 `UserScope`，可删除 |
| 原生 App（iPhone / Android） | 只是新的前端，调用同一 HTTP JSON API | `api` 保持纯 JSON API，不做服务端渲染；schema 来自 `domain` |
| 新任务类型（Pay、Book、Travel …） | `domain` 增加类型与状态规则；`understanding` 增加提取 schema | 状态机仍是唯一写状态的入口 |
| 代办外部动作 | 新增 `agent` 模块：工具注册、模型循环 | 沿用 L01 规则：动作前持久化 grant、需用户确认、未知结果不自动重放 |
| 每用户隔离执行环境 | 独立 runtime 服务（参考 M0/M1、VM01、Hermes），`worker` 通过 job 调度 | 执行区不持有模型 key 与他人数据（M0/M1 已验证做法） |
| 更多渠道 | 新的 `ChannelAdapter` 实现 | 渠道内容一律视为数据 |
| 规模扩大 | `worker` 或微信网关拆为独立服务；api 水平扩展 | 模块间只通过 service / job 交互 |
