> Related notes and trials (not sourced facts): Feishu Personal Agent → "01 Market & Competitors" (https://jcn6q1v5652h.feishu.cn/wiki/ETB9wTP4VirGY2kj1OdctBllnSd). This file keeps the sourced facts decisions rely on.

# Meta Muse 整体系统架构研究

状态：公开资料研究与工程推断；未独立审计 Meta 内部系统。
核查日期：2026-10-26（基础设施部分）；2026-12-05 补充「运行时与记忆层」一节（材料来自 2026-12-02 的研究笔记）。
关联：[参考产品概览](reference-products.md) · [我们的平台架构草案](../design/platform/system-architecture.md)。

## 阅读方式与结论

Muse 可以理解为：用户客户端连接个人云计算环境，环境中的 Agent Runtime 执行任务，通过受控路径调用环境外的模型服务；共享平台管理大量个人环境。

本文标记：**Confirmed** 为官方明确描述，**Inferred** 为工程推断，**Unknown** 为公开资料不足。官方文章描述发布时系统；本次核查不代表这些内容覆盖全部后续变更。推断不能作为 Meta 实际部署证据。

## 官方披露的核心边界

下表按来源归纳，细节以原文为准。

| 等级 | 公开内容 | 来源章节 |
| --- | --- | --- |
| Confirmed | 每用户独立 Linux Secure VM，作为个人数据的 system of record；客户端经安全传输连接它 | S1 · The Lay of the Land |
| Confirmed | Hatch、工作区与工具位于 systemd-nspawn Runtime Cell；可信服务在其外部 | S1 · Muse Secure VM |
| Confirmed | Sentinel 管操作与出站授权；authd 管凭证；privsep 执行受限连接器；持久应用状态使用独立于执行区的 PostgreSQL | S1 · Muse Secure VM / Sentinel |
| Confirmed | 推理经受限代理访问 VM 外部基础设施；浏览器经独立 Broker 提供受限控制 | S1 · Muse Secure VM / Browser |
| Confirmed | 用户关闭 App 后可以继续工作；支持权限控制、审计和个人记忆 | S2 · How It Works / Built to be Private |
| Confirmed | 按计划及相关事件推进任务、处理多个任务、跨对话记忆；有用户可读写的 Memory files 和活动视图 | S3 · Evolving / Background work |

来源支持这些逻辑边界，不证明所有组件均有独立机器。VM 内的 host-side 服务指 Runtime Cell 外的用户 VM 系统侧，不能直接解释为物理宿主机。浏览器的完整进程部署拓扑未知。

## 整体逻辑图

实线为已披露的逻辑交互；虚线为管理职责推断。模型集群内部组织、管理平台拆分与浏览器物理位置未知。

```mermaid
flowchart TB
    CLIENT["用户 App / Web"]
    subgraph SHARED["共享管理职责 · Inferred"]
        DIRECTORY["身份与环境定位"]
        LIFECYCLE["环境生命周期与资源调度"]
        OPS["版本发布、监控与恢复管理"]
    end
    subgraph FLEET["各用户的个人环境"]
        A["用户 A Secure VM<br/>Runtime Cell + 可信服务 + 个人状态"]
        B["用户 B Secure VM"]
        MORE["更多用户 Secure VM"]
    end
    INFERENCE["VM 外模型推理服务<br/>共享服务形态为 Inferred"]
    EXTERNAL["网站与连接应用"]
    CLIENT <-->|安全传输| A
    A <-->|受控推理路径| INFERENCE
    B <-->|受控推理路径| INFERENCE
    A <-->|经权限检查的外部操作| EXTERNAL
    DIRECTORY -.-> CLIENT
    DIRECTORY -.-> FLEET
    LIFECYCLE -.-> FLEET
    OPS -.-> FLEET
```

## 三种职责如何配合

以下是用于理解系统的解释模型，不是 Hatch 源码还原。

- **Client**：提交意图、查看进度、参与授权与接管。
- **Agent Runtime**：组织 context、请求模型判断、执行工具、管理任务推进。
- **LLM**：根据输入进行推理并生成输出；runtime 负责把输出接入执行流程。

概念执行循环：任务输入 → context → 模型请求 → 工具提议 → 权限检查 → 执行与结果 → 更新 context / 状态 → 继续、等待或结束。

## Per-user 与 Shared 的系统推断

个人数据与执行权限有归属边界；共享平台维护环境和资源。逻辑上的环境归属、物理资源分配、模型推理请求是三个不同单位。

| 范围 | 需要管理的对象 | 推断边界 |
| --- | --- | --- |
| Per-user | 个人环境、执行上下文、文件、状态与权限 | 不据此推断所有相关进程均在同一 VM 内 |
| Shared | 环境目录、容量、发布、运营与模型服务资源 | 这些是职责分类，不是 Meta 服务名称或内部清单 |
| 物理基础设施 | 承载 VM 的计算、存储和网络 | 一机承载多 VM 是虚拟化一般能力；实际密度未知 |

## 大规模环境管理：Inferred

平台需要回答：用户环境在哪里、如何安全连回、资源何时分配、软件怎样更新、机器故障后如何恢复、怎样限制资源消耗。可能由多个已有平台承担，也可能由产品专属服务承担；不推定 Kubernetes、Redis、特定 hypervisor 或具体消息队列。

扩大用户规模需要分别考虑环境目录与持久存储容量、同时运行环境容量、模型请求吞吐。注册用户、DAU、并发环境数、模型请求数不能直接互换。用户离线可以仍有任务，任务等待也不等于持续推理。

## Unknown：仍未还原的部分

- 注册时是否立即创建 VM，空闲时是否休眠，以及触发、唤醒和回收规则。
- VM 规格、物理机器密度、超配策略、运行成本及调度系统。
- 客户端连接网关、发现协议和环境迁移后的连接恢复细节。
- 调度器、事件投递、任务 checkpoint、重复执行防护和故障恢复协议。
- 持久存储、备份拓扑、恢复目标及删除传播机制。
- runtime / OS / 工具的发布、版本兼容和回滚机制。
- 推理集群的硬件、路由、批处理、缓存和租户限额实现。

公开资料足以帮助我们界定个人环境、可信控制和共享管理的职责。我们的技术选择仍需实验，不能用 Meta 的能力替代本项目验证。

## 运行时与记忆层：模型之外的那套东西

上面讲的是机器和权限边界；这一节讲 VM 里面让 Muse 「像一个一直在的人」的部分。材料来自 2026-12-02 的研究笔记「[Muse 架构拆解](https://claude.ai/artifact/VsaZj1uj8ip4Nn4xznFKY6)」（原 claude.ai artifact，两张结构图在那里）。一句话：一个本身不记事的模型，加一堆用户能打开的文件，加几个定时把它叫醒的循环，加一套守门规则，加一批要用户点头才能用的手。

来源分四级，和上文的 Confirmed / Unknown 不同，单独标：

- **一手**：Muse 系统提示词原文。
- **实物**：owner 账号里 System files 的截图（文件名、大小、更新时间）。
- **自述**：Muse 自己写的总图。模型在描述自己，可能有编的，照做之前要找一手或实物对上。
- **黑箱**：谁都看不到，要问。

### 主循环

叫醒 → 运行时组装上下文 → 模型 → 写回文件。

- **谁把它叫醒**：用户发消息；对话安静后回看；早、中、晚各回看一次；cron 到点的任务；watch 盯的东西变了（watch 本质是轮询，脚本在 `hooks/`）。
- **运行时先组装上下文**：模型开口前，背景已经摆好（见下面「取」的第一级）。
- **模型输出三条路**：直接回答；要办事就走「手」（连接器、浏览器、支付，对外、花钱、删除先出审批卡）；回看时复制一份带全部上下文的私有副本去干活，副本不能直接对用户说话，成品要过主 agent 的判断门（过期就扔，重复的要有新东西）才发出去。
- **后台工**（用户和模型都调度不了）：记忆维护约每小时、关系维护约每小时、做梦每晚。

### 状态层：全是文件

| 文件 / 文件夹 | 干什么 | 来源 |
| --- | --- | --- |
| `MEMORY.md` | 长期记忆正本：事实、偏好、承诺，只放「现在为真」的。截图时 19.9KB、22 分钟前刚更新。每轮整份进上下文 | 一手 + 实物 |
| `memory/YYYY-MM-DD.md` | 每日日志，留全轨迹，不删；正本从这里提炼。大小 280B 到 36KB 不等 | 自述 + 实物 |
| `memory/people/`、`groups/` | 一人一页、一群一页，各有 INDEX。INDEX 前几条每轮注入；聊到某人时必须先读他那一页 | 一手 |
| `memory/products/`、`shopping/` | 用户让它记的产品和购物清单 | 自述 + 实物 |
| `memory/bank/`、`index/` | 运行时维护的底层索引，模型只读不写；检索大概靠它 | 一手（存在）· 黑箱（内容） |
| `dreams/` | 每晚做梦的产物：当天反思，加一份 ALIGNMENT_SYNTHESIS（这个人是谁、价值在哪、边界、摩擦、怎么相处更好） | 一手（路径）· 自述（注入） |
| `IDENTITY`、`SOUL`、`USER`、`AGENTS.md` | 它是谁、怎么说话、用户是谁、攒下的工作教训。每轮注入，用户和它都能改 | 一手 |
| `HEARTBEAT.md` | 每 30 分钟的巡检清单。截图里只有 113B，Muse 自己说是空壳 | 自述 + 实物 |
| `workspace/` | 给用户看的文档；goal 目录（GOAL.md 工作笔记、files 交付、hidden_files 台账）；用户交来的文件；自定义技能和连接器（比如瑞幸） | 一手 |
| `hooks/` | watch 的脚本：轮询数据源，变了就叫醒一份私有副本 | 一手 |
| `side-chats/` | 每个外部对话一个目录，里面的 DISCRETION.md 管什么能跟这个人说 | 一手 |
| `docs/` | Muse 团队写的 36 份内部文档，答产品问题前必须先读 | 一手 |
| `assets`、`config`、`data`、`subscriptions` | 没有材料提到 | 黑箱 |

System files 放在 Library 里，和用户自己的文件同级，能直接打开、能改：记忆是「用户的东西」，不是一个设置项。

### 记忆：怎么写

四条路写进去：对话里当场写（模型）、记忆维护从日志提炼进正本（后台，约每小时，有新信号才跑）、做梦写对齐综述（后台，每晚）、关系维护更新人和群的档案（后台，约每小时）。结构上正本和日志分开：日志是原料，正本是成品。

系统提示词里的写入规矩（一手）：

> "Retain what matters in ~/MEMORY.md as you learn it, before you respond."

学到了就当场写，写完再回答，不等夜里。

> "Memory is not a transcript, transaction log, or work ledger."

只记持久的理解：用户是谁、在意谁、偏好、决定、承诺、会改变处境的结果。流水不进正本。

> "Search for memories and read ~/MEMORY.md to find the conflicts, then update/reconcile the old entries where they live."

事情变了（订了、取消了、改期了），去原处改旧条目，不让两条打架。

> "Inform the user you saved something only after the write succeeds."

写成功了才说「记住了」。

### 记忆：怎么取

- **第一级，每轮自动注入**：身份文件 + `MEMORY.md` 全文；people/groups INDEX 前几条；goals 和 tracking 的状态；时间、时区、位置。对齐综述自述说也注入，提示词只给了路径。
- **第二级，模型觉得不够时自己取**：聊到某人先读他那一页；`memory_search` 搜记忆和旧对话；翻对话原文。排序和截断方式是黑箱。

小而精的每轮全给，大而杂的需要时自己拿；人和群的档案跨两级：名单每轮给，整页聊到才读。

取出来之后怎么用，也有规矩（一手），防的是「被监视感」：

> "Your bar should be no surprises. There must be an obvious relationship between the conversation you are having with the user and the context you find in the files."

拿出来用的记忆，必须和眼下聊的东西有一眼看得出的关系。

> "Use only what the task needs, and leave the rest unsaid even when it sits in your context."

上下文里有，不等于该说。所以「取得准」有两半：系统把对的东西放到桌上，模型守规矩不乱用桌上的东西。

我们据此做了什么，见 [ADR 0043](../decisions/0043-memory-one-document.md) 和 [记忆设计](../design/agent/memory.md)。

### 还不知道的（要问 Muse 或看实物）

- 每日日志是谁写的（对话里的模型还是后台工），写什么、不写什么。
- `MEMORY.md` 是否每轮整份注入，有没有长度上限，超了怎样；分哪几节，每条什么格式。
- `memory/bank`、`memory/index` 里的文件和格式。
- `memory_search` 的范围（正本、日志、bank、对话原文）和方式（关键词还是语义）。
- 对话里当场写和后台维护同时改正本，冲突时听谁的。
- people INDEX 注入几条、按什么排。
- `memory_explain` 记录的来源和替换关系存在哪里。
- 最值钱的一手材料：Muse 内部文档 `~/docs/memory.md` 和 `~/docs/self_improvement.md` 原文。

## 来源与证据范围

- **S1**：[How We Built Safety Into Muse](https://research.meta.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse)，2026-09-08；公开安全与运行边界，非完整平台部署规范。
- **S2**：[Introducing Muse](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/)，2026-09；产品能力与用户控制说明，非容量或可靠性测试报告。
- **S3**：[How We Designed Muse](https://introducing.muse.ai/)，2026-09；交互、memory、后台任务与活动呈现，非调度实现规范。

以上链接本次均可读取。原始用户粘贴材料作为讨论输入；本文件的 Confirmed 以官方来源为依据。用户规模报道不用于推导 VM 数量、容量或硬件配置。
- **研究笔记**：[Muse 架构拆解](https://claude.ai/artifact/VsaZj1uj8ip4Nn4xznFKY6)，2026-12-02；系统提示词原文摘录、owner 账号 System files 截图和 Muse 自述，按四级标来源。「运行时与记忆层」一节的出处。
