# ADR 0009 · 共享系统优先，自建精简系统

日期：2026-11-03。状态：**Accepted**（方向）；具体系统架构待后续 design。
Supersedes：[ADR 0004](0004-multi-user-control-plane.md) 作为首版目标架构；[ADR 0005](0005-launch-priorities.md) 的发布范围与开发顺序；[ADR 0002 · runtime](0002-independent-runtime.md) 中「LibreChat 作为产品交互层」部分。ADR 0002 / 0003 / 0006 / 0007 的实验结论与证据边界不变。

## Context

2026-11-03 讨论中用户确认首个场景为大学生事务（[PRD v0.2](../product/prd-v0.2.md)），并请求对两个技术问题给出建议：

- Q2：首批用户使用每人一台云电脑，还是一个共享系统？
- Q3：底座用 LibreChat + 自建 runtime、Hermes，还是自建精简系统？

学生事务的核心循环是「接收通知 → 理解成任务 → 提醒 → 跟进 → 按证据记录状态」：读文字 / 图片、存记录、发消息，不需要代用户操作电脑。只有日后代为登录、操作 App 或保存高风险凭证时，才需要每用户隔离的执行环境。

## Decision

1. **Q2：一个共享系统服务所有学生。** 每条记录带 `user_id`，数据库层隔离与归属校验；计算共享。每用户独立容器 / VM 留作后续 Tier 2 / 3，仅在某个任务确需执行环境时引入（分层见 [Strategy Brief D3](../product/archive/Personal%20Agent%20for%20China%20Product%20and%20Technical%20Strategy%20Brief.md)）。
2. **Q3：自建精简系统，由 AI coding agent 编写代码。** 模块：渠道接入、任务库与状态机、理解（Qwen，含视觉）、提醒与跟进、确认与操作记录、App 界面。
3. **复用已验证的资产：** L01 任务契约规则（持久接收、去重、claim lease、取消、owner 校验、中断 → needs_review，[ADR 0006](0006-l01-single-broker-task-contract.md)）；C01 / E07 的邀请、可信会话与 tenant 归属做法；M0 / M1 的模型代理（执行区不持有 key）。复用方式（搬代码或按规则重写）在 design 中确定。
4. **Hermes 保留为本人助理与参考**，借鉴 memory、cron、渠道 gateway 设计；日后可作为 Tier 2 sandbox runtime 候选。不作为多用户产品底座。
5. **LibreChat** 不再作为产品交互层；C01 部署保留为历史资产。

## Alternatives

- **每用户云电脑（ADR 0004 路线）：** 隐私和能力强，但每人计费、启停与运维成本高，学生事务首版用不到这些能力。保留为后续分层。
- **LibreChat 为底座：** 已有账号和聊天，但缺任务库、提醒调度、日历与核对界面；要在聊天应用中补这些，改造面大。
- **Hermes 为底座：** 能力全面，但上游 SECURITY 声明 single-tenant；E07 的多用户做法是每用户一个 Hermes 容器，等于回到每用户实例，与 Q2 冲突（[Hermes ledger](../experiments/Hermes-reuse.md)）。
- **整套复用 LIA：** G3 失败（声称创建任务但无记录），已暂停（[LIA ledger](../experiments/LIA-reuse.md)）。

## Evidence

用户 2026-11-03 讨论确认；L01、C01、E07 交付记录；LIA / Hermes ledger。本 ADR 本身未执行新实验。

## Consequences

- 收益：单一系统、成本低、交付快；正确的截止时间与完成状态由我们自己的显式状态机保证。
- 代价：渠道接入、提醒、界面需自建；共享系统的数据隔离必须在每个读写路径上验证。
- 新增义务：写 Stage 1 system design（含多微信连接承载，即原「测试 3」）；更新 [System Architecture](../design/archive/system-architecture.md) 的定位。

## Validation / Revisit

Design 完成并通过 pilot 前的隔离与去重检查后，记录实际结果。若某个首版任务确需代用户操作电脑，或数据隔离无法在共享系统中可靠实现，重审第 1 条。
