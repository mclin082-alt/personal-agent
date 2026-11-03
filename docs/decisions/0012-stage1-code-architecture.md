# ADR 0012 · Stage 1 代码架构：TypeScript 模块化单体

日期：2026-11-03。状态：**Accepted**（2026-11-03）。用户的接受条件是：本架构满足当前用户需求，并能演进到 Muse 式个人 Agent；评估见下方「Fit」节。
关联：[ADR 0009](0009-shared-system-first.md)（共享系统、自建精简系统）、[Stage 1 架构设计](../design/stage1-architecture.md)、[PRD v0.2](../product/prd-v0.2.md)。

## Context

ADR 0009 决定自建精简系统并由 AI coding agent 编写代码，但没有确定语言、框架、进程划分和 repo 结构。2026-11-03 讨论中，用户认为微信渠道等不确定性只有在 MVP 中实测才能知道，下一步应先确定代码架构再构建。

约束：

- pilot 规模 10–30 人，一个共享系统；
- 需要持久的后台调度（提醒、跟进）和渠道接收；
- 每次读写必须校验 `user_id` 归属（PRD F01）；
- 代码主要由 AI coding agent 编写与修改；
- 已验证资产 L01（Node.js）的规则需要复用。

## Decision

1. **模块化单体，两个进程。** 一个代码库，`api` 进程与 `worker` 进程共享模块代码；模块间只通过 service 接口调用。
2. **TypeScript 全栈。** 后端 Node.js + Fastify；前端 React + Vite PWA；共享类型与 zod schema。
3. **PostgreSQL 同时承担业务数据与任务队列**（pg-boss 或 graphile-worker，在 S0 选定并固定版本），不引入 Redis。
4. **领域规则独立成无 IO 的 `packages/domain`**：任务状态机、证据等级、schema。模型只产出 proposal，不是状态机的合法执行者。
5. **渠道以 `ChannelAdapter` 接口隔离**，微信连接机制的不确定性封装在适配器内，在 MVP 中用真实账号验证。
6. **目录：** pnpm workspace，`app/web`、`app/server`、`packages/domain`、`deploy/`。`app/chat`（C01）保留原样，不加入 workspace。
7. **L01 复用方式：按规则重写，不搬代码。** 复用其规则（持久接收、去重键、owner 校验、未知结果不自动重放、中断转人工核查），用 PostgreSQL 事务实现，替代 L01 的单文件 state + lock。

## Fit：是否满足需求、能否演进

**当前用户需求（PRD v0.2）：** F01–F12 都有对应模块（见 [设计 §3](../design/stage1-architecture.md#3-模块)）。学生关心的几件事都由这套结构直接支持：

- 转发即可，不必安装：微信适配器与 App 进入同一收件箱；
- 截止时间正确：提取结果需学生确认，状态由状态机决定；
- 不打扰：跟进只问一次，无回应自动归档；
- 提醒可靠：持久队列，重启不丢、不重发。

**演进到 Muse 式个人 Agent（见 [设计 §14](../design/stage1-architecture.md#14-向-muse-式个人-agent-演进)）：**

| Muse 式能力 | 怎样加入 | 结论 |
| --- | --- | --- |
| 长期 memory | 新增 `memory` 模块，同一数据库 | 不需要重构 |
| 原生 App | 新前端调用同一 JSON API | 不需要重构；前提是 `api` 保持纯 JSON |
| 代办外部动作（Book、Pay） | 新增 `agent` 模块，沿用 L01 的确认与 action grant 规则 | 不需要重构 |
| 每用户隔离执行环境（Tier 2 / 3） | 作为独立 runtime 服务，由 `worker` 调度 | 新增服务，不改核心模块 |
| 更大规模 | 拆出 `worker` / 微信网关，`api` 水平扩展 | 按模块边界拆分 |

**本架构不擅长的地方：**

- 如果某一天需要大量 Python 专用库（本地模型推理、复杂数据处理），要以独立服务的方式加入；
- 模块化单体依赖边界纪律，需要在 review 和测试中维持。

## Alternatives

- **Python（FastAPI）后端：** 模型生态更好，但前后端两种语言、类型不能共享；L01 代码是 Node.js。模型调用只是 HTTP 请求，不需要 Python 生态。
- **微服务（渠道、理解、提醒分开部署）：** 当前规模没有必要，增加部署与调试成本。微信网关若证实需要独立扩展，可从 `worker` 拆出，接口不变。
- **Next.js 全栈：** 前后端合一，但长期运行的 worker 与渠道连接不适合放在其中，仍需单独进程；保持前端为纯 PWA 更简单。
- **Redis + BullMQ 队列：** 成熟，但多一个有状态组件；PostgreSQL 队列可以和业务数据在同一事务中提交。
- **直接搬用 L01 代码：** L01 是单 owner、单 broker、文件存储，与多用户共享数据库模型不匹配。

## Evidence

本 ADR 基于需求与既有交付记录（L01、C01、M0/M1）推理，**未执行新实验**。各技术选择在 S0–S2 中验证。

## Consequences

- 收益：一种语言、一个数据库、一次部署；类型和 schema 前后端共享，便于 AI coding agent 修改；领域规则集中、易测。
- 代价：所有模块在同一进程组中，一个模块的资源问题可能影响其他模块；需靠模块边界规则与 review 维持结构。
- 新增义务：S0 固定所有依赖版本；每个模块遵守 `index.ts / repo.ts / routes.ts / jobs.ts` 结构；隔离测试覆盖每个路由。

## Validation / Revisit

- S2 完成时，确认一条完整链路（发送 → 提取 → 确认 → 任务）运行，并通过隔离测试。
- S6 完成时，根据微信真实连接机制决定适配器留在 `worker` 还是拆为独立服务；如需拆分，以新 ADR 记录。
- 若 PostgreSQL 队列无法满足提醒的准时性或可靠性，重审第 3 条。
