# ADR 0008 · GitHub repo 与 Lark 文档的职责边界

日期：2026-11-03。Status：**Proposed**，待用户确认后改为 Accepted，再同步 AGENTS.md / README。

## Context

项目内容分散在两处：GitHub repo（代码 + product / experiments / research / decisions / design / delivery 文档）和 Lark wiki（个人思考与设计，入口 <https://jcn6q1v5652h.feishu.cn/wiki/JDLAwuWGUi0hb9kO6NMcxi7mnxh>）。两者没有明确分工，已出现以下现象（均为 repo 内可核查事实）：

- 讨论稿直接进入 repo：`docs/product/Personal Agent for China Product and Technical Strategy Brief.md`（文件名含空格，标注 "Working draft, for review"）、`docs/product/discovery/product-discovery-brief-v0.1.pdf`（758 KB 二进制，无法 diff）、`docs/product/discovery/task-catalog-v0.2.md`（自述 "Research Plan / 待用户验证，不是正式开发 PRD"）、`docs/research/muse`（无扩展名的聊天记录粘贴，不符合 research 的来源 / 核查日期要求）。
- 内容互相矛盾：Strategy Brief 写 "No code has been written"，而 repo 已有 `app/chat`、`scripts/*` 和多轮 delivery 证据。读者无法判断哪一份是当前事实。
- 状态多处维护：README 顶部、implementation-plan 顶部都在追加同类进度条目。

另一个硬约束：cloud coding agent 的网络策略拒绝访问 `*.feishu.cn`（本次会话 CONNECT 403）。**只存在于 Lark 的内容，对 agent 等于不存在**。

本 ADR 编写时无法读取该 Lark 页面，以下分类基于 repo 内容与用户描述；Lark 侧现有页面需由用户按本规则归位。

## Decision

### 一句话原则

**Repo 是「约束与事实」的唯一来源；Lark 是「思考与讨论」的工作区。内容只能从 Lark 单向沉淀到 repo，不双向同步。**

### 判定问题（按顺序，第一个「是」即决定归属）

1. 代码或 coding agent 需要遵守它吗？（需求 ID、验收条件、接口、安全规则、任务状态）→ **Repo**
2. 它是已做出的决定、对外宣称的状态或验证证据吗？→ **Repo**（ADR / delivery）
3. 它需要和代码同一 commit 一起变化吗？→ **Repo**
4. 其余：发散想法、草稿、用户访谈、阅读笔记、白板 / 图、复盘、给非技术读者看的材料 → **Lark**

### 职责表

| 内容 | 归属 | 说明 |
| --- | --- | --- |
| 想法池、头脑风暴、未成形方案 | Lark | 可以乱、可以矛盾 |
| 用户访谈、问卷、discovery 原始材料 | Lark | 结论沉淀到 `product/`（vision / PRD） |
| 战略 brief、长篇讨论稿、给人看的汇报 | Lark | repo 只保留被采纳的结论 |
| 阅读 / 搜索原始笔记（含 AI 对话粘贴） | Lark | 核查后带来源和日期写入 `research/` |
| 白板、流程草图、多方案对比草稿 | Lark | 选定后以 ADR + `design/` 落地 |
| 个人复盘、周记 | Lark | 形成规则时改 AGENTS.md / README |
| Vision、PRD、需求 ID、验收条件 | Repo `product/` | |
| Hypothesis、尝试记录、失败历史 | Repo `experiments/` | |
| 有来源和核查日期的外部事实 | Repo `research/` | |
| 路线选择及理由 | Repo `decisions/` | |
| 目标实现与安全设计 | Repo `design/` | |
| 任务状态、验收、证据 | Repo `delivery/` | **任务状态只在 implementation-plan 维护**，Lark 不建进度表 |
| 代码、配置、脚本 | Repo | |
| 真实凭证、手机号、取餐码等 | 两边都不放 | 沿用 AGENTS.md 现有规则 |

### 沉淀流程（Lark → Repo）

1. 触发：Lark 中某个想法要变成需求、决定、设计或要让 agent 执行时。
2. 在 repo 写**提炼后的结论**，放进对应目录，而不是整篇复制。文末加 `背景：<Lark 链接>（非约束，可能过时）`。
3. 回到 Lark 页面顶部标记 `状态：已沉淀 → <repo 路径或 commit>`，此后不再修改其中的结论部分；新的想法另起页面或段落。
4. 冲突时以 repo 为准。若 Lark 新想法推翻 repo 结论，走正常流程（experiment / 新 ADR supersede），不直接改 repo 文档冒充既有决定。

### Lark 侧建议结构

```text
Personal Agent（wiki 根）
├── 00 索引：本页说明本 ADR 规则 + repo 链接
├── 01 想法池（Inbox）
├── 02 产品思考：discovery、访谈、strategy brief、task catalog
├── 03 研究笔记：原始阅读 / AI 对话记录
├── 04 设计草图：白板、方案对比
└── 05 复盘
```

每个 Lark 页面顶部固定一行：`状态：草稿 / 讨论中 / 已沉淀 → <repo 链接> / 废弃`。

### Repo 侧需要的配套调整（确认后执行，本次未做）

| 现有文件 | 建议处理 |
| --- | --- |
| `docs/product/Personal Agent for China Product and Technical Strategy Brief.md` | 原文移到 Lark「02 产品思考」；把已采纳结论合入 `vision.md` / PRD；repo 删除原文或改为 `docs/product/discovery/README.md` 中的一行链接 |
| `docs/product/discovery/product-discovery-brief-v0.1.pdf` | 原件放 Lark；repo 删除二进制，保留链接与版本日期 |
| `docs/product/discovery/task-catalog-v0.2.md` | 仍是研究计划 → 移到 Lark；验证后的 Task 结论进入 PRD / vision |
| `docs/research/muse` | 原始粘贴移到 Lark；已核查事实已在 `meta-muse-architecture.md`，确认无遗漏后删除 |
| README 顶部进度流水 | README 只保留入口与一条「当前状态」摘要，进度流水统一到 implementation-plan |

是否删除 repo 中的原文由用户决定；Git 历史本身已保留旧版本。

### 建议写入 AGENTS.md 的规则

```markdown
## Repo 与 Lark

- Repo 是需求、决定、设计、状态与证据的唯一来源；Lark 是思考草稿区，对实现无约束力。
- Agent 无法访问 Lark；执行所需内容必须已沉淀在 repo。用户提供的 Lark 片段视为背景，不视为已接受的需求或决定。
- 不把 Lark 草稿整篇复制进 repo；沉淀时写提炼后的结论并附 Lark 背景链接。
- 两处冲突以 repo 为准。
```

## Alternatives

- **全部放 repo**：版本可控、agent 可读，但思考草稿、PDF、访谈材料会继续挤占 `product/`，并与已决定内容混在一起——这正是当前问题。
- **全部放 Lark，repo 只放代码**：协作和编辑体验好，但 agent 无法访问；需求、ADR 与代码失去同一版本历史。
- **双向同步 / 镜像**：两份副本必然漂移（Strategy Brief 与 repo 状态的矛盾即为实例），且需要维护同步工具。
- **按「中文 / 英文」或「个人 / 正式」划分**：标准模糊，一份文档会在两种状态间来回迁移。

## Evidence

本 ADR 依据上文 Context 中列出的 repo 文件现状和会话内 `*.feishu.cn` 访问被拒的结果。未读取 Lark 页面内容，未执行任何迁移。

## Consequences

- 收益：任何「现在应该怎么做」的问题只查 repo；Lark 可以放心保持草稿状态，不必追求整洁或一致。
- 代价：每次形成决定都要做一次提炼沉淀；Lark 已沉淀页面可能显示过时内容，依赖页面顶部状态行提示。
- 新增义务：用户在 Lark 根页面建立索引并给现有页面补状态行；agent 收到 Lark 片段时按背景处理。

## Validation / Revisit

- 确认后一周内抽查：repo `product/` 下不再有草稿状态文档；README 与 implementation-plan 不再重复进度；新 ADR / PRD 改动附带 Lark 背景链接（如有）。
- 若 agent 将来能读取 Lark（例如接入 Lark connector），重新评估判定问题 1 是否仍需强制沉淀；单一来源原则不变。
