> Related notes and trials (not sourced facts): Feishu Personal Agent → "01 Market & Competitors" (https://jcn6q1v5652h.feishu.cn/wiki/ETB9wTP4VirGY2kj1OdctBllnSd). This file keeps the sourced facts decisions rely on.

# Meta Muse 整体系统架构研究

状态：公开资料研究与工程推断；未独立审计 Meta 内部系统。
核查日期：2026-10-26。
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

## 来源与证据范围

- **S1**：[How We Built Safety Into Muse](https://research.meta.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse)，2026-09-08；公开安全与运行边界，非完整平台部署规范。
- **S2**：[Introducing Muse](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/)，2026-09；产品能力与用户控制说明，非容量或可靠性测试报告。
- **S3**：[How We Designed Muse](https://introducing.muse.ai/)，2026-09；交互、memory、后台任务与活动呈现，非调度实现规范。

以上链接本次均可读取。原始用户粘贴材料作为讨论输入；本文件的 Confirmed 以官方来源为依据。用户规模报道不用于推导 VM 数量、容量或硬件配置。
