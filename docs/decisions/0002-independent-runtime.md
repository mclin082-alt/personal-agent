# ADR 0002 · 保留 LibreChat 交互层，独立部署 Agent Runtime

> **状态更新（2026-11-03）：部分 Superseded by [ADR 0009](0009-shared-system-first.md)。** LibreChat 不再作为产品交互层；独立 runtime 与模型代理的实验结论保留。

> **Status update (2026-11-10): decisions 2 and 4 Superseded by [ADR 0028](0028-own-agent-runtime-shared-brain-per-task-hands.md).** We write our own loop instead of LangGraph, and the base is a shared brain with per-task hands, not a VM per user. The M0 evidence stays.

日期：2026-10-26。状态：Accepted（仅限下述已验证的接口与 runtime 方向）。
Supersedes：[ADR 0001](0001-agent-foundation.md) 的整体底座假设；保留 C01 已完成的聊天能力与历史。

## Context

目标是用户持久个人环境、云端独立执行和可信安全边界。LibreChat v0.8.8 当前部署只验收了共享聊天。必须先证实可复用入口、可信身份传递和独立模型工具循环，避免重写账户 / 历史或把工具容器当作完整 runtime。

## Decision

1. 复用 LibreChat 登录、聊天、邀请、历史与现有 HTTPS。以管理员配置的 OpenAI-compatible endpoint 作为独立任务适配入口，平台后端填入可信 user ID，使用内部凭证认证；客户端 / 模型参数不能授予 owner。
2. runtime 采用 LangGraph JS 路线。M0 使用固定 LibreChat 镜像已包含的 `@langchain/langgraph` 1.4.8、`@langchain/openai` 1.5.5（MIT）构成独立工具循环；M1 建立单独 runtime 包 / 镜像并固定依赖，不让执行环境一直依赖完整聊天镜像。生产 API 的新版本迁移先验证，M0 实验不直接升级依赖。
3. 对同一任务只有个人 runtime 负责执行循环。共享交互层提交 / 展示，可信任务服务保存权威状态；模型请求由执行区外的受限代理转发，真实 Key 不挂载给 runtime。
4. 个人云环境优先验证独立阿里云 ECS：用户 VM 内可信侧 + 受限执行容器。供应商 / SKU / 价格及云隔离尚未验收，此项是下一实验的候选，不属于本 ADR 已通过的运行结论；不购买资源、不迁移现有服务。

## Evidence

- [M0 ledger](../experiments/M0-runtime.md)、[五项结果](../delivery/evidence/m0/summary.json)、[真实模型生成报告](../delivery/evidence/m0/report.md)。UI 提交后离开网页，runtime 用真实千问4次调用完成读文件、计算、写文件；匿名 / 错owner / body伪造身份被拒绝；执行容器非root、无真实Key、直连公网失败；可信代理重启后原任务 / 产物恢复。
- 源码固定 commit：`e8f3be08623663d4ad7f7241e693c94469b63bb0`。`packages/api/src/endpoints/custom/initialize.ts` 在管理员 endpoint 上保留 header 配置并从可信user生成user值；`packages/api/src/utils/env.ts` / `headers.ts` 支持 `{{LIBRECHAT_USER_ID}}`。本地真实UI验证模板已实际替换。
- 本轮只有本地一个执行容器，不能替代每用户 VM 或双真实账号环境隔离验收。

## Alternatives

- 继续使用共享 LibreChat 内置 Agent loop：已有 `@librechat/agents`，但本轮未验证将其可信控制与每用户执行资源完整分离；不默认把其 MCP / memory 当作平台已经具备的独立个人能力。
- 整套换成其他个人 Agent repo：本轮无证据证明需要放弃已验证的账号和聊天资产，先采用已跑通的协议边界；不是对其他 repo 能力的否定评测。
- 自写模型调用循环：已有 LangGraph 库完成必要实验，当前无须增加一个自行维护的基础 loop。
- AgentBay / E2B：公开能力与成本见 [资源核查](../research/m0-costs.md)；自定义镜像套餐 / 可信域控制 / 人民币支付等条件仍需实际验证。

## Consequences

M1 需开发产品级 task API、授权绑定、事件 / 结果补发、文件下载、个人 memory 和环境生命周期。兼容 endpoint 的初次回复只能确认任务已接收，现有 LibreChat 不会自动把后台结果再次写回聊天；这部分集成必须显式开发。

M0 使用 JSON 文件原子替换只验证单进程完成结果持久化。它不提供并发事务、幂等提交、运行中恢复或 durable checkpointer；这些不能在报告中算已实现。完整审批 / 凭证 broker、受控 Browser / MCP 也未实现。

## Validation / Revisit

M1 开工前先完成具体云报价与单用户云端预检；若无法满足 VM 内可信侧保护 / 出站控制或预算，保留已验证的接口与 LangGraph runtime，重选环境供应商并记录新 ADR。若后台结果写回、移动端任务体验或安全身份传递需要大幅修改 LibreChat，再复核交互层，不根据部署惯性锁死整个产品。
