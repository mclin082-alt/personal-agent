# LIA 开源复用实验

## LIA-E01 · 原版本地运行与核心能力

- 日期：2026-10-29；负责人：Codex；状态：证据不足；路线处置：继续验证。
- 关联：[复用方案](../design/platform/open-source-reuse-plan.md)、[交付记录](../delivery/lia-reuse-spike.md)。
- Hypothesis：固定版本 LIA 原版通过本地配置即可运行，并提供可复用的双账号隔离、持久事务、跨聊天 memory 和后台提醒。
- 成功条件：按方案 G1–G5 逐项实际验证；UI 与 API 证据对应；修改、取消、重启和跨用户访问有明确结果。
- 停止条件：需要重写核心账号/任务系统、发生越权、环境无法满足或缺必须凭证时，停止相关路径并保留结果；独立检查继续。
- 投入边界：首轮约 4 小时有效工程投入；仅本地隔离 checkout/容器，不启动云资源、不发送给真实联系人；不复用既有真实用户凭证。真实模型首轮预算上限 20 次请求，仅在有明确可用授权配置时使用；缺凭证则真实模型相关项未验证。提醒优先使用产品内通知，外部渠道须另有授权。
- 计划：固定 commit，读取适用协作规则和部署指南；检查环境与端口；原版启动；两个合成账号验证 G1–G5；保存脱敏结果并同步交付/计划/validation-log。

### 执行记录

- 固定上游 v4.1.0 / `b32961fc98b7dbed89b372a8a92c2b3e889a963d`，独立 checkout `work/LIA-Assistant/`；已阅读根 AGENTS 与官方部署指南。LICENSE 文件标 AGPL-3.0。
- Docker Desktop 启动前服务不可连接，启动后可用；Docker 29.7.2 / Compose 5.5.1，Linux arm64，分配约 8 GiB 内存。原有容器保留。
- 官方 install.sh 只接受 Linux host；本机 macOS 使用官方手动 Compose 路径，并记录环境 overlay。
- 原版构建失败：本机 Docker 静态代理无法访问 Debian 默认源（500/EOF）；显式代理重试仍失败。HTTPS 默认源同样 EOF；公开 HTTPS 镜像源连通性检查成功。
- 独立 Dockerfile 副本仅修改系统/软件包下载源，保留原锁文件和 hash 校验；前端默认 2 GiB Node heap 在 TypeScript 阶段 OOM，独立副本改构建期 heap 4 GiB 后该阶段通过。上游 tracked 文件未修改。后端首轮依赖安装在 odfpy 的隔离构建依赖下载遇到 SSL EOF，现重试可连接镜像。
- `.env` 随机生成本地 secrets，权限 0600，未配置真实 provider key；仅 loopback 暴露 Web 3090 / API 8090 / 合成邮件读取 8026。数据库不发布 host 端口；不挂 Docker socket。
- 邮件由专用本地 SMTP capture 接收，仅合成 example.org 地址，绝不转发；用于验证注册/激活步骤。前一轮启动命令在权限确认处被拒，未执行；2026-10-29 用户重新授权继续且环境改为无交互审批后，已启动独立数据库/缓存/capture。
- 本轮尚在构建，G1–G5 均未完成，不把编译成功当功能验收。

### 运行与基础检查进展

- 独立副本构建成功，前后端镜像已保留；core services 和本地 SMTP capture 运行。首次空数据库迁移与 `/ready` 的 PostgreSQL/Redis 检查通过。
- 测试脚本最初用 `zh` 注册收到 422；后端契约要求 `zh-CN`，修正验收输入后 A/B 注册成功，保留最初失败记录。两人均通过合成邮件验证、上游 admin 启用和真实登录。真实邮件投递与无管理员参与的朋友注册未验证。
- 通过实际 HTTP 验证记忆和任务 CRUD 归属、附件上传/归属、匿名拒绝、伪造 task/chat owner 拒绝；记忆修改通过。
- 实际浏览器登录 A，首页可见作业和提醒；页面关闭后第一条提醒进入 A 的聊天归档，重启后重新打开可见。截图和 API 结果在 evidence/lia-reuse。
- 本机前后端/API/PostgreSQL/Redis 正常重启，A/B 服务器会话、owner ID 和剩余提醒保留。其余提醒到期验收进行中。
- 真实自然语言请求已经送入原版聊天链路，SSE 返回中文模型配置错误：缺失/无效/模型权限不足；本环境实际未配置 provider key。未替换模型为 mock；理解作业与跨聊天 recall 保留未验证。数据库暂有 4 条 token usage 记录，合计输入/输出 token 和计费均为 0；不能用 usage row 数当模型调用数。

### 本轮结论

- 本地构建/运行及可独立检查完成，G1 通过。G2/G4/G5 只覆盖部分子项，G3 受模型配置阻断；详细矩阵见交付记录，完整 G1–G5 未通过。
- 67 项基础子检查最新结果通过；实际模型错误单列未验证。A 的修改/删除、重启保留、隔离和 logout 均有 HTTP 证据。三条提醒各归档一次，延迟 8.23/35.39/35.76 秒；取消项为 0 条。实际浏览器重开原账号可见提醒。
- 测试脚本一度将 B 无本人会话的 404 误判为失败，修正验收期望后复查；并行报告写入缺锁导致单条模型检查记录可能被覆盖，已加文件锁/原子写并依据独立 SSE 证据重新登记。失败和修正均保留，不修改产品源码来迎合测试。
- 路线处置继续验证，无 ADR 采用结论。下一轮需有效模型配置，补自然语言理解与跨聊天召回，并补连接隔离、手机 push、服务停机到期等缺口。

## LIA-E02 · 已配置 Qwen 后的真实模型验证

- 日期：2026-10-29 开始，2026-10-30 更新；状态：证据不足；路线处置：继续验证。用户在本地配置 Qwen 后要求检查并继续；密钥明文不进入聊天或报告。
- Hypothesis：现有 Qwen 配置可让原版聊天真实回答，并在有限配置适配后验证自然语言事务与 memory。
- 成功条件：真实回答、可核对工具/存储结果；跨聊天 recall 不以历史上下文代替。
- 停止条件：密钥/模型不可用、仍缺必须 provider、需改核心实现、超出投入/调用边界时保留缺口；不以 mock 替代。
- 投入边界：本轮最多 20 次可计费模型请求，先做一次最小回答；仅两个合成账号/虚构作业，不接真实服务、不发外部消息。若需调整模型槽位，只用原版管理 API、记录前值与回退，不改源码。

- 首次 E02 integrated chat：Qwen query_analyzer/response 均 AuthenticationError 401 / invalid_api_key；OpenAI 槽位同样认证失败。未读取实际 key。固定源码 adapter 默认美国区，`.env.prod.example` 提供中国区地址；本轮用环境配置切至中国区后复测。先前“密钥已保存”不代表有效。

- E02 实际结果：默认美国区和配置中国区的 integrated chat 均返回中文认证错误；日志中 Qwen query_analyzer / response 为 AuthenticationError、HTTP 401、invalid_api_key。OpenAI 槽位尚无有效配置。模型能力继续未验证，不把“已保存”当作“可用”。
- 本地容器内仅做格式布尔检查：不是 Coding Plan 前缀，无首尾空白/引号；密钥值未输出。官方接口类型说明核查：[阿里云 Coding Plan](https://help.aliyun.com/en/model-studio/coding-plan)；普通百炼与 Coding Plan key/endpoint 不互通。没有尝试将该 key 发给其他供应商。
- 环境当前保留 `QWEN_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1`，依上游 `.env.prod.example` 的中国区配置。恢复默认时删除此环境变量并 recreate 本项 API 容器。
- 切区期间有一次过早探测 HTTP 500，随后等 `/ready` 成功后才重测；未作为模型结果。
- 下一步需要在已打开的本地页面更换当前区域有效 Qwen key；之后再处理缺失的 OpenAI 槽位/替换配置。无成功真实模型回答，不继续发作业与 memory 测试。

## LIA-E03 · 用户更新密钥后的有限真实测试（2026-10-30）

- 状态：失败（自然语言任务验收）；路线处置：继续验证。沿用 E02 的成功/停止条件；保留 E02 401，不改写为成功。
- 用户在本地更新 Qwen key 后要求继续，读取到更新时间变化，未输出密钥。中国区 integrated chat 已真实回复“连接成功”，26.68 秒，合计输入 16,352 / 输出 375 token。
- 本轮最多 20 次可计费请求；当前最小回答消耗 2 次成功模型请求。只测试合成作业和偏好；不发送外部消息。必要 OpenAI 槽位以原版管理 API 改为 Qwen，保留原 override 与回退。Gemini embeddings 尚无 key，跨聊天 semantic recall 可能仍受阻。
- 费用：运行时单价记录可能缺 Qwen，因此显示 0 不能当作免费，保留 token 和 provider 实际计费边界。

### E03 实际结果与边界

- 通过：用户更新 key 后，中国区真实回答“连接成功”；真实请求/响应 token 有记录，认证问题已解除。
- 配置适配：只通过原版 admin API 将 semantic_pivot、semantic_validator、memory_extraction、memory_reference_extraction、memory_reference_resolution、hitl_classifier 六项由 OpenAI 改到 qwen3.5-plus，保留原 override 和每项 HTTP 200 结果于 e03-model-slot-changes.json。没有修改源码、削弱校验或代建测试任务。
- 失败一：B 的“记偏好+建作业”请求在 semantic validator 报缺少记忆步骤；用户式澄清“先只建作业”后再次因“未处理暂不记偏好/确认展示约束”被澄清，两次均未创建任务。内部计划校验文本直接暴露给用户。
- 失败二：A 单项自然语言建作业请求，在 QueryAnalysisOutput 缺 intent/english_query/reasoning 字段时，被 router 以 confidence=0 降级 conversation → response。模型却回复“已在工作看板上就位”。后台实际列表核对 A/B 的 E03 任务均为 0；A 仅保留 E01 的显式 API fixture。G3 标失败，不能以文字成功或手动补写 DB 代替。
- 根因证据范围：日志已定位 structured output 验证失败及错误降级；尚未证明底层模型/适配器/提示词各自责任，不能泛化为所有模型组合或所有 LIA 安装都失败。当前测试组合为原版源码 + 中国区 Qwen + 六项模型配置适配。
- Memory：Gemini embeddings key 仍缺，日志为 GoogleGenerativeAIEmbeddings API key required；跨聊天 recall 未验证。原 E01 memory CRUD 证据保留，不冒充召回通过。
- 本轮观察到 17 条非零 token usage 请求记录，共输入 74,173 / 输出 4,008 token；未突破 20 次首轮边界，暂不继续付费尝试。单价记录未完善，界面 0 不能证明真实费用为 0。
- 保留失败状态与源码，无 ADR 采用结论。后续具体工作是修复/验证 structured output 失败后的行为及成功声明依据，或换模型组合进行新的对照；同时补 Gemini 后再验 memory。本轮验证已形成负面结论，不将其写成通过。


## LIA-E04 · 建任务链路静态诊断（2026-10-30）

- 状态：证据不足；路线处置：继续验证。用户授权按对话中的诊断/验收方案执行。
- Hypothesis：当前失败能通过配置或局部修复解决，无需重写任务系统。
- 成功条件：三次明确任务真正保存、截止时间正确且无额外任务；重新登录可查；含糊输入追问；失败不声称完成；重复输入识别或确认。
- 停止条件与投入：最多半天有效投入、20次可计费请求；需重写核心流程则停止；缺对照凭证时保留对照缺口。
- 已执行：重新读取固定版本协作规则、模型适配、任务理解与路由代码；Docker 服务状态检查通过，隔离 API/Web/DB/Redis 均运行。
- 确认问题：`query_analyzer_service.py` 的异常捕获将解析失败转换为 intent=conversation、confidence=0；`graph.py` 对极低置信度直接路由至 response。结合 E03 的零任务记录和成功回复，确认失败后进入自由回复的路径存在，未把操作成功绑定到实际执行结果。
- 模型适配边界：固定版本明确将 Qwen 的原生结构化输出支持标为 False；`structured_output.py` 通过附加 JSON schema 指令约束输出，但实际直接调用 ainvoke，没有绑定 response_format。该方式依赖模型遵守文本要求；尚未验证这是 E03 缺字段的唯一原因，也不能直接断言换模式就能修好。
- 阻断：本机 HTTP 验收的提权命令被审批拒绝，工具只返回 rejected by user，未提供进一步理由。该整条命令未执行；其中拟写入的脚本/实验记录也未落盘。本条记录随后通过普通 workspace 写入保存。未通过其他通道绕过拒绝。
- 本轮新增模型调用0；未修改产品源码或配置，未运行新功能验收/上游测试。G3保持失败；完整成功条件均未重验。
- 下一步：允许本机 HTTP 测试后，先检查已配置 provider 状态（只保留名称/布尔值），再用单条明确任务复现并核对真实存储。优先修复解析失败后误报成功，再评估模型适配；修复必须覆盖失败行为和成功创建行为，不能仅调整回复措辞宣布通过。


### E04 · 权限开放后的实际执行与结论

- 用户明确开放权限后恢复执行，前述审批阻断已解除。状态：失败（当前配置下的自然语言建任务）；路线处置：搁置当前组合，保留 LIA 候选，未采用。
- 只检查 provider 状态，不读取明文密钥：仅 Qwen 已配置，OpenAI/DeepSeek/Gemini 等未配置，因此未做其他 provider 对照。不能据此认定所有 LIA 模型组合均失败。
- 第一次真实指令：“创建任务：高数第4章 E04-1，2026年11月6日23:59前提交PDF，按北京时间。”30.05秒返回，理解成功，选中外部 `create_task_tool`，实际因没有 Tasks connector 失败；回复明确失败。后台无新增工作看板卡片。
- 第二次明确要求内置 workboard、分配给本人、不使用外部 Tasks。50.18秒返回，识别 ticket，但 planner/validator 连续三轮后要求 board_id/workboard 参数。读取 `WorkboardCreateInput` 确认该工具输入没有这两个参数；这是无效澄清。仍无新增卡片，未自动代建。
- 原始响应、前后真实列表保存 ignored `e04-baseline.json`、`e04-workboard.json`。本轮统计16条模型请求记录，输入67,362、输出3,569 token。单次聊天可能多次调用模型；剩余4次预算不足以覆盖下一条完整链路，故停止付费重试。费用以供应商结算为准。
- 局部修复：分析结果含 error 时走现有 error intelligence；response 识别该失败并直接返回现有本地化错误消息，不调用回复模型。修复限“解析失败后误报成功”，不代表任意工具执行失败均已覆盖，也不解决工具选择与无效追问。
- 可复现补丁：`scripts/lia-reuse/e04-failure-guard.patch`，对应固定上游 commit；修改两个上游源码文件共18行。补丁源文件已复制进本地 API 容器；镜像尚未重建，recreate 会丢失容器内修改，重新构建前应在固定 checkout 应用补丁。
- 不调用模型的检查：`e04-offline-test.py` 在运行容器中通过13项（6种语言×对象/序列化失败状态、有效普通聊天继续原路径）；compileall通过。测试首次因 Python 包导出同名函数导致 import 指向函数而失败，改用 importlib 后通过。容器 /tmp 复制路径不可见，改到 /app 后执行；失败保留。
- 检查限制：`task lint`、`task test:backend:unit:fast` 均 exit127（host无task）；运行镜像无pytest/ruff，未执行上游全量门槛。13项定向检查不能替代完整回归。未重验三次成功创建、重新登录恢复、含糊输入和去重，因此G3仍失败。
- 结论：当前组合已有多个关键阻碍，先暂停继续适配，避免在“少量修改复用”的假设下持续扩修。若以后获得原项目推荐 provider 的合法配置，可另开有预算的对照实验；本轮不索取凭证、不换用其他项目凭证。

- 重启验证：仅重启隔离API；首次就绪探测遇启动中空响应，随后 `/ready` 返回 ready（Redis/database healthy），Docker healthy。未在启动中误发新业务请求。
