# Personal Agent

2026-10-31 Hermes E07 recorded: local invited-user portal, trusted A/B routing, two real browser chats and persistence checks passed; 11 automated cases passed. Local model budget 48/50. Web OAuth is prepared with synthetic checks; real client/consent, per-tenant MCP integration, physical-phone and friend onboarding remain open. [E07 record](docs/delivery/hermes-reuse-spike.md#e07--local-trusted-portal-and-mobile-layout).

2026-10-31 Hermes personal cloud interface delivered: authenticated HTTPS web chat on the existing second VM, real qwen3.8-27b browser reply, automatic service startup and controlled restart verified. Phone-sized layout checked; physical phone use remains unverified. [Deployment record](docs/delivery/hermes-cloud.md).

2026-10-30 Hermes E06完成：本人Google只读OAuth、真实token刷新、日历列表与未来7天事件查询通过；Hermes经MCP返回2个日历，另一tenant访问401、写方法405。累计46/50次模型调用。真实朋友首连和产品入口仍待验收。[记录](docs/delivery/hermes-reuse-spike.md)。

2026-10-30 Hermes E05：官方同revision镜像双独立容器36项隔离检查及本人memory/合成MCP通过；总43/50次调用。E06 Google Calendar只读OAuth入口已在Chrome准备，待本人Google条款与Desktop client确认，真实Calendar尚未读取。[记录](docs/delivery/hermes-reuse-spike.md)。

2026-10-30 Hermes E04：17/30次调用完成固定ISO时间自然语言创建/取消、取消到期零执行、gateway停机跨到期后补执行一次、重启前后幂等重放与冲突409；限定gate通过，路线继续验证、未采用。[记录](docs/delivery/hermes-reuse-spike.md)。

2026-10-30 Hermes E03：正式gateway模型到期执行/本地结果通过，memory自然语言删除后新会话不再召回，Web中文聊天通过；90秒相对时间自然语言创建失败，手机布局粗糙，自然语言取消与双用户安全仍待验。[记录](docs/delivery/hermes-reuse-spike.md)。

2026-10-30 Hermes：充值后qwen3.8-flash连通，真实文件、跨新进程memory保存/修改召回、自然语言cron创建通过；测试提醒已取消、memory已删除。原版安装、Dashboard HTTP200、no-agent定时脚本通过；完整模型到期投递/手机/双用户隔离仍未验证，路线继续验证、未采用。见[执行记录](docs/delivery/hermes-reuse-spike.md)。

 an Agent That Can Actually get things done for you. 第一阶段以瑞幸咖啡到店自取为验证场景。

开发名称：Personal Agent；目录：personal-agent；目标版本：v0.1。

代码仓库：[mclin082-alt/personal-agent](https://github.com/mclin082-alt/personal-agent)（private）。GitHub 上传范围与云端接手说明见 [GitHub 交付](docs/delivery/github-handoff.md)。

## 当前状态

2026-10-30 E04：LIA＋Qwen两条建任务请求均未创建，涉及工具选择与无效澄清。解析失败误报保护已局部修复，13项离线检查通过，完整G3仍失败；建议暂停当前组合，未采用。见[执行记录](docs/delivery/lia-reuse-spike.md)。


2026-10-29：已完成 [开源复用方案、流程与验收](docs/design/open-source-reuse-plan.md)，用户已授权 [LIA 本地验证](docs/delivery/lia-reuse-spike.md)，本轮独立检查已完成、整体待验证。v4.1.0 已本地运行；G1、67 项基础子检查通过，完整 G2–G5 仍未验收，2026-10-30 Qwen 已连通，但自然语言建任务出现“声称成功、实际无记录”，G3 失败，下一步处理该问题及其余缺口；LIA 继续验证、未采用。候选对比见 [重选型调研](docs/research/personal-agent-repo-shortlist-2026-10-29.md)。

2026-10-29 L01：既有两机云部署、跨VM task contract与restart、实际ChatUI查询已通过，新增模型调用0；已完成。详见 [L01交付](docs/delivery/task-foundation-l01.md)。L02未开始。

2026-10-28 L01：durable task contract、deduplication、claim lease、cancellation、ownership 和 interruption → needs_review 已实现；本地 HTTP、固定镜像 LangGraph 和实际 ChatUI smoke 通过，真实模型调用 0。用户选择先交付本地结果、cloud deployment 下一轮做；L01 保持待验证。刚刷新确认两台云 VM 均 stopped，未启动或修改云服务。[L01 交付](docs/delivery/task-foundation-l01.md)；[当前计划](docs/delivery/implementation-plan.md)。下方状态按历史日期保留。

2026-10-28 交付顺序更新：先可信任务基础，再单用户瑞幸连接 / 只读、本人取餐、朋友独立取餐，最后最小自动启停与 20 并发验收，通过后开放最多 1,000 人注册。允许排队、较长启动与人工故障恢复。下一工作包是 L01；任务状态、依赖与排期见 [当前开发路线图](docs/delivery/implementation-plan.md#当前开发优先级与交付路线图2026-10-28)。本次仅文档更新。

2026-10-28：任务包①独立个人 VM 可行性验证通过。原 ChatUI → 独立 ECS 完成合成报告并实际下载；重启后相同任务、文件与结果保留，模型调用仍为4次。验收后已节省停机，磁盘保留，原共享聊天服务运行。自动唤醒与调度暂未实现。[交付与费用边界](docs/delivery/personal-vm-vm01.md)、[操作入口](scripts/personal-vm/README.md)、[实验记录](docs/experiments/VM01-personal-vm.md)。

2026-10-26 M1本轮最小云链路已完成：用户明确授权后，ChatUI → 共享ECS独立Runtime → 原会话结果 / 实际下载通过；关网页后台继续、匿名 / 错用户拒绝、基本执行隔离和C01保留通过。真实千问4次调用生成50元合成报告，demo保持在线。每用户独立VM、原M1阶段其余gate及完整Runtime最终选型仍未验证。见[M1交付与操作入口](docs/delivery/runtime-m1.md)、[M1 experiment与首次DNS失败](docs/experiments/M1-runtime.md)。下方为此前记录。

2026-10-26 本轮更新：M0-A位置文档完成；M0-B必要本地实验5组通过，采用LibreChat交互层 + 独立LangGraph JS runtime。真实千问4次调用完成3步工具与文件产物，基本鉴权 / 执行隔离和已完成结果重启恢复通过；费用模型与M1清单已交付。目标个人云VM、当前账号具体报价仍待验证，M0整体未关闭。见[M0交付](docs/delivery/runtime-m0.md)、[ADR 0002](docs/decisions/0002-independent-runtime.md)、[当前计划](docs/delivery/implementation-plan.md)。现有C01账号 / 历史及ECS未修改；下方“下一步联网搜索”为此前安排。

2026-10-26：C01 最基础云端多用户 Chatbot 已完成。发起者与朋友分别使用自己的账号完成真实千问聊天；朋友在真实手机上完成注册、登录、聊天并看到自己的 Chat History。云端 HTTPS、账号隔离、刷新与 API / Mongo 重启恢复均有证据。下一阶段是联网搜索。[执行记录](docs/delivery/cloud-chat-c01.md)。下方瑞幸进度保留为对应业务线历史。

2026-10-25：D01 已完成：LibreChat v0.8.8（上游 Pre-release）源码与官方镜像已固定，本地注册、登录、mock 聊天、刷新与重启恢复通过。访问 <http://localhost:3080>；复现和限制见 [D01 记录](docs/delivery/foundation-d01.md)。R01-E02 手动 Token 路线未通过 P02；R01-E03 已通过本地真实登录、自动 Token 交接与 MCP 协议检查，单用户远端部署包与本机 Linux 容器合成链路已通过，真实ECS私有部署与云端合成检查已通过；本次Android手机真实登录、自动交接、关闭context后的有效凭证门店只读已通过；断开删除凭证及退出清理已验证，账号归属仍待验证，见 [执行记录](docs/delivery/connection-r01-e03.md)。D02 待开始；真实模型调用、朋友独立连接与订单尚未验证。

第一阶段终点：项目发起者先完成一次真实取餐；一位朋友再使用自己的账号，从首次登录和连接服务开始，独立完成一次真实取餐。朋友无需接触 Token、配置文件或命令行。

## 系统设计

**唯一 System Architecture：[docs/design/system-architecture.md](docs/design/system-architecture.md)。** 从 Main Diagram 看所有用户共用的 Shared Control Plane、各自的 Personal Environment 和 Persistent Storage；从 Implementation Status 看每个 component 的现有证据与剩余工作。

当前 target 是 persistent personal environment + on-demand compute，面向 1,000 registered users / 初始 20 active environments。Automatic lifecycle 与 capacity 尚未验证；完整 task status 见 [Implementation Plan](docs/delivery/implementation-plan.md#当前看板)。

[瑞幸 v0.1 技术设计](docs/design/technical-design.md#system-architecture)维护首个业务闭环的实现设计；[Meta Muse 架构研究](docs/research/meta-muse-architecture.md)维护外部事实、推断和未知项。

## 项目目录

```text
personal-agent/
├── README.md                         # 项目入口、当前进度与文档导航
├── AGENTS.md                         # 给 coding agent 的项目协作说明
├── .gitignore                        # 本地文件与敏感文件的版本控制排除规则
├── docs/
│   ├── product/
│   │   ├── README.md                 # Product 文档职责
│   │   ├── vision.md                 # 产品愿景与定位
│   │   └── prd-v0.1.md               # 第一阶段需求与验收标准
│   ├── experiments/
│   │   ├── README.md                 # 实验记录规则与状态模型
│   │   └── R01-connection.md         # R01 各次尝试、失败与下一路线
│   ├── research/
│   │   ├── README.md                 # Research 文档职责
│   │   ├── meta-muse-architecture.md # Muse 整体架构研究
│   │   ├── reference-products.md     # Muse、Instinct 概览
│   │   ├── repo-evaluation.md        # 开源底座评估
│   │   └── luckin-integration.md     # 瑞幸接入与授权验证
│   ├── design/
│   │   ├── README.md                 # Design 文档职责
│   │   ├── system-architecture.md    # 唯一 System Architecture / Main Diagram
│   │   ├── technical-design.md       # 瑞幸 v0.1 业务技术设计
│   │   └── security-design.md        # 安全设计与威胁模型
│   ├── decisions/
│   │   ├── README.md                 # ADR 规则与状态
│   │   └── 0001-agent-foundation.md  # ADR：底座选择及依据
│   └── delivery/
│       ├── README.md                 # Delivery 文档职责与状态规则
│       ├── implementation-plan.md    # 开发任务、依赖与进度
│       ├── validation-log.md         # 已执行验证与朋友测试记录
│       ├── foundation-d01.md         # 固定版本、运行说明与验收边界
│       └── evidence/                 # 脱敏截图、版本与机器结果
├── scripts/foundation/              # D01 环境配置与复现脚本
├── scripts/connection/              # R01-E03 本地连接 preflight 与测试
├── work/LibreChat/                  # 本地独立源码 clone，已忽略
└── app/chat/                        # C01 云端聊天配置、安全配置与验收脚本
```

AGENTS.md 面向参与开发的 coding agent，规定工作方式、项目约束和必读文档。接手项目时，先读取 AGENTS.md，再按其指引阅读 README、PRD 和实施计划，了解当前状态。不同工具是否自动加载 AGENTS.md 取决于其实现；不支持自动加载时，需明确要求它读取。应用运行时的 personal agent 配置将在代码接入后另行定义。

目录变化时同步更新本节；app/chat/ 已用于 C01 独立部署。work/ 为本地验证工作区，由当前仓库的 .gitignore 排除。

## 从这里开始

| 想知道什么 | 阅读 |
| --- | --- |
| 产品长期做什么 | [产品愿景](docs/product/vision.md) |
| v0.1 要交付什么 | [PRD](docs/product/prd-v0.1.md) |
| 现在该做什么、做了什么、还剩什么 | [项目进度总入口](docs/delivery/implementation-plan.md#当前看板) |
| 某个方案试过什么、为什么失败、下一次试什么 | [Experiments](docs/experiments/README.md)；[R01 ledger](docs/experiments/R01-connection.md) |
| 瑞幸接入有哪些未知 | [瑞幸接入调研](docs/research/luckin-integration.md) |
| 平台整体怎样组成、管理个人环境和扩容 | [整体系统架构](docs/design/system-architecture.md) |
| 瑞幸 v0.1 怎样实现 | [业务技术设计与架构图](docs/design/technical-design.md#system-architecture) |
| 怎样处理安全 | [安全设计](docs/design/security-design.md) |
| 为什么选择当前底座 | [ADR 0001](docs/decisions/0001-agent-foundation.md) |
| 实际验证过什么 | [验证记录](docs/delivery/validation-log.md) |
| Muse 的整体架构怎样组织 | [Muse 架构研究](docs/research/meta-muse-architecture.md) |
| Muse / Instinct 产品与集成路径 | [参考产品调研](docs/research/reference-products.md) |
| 开源候选如何比较 | [Repo 评估](docs/research/repo-evaluation.md) |

## 下一项任务

**L01已完成；下一工作包为L02单用户真实连接与只读，本轮未开始。** 下方专项记录保留现有证据及历史安排；当前顺序以 [Implementation Plan](docs/delivery/implementation-plan.md) 顶部为准。

C01已完成且保留。M1本轮最小云demo已交付，可[亲手操作验收](docs/delivery/runtime-m1.md)；具体修改、实际可核实费用和回退均已记录。VM01已补齐独立VM和目录报价证据，原M1浏览器、memory等其余gate仍未通过。见[当前计划](docs/delivery/implementation-plan.md)。

### 瑞幸工作线的下一步（保留）

下一步：优先 R01-E03 真实 cloud + 手机连接。单用户远端部署包与 Linux 容器合成检查已通过；真实ECS私有部署及云端合成检查已通过；用户已砍掉VPN接入并确认仅开放80/443，受鉴权保护的HTTPS入口、当前Android手机官方登录和真实门店只读已通过，已完成断开清理；继续补账号归属、官方撤销、托管许可与独立用户证据。见 [执行记录](docs/delivery/connection-r01-e03.md) 和 [部署说明](scripts/connection/cloud/README.md)。D02 保持待开始。

R01：验证瑞幸首次账号连接。手动 Token 路线已因不满足 P02 而搁置；当前试验隔离云浏览器登录与安全凭证交接。逐次结果见 [R01 Experiment Ledger](docs/experiments/R01-connection.md)。

D01 的本地底座与 mock smoke 已通过。D02 需在固定版本上检查双用户、memory、MCP 凭证和 approval。开始真实消费之前完成订单确认、防重复提交和用户隔离。

## 文档职责与规则

| 文档区域 | 负责回答 | 不负责 |
| --- | --- | --- |
| [Product](docs/product/README.md) | 为什么做、交付什么、如何验收 | 技术路线与执行进度 |
| [Experiments](docs/experiments/README.md) | 正在验证什么、怎样判定、失败后试什么 | 改写需求或宣布正式架构 |
| [Research](docs/research/README.md) | 外部事实、来源与证据边界 | 替项目做路线决策 |
| [Decisions / ADR](docs/decisions/README.md) | 为什么选择当前路线、放弃了哪些候选 | 逐次试验流水与实现完成度 |
| [Design](docs/design/README.md) | 当前目标系统准备怎样实现和保护 | 产品验收与运行证据 |
| [Delivery](docs/delivery/README.md) | 现在做到哪里、实际通过了什么 | 覆盖失败历史或改变验收口径 |

- 单次 experiment 使用「计划中 / 进行中 / 通过 / 失败 / 证据不足」；路线另用「候选 / 采用 / 继续验证 / 搁置 / 拒绝」。Delivery task 使用「待开始 / 进行中 / 阻塞 / 待验证 / 已完成」。
- 讨论产生变化时，更新对应主文档并用链接连接上下游；避免复制同一事实。失败记录追加保留，不改写成后来的成功路线。
- 外部资料保留链接、核查日期、证据范围；代码能力必须在选定 commit/tag 上复核。
- 文档与版本历史不得包含真实 Token、验证码、支付链接、取餐码、手机号或精确位置。

## 代码位置与版本管理

当前项目已初始化 Git 并上传 private GitHub repository，app/ 保存聊天部署配置与适配代码。D01 的 work/LibreChat/ 保留独立 shallow clone 与固定 tag，由父级仓库忽略，未修改上游 tracked 文件；正式 fork/import 方式仍待后续决策，保留上游历史。
