# ADR 0008 · Repo 与 Lark 的知识结构与职责边界

日期：2026-11-03。Status：**Superseded by [ADR 0020](0020-three-homes-feishu-planning-feishu-pa-repo.md)**（2026-11-06）。原状态 Proposed，从未被接受；保留作历史。

## Context

### 共同目标

Repo 与 Lark wiki 中的所有文档服务同一个 North Star：**构建并拥有中国版 Meta Muse——一个长期记住用户、代表用户把真实事务推进到完成的 Personal Agent。** 结构设计的目的不是整理文档本身，而是让这个目标从「想法」到「被验证的产品」的链路清楚、可追溯、不漂移。

### 现状

- **Lark wiki**（"the road to freedom" → Personal Agent，45 页，用户 2026-11-03 提供摘要）：市场与竞品研究（Muse / Dots / Instinct / Cue / Today）、Opportunity Assessment V1–V4、Product Discovery Brief、Task Catalog V0.1、架构阅读清单与 8 部分目标架构、Cloud + runtime 试验记录、商业模式，以及 Founder × Career 双轨与求职材料。
- **Repo**：代码（`app/`、`scripts/`）与六类文档（product / experiments / research / decisions / design / delivery）。

### 已出现的问题（均可核查）

1. **同一主题两处维护且已漂移**：Task Catalog 在 Lark 是 V0.1、在 repo 是 V0.2；两边都有名为 `system-architecture` 的文档，Lark 为 8 部分阅读型架构，repo 为 Control Plane / Per-user Environment 目标设计；Strategy Brief（repo）写 "No code has been written"，与 repo 代码和 delivery 证据矛盾。
2. **讨论稿进入「约束层」**：`docs/product/` 下有 working draft、PDF 二进制和自述「不是 PRD」的研究计划；`docs/research/muse` 是无来源核查的 AI 对话粘贴。
3. **状态多处追加**：README 与 implementation-plan 顶部重复记录进度。
4. **Agent 看不到 Lark**：cloud coding agent 网络策略拒绝 `*.feishu.cn`（本会话 CONNECT 403）。Lark 中的结论对 agent 不存在。
5. **安全**：Lark 页面「Some」包含疑似真实 Luckin MCP 凭证，且 wiki 标记为 Public access；Today 团队访谈与求职内容也处于公开状态。

## 参考案例与借鉴点

| 案例 | 做法 | 本项目借鉴 |
| --- | --- | --- |
| OpenAI · Harness engineering（2026-02） | 把 repository knowledge 作为 system of record；`AGENTS.md` 约 100 行，只做目录，指向结构化 `docs/`（product-specs、design-docs、exec-plans 等） | Agent 需要的知识必须在 repo；AGENTS.md 只做入口索引，不做百科 |
| GitLab · Handbook-first / SSOT | 每类信息只有一个权威位置；其他地方链接而不是复制 | 每个主题只有一个 owner 位置，另一处只放链接 |
| Rust RFC · pre-RFC → merged RFC | 想法先在论坛 / Zulip 发散（pre-RFC），合并进 RFC repo 后才算 active | Lark = pre-RFC 论坛；进入 repo = 被采纳为约束 |
| Oxide · RFD 状态机 | prediscussion → ideation → discussion → published → committed / abandoned；已承诺的想法不应停留在早期状态 | Lark 与 repo 使用一条连续的状态链，跨越两个系统 |
| Basecamp · Shape Up / Amazon · PR/FAQ | 原始想法不直接开工；先写成 shaped pitch / PR-FAQ（问题、投入边界、方案、风险），再「下注」 | 定义 Lark → repo 的「沉淀物」：一页 pitch，而非整篇搬运 |
| Tiago Forte · PARA | 按可行动性组织：Projects / Areas / Resources / Archives；just-in-time 整理 | Lark 的目录结构 |
| Diátaxis | 文档按读者需求类型分开，而非按主题混写 | 维持 repo 现有六类按「回答什么问题」划分，不按主题混写 |

案例只证明方法来源；它们多为团队或公司规模，本项目是单人 + coding agent，因此取其规则、去掉流程开销（无评审委员会、无 FCP 等待期）。

## Decision

### 1. 一句话原则

**Lark 是「思考」：探索、研究、判断还没定的事。Repo 是「承诺」：已决定要做什么、怎么做、做到哪、证据是什么。** 一个主题只有一个权威位置；内容只从 Lark 单向沉淀到 repo；冲突时以 repo 为准。

### 2. 从 North Star 到代码的知识链

```text
                    Lark（思考层）                         Repo（承诺层）
North Star     Personal Agent 根页 / 市场叙事  ──沉淀──▶  product/vision.md（唯一 North Star 表述）
Strategy       Opportunity Assessment、双轨、   ──沉淀──▶  decisions/ ADR（如：中国、SaaS 非佣金、校园切入）
               商业模式、中国版 Muse 有多远
Discovery      Discovery Brief、Task Catalog、  ──沉淀──▶  product/prd-*.md（需求 ID、验收、Task 状态机）
               访谈、Use Cases
Research       竞品 / Muse / Today 阅读与体验笔记 ─核查─▶  research/（来源 + 核查日期 + 证据边界）
Architecture   阅读清单、草图、3 level 时序图    ──沉淀──▶  ADR + design/（目标实现与安全设计）
Execution      （不在 Lark）                              experiments/ → delivery/ → app/ + scripts/
```

每一层左边可以发散、矛盾、未完成；右边必须可执行、可验证、有唯一版本。**Execution 层只存在于 repo**：试验、任务状态和证据不在 Lark 记录。

### 3. 归属判定（按顺序，第一个「是」即决定）

1. Coding agent 或代码需要遵守它吗？（需求、验收、接口、安全规则）→ **Repo**
2. 它是已做出的决定、状态宣称或验证证据吗？→ **Repo**
3. 它要和代码在同一 commit 中变化吗？→ **Repo**
4. 它只关于作者个人（求职、职业规划、个人复盘），与产品无关吗？→ **只在 Lark，永不进 repo**
5. 其余（发散、研究笔记、竞品体验、草图、未下注的方向）→ **Lark**

### 4. 状态链（借鉴 Oxide RFD）

| 状态 | 位置 | 含义 |
| --- | --- | --- |
| 想法 | Lark 01 | 一句话或零散笔记，无需结构 |
| 讨论中 | Lark 02–04 | 正在研究 / 比较，可以矛盾 |
| 待沉淀（Shaped） | Lark | 已写成一页 pitch，准备进入 repo |
| Proposed | Repo | 已进入 PRD 草案或 ADR Proposed，可被 agent 读取，但未承诺 |
| Accepted | Repo | 已承诺；design / delivery 按此执行 |
| Superseded / Rejected | Repo | 保留理由，不删除（沿用现有 ADR 规则） |
| 已沉淀 / 搁置 | Lark | Lark 页顶部标记并链接 repo；结论部分冻结 |

### 5. 沉淀流程（借鉴 pre-RFC → RFC、Shape Up pitch）

- **触发**：要决定、要开发、或要让 agent 执行时。没有触发就不搬，不追求 Lark 整洁（PARA 的 just-in-time）。
- **沉淀物**：在 Lark 写一页 pitch：问题、与 North Star 的关系、投入边界、方案、风险 / 不做什么。
- **入 repo**：把 pitch 的**结论**写进对应位置（PRD 条目 / ADR / research 事实），不整篇复制，不放 PDF。文末加 `背景：<Lark 链接>（非约束，可能过时）`。
- **回标**：Lark 页顶部改为 `状态：已沉淀 → <repo 路径>`。之后的新想法另起段落或页面。
- **反向变化**：Lark 中的新想法推翻 repo 结论时，走 experiment 或新 ADR supersede，不直接改 repo 冒充既有决定。

### 6. Lark 结构（PARA）

```text
Personal Agent（根：North Star 叙事 + 本 ADR 规则 + repo 链接）
├── 1 Projects · 正在推进、有终点
│   ├── 当前 pitch（待沉淀）
│   └── 用户访谈 / Discovery 执行（Phase 1–2）
├── 2 Areas · 长期责任
│   ├── Strategy：Opportunity Assessment、商业模式、中国版 Muse 有多远
│   └── Career（私密，不分享、不进 repo）：双轨、Today 岗位、求职
├── 3 Resources · 参考资料
│   ├── Landscape：Muse（全部子页）/ Dots / Instinct / Cue / Today / China Players
│   ├── Architecture reading：阅读清单、3 level 时序图、VM per user、Persistent Storage、Set Alarm
│   └── Model Selection、Use Cases Research、WeChat 渠道笔记
└── 4 Archive · 已沉淀或已放弃
    └── ❌ 通用底座讨论、形态 & 技术方案（空页）、已沉淀页
```

每页顶部一行：`状态：想法 / 讨论中 / 待沉淀 / 已沉淀 → <repo 链接> / 搁置`。

### 7. 现有内容归位

**Lark 页面**

| Lark 页面 | 处理 | Repo 对应 |
| --- | --- | --- |
| Personal Agent 根页 | 保留为叙事；补 North Star 链接 | `product/vision.md` |
| Opportunity Assessment V1–V4、商业模式 | 保留在 Areas；「中国、SaaS 非佣金、独立 agent 调官方 MCP」已在用 → 补 ADR | 新 ADR（战略定位） |
| Product Discovery Brief | 保留为原件（Projects） | 已采纳部分 → `vision.md` / PRD |
| Task Catalog | Lark 为原件；**以 repo 中更新的 V0.2 替换 Lark V0.1** 后移出 repo | T01–T03、Task 状态机与 evidence level 一旦用于开发 → PRD |
| system-architecture（+子页） | 改名 `Architecture reading`，移入 Resources，消除与 repo 同名冲突 | `design/system-architecture.md` 为唯一目标架构 |
| Cloud + runtime 试验 | 改为一行指针，归档 | `experiments/R01-connection.md` |
| WeChat as Chat Interface | 保留笔记；平台能力边界核查后写入 research | `research/`（新增，带来源与日期） |
| Muse / Today 等竞品页 | 留在 Resources | 被 ADR / design 引用的事实才写入 `research/` |
| Positioning & Exit、Today 岗位 / 访谈 | Career 区，私密 | 不进 repo |
| Some（含凭证） | **立即轮换 key，删除凭证** | 不进 repo |

**Repo 文件**

| Repo 文件 | 处理 |
| --- | --- |
| `docs/product/Personal Agent for China Product and Technical Strategy Brief.md` | 原文移到 Lark Strategy；仍有效结论合入 `vision.md`；修正 "No code" 等过时陈述后再沉淀 |
| `docs/product/discovery/product-discovery-brief-v0.1.pdf` | 删除二进制（Lark 已有原件）；`docs/product/discovery/README.md` 保留链接与版本日期 |
| `docs/product/discovery/task-catalog-v0.2.md` | 内容同步到 Lark 后移出；用于开发的部分进入 PRD |
| `docs/research/muse` | 原始粘贴移到 Lark；确认 `meta-muse-architecture.md` 无遗漏后删除 |
| README 顶部进度流水 | README 只保留入口与一条「当前状态」；进度只在 implementation-plan |
| AGENTS.md | 保持索引式（借鉴 OpenAI）；加入下方规则 |

### 8. 写入 AGENTS.md 的规则

```markdown
## Repo 与 Lark

- 两者共同服务一个目标：构建中国版 Meta Muse。Repo 是承诺层（需求、决定、设计、状态、证据），Lark 是思考层，对实现无约束力。
- Agent 无法访问 Lark；执行所需内容必须已沉淀在 repo。用户贴来的 Lark 内容视为背景，不视为已接受的需求或决定。
- 每个主题只有一个权威位置；另一处只放链接。不整篇复制 Lark 内容或放入 PDF；沉淀时写结论并附 Lark 背景链接。
- 两处冲突以 repo 为准；改变 repo 结论走 experiment 或新 ADR。
- 个人职业内容不进 repo。
```

### 9. 维护节奏

每周一次 15 分钟 gardening（借鉴 OpenAI doc-gardening 与 PARA 周回顾）：

- Lark：「待沉淀」超过两周的页面，要么沉淀，要么降级为搁置。
- Repo：README / AGENTS.md 是否仍是索引；是否出现 draft、PDF、重复状态。
- 对齐：本周 repo 新增的 PRD / ADR 是否在对应 Lark 页回标。

## Alternatives

- **全部放 repo**（GitLab 模式）：GitLab 有多人协作与评审流程支撑；单人研究笔记、竞品体验、截图、求职内容放 repo 会持续挤占承诺层，即当前问题。
- **全部放 Lark，repo 只放代码**：agent 无法访问；需求、ADR 与代码失去同一版本历史。
- **双向同步 / 镜像**：Task Catalog 与 Strategy Brief 已证明两份副本会漂移。
- **按主题拆分（如「架构」都放 repo）**：同一主题既有阅读笔记也有承诺设计，按主题拆分会重现同名冲突；按「思考 / 承诺」拆分可判定。

## Evidence

Lark 内容来自用户 2026-11-03 提供的 45 页结构化摘要（部分表格与图片未捕获）；repo 现状见 Context。参考案例经 2026-11-03 web search 核对：OpenAI 与 Oxide 原页因会话网络策略未能直接打开，相关描述来自搜索摘要与二手整理，引用前应以原文复核。

- OpenAI · Harness engineering：<https://openai.com/index/harness-engineering/>
- GitLab · Handbook-first：<https://handbook.gitlab.com/handbook/company/culture/all-remote/handbook-first/>；Handbook Direction：<https://handbook.gitlab.com/handbook/about/direction>
- Rust RFC Book：<https://rust-lang.github.io/rfcs/introduction.html>
- Oxide · RFD 1：<https://oxide.computer/blog/rfd-1-requests-for-discussion>
- Basecamp · Shape Up：<https://basecamp.com/shapeup>
- Amazon · Working Backwards：<https://www.aboutamazon.com/news/workplace/an-insider-look-at-amazons-culture-and-processes>
- PARA：<https://workflowy.com/help/para-method>
- Diátaxis：<https://diataxis.fr/>；Canonical 采用说明：<https://ubuntu.com/blog/diataxis-a-new-foundation-for-canonical-documentation>

## Consequences

- 收益：「现在要做什么」只查 repo，agent 与人看到同一版本；Lark 可以继续自由思考，无需保持整洁或一致；North Star 到代码每一层都能追溯到来源。
- 代价：每次形成决定需写一页 pitch 并沉淀；Lark 已沉淀页可能过时，依赖页顶状态行。
- 新增义务：轮换凭证、调整 wiki 公开范围；一次性完成第 7 节迁移；每周 gardening。

## Validation / Revisit

- 迁移后检查：`docs/product/` 无 draft / PDF；Lark 与 repo 无同名重复主题；README 与 implementation-plan 不重复进度；Lark 中无凭证。
- 一个月后回顾：是否有决定只存在于 Lark、或 agent 因缺少 Lark 内容而执行错误。
- 若 agent 将来可读取 Lark（例如 Lark connector），重新评估判定第 1 条是否仍需强制沉淀；单一权威位置原则不变。
