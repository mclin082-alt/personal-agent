# ADR 0006 · L01 single-broker task contract

日期：2026-10-28。状态：采用（L01 本地验收范围；云端 deployment 尚未执行）。

## Context

M1 / VM01 已有单 owner broker、三个合成 tools 和 JSON state。L01 需要 durable acceptance、deduplication、cancel、ownership 和保守 interruption handling。用户要求缩短投入，优先直接运行最小实现并按实际问题修正。

## Decision

沿用现有 state file，使用单 broker writer：exclusive directory lock；write → file fsync → atomic rename → directory fsync 后才确认。任何持久化结果不明直接停止 writer。state 保留原 task ID、artifact 和模型调用预算。

以 owner + generation messageId 去重，内容不同返回 conflict。ChatUI 的 originating clientRequestId 负责将同一次前端提交绑定到同一 generation；已通过真实固定镜像 HTTP 并发与 API restart 后重放检查。两个不同新提交不按 prompt 内容合并。

queued task 原子领取为 running，发放 claim lease；所有 worker mutations 校验 lease。每次 action 先向 broker 取得 grant；cancel 后拒绝新 grant / inference。已获 grant 的动作可能正在结束，worker unwind 后才确认 cancelled。restart 或 lease expiry 标记 needs_review，不回 queued。

## Evidence

[L01 delivery](../delivery/task-foundation-l01.md)、[experiment](../experiments/L01-task-foundation.md)。本机 HTTP contract、固定镜像真实 LangGraph + mock model、临时真实 ChatUI / Mongo 链路通过。没有新增真实模型调用或云变更。

## Consequences / Alternatives

不支持多个 broker 共享 state，不支持跨文件系统 distributed lock。SIGKILL / 宿主机异常会留下 lock；operator 先停止并确认所有 writer 已退出，再手动移除 lock，重开后核查 needs_review。正常 service restart 自动释放 lock。

本次没有引入新数据库服务或变更现有 Mongo schema。L05 引入 shared queue / dispatcher 时重新评估平台数据库事务与 fencing；本 ADR 不关闭容量和 automatic lifecycle gates。订单 snapshot approval、单次消费和未知订单阻断在 L03 单独实现。
