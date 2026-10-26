# Decisions / ADR 文档职责

本目录记录重要且有长期影响的选择，是“**为什么选择当前路线**”的来源。ADR 保存当时的 context、候选方案、证据、decision、consequences 和 revisit 条件。

## 本目录负责

- 解释为什么采用某个架构、底座、外部接入或安全路线。
- 写清考虑过的 alternatives，以及它们被搁置或拒绝的原因。
- 使用 `Proposed`、`Accepted`、`Rejected`、`Superseded` 状态。
- 决策变化时新建 ADR，并将旧 ADR 标为 `Superseded by ...`；不覆写历史理由。

## 本目录不负责

- 不记录尚在探索中的逐次尝试；它们归 [experiments](../experiments/README.md)。
- 不用 ADR 宣称实现完成或验收通过；实现状态与运行证据归 [delivery](../delivery/README.md)。
- 没有足够证据时可以保持 `Proposed`，不为了形式强行接受路线。

## ADR 最小结构

1. Context：要解决的问题与约束。
2. Decision：选择了什么。
3. Alternatives：认真考虑过什么，为什么没有选择。
4. Evidence：支撑本次选择的 experiment、research 或源码证据。
5. Consequences：收益、代价和新增义务。
6. Validation / Revisit：如何验证、何时重审。

