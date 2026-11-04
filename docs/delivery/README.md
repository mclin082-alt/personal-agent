# Delivery 文档职责

本目录管理实施、验证和交付，是“**现在做到哪里、实际通过了什么**”的来源。

## 本目录负责

- `implementation-plan.md`：phase、task、依赖、当前状态、下一动作与完成 gate；一个 task 可链接多次 experiment。
- `daily/`：每个工作日一个文件（当天计划、按时刻的时间线、复盘；规则见 [daily/README.md](daily/README.md)）。短期计划放这里，不放 implementation-plan。
- `status-log.md`：按日期追加的进度流水（原 README 顶部条目已迁入）；2026-11-05 起每天只追加一段摘要并链接到 daily 文件。
- `validation-log.md`：已经执行的验收、回归和真实运行记录，包括预期、实际结果、环境与脱敏证据。
- 专项执行记录与 `evidence/`：可复现步骤、版本、机器结果和脱敏截图。

## 本目录不负责

- 不在任务行中覆盖或压缩失败历史；逐次假设和路线处置归 [experiments](../experiments/README.md)。
- 不改变 PRD 验收口径，不替代 ADR 的选择理由，也不把“文档完成”写成“功能完成”。
- Validation Log 只记录实际运行；计划中的验证不写成已完成证据。

## 状态规则

Delivery task 使用 `待开始`、`进行中`、`阻塞`、`待验证`、`已完成`。单次 experiment 失败时，若还有合理候选，task 保持 `进行中`；没有可继续路线且需要外部变化时标为 `阻塞`。只有完成条件满足且 Validation Log 有证据，task 才标为 `已完成`。

