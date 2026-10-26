# Personal Agent

 an Agent That Can Actually get things done for you. 第一阶段以瑞幸咖啡到店自取为验证场景。

开发名称：Personal Agent；目录：personal-agent；目标版本：v0.1。

代码仓库：[mclin082-alt/personal-agent](https://github.com/mclin082-alt/personal-agent)（private）。GitHub 上传范围与云端接手说明见 [GitHub 交付](docs/delivery/github-handoff.md)。

## 当前状态

2026-10-26 M1本轮最小云链路已完成：用户明确授权后，ChatUI → 共享ECS独立Runtime → 原会话结果 / 实际下载通过；关网页后台继续、匿名 / 错用户拒绝、基本执行隔离和C01保留通过。真实千问4次调用生成50元合成报告，demo保持在线。每用户独立VM、原M1阶段其余gate及完整Runtime最终选型仍未验证。见[M1交付与操作入口](docs/delivery/runtime-m1.md)、[M1 experiment与首次DNS失败](docs/experiments/M1-runtime.md)。下方为此前记录。

2026-10-26 本轮更新：M0-A位置文档完成；M0-B必要本地实验5组通过，采用LibreChat交互层 + 独立LangGraph JS runtime。真实千问4次调用完成3步工具与文件产物，基本鉴权 / 执行隔离和已完成结果重启恢复通过；费用模型与M1清单已交付。目标个人云VM、当前账号具体报价仍待验证，M0整体未关闭。见[M0交付](docs/delivery/runtime-m0.md)、[ADR 0002](docs/decisions/0002-independent-runtime.md)、[当前计划](docs/delivery/implementation-plan.md)。现有C01账号 / 历史及ECS未修改；下方“下一步联网搜索”为此前安排。

2026-10-26：C01 最基础云端多用户 Chatbot 已完成。发起者与朋友分别使用自己的账号完成真实千问聊天；朋友在真实手机上完成注册、登录、聊天并看到自己的 Chat History。云端 HTTPS、账号隔离、刷新与 API / Mongo 重启恢复均有证据。下一阶段是联网搜索。[执行记录](docs/delivery/cloud-chat-c01.md)。下方瑞幸进度保留为对应业务线历史。

2026-10-25：D01 已完成：LibreChat v0.8.8（上游 Pre-release）源码与官方镜像已固定，本地注册、登录、mock 聊天、刷新与重启恢复通过。访问 <http://localhost:3080>；复现和限制见 [D01 记录](docs/delivery/foundation-d01.md)。R01-E02 手动 Token 路线未通过 P02；R01-E03 已通过本地真实登录、自动 Token 交接与 MCP 协议检查，单用户远端部署包与本机 Linux 容器合成链路已通过，真实ECS私有部署与云端合成检查已通过；本次Android手机真实登录、自动交接、关闭context后的有效凭证门店只读已通过；断开删除凭证及退出清理已验证，账号归属仍待验证，见 [执行记录](docs/delivery/connection-r01-e03.md)。D02 待开始；真实模型调用、朋友独立连接与订单尚未验证。

第一阶段终点：项目发起者先完成一次真实取餐；一位朋友再使用自己的账号，从首次登录和连接服务开始，独立完成一次真实取餐。朋友无需接触 Token、配置文件或命令行。

## 系统设计

查看 [Personal Agent 整体系统架构](docs/design/system-architecture.md)，了解最小完整平台、1,000 注册用户 / 20 并发环境目标、个人环境生命周期和扩容路径。当前为架构草案，容量尚未验证，具体部署与技术路线待选型。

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
│   │   ├── system-architecture.md    # 平台整体架构草案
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

C01已完成且保留。M1本轮最小云demo已交付，可[亲手操作验收](docs/delivery/runtime-m1.md)；具体修改、实际可核实费用和回退均已记录。M0-B云VM与正常报价、原M1阶段其余gate仍未通过。见[当前计划](docs/delivery/implementation-plan.md)。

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
