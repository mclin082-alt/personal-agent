# Design 文档职责

> Updated 2026-11-13 (ADR 0037): live files are listed first; historical files moved to [archive/](archive/) (`system-architecture.md`, `technical-design.md`, `open-source-reuse-plan.md`, `task-contract.md`). Links to them below point into `archive/`.

本目录描述当前目标系统如何实现，是“**已确定的要求准备怎样落地**”的来源。

## 本目录负责

- [stage1-architecture.md](stage1-architecture.md)：**当前**。学生事务助理 v0.2 的代码架构：模块化单体、模块、状态机、数据模型、渠道适配器、目录结构与 S0–S7 构建顺序；ADR 0012 已接受，尚无代码；架构图 PNG 在 `diagrams/`。
- [ui-muse-style.md](ui-muse-style.md): proposed web UI (4 icon tabs, Tasks with calendar, Settings with Memory and Connectors, timetable from Memory shown in the calendar). No code yet; budget set at the 2026-11-08 review.
- [goals.md](goals.md): Goals (copied from Muse) and calendar appointments with start and end; implemented locally 2026-11-09 ([ADR 0024](../decisions/0024-goals-and-calendar-events.md)).
- [artifacts.md](artifacts.md): Libraries documents (a small deep-research report with Word / PDF / Markdown downloads); implemented locally 2026-11-11, not on the host.
- [chat-input.md](chat-input.md): proposed chat input bar and tool calling (task card, my tasks, weather as the first pilot tool), browser voice, experiment TC01. No code.
- [open-source-reuse-plan.md](archive/open-source-reuse-plan.md)：开源底座复用草案、LIA spike → 适配 → 微信 → 阿里云流程及工程验收；候选尚未采用。
- [system-architecture.md](archive/system-architecture.md)：唯一 platform System Architecture；维护 fleet-level Main Diagram、Shared Control Plane、Per-user Environment、state ownership、capacity 与 component evidence snapshot。当前为 target design，implementation status 以 delivery 为准。
- [technical-design.md](archive/technical-design.md)：瑞幸 v0.1 业务组件、数据流、接口、持久化与恢复，承接平台架构。
- [task-contract.md](archive/task-contract.md)：L01 single-broker durable task contract、request idempotency、claim lease、cancellation 与人工 recovery；本地通过，cloud deployment 待验证。
- `security-design.md`：资产、信任边界、威胁、控制和验证要求。
- 明确区分建议方案、已实现边界与验证状态。
- 在 ADR 接受路线后同步目标设计；实现发现偏差时记录并回到 experiment / ADR。

## 本目录不负责

- 不定义产品验收目标，不保存每次失败尝试，不替代代码或部署证据。
- 平台草案可以记录已确认的目标、职责和待决项；具体候选路线的尝试放入 [experiments](../experiments/README.md)，不提前画成既定实现。

