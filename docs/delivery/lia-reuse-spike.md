# LIA 原版本地验证

日期：2026-10-29；任务状态：**待验证**。本轮可独立执行的本地检查已完成；缺模型配置等条件，G1–G5 整体尚未通过。LIA 路线继续验证，未采用。

## E04 最新结论 · 2026-10-30

**当前 LIA＋Qwen 组合建任务仍失败，建议暂停继续适配。** 权限阻断已解除；两条真实指令分别遇到“选外部 Tasks 工具但未连接”和“内置 workboard 反复追问工具不存在的参数”。两次后台均无新增任务。只有Qwen已配置，未做其他模型对照，因此不泛化到全部LIA安装。

已做局部失败保护：解析失败时直接返回现有错误提示，阻止自由回复声称成功。13项不调用模型的检查与语法编译通过；上游 lint/unit 命令因缺task未运行成功。补丁保存在 [failure guard](../../scripts/lia-reuse/e04-failure-guard.patch)，checkout和当前容器已修改，镜像未重建；完整业务验收未通过。

本轮16次模型请求记录，输入67,362 / 输出3,569 token。剩余预算不足以覆盖下一条完整流程，停止付费重试。详细证据、修复边界和检查限制见 [E04 ledger](../experiments/LIA-reuse.md)。

## E04 静态诊断 · 2026-10-30

已在固定源码确认：任务解析异常被转成普通聊天，极低置信度仍进入自由回复，和 E03 的“实际零任务却声称成功”证据吻合。Qwen 当前依赖提示词约束 JSON 输出；是否需要调整模型输出方式仍待对照验证。

Docker 隔离服务运行正常。本机 HTTP 验收命令被审批拒绝，未进行新模型调用、源码修改或新的功能验收；G3保持失败。完整条件、停止边界和阻断见 [E04 ledger](../experiments/LIA-reuse.md#lia-e04--建任务链路静态诊断2026-10-30)。

## E03 最新状态 · 2026-10-30

**Qwen 已连通，但自然语言任务验收失败。** 更新 key 后真实回复“连接成功”。“记偏好+建作业”连续两次进入无效澄清；单独建作业时，模型说已创建，但后台 E03 任务数为 0。日志显示 QueryAnalysisOutput 缺字段 → router confidence=0 降为普通聊天 → 回复宣称已完成。没有以 API 手动补建任务来制造通过。

本次仅配置适配：六个原 OpenAI 槽位改为 Qwen，before/after 保留在 ignored evidence/e03-model-slot-changes.json；源码未改。结论限当前模型/配置组合。G3 当前为**失败**，G4 因缺 Gemini embeddings 仍未验证。17 条非零 token usage 请求记录，输入 74,173 / 输出 4,008；界面 0 费用不代表供应商实际免费。当前阶段 A 未通过，LIA 未采用。

下一步应处理“解析/执行失败却宣称完成”，再重验自然语言任务；memory 还需有效 embeddings 配置。下方为此前 E01/E02 历史快照。

## E02 最新状态 · 2026-10-30

用户已在本地页面保存 Qwen key；实际美国区/中国区调用均为 HTTP 401 / invalid_api_key，尚未得到真实模型回答。容器内格式检查无首尾空白/引号、非 Coding Plan 前缀，未输出明文。当前保留中国区 `QWEN_BASE_URL` 环境配置，源码未改。需要用户在本地配置页更换该区域有效 key；之前 G1 与基础子检查证据保留，G3/G4 仍未验证。以下 provider key 为 0 等统计是 E01 当时快照。

## 可以直接查看的结果

本地入口：[LIA 中文页面](http://localhost:3090/zh)。前后端、PostgreSQL、Redis、本地合成邮件接收器保持运行；仅本机可访问，不启动云资源。真实浏览器登录后，首页可见作业、提醒，关页后提醒进入原账号聊天，正常重启后仍可见。

![重启后原账号的提醒](evidence/lia-reuse/final-reminders.jpg)

固定上游：`jgouviergmail/LIA-Assistant`，tag `v4.1.0`，commit `b32961fc98b7dbed89b372a8a92c2b3e889a963d`，本地 `work/LIA-Assistant/`。源码 tracked diff 为空；官方 LICENSE 标 AGPL-3.0。未建立 fork / 新 ADR。

## 五项验收的实际边界

| Gate | 状态 | 已实测 | 剩余条件 |
| --- | --- | --- | --- |
| G1 可复现启动 | 通过 | 固定源码、干净随机配置构建启动、数据库迁移；Web/API 可用；API/Web/PostgreSQL/Redis 正常重启；两账号会话、稳定 ID、任务、改过的记忆和待触发提醒保留 | 结论限本机配置，使用了独立 build/environment overlay；云端和另一台机器未测 |
| G2 两账号隔离 | 未验证 | 真实 A/B 注册登录；B/匿名对 A 的 memory、任务、附件读改删均拒绝；提醒改删拒绝；伪造 task/chat owner 拒绝；B 看不到 A 提醒；退出后私有访问 401 | 真实服务连接凭证、搜索/完整后台产物归属未逐项覆盖；完整 G2 不关闭 |
| G3 理解和持久事务 | 失败（E03 更新） | 显式 API 创建作业、截止时间保存、重启可查；页面可见 | 自然语言请求实际返回模型配置错误；理解文字/图片/PDF、歧义追问和通知去重未验证 |
| G4 Memory | 未验证 | API 保存、修改、重启保留、删除生效；B 不可读取；测试数据已删 | 没有模型与 Gemini embeddings 配置，跨聊天真实 recall 未验证 |
| G5 后台提醒 | 未验证 | 实际后台调度与聊天归档、取消、改期、正常重启保留；三个有效提醒各一次；原时间未提前出现改期提醒 | 仅产品内聊天归档，手机系统 push / 外部渠道未配置；服务停机期间到期的补发路径未测 |

G5 实测：关页提醒延迟 **8.23 秒**；改期提醒延迟 **35.39 秒**；到期前重启后的提醒延迟 **35.76 秒**，均在 60 秒窗口内。已取消提醒未出现，未观察到重复。截图中的自然语言作业消息只证明请求/历史存在，**不代表模型已理解或自动创建作业**；作业由验收 API 显式录入。

## 环境适配与失败保留

- 官方 `install.sh` 只接受 Linux host，本机 macOS 使用官方手动 Compose 路径。
- 原版 build 遇到 Docker 静态代理对 Debian 默认源的 500/EOF；显式代理和默认 HTTPS 重试仍失败。独立 API Dockerfile 副本将 Debian/PyPI 下载改为可连接的 HTTPS mirror，保留依赖锁与 hash 检查。
- 前端默认构建 heap 约 2 GiB，在 TypeScript 阶段 OOM；独立副本将构建期 heap 调为 4 GiB，重新构建通过，未跳过 TypeScript。
- 后端 odfpy 隔离构建依赖一次 SSL EOF；切换可连接镜像后全部依赖与镜像构建成功。
- 验收输入曾用 `zh`，后端要求 `zh-CN`，收到 422 后修正；B 无聊天时返回 404，初版脚本误要求 200，修正为接受“无本人会话”后复查通过。失败记录保留。
- 发现验收报告并行写入可能覆盖，改为文件锁下追加；实际模型错误另存独立证据，并重新登记，未以重跑覆盖旧业务结果。

运行差异：独立 project/container/image 名；Web 3090 / API 8090 / capture 8026 仅 loopback；DB 不发布 host port；API 单 worker、3 GiB memory limit；DB 1 GiB / shared_buffers 256 MiB。原有其他项目容器未改动。

## 模型与费用边界

当前 provider key 数据库记录为 0。真实聊天链路的 SSE 返回中文错误：模型提供商拒绝连接，需检查密钥/模型权限。未用 mock 代替模型，也未从旧项目复制真实凭证。

数据库有 4 条 token usage 记录，输入、输出 token 及 USD 计费合计均为 0；usage row 不等于真实模型调用。没有新增云资源或实际消费订单。完整模型能力和实际使用成本未验收。

## 复现、证据与下一步

复现及停止/继续入口：[scripts/lia-reuse/README.md](../../scripts/lia-reuse/README.md)。`prepare.py` 生成私有环境与独立 build 副本，保留已有 `.env`。密码/cookies 随机生成后仅存在 ignored 私有目录，不写报告。

原始脱敏证据：ignored `evidence/lia-reuse/` 中的 `environment.json`、build diff、`api-checks.json`、`summary.json`、`usage-summary.txt`、`chat-provider-error.json` 和截图。按 check 名取最新结果，**67 项基础检查通过、1 项模型前置条件未满足；无未解决的基础检查失败**。这些是子检查，不能换算成五个完整 gate 通过。

后续从模型配置继续：已以本地合成 operator admin 打开[模型配置页](http://localhost:3090/zh/dashboard/settings?section=admin-llm-config)，可在页面填写有效 provider keys 和对应模型；实际当前 UI 的主要聊天/规划槽位使用 Qwen，部分槽位使用 OpenAI，memory semantic embeddings 还需 Gemini。官方自托管指南提到 DeepSeek/OpenAI，与该 commit 的实际默认槽位存在差异；后续以固定版本实际配置为准。随后补 G3/G4、完整 G2 与 G5。真实服务连接或手机 push 由对应用户配置自己的账号；本轮未验证。模型密钥不通过聊天提交。

实验：[LIA ledger](../experiments/LIA-reuse.md)。本轮未运行上游全量 unit/e2e suite；执行了前端完整生产构建/TypeScript、后端固定依赖构建、真实数据库迁移、focused HTTP acceptance 和实际浏览器检查。
