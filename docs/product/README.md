# Product 文档职责

本目录定义产品要解决的问题、目标用户、范围、需求与验收条件，是“**为什么做、交付什么**”的来源。

## 本目录负责

- `vision.md`：长期产品方向、价值主张与边界。
- `muse-standard.md`: the Muse standard (K1–K7 and our weights), the yardstick for the long-term product and for judging candidates (2026-11-05).
- `memory-spec.md`: memory spec to rebuild Muse's memory from its originals: what changes against what we built (entry index, extracted claims, demotion, explain, forget, dreaming metrics), three phases with acceptance, five questions for the owner (ADR 0051, proposed).
- `prd-v0.2.md`: **current** requirements baseline (scope, flows, requirement IDs, acceptance).
- Historical, each marked `Status: Replaced` on its first line (ADR 0037 §6): `prd-v0.1.md` (Luckin), `chat-milestone.md` (C01), the Strategy Brief and `discovery/`; not updated.
- 产品目标或验收口径变化时，在这里更新，并让 delivery 与 experiments 引用新的口径。

## 本目录不负责

- 不选择具体技术路线；当前实现方案归 [design](../design/README.md)。
- 不保存逐次试验过程；假设、失败尝试与下一候选归 [experiments](../experiments/README.md)。
- 不维护任务进度或测试运行记录；分别归 [Implementation Plan](../delivery/implementation-plan.md) 与 [Validation Log](../delivery/validation-log.md)。

