> Archived 2026-11-13 ([ADR 0037](../../decisions/0037-feishu-and-repo-split-by-question-and-one-front-door.md)): historical, kept as written; the current design / requirements are listed in [project-map §0](../../project-map.md).

# Technical Design · 瑞幸 v0.1

> **状态（2026-11-03）：历史计划（瑞幸 v0.1）。** 当前产品为 [PRD v0.2](../../product/prd-v0.2.md)；本文保留原文。见 [项目地图 · 计划登记表](../../project-map.md#5-计划登记表)。

状态：建议方案，未实现；瑞幸授权路径与固定底座版本为前置依赖。
更新：2026-10-26（明确平台架构与业务设计的职责；实现状态未因本次文档更新而改变）。

文档职责：本文件描述当前目标实现。尚未通过的候选路线保留在 [Experiments](../../experiments/README.md)；路线经 ADR 接受后再固化到设计。图中出现组件不代表代码、部署或验收已经完成。

## System Architecture

平台整体架构、容量目标与个人环境生命周期见 [整体系统架构](system-architecture.md)。下图是瑞幸 v0.1 业务的目标 logical architecture，是该业务视图的唯一维护来源。它描述职责、数据流和信任边界，不代表组件已经实现，也不预先承诺独立进程、容器、VM 或具体网络拓扑。固定 LibreChat 版本并检查源码后，再把已证实的实现边界更新到图中。

```mermaid
flowchart LR
    accTitle: Personal Agent v0.1 System Architecture
    accDescr: User-controlled agent system with a model-directed runtime, trusted identity and transaction controls, persistent data, and external model, Luckin, and payment services.

    subgraph UC["User Control"]
        U["USER<br/>intent & consent"]
        subgraph CLIENT["Product Client"]
            UI["Main UI<br/>chat & task status"]
            APPROVAL_UI["Approval UI<br/>order snapshot confirmation"]
            CREDENTIAL_UI["Connection UI<br/>credential or authorization capture"]
        end
        U --> UI
        U --> APPROVAL_UI
        U --> CREDENTIAL_UI
    end

    subgraph PRODUCT["Personal Agent Product · deployment boundary TBD"]
        INGRESS["Ingress<br/>HTTPS & session cookie"]

        subgraph AR["Agent Runtime · model-directed domain"]
            AGENT["Agent Runtime<br/>LibreChat candidate<br/>conversation · planning · tool selection"]
            CONTEXT["Conversation Context<br/>user-scoped memory references"]
            AGENT --> CONTEXT
        end

        subgraph TC["Trusted Security & Transaction Control"]
            IDENTITY["Identity & Session<br/>trusted session → user_id"]
            POLICY["Transaction Policy Service<br/>sole order authority<br/>ownership · approval · idempotency"]
            CONNECTOR["Luckin Connector<br/>allowlisted operations"]
            CREDENTIALS["Credential Broker<br/>encrypted storage · controlled insertion"]
            MODEL_ACCESS["Model Access Gateway<br/>provider config · payload policy"]
            WORKER["Order Worker<br/>status query · recovery"]
            AUDIT["Audit & Observability<br/>redacted events · health"]
        end

        subgraph DATA["Persistent Data"]
            MEMORY[("User Memory")]
            APPDB[("Connections · Drafts<br/>Approvals · Orders · Tasks")]
        end

        INGRESS --> IDENTITY
        IDENTITY --> AGENT
        AGENT -->|"read / write by user_id"| MEMORY
        AGENT -->|"propose action"| POLICY
        POLICY -->|"validated request"| CONNECTOR
        CONNECTOR -->|"credential reference"| CREDENTIALS
        AGENT -->|"model request"| MODEL_ACCESS
        POLICY --> APPDB
        WORKER -->|"resume & query"| POLICY
        WORKER --> APPDB
        IDENTITY --> AUDIT
        POLICY --> AUDIT
        CONNECTOR --> AUDIT
    end

    subgraph ES["External Services"]
        MODEL["Model Inference"]
        LUCKIN["Luckin Service<br/>supported interface TBD"]
        PAYMENT["Official Payment<br/>user completes payment"]
    end

    UI --> INGRESS
    APPROVAL_UI -->|"direct user action"| POLICY
    CREDENTIAL_UI -->|"authorization result"| CREDENTIALS
    MODEL_ACCESS --> MODEL
    CONNECTOR <-->|"approved API call / official result"| LUCKIN
    POLICY -->|"validated payment entry"| UI
    UI -->|"user opens"| PAYMENT
    PAYMENT -->|"official payment status"| LUCKIN

    classDef user fill:#18262d,stroke:#f2f4f5,color:#f2f4f5,stroke-width:2px;
    classDef runtime fill:#172c24,stroke:#39a85b,color:#d9f7df,stroke-width:2px;
    classDef trusted fill:#27213b,stroke:#9b72e8,color:#eee5ff,stroke-width:2px;
    classDef external fill:#332a16,stroke:#f5a623,color:#fff0c2,stroke-width:2px;
    class U,UI,APPROVAL_UI,CREDENTIAL_UI user;
    class AGENT,CONTEXT runtime;
    class INGRESS,IDENTITY,POLICY,CONNECTOR,CREDENTIALS,MODEL_ACCESS,WORKER,AUDIT,MEMORY,APPDB trusted;
    class MODEL,LUCKIN,PAYMENT external;
    style UC fill:#122027,stroke:#39a85b,stroke-width:2px;
    style CLIENT fill:#18262d,stroke:#f2f4f5,stroke-width:1px;
    style PRODUCT fill:#15242b,stroke:#4da3ff,stroke-width:2px,stroke-dasharray:5 5;
    style AR fill:#10281c,stroke:#6fd48a,stroke-width:2px,stroke-dasharray:5 5;
    style TC fill:#1f1932,stroke:#9b72e8,stroke-width:2px;
    style DATA fill:#1f1932,stroke:#9b72e8,stroke-width:1px;
    style ES fill:#272113,stroke:#f5a623,stroke-width:2px,stroke-dasharray:5 5;
```

颜色沿用参考图的阅读语义：白色为 User Control，绿色为模型驱动的 Agent Runtime，紫色为可信控制与数据，黄色为系统边界外的 External Services。参考 [Meta Muse 安全架构](https://research.meta.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse) 的职责分离原则；本项目不据此宣称拥有 Muse 的 VM、sandbox、network enforcement 或其他具体安全实现。

| Muse concept | 本项目对应职责 | v0.1 边界 |
| --- | --- | --- |
| User Control | Main UI、Approval UI、Connection UI | 保留用户意图、连接和真实订单确认入口 |
| Runtime Cell | Agent Runtime | 当前只表达 model-directed logical domain；隔离机制待底座和部署核实 |
| Sentinel | Transaction Policy Service | 负责归属、确认、幂等和 connector 操作约束；不宣称具备 Muse 的网络执法能力 |
| Secure Credential Storage | Credential Broker | 保存凭证引用并受控提供给 connector；具体存储与注入方案待实现 |
| Inference proxy | Model Access Gateway | 集中模型 provider 配置与 payload policy；是否独立部署待定 |
| External Services | Model Inference、Luckin Service、Official Payment | 位于产品信任边界之外，结果需按来源和状态校验 |

图中最重要的执行约束：

1. `Identity & Session` 从可信会话确定 `user_id`；模型提供的用户标识不能替代该结果。
2. `Agent Runtime` 可以提出工具操作，`Transaction Policy Service` 是订单操作的唯一授权入口。
3. `Approval UI` 的用户直接动作与订单快照绑定；Agent 不能自行生成有效批准。
4. `Credential Broker` 向受控 connector 提供所需凭证，Agent 上下文不接收真实凭证。
5. `Order Worker` 通过同一交易控制层恢复查询，不直接重放创建订单。

采用 C4 的分层思路维护后续视图：本图同时承担 v0.1 的 System Context 与初步 Container View；只有当源码和部署结构稳定、且读者确实需要更细层级时，再补 Component 或 Deployment View。订单的动态执行关系由本文件的「订单生命周期」描述。

维护规则：本节的 Mermaid block 是瑞幸 v0.1 业务架构唯一可编辑图源；平台总览图由 system-architecture.md 维护。README、Security Design 和其他文档按所需层次链接相应图源。若以后为展示效果生成 SVG / PNG，它们是可再生 artifact，不手工编辑；更新仍从本节图源开始。

生活任务能力可先作为受控模块实现，是否拆独立进程依据凭证和权限边界决定。模型不应获得可绕过业务校验的原始创建订单工具。第一版只开放瑞幸场景所需操作，不向 Agent 开放任意执行或通用网络出站能力。

## 主要数据

| 对象 | 最少需要保存的内容 |
| --- | --- |
| User | 唯一、稳定的 `user_id`；认证账号映射与会话状态；登录标识可更换且不改变资源归属 |
| ServiceConnection | user_id、provider、品牌认可的账号标识（若有）、凭证引用、状态、有效期 |
| UserMemory | user_id、明确偏好、来源和更新时间、删除状态；不用手机号充当分区主键 |
| Task | user_id、任务 ID、类型、阶段、恢复状态、更新时间 |
| OrderDraft | 真实预览快照、版本、门店、SKU、数量、优惠与金额 |
| Approval | user_id、draft 版本 / 摘要、操作、有效期、消费状态 |
| Order | user_id、task_id、品牌订单字符串 ID、官方状态、查询时间 |
| AuditEvent | 操作者、动作、对象、结果与关联请求 ID；敏感字段脱敏 |

凭证单独加密存储，密钥与密文分开；部署实现与轮换方式待定。支付 URL 和取餐码按敏感订单数据处理，不放模型上下文和普通日志；优先直接由受控 UI 渲染。

## 订单生命周期

主流程：选店选品 → 预览 → 待确认 → 提交中 → 待付款 → 下单成功 / 制作中 → 待取餐 → 完成。

分支：授权失效、订单取消、接口错误、提交结果不明。当地状态与官方状态分开记录，未知值保守展示，不凭对话推定成功。

提交规则：

1. 服务器验证当前用户、连接归属和订单草稿版本。
2. 批准绑定具体门店、SKU、数量、优惠、报价及适当有效期；变更或过期需重新预览 / 确认。
3. 以持久化唯一约束 / 锁消费同一次批准；记录开始提交，再调用外部接口。
4. 成功立即保存字符串订单 ID，再展示支付入口。创建返回金额与已批准条件不一致时停止并提示核对，不自动推进支付。
5. 超时或在外部调用后崩溃，进入结果不明；禁止无条件重放 createOrder。恢复依赖官方可用的查询 / 幂等能力，尚待验证。

确认端点必须依赖可信会话和用户直接动作，必要时防 CSRF；模型不能自行构造 Approval。保留自然语言体验时，也需把明确用户确认转为受控、可验证记录；v0.1 优先结构化确认卡。

## Memory

先支持明确 remember / update / forget，保存饮品、规格和常用门店。不把 Token、一次性验证码、支付数据、临时位置、订单结果自动写入长期 memory。新聊天、修改、删除与双用户隔离均需验证。

## 后台与恢复

订单和查询任务持久化，有限重试、退避、截止时间、并发限制。worker 重启后可从数据库恢复查询；付款页关闭后任务仍可查。不要用一次长时间 LLM 请求承担整段轮询。底座普通 process-local background tool 不作为交易恢复保证。

v0.1 通知先保证产品内状态可见；系统推送、短信或其他渠道按需求另定。停止查询不等于取消品牌订单；断开连接后不再用旧授权调用。

## 待确定的实现选择

固定 LibreChat tag/commit、代码导入与 fork 管理、产品 authentication method、数据库 / worker 机制、凭证密钥管理、部署环境、瑞幸连接所需身份信息、手机支付跳转、测试账号和地图坐标。先检查底座原有实现，尽量复用并明确业务缺口。

验收以 [PRD](../../product/archive/prd-v0.1.md) 和 [安全设计](../security-design.md) 为准。
