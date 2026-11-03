# Personal Agent

中国版 Meta Muse：一个长期记住用户、代表用户把真实事务推进到完成的 Personal Agent。开发名称 Personal Agent；目录 personal-agent。

代码仓库：[mclin082-alt/personal-agent](https://github.com/mclin082-alt/personal-agent)（private）。GitHub 上传范围与云端接手说明见 [GitHub 交付](docs/delivery/github-handoff.md)。

## 先读这个

**[项目地图](docs/project-map.md)**：项目经历的六个阶段、每个阶段的结论、现在真实可用的资产、云资源，以及**尚未决定的方向问题**。第一次接手或忘了来龙去脉时，从这里开始。

## 当前状态（2026-11-03）

- **产品方向待重审。** 正式验收基线仍是 [PRD v0.1](docs/product/prd-v0.1.md)（瑞幸：本人取餐 → 朋友独立取餐），但之后的讨论转向大学生事务与共享 control plane（[Task Catalog V0.2](docs/product/discovery/task-catalog-v0.2.md)、[Strategy Brief](docs/product/Personal%20Agent%20for%20China%20Product%20and%20Technical%20Strategy%20Brief.md)）。需要你决定的问题见 [项目地图 §4](docs/project-map.md#4-目前悬而未决需要你决定的事)。
- **最近的工作：** Hermes 本地验证 E01–E07（继续验证、未采用）；本人云端 Hermes 网页可用，iCloud / 微信连接未完成；[ADR 0008](docs/decisions/0008-repo-lark-boundary.md)（Repo / Lark 分工）为 Proposed。
- **任务明细：** [Implementation Plan](docs/delivery/implementation-plan.md)。历次进度原文：[Status Log](docs/delivery/status-log.md)。

## 从这里开始

| 想知道什么 | 阅读 |
| --- | --- |
| 我在做什么、走过哪些阶段、现在停在哪里 | [项目地图](docs/project-map.md) |
| 产品长期做什么 | [产品愿景](docs/product/vision.md) |
| v0.1 正式验收什么（瑞幸） | [PRD v0.1](docs/product/prd-v0.1.md) |
| 学生方向的候选任务与成功标准 | [Task Catalog V0.2](docs/product/discovery/task-catalog-v0.2.md) |
| 外部 AI 讨论得到的战略建议（草稿） | [Strategy Brief](docs/product/Personal%20Agent%20for%20China%20Product%20and%20Technical%20Strategy%20Brief.md) |
| 任务状态、做了什么、还剩什么 | [Implementation Plan](docs/delivery/implementation-plan.md) |
| 某个方案试过什么、为什么失败 | [Experiments](docs/experiments/README.md) |
| 平台整体架构（每用户环境版本） | [System Architecture](docs/design/system-architecture.md) |
| 瑞幸 v0.1 怎样实现 | [技术设计](docs/design/technical-design.md) |
| 怎样处理安全 | [安全设计](docs/design/security-design.md) |
| Muse 的架构与参考产品 | [Muse 架构研究](docs/research/meta-muse-architecture.md)、[参考产品](docs/research/reference-products.md) |
| 为什么做了每个选择 | [Decisions / ADR](docs/decisions/README.md) |
| 实际验证过什么 | [验证记录](docs/delivery/validation-log.md) |
| 每个 scripts 目录属于哪个阶段 | [scripts/README](scripts/README.md) |

## 项目目录

```text
personal-agent/
├── README.md                 # 入口：一句话目标、当前状态、导航
├── AGENTS.md                 # 给 coding agent 的协作规则
├── docs/
│   ├── project-map.md        # 阶段、资产、待决问题、编号速查
│   ├── product/              # 愿景、PRD v0.1、C01 里程碑、Strategy Brief；discovery/ 为学生方向原稿
│   ├── experiments/          # 各路线 ledger：R01、C01、M0、M1、VM01、L01、LIA、Hermes
│   ├── research/             # 外部事实：瑞幸、Muse、候选 repo、云与成本
│   ├── decisions/            # ADR 0001–0008
│   ├── design/               # System Architecture、技术 / 安全设计、task contract、复用方案
│   └── delivery/             # Implementation Plan、Status Log、Validation Log、各任务交付记录
├── app/chat/                 # C01 云端聊天部署配置与验收脚本
└── scripts/                  # 各阶段实验与部署脚本，见 scripts/README.md
```

被 `.gitignore` 排除、只在原开发机上的：`work/`（上游源码 clone）、`private/`、`docs/delivery/evidence/`（脱敏原始证据）。

AGENTS.md 面向参与开发的 coding agent。接手项目时先读 AGENTS.md，再按其指引阅读本文件、项目地图、PRD 和实施计划。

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
