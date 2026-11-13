# ADR 0005 · 首版规模与交付优先级

> **状态更新（2026-11-03）：Superseded by [ADR 0009](0009-shared-system-first.md)。** 瑞幸闭环与 1,000 / 20 首版范围不再是当前顺序；当前顺序见 [Implementation Plan](../delivery/implementation-plan.md)。

日期：2026-10-28。Status：**Accepted（发布范围与开发顺序）**。不代表实现或容量通过。

## Context

用户明确要求真实支持 1,000 人注册、20 并发；允许体验卡顿和较简实现，核心逻辑正确，并要求把接下来先做什么写入项目文档。当前 C01、M1、VM01 已有局部证据，真实瑞幸连接、支付、双用户环境与 fleet capacity 仍缺证据。

## Decision

按可信任务基础 → 单用户真实连接 / 只读 → 本人真实闭环 → 朋友独立闭环 → 最小 20 并发平台 → 容量验收 / 开放注册推进。完整任务与状态只维护在 [Implementation Plan](../delivery/implementation-plan.md)。

保留 persistent personal environment 与 on-demand compute 方向；首版 shared modules 合并，单 dispatcher、持久队列、每用户顺序执行。允许较长启动 / 排队和明确失败后的人工恢复。高级调度、scheduled / external triggers、自动迁移、通用自动恢复和高可用后移；身份 / 凭证隔离、订单确认、去重和未知外部结果处理随对应能力交付。

本 ADR 调整 ADR 0004 Proposed 中的 rollout / 验证顺序：scheduled execution 不再是首版 lifecycle gate；先验证双用户业务，随后验证 wake / idle stop 与真实 20 并发。ADR 0004 其余长期 target 继续作为 Proposed 保留，ADR 0002 / 0003 的实验结论不变。

## Alternatives

先完成十模块骨架与通用生命周期：业务未知暴露较晚，推迟可用闭环。只交付两人 pilot：不足以满足用户本次明确规模目标。将普通共享执行容器直接作为个人 VM 替代：缺少相应隔离证据，本轮不采用。

## Evidence

本轮用户确认规模 / 体验取舍；[PRD](../product/archive/prd-v0.1.md)、[M1](../delivery/runtime-m1.md)、[VM01](../delivery/personal-vm-vm01.md)、[R01 ledger](../experiments/R01-connection.md)提供现有需求及证据边界。本轮未执行运行实验。

## Consequences / Revisit

故障处理和部署需要人工参与，启动与排队可能较慢；1,000 账号的 retained storage、20 个环境、model usage 和 shared overhead 仍需预算。容量验收通过前不宣称规模可用。完成任务基础与连接路线结论后重估剩余排期；连接路线失败或容量 / 成本不满足目标时保留失败记录，重审方案。
