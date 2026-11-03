# ADR 0004 · Shared Control Plane and On-demand Personal Environments

> **状态更新（2026-11-03）：Superseded by [ADR 0009](0009-shared-system-first.md)** 作为首版目标；每用户环境设计保留为后续分层参考。

日期：2026-10-28。Status：**Proposed**，用于本轮 target architecture；implementation / capacity 尚待 experiment。

## Context

用户要求确认唯一 System Architecture，并从 100–1,000 用户的视角理解 shared services、personal environments 与当前进度。每用户 personal computer 的连续性需要保留，同时需要控制 idle compute cost。

ADR 0002 已采用 LibreChat interaction layer + independent LangGraph JS runtime；ADR 0003 仅验证单用户 ECS 部署。本 ADR 补充 multi-user target，不 supersede 其已有证据边界。

## Proposed Decision

1. `docs/design/system-architecture.md` 是唯一 platform architecture，维护一张 fleet-level Main Diagram、component IDs、state ownership 和 evidence snapshot。
2. Shared Control Plane 在个人 VM 停止时持续可用，负责 identity、durable task intake、routing、schedules、queue、leases 和 environment lifecycle。
3. 保留“一人一台云电脑”的 product model，采用 **persistent storage + on-demand compute**。每用户拥有稳定的 environment identity 和 personal workspace；files、memory、task state、browser profile 和 credentials 按各自 access boundary 长期保存。用户发任务或 scheduled / external event 触发时启动 compute，工作完成并达到安全 idle 条件后停止；VM 内保留 Runtime Cell / Trusted Services boundary。用户关闭网页时，尚在执行的工作继续运行。
4. Personal Trusted Services 管理 execution / action / approval authority；Shared Platform 管理 intake / dispatch authority 和带版本的 status projections。Pending input 和 published artifacts 的 shared copies 需 owner-scoped authorization 与 retention rules。
5. Pilot 先复用 dedicated ECS 与 persistent disk；规模化 provider、VM / microVM、storage 和 queue 产品通过实验选择。20 active environments 是初始 gate，非 1,000 用户容量承诺。

2026-10-28 补充：首版发布范围、rollout 与验证顺序按 [ADR 0005](0005-launch-priorities.md) 调整；本文件保留长期 target 与原提案记录。

## Rollout Strategy

分两步推进，保持每用户独立的 execution boundary 和 personal workspace：

1. **两人到小规模 pilot：** 使用 per-user ECS + persistent disk，逐步实现 automatic start/stop。先验证 personal computer continuity：唤醒后 Agent 能访问原有 files / memory，按任务需要自行查找资料；scheduled task 可在用户离线时唤醒环境并执行。记录 cold start、state recovery、实际 running time 和费用。
2. **面向 1,000+ 用户：** 根据 pilot 实测，再评估更轻的 VM / microVM、shared base image + per-user writable storage，以及按实际用量配置 storage。保持个人环境归属和隔离，优化底层 compute / storage 的分配；具体方案需另外验证成本、capacity、recovery 和运维复杂度，并以新 ADR 记录选型。

进入第二步由实测成本、负载和运维需求驱动。当前 ECS 是 pilot implementation，不锁定规模化部署；本策略也不预先承诺某种 microVM 或 storage product。

## Alternatives

- **Per-user VM always running：** continuity 直接，但 idle compute cost 高；保留给确需持续运行的 workload，暂不作为所有用户的 default。
- **On-demand per-user VM + persistent storage：** 保留个人文件访问和隔离，增加 cold start、scheduler、checkpoint、provider-capacity handling 的工程成本；作为当前 target。
- **Shared process / ordinary container per user：** 可能降低资源开销，但需要重新评估 arbitrary code / browser 的 isolation，不作为当前 VM boundary 的直接替代。
- **Ephemeral execution + remote personal state：** 可成为后续优化；需要验证完整 personal workspace、browser profile、credentials 和 state recovery 的访问路径，本轮不切换到该部署。

## Evidence

- [VM01 experiment](../experiments/VM01-personal-vm.md)：独立 ECS、正常重启后完成结果与 artifact 保留、手动 economical stop。Automatic wake、scheduled work、running-task recovery 未验证。
- [VM01 delivery](../delivery/personal-vm-vm01.md)：当前 SKU 的 compute / disk 目录价与现状边界。
- [Muse research](../research/meta-muse-architecture.md)：per-user runtime / trusted-service boundaries；其内部 fleet scheduler 不在公开证据范围内。
- 本轮用户明确要求 multi-user architecture 和唯一保存位置；on-demand 方案仍需实际 experiment 才能形成 Accepted implementation decision。

## Consequences

需要新增 durable inbox、environment directory、scheduler / leases、automatic lifecycle、result delivery 和 operations。停止 compute 不释放 retained storage 的成本；新任务可能等待 cold start 或 capacity。

Shared Platform 会处理 chat history、pending input 和已发布结果，属于可信后端。设计必须覆盖 shared data isolation；不能把 per-user VM 解释为所有 personal data 只存在其中。

## Validation / Revisit

先验证 durable intake / deduplication，再验证 stop → wake → original state → scheduled task → idle stop。随后验证双用户 routing / isolation、cancel / revoke、unknown side-effect recovery 和容量。

若 cold start、provider inventory、storage cost、browser recovery 或 isolation 不能满足目标，保留 product-level environment ownership，重新选择 compute / storage 实现并记录新 ADR。生产前确定 workload、SLO、RPO / RTO、budget 和 fleet recovery evidence。
