# Experiments 文档职责

本目录管理尚未确定可行性的工作，是“**我们正在验证什么、怎样判定、失败后试什么**”的来源。失败、证据不足和搁置都是有效结果，保留历史，不覆盖改写。

## 本目录负责

- 为一个 outcome / delivery task 建立持续的 experiment ledger，例如 [R01 首次连接](R01-connection.md)。
- 每次尝试在执行前写清 hypothesis、成功条件、停止条件和验证范围。
- 执行后记录实际结果、证据边界、结论与下一步。
- 分开维护两类状态：
  - 实验结果：`计划中`、`进行中`、`通过`、`失败`、`证据不足`。
  - 路线处置：`候选`、`采用`、`继续验证`、`搁置`、`拒绝`。
- `搁置`必须写明重新启用条件；`拒绝`必须有足够证据说明在当前约束下不再投入。

## 本目录不负责

- 不改变 PRD 的目标或验收条件。
- 不用一次 experiment 的通过代替完整产品验收。
- 不把候选方案直接写成已接受架构；路线被采用后，由 ADR 记录选择理由，并同步 design。
- 不保存真实 Token、验证码、Cookie、手机号、支付链接、取餐码或精确位置。

## 与其他文档的关系

```text
PRD 验收目标
    ↓
Experiment：提出假设 → 执行 → 保留成功 / 失败 / 证据不足
    ↓ 采用路线
ADR：解释为什么选择，以及放弃了哪些候选
    ↓
Design：描述当前目标实现
    ↓
Delivery：跟踪任务状态；Validation Log 记录验收与回归证据
```

一个 delivery task 可以包含多次 experiment。单次尝试失败不等于任务失败；任务在找到满足 PRD 的路线、明确停止或修改范围前保持 `进行中` / `阻塞`。

## 方法依据

- [Google SRE · Effective Troubleshooting](https://sre.google/sre-book/effective-troubleshooting/)：以可检验 hypothesis 迭代，negative result 也用于缩小问题空间。
- [Google Cloud · Architecture Decision Records](https://docs.cloud.google.com/architecture/architecture-decision-records)：保存 context、alternatives、decision 与后续变更理由。
- [OpenAI · Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices)：先定义 objective、dataset / cases 与 metrics，再持续运行和记录 eval。
- [Meta · Ranking Engineer Agent](https://engineering.fb.com/2026/03/17/ml-applications/ranking-engineer-agent-rea-autonomous-ai-system-accelerating-meta-ads-ranking-innovation/)：让历史成功与失败成为后续 experiment 选择的证据，而不是只保留最终结果。

本项目采用这些原则组织记录；链接证明方法来源，不代表相关公司认可本项目实现。

## 单次尝试模板

```markdown
### Rxx-Exx · 尝试名称

- 状态：计划中 / 进行中 / 通过 / 失败 / 证据不足
- 路线处置：候选 / 采用 / 继续验证 / 搁置 / 拒绝
- 日期、负责人、关联需求 / 任务
- Hypothesis
- 成功条件
- 停止条件与投入边界
- 执行与实际结果
- 脱敏证据
- 结论边界
- 下一步；若搁置，写重新启用条件
```

