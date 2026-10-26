# ADR 0001 · 以 LibreChat 为首选底座

日期：2026-10-24。
状态：Superseded by [ADR 0002](0002-independent-runtime.md)（2026-10-26）。以下保留原提案、理由与历史验证；新的复用范围和独立 runtime 路线以 ADR 0002 为准。

文档职责：本 ADR 解释底座路线为何暂选 LibreChat、考虑过哪些 alternatives，以及何时重审；不表示实现或验收已经完成。ADR 通用规则见 [Decisions README](README.md)。

## Context

需要可二次开发的 personal agent 产品，第一阶段让两位用户分别完成瑞幸账号连接、偏好记忆、确认下单、本人付款与取餐。未来可增加生活服务。需同时考虑多用户产品能力、持续任务与商业二次开发许可。

## Decision

优先验证 LibreChat，复用其用户、聊天、Agent、MCP 与 memory 基础，补充受控的生活任务 / 交易模块。Hermes 保留为 runtime 备选。v0.1 先使用一套 runtime 和 memory 系统。

此决策不代表 LibreChat 现有发布版已包含全部所需能力，也不解决瑞幸首次授权这一外部依赖。

## Alternatives

- Hermes：个人任务 / skills / cron 有吸引力，产品层和多用户托管需额外建设。
- OpenClaw：个人实例路线可行，多操作者边界需专门设计。
- nanoMuse：接近参考产品形态，需要考虑 GPL、成熟度与多端投入。
- Kortix / Suna、LobeHub：当前许可与产品结构需进一步评估。

完整证据见 [repo-evaluation](../research/repo-evaluation.md)。

## Consequences

收益：减少账户、聊天和 MCP 接入的基础工作；候选 license 适合二次开发。

代价：UI 需简化为消费者体验；交易确认、幂等恢复与可靠查询仍需开发；需要管理上游升级和本地改动。

## Validation / Revisit

D01 固定 tag/commit、检查 license 与源码，D02 完成用户、memory、MCP 凭证、审批最小检查。若关键能力不在该版本或扩展成本明显不合适，记录证据后重评估。

2026-10-24：D01 已固定 v0.8.8 / `e8f3be08623663d4ad7f7241e693c94469b63bb0`（上游 Pre-release）及官方镜像 digest。本地注册、登录、mock 聊天、刷新与 API/数据库重启恢复通过；license 初查与遗留项见 [D01 记录](../delivery/foundation-d01.md)。D02 尚未执行，本 ADR 仍为 Proposed。

若后续真实需要长期自主规划、设备操作或个人执行环境，单独评估 runtime 选择。变更本决策时建立替代 ADR，保留本记录的历史与状态。
