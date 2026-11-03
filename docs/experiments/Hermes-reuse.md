# Hermes 开源复用实验

## H01-E01 · 原版与个人任务最小验证

- 日期：2026-10-30；状态：进行中；路线处置：候选。
- 用户授权：本地验证开源 Hermes Agent。
- Hypothesis：固定版本 Hermes 可通过配置接入现有 Qwen，完成工具执行、跨会话 memory、后台提醒与持久恢复，核心路径无需源码改造。
- 成功条件：原版安装与导入通过；真实模型调用工具生成可核对产物；明确偏好在独立新会话召回；修改/删除 memory；定时任务保存、取消和重启保留；个人环境边界有源码依据。各项分别判断，安装成功不代表产品通过。
- 停止条件：需要重写核心、发生隔离问题、缺模型授权或连通性、预算耗尽时停止对应检查并保留结果。
- 投入边界：本轮本地独立 checkout/venv/home，最多20次真实模型请求；仅合成文件/偏好/任务；无云部署、无真实服务连接、无外部消息。已有 Qwen 配置仅本机进程读取，不写入 prompt/日志/文档或 Git。
- 证据：ignored `docs/delivery/evidence/hermes-reuse/`。

### 首轮实际结果

- 固定源码 commit `92213f976785c3582502d84495cb4e5aad5833c8`，已读根 AGENTS、README、SECURITY 与相关 area 规则。MIT。macOS arm64，PM 安装 Python 3.14.9。
- 原版 bootstrap 的 uv 下载 TLS 失败；从上游声明的官方 mirror 下载同一 artifact，SHA-256 与锁定值一致，手动放入 PM store 后重试，无源码修改。首轮 FFmpeg 下载 503，重试通过；可选 cua-driver 下载503，原版安装仍成功，但 computer-use 不可用。
- Dashboard 原版构建成功，loopback `http://127.0.0.1:9129` 已启动；尚未做浏览器操作验收。
- 两次真实 Qwen 请求（原 ChatUI 配置、LIA 当前 key，型号 qwen3.5-plus）均 HTTP400，provider 返回账户状态错误并指向 overdue-payment，无工具执行；不能据此判断模型能力。未盲重试。
- 独立进程原版 memory add/patch/remove、cron create/update/cancel 与重启保留均通过；另一 HERMES_HOME 不见 A 的数据。这是应用存储分区检查，不能代表对恶意用户的 OS 安全隔离。
- 离线 harness 首次误用已移除的 memory replace，原版正确拒绝；改为官方 patch 后通过，首次失败证据保留。
- no-agent 定时脚本实际到期执行：首轮默认 interpreter 指向不存在的 checkout venv，失败记录保留；显式配置 PM 环境 interpreter 后第二 job 执行成功，last_status=ok；尚未证明自然语言建 cron 或模型提醒投递。
- SECURITY 明确 single-tenant personal agent；生产共享托管仍须 whole-process OS isolation，profile 不替代安全边界。

### H01-E02 · 用户指定免费额度型号

- 用户截图显示 qwen3.8-flash / qwen3.8-27b 各剩1M，且用完即停开启；授权继续改用这些型号验证。先试 qwen3.8-flash，继续沿用首轮20请求总边界。
- Hypothesis：原400与具体型号额度相关，仍有免费额度的型号可调用。
- 成功条件：同 endpoint/key 指定免费额度型号真实回答并完成工具执行。
- 停止条件：免费型号仍账户拒绝则停止模型请求；不关闭用完即停，不自动切换付费型号。
- E02 结果：qwen3.8-flash 同样返回 HTTP400 / Access denied / overdue-payment；0.78秒，工具0次。免费额度显示不能证明账户当前有调用权限；本轮停止继续轮换型号。累计3次真实请求（含首次未计入 counter 的请求），均未获模型回答。
- 当前结论：证据不足；路线继续验证。下一步恢复百炼账户服务状态，或由用户在安全配置界面提供另一可用 provider。不得判 Hermes 执行失败或已通过。

### H01-E02 · 充值后继续（2026-10-30）

- 用户确认已充值并授权重试；沿用 qwen3.8-flash 及原20请求总边界（counter 未包含首条历史请求，硬上限改为19，合计不超过20）。
- 首次重试成功，4.83秒，真实 write_file 产物73字节，实际磁盘内容与合成作业要求一致。相对路径解析到了进程 cwd（项目根），未采用构造参数 cwd 作为写入目录；核对后将本次生成的 report.txt 移入 ignored evidence。后续集成必须显式管理 terminal 工作目录。
- 自然语言 memory 保存成功（5.49秒），USER.md 真实写入；新 Python 进程/新 session 无 conversation history 可准确召回（2.95秒）。自然语言修改学习顺序成功（5.62秒），磁盘快照已保存，另一新进程准确召回修改（2.68秒）。
- 自然语言 cron 首次未成功：API harness 未设置 CLI/gateway presence，check_cronjob_requirements 将 cron 工具排除；模型进行了8次 search_files、耗尽4轮+summary，并明确报告“尚未保存”，未伪报成功。该失败为 harness 接入遗漏，不能归为上游原版 CLI 失败。
- 读取原版 CLI 确认其设置 HERMES_INTERACTIVE=1；在本地合成 probe 设置相同 presence 后做对照，不改源码或 approval policy。
- CLI presence 对照通过：9.94秒，工具经 tool_describe/tool_call 调用，真实 cron store 有唯一任务；时间2026-11-06T20:00:00+08:00、timezone Asia/Shanghai、deliver local 均核对。模型明确提示 gateway 不在线，不承诺一定触发。随后独立进程读取并取消测试提醒，未留下未来执行任务。
- 直接调用原版 memory remove 删除合成偏好，USER.md 空文件已核对。删除后模型 recall 尝试达到总请求硬预算：counter=19 加首次历史请求1，合计20；后续请求在发出前被 harness 拒绝。SDK 将预算异常包装为 APIConnectionError 并触发自动恢复，已终止该 probe。不能把该现象记为 provider 故障或删除后 recall 通过；后续 harness 应使用专用 budget 异常并让 agent 停止。
- Dashboard HTTP200，构建启动通过；未做浏览器/手机交互验收。上游 git status clean；本项目 git diff --check 通过。
- 本轮结论：真实工具文件、跨会话 memory 保存/修改召回、自然语言定时创建通过；memory 删除与 cron 取消在原版工具层通过；完整模型提醒实际投递、删除后的模型召回、自然语言取消、双用户安全隔离与手机体验未验证。H01仍证据不足，路线继续验证，未采用。已完成本轮20请求范围的检查；无需继续付费尝试才能报告这些结论。

## H01-E03 · 正式 gateway、取消/删除与 Web 验证

- 日期：2026-10-30；状态：进行中；路线继续验证。用户要求继续验证。
- Hypothesis：正式 gateway/model 配置可执行模型驱动的到期任务并保留结果；自然语言取消和删除可在新会话核对；Web 可作为手机入口。
- 成功条件：到期任务仅执行一次且有实际本地结果，取消项不执行；memory自然语言删除后新会话不再使用；Web基本聊天/管理可用。
- 投入边界：本轮新预算最多20次上游模型请求，仅qwen3.8-flash；独立本地home/gateway，无外部消息、无云资源、无真实服务。model proxy在可信本机进程持有key并硬限请求，实际key不进入agent工具环境或prompt。
- 停止条件：缺正式gateway必要条件、需要修改核心、模型预算耗尽或隔离异常时保留结果，不冒充验收。

### E03 实际结果

- 正式 gateway 在独立 e03 home 启动，API Server loopback9132健康200；匿名chat请求401。主模型配置指向本机可信proxy，provider key仅proxy内存读取，agent只持有本地placeholder。本轮19次实际上游请求（包含title generation等辅助调用），未触达20上限。
- API自然语言记偏好5.65秒、删除3.90秒；独立session recall 8.77秒明确“没有保存”，磁盘USER.md为空。自然语言删除与新会话不再召回通过；原session历史仍保留，不声称全历史擦除。
- API自然语言建两条90秒后提醒失败：原版不接受in 90s，模型拿到错误后取绝对时间，但达到5轮工具预算；finish_reason=length，hermes.error_code=iteration_budget_exhausted，明确报告未创建，实际store为空。保留失败，不通过补写fixture改成自然语言成功。
- 为独立验证runtime调度链路，直接通过原版create_job建立25秒后的单次fixture（model qwen3.8-flash，deliver local，禁用工具，无外部投递）。17:57:34 gateway自动tick触发，17:57:37完成；实际output md包含H03-KEEP-OK，state completed、last_status ok、repeat.completed=1。计划时刻17:56:52，约45秒后完成，符合本轮观察的60秒tick延迟；配置cron.check_interval=5未改变实际tick，不能宣称5秒精度。
- 第二独立进程tick=0，output仅1份；证明此完成任务未重复，不等于所有崩溃恢复场景去重通过。local delivery在execution ledger显示suppressed，是本地文件保存，无外部消息投递。
- 正式e03 Dashboard9139复用上游构建，浏览器真实发送“只回复H03-WEB-OK”并显示对应模型回答；会话与API会话可见。旧a home未配置正式provider时显示storage_unavailable，换已配置e03 home后可用，保留边界。
- 浏览器390×844检查与截图：可见实际中文输入和模型回答，但metrics提示条占大量空间、terminal字体很小；不能据此验收真实手机输入法/触屏/上传或朋友首次注册。截图e03/web-390.png。
- 自然语言取消、取消后到期不执行、固定绝对时间的自然语言创建复测、gateway restart后任务恢复、安全双用户隔离本轮未执行，继续保留。未修改Hermes上游源码，未运行完整上游套件。

## H01-E04 · 自然语言定时管理与 gateway restart

- 日期：2026-10-30；状态：进行中；路线继续验证。用户明确授权本轮上限30次模型调用（含辅助调用与失败请求）。
- Hypothesis：固定ISO时间输入、足够但有限的工具步骤可完成原版自然语言定时创建和取消；gateway正常重启后未到期任务会执行一次，取消任务不执行。
- 成功条件：自然语言创建两个合成任务的store记录正确；取消指定任务且保留另一任务；正常停止/重启gateway后过期核对keep唯一执行、cancel无执行。若预算允许，再查工具失败如实报告。
- 停止条件：30次上游硬限、核心改造、未知外部副作用或隔离异常。仅本机独立测试home，无外部消息、云资源或真实服务。增加agent最大工具轮次5→8，为E03预算耗尽的配置对照，不修改源码。标题模型升级关闭以减少非业务辅助调用。

### E04 过程记录

- 原版config：agent.max_turns/max_iterations 5→8，关闭auxiliary.title_generation.model_upgrade_enabled；真实凭证仍仅proxy持有，硬限30，计数持久化可跨proxy重启。
- 固定ISO时间2026-10-30T18:05:53+08:00自然语言创建H04-keep/H04-cancel成功（16.12秒，4次模型请求），真实store两项参数均核对；自然语言取消成功（12.12秒），真实H04-cancel删除，H04-keep解析后记录完全未变。
- missing-file请求4.82秒，如实报告File not found；无伪造文件内容。
- 首次SIGTERM停止gateway再启动：健康200、不同PID、未到期keep恢复且cancel未恢复。再次停止gateway，计划跨过18:05:53后在120秒catch-up窗口内启动，验证missed one-shot恢复；无外部投递。
- 额外同Idempotency-Key并发两请求+顺序重放：真实文件存在，三次HTTP200、terminal choices一致，state.db只有一条request_id对应的session_admissions且outcome completed。首次harness误断言chat completion response ID相同而失败；读取固定源码确认每次HTTP都新建chatcmpl ID，改以durable admission唯一性核对。不把响应ID不同写成重复执行bug，初次失败和原始response均保留。

### E04 最终结果

- 状态：通过（本轮限定的定时管理/正常重启catch-up gate）；路线继续验证，未采用。
- 18:04:19第二次SIGTERM停止gateway，跨过18:05:53计划时刻；18:06:24新gateway上线，18:06:25自动认领missed one-shot，18:06:28完成。keep唯一execution completed、唯一输出含H04-KEEP-OK；cancel在store中不存在、execution ledger0条、output目录不存在。没有超过120秒catch-up窗口；不外推长停机、SIGKILL中断中的任务或真实订单恢复。
- 独立进程再次tick=0；重启后同Idempotency-Key再次并发与重放仍只有一条durable admission、相同terminal choices、无新增模型请求；同key不同body返回409。
- 本轮17/30次上游请求（含所有主/辅助/失败请求，proxy持久硬限）；qwen3.8-flash，全部请求记录status200。无需用满30次；主gate全部满足，停止新增模型检查。
- 验证脚本check-e04.py断言真实store/execution/output通过；Python编译、git diff --check通过。上游checkout clean，未运行完整上游测试套件。实验gateway/proxy在收尾停止，数据和脱敏证据保留。
- E03“90s不支持且耗尽5轮”的失败保留；E04为固定ISO输入+8轮上限的对照，不证明原版任意自然语言时间都可靠。
- 后续主要缺口：真实手机输入/上传/服务首次连接；每用户whole-process OS隔离与双环境负例；运行中崩溃/长停机/unknown结果、费用/容量。若决定采用，再新增ADR并同步architecture，不据本轮直接改正式架构。

## H01-E05 · 双用户 whole-process 隔离与产品接入边界

- 日期：2026-10-30；状态：进行中；路线继续验证。用户要求持续推进，模型总预算从30提高到50；沿用E04计数17，剩余33，不重置计数。
- Hypothesis：每用户独立Hermes容器、独立volume/API凭证/网络，可在复用原版gateway基础上防止A读取B的memory、会话、任务、文件与连接配置。
- 成功条件：两份原版独立runtime启动；跨key/API资源请求拒绝；容器内直接文件/网络访问负例；各自持久数据重启保留；合成MCP连接按用户分区。模型检查只用合成数据，可程序独立核对的项目不耗模型请求。
- 投入边界：本机Docker两独立容器，不运行云资源、不发送消息、不接真实服务/凭证；优先使用官方镜像并固定digest+源码revision，若版本不同明确登记不冒充原先commit。模型总硬限50，继续E04计数。实际provider key只在可信代理，不挂载给tenant容器。
- 停止条件：需要本人官方登录/外部不可逆动作、预算耗尽、无法维持隔离、镜像或环境不可用时保留证据；独立可完成事项继续。此阶段不代表注册/朋友首连产品验收。

### E05 过程结果与真实连接选择

- 用户将总模型预算提高到50；继续E04计数，未重置。官方Docker main固定manifest digest `84b4ad581793f1b26b15c0ca7e4cca6f518cec36aec892b8d274ce4d174794b9`；镜像provenance revision确认为原92213f9。
- 两独立容器/数据目录/internal网络启动；Hermes用户501非root、effective caps0、no_new_privileges；无Docker socket、仅挂本人数据；可信relay仅接模型固定上游和本地API入口。Docker internal网络的端口发布没有host binding，改用可信edge只在bridge接口监听API，本机loopback9152/9153对接；未放开tenant公网/互访。
- MCP fixture首次沿用mcp1.x FastMCP import，但镜像是mcp2.x，启动失败。A/B模型分别8轮耗尽、明确未查到/未保存，未伪造结果；共19次模型请求。原错误保留。修fixture为已安装SDK的MCPServer后重启，模型分别真实调用MCP，返回本人SYNTHETIC-OWNER-A/physics与B/chemistry；两边新会话memory分别召回各自偏好，无交叉。
- 最终36项API/文件/网络负例通过，包括本key可用、异key401、匿名401、唯一session跨环境404、messages404、只挂本人数据、无有效caps、阻断直连另一gateway/公网/relay管理端口。
- harness修正保留：session list字段是data，初版读sessions跳过详情检查；修正后曾在容器restart同时复核导致连接中断，随后顺序重验。相同开场prompt在两个tenant生成相同default session ID，但内容属于各自DB；初版误期待该ID在B不存在，读取原记录后改用显式A-only/B-only session验证404，不把名称碰撞写成跨用户泄露。
- 用户选择Google Calendar只读真实首次连接，且没有OAuth client，要求准备创建页面，并指定Chrome。公开Portal catalog实时200、54项中没有Google/Calendar；本地Google Workspace skill setup固定请求Gmail/send/modify、Calendar/Drive写等多scope，未走该广权限流程。其文档提到services参数，但固定setup.py argparse没有该参数。
- 当前共享模型计数43/50；未修改上游源码。

## H01-E06 · Google Calendar 只读首次连接准备

- 用户明确选择Google Calendar只读验收，并要求准备Google OAuth Desktop client创建页面；Chrome已有本人Google登录。已打开并准备独立测试project，不购买试用、不绑定billing。
- Hypothesis：Google官方Desktop OAuth + PKCE/loopback callback、仅calendar.calendarlist.readonly与calendar.events.readonly，可将token留在可信侧，再供对应Hermes环境只读使用。
- 成功条件：本人完成Google授权，回调state/PKCE与scope检查通过；凭证0600、无日志/prompt泄露；只读calendarList和限定时间events查询可用；断开后拒绝后续查询。未登录/缺client时只完成准备，不记真实通过。
- 投入边界：沿用50总模型硬限，剩7；不写真实Calendar事件，不发送通知；不在聊天传密码/验证码/client secret/token。Google账号登录、Google条款与最终OAuth授权由本人完成；新Googleclient创建涉及security-sensitive credential，在具体表单处交接本人确认。
- 官方依据核查2026-10-30：https://developers.google.com/identity/protocols/oauth2/native-app 与 https://developers.google.com/workspace/calendar/api/auth 。

### E05 收尾与边界

- 状态：通过（双独立容器的限定隔离/合成MCP gate）；路线继续验证、未采用。36项负例最终全部通过；A/B真实模型分别只召回本人偏好、从本人MCP返回正确owner/course。容器重启后这些状态仍在。未验证产品注册/可信user_id到tenant路由、真实朋友首连、云/容量或完整对抗逃逸。
- Google Calendar不在本次public catalog里，不据此断言所有Portal账号都不支持；仍需区分公开目录与账号级可用性。用户当前选择明确只读，故未运行本地广权限Workspace OAuth。
- 当前模型总计43/50（E04 17 + E05 26，包含失败fixture诊断）；剩7用于真实Calendar接入后的最小模型检查。真实Google事件尚未读取或修改。

### E06 创建入口与只读 adapter 准备

- 用户指定Chrome；接入其已登录Google Cloud的现有tab。创建独立空项目“Personal Agent Calendar Test”，未启动付费trial/未绑定billing；应用名、支持邮箱、External testing、联系邮箱已填。停在Finish的Google API Services User Data Policy条款勾选，未代同意；已截图并交接本人Continue/Create。尚未创建OAuth client/没有下载secret。
- 新增测试侧google-calendar-readonly.py：官方Desktop OAuth、PKCE S256、loopback callback、10分钟state、一次消费；仅calendar.calendarlist.readonly + calendar.events.readonly；token与client留在ignored secrets/hermes-google-calendar/a，目录0700文件0600，无凭证日志/模型输入。可信read-only bridge仅GET /calendars，拒绝POST/PUT/PATCH/DELETE；当前尚未启动真实授权。
- 本地self-test通过：PKCE、精确只读scope、state不匹配/过期/重放/重复code拒绝、广scope拒绝、文件0600、HTTP匿名401及写方法405。均为合成协议检查，0次Google token/API请求，不替代真实授权验收。
- 用户动作前置：本人阅读并同意Google User Data Policy，然后在具体Desktop client创建处确认新OAuth credential；本人Google授权后才能真实只读查询。工具规则要求条款与安全凭证的最终确认，本任务授权不替代该步骤。
- E06 用户已本人完成Google User Data Policy确认与应用身份创建，Chrome显示OAuth configuration created / Overview。已继续准备Desktop app client，名称Personal Agent Calendar Readonly，并依据Google新UI帮助说明标记“Use this client for an AI-powered agent”；尚未点击生成credential的Create。Calendar API设置另开当前项目页检查。
- 用户对启用Calendar API（含该页条款）、创建Desktop client、仅加本人test user三项给出明确即时确认；已依确认执行。API UI显示Enabled，Audience显示1 test user；Desktop client已创建，JSON下载完成并安全复制到私有vault（0600），没有读取/输出secret值。原Downloads匹配文件也收紧0600。未生成第二client。
- browser download回执超时并reset，实际下载已完成；通过新近文件+project_id匹配唯一下载，复制而不输出credential。随后打开从私有文件读取的PKCE授权URL到Chrome，选中本人账号后显示Google测试应用未验证提示；未代完成真实Calendar授权，已交接本人Continue/两只读scope。
- Callback server仅loopback9160运行，Google token尚未收到。真实query和token刷新未验收。模型计数仍43/50，剩7。


### E06 真实授权与最终结果

- 状态：限定只读接入gate通过；Hermes路线继续验证、未正式采用。用户本人完成Google授权后，可信侧获得精确calendar.calendarlist.readonly与calendar.events.readonly两scope；token文件0600、refresh token存在，未挂入tenant，未送入模型。
- 首次callback因Google新增iss参数被adapter拒绝，保留失败。验证issuer精确等于https://accounts.google.com及原state后，在原PKCE流程中恢复并完成token交换；修复adapter接受该唯一issuer，增加合法issuer/恶意issuer检查。没有重新创建client或扩大scope。
- 真实calendarList查询成功，共2个日历；限定未来7天events查询HTTP200，本页0条、无后续页，仅请求status与分页标记，未采集事件标题/详情。主动令本地token过期后真实refresh成功，scope与0600权限保持。
- A的原版Hermes经google-calendar-readonly MCP真实调用成功，9.32秒返回calendar_count=2与read_only=true；MCP仅向模型返回数量，不输出日历名称、ID或邮箱。该连接依赖本次测试侧adapter，不记为Hermes开箱即用Google connector。
- B容器内部以自己的凭证访问Calendar bridge返回401；匿名/错误key401，写方法405。只读token留在可信侧，B无A的bridge token。此前36项隔离检查通过。本轮未撤销真实授权，断开后的协议拒绝由合成检查覆盖，真实撤销后的Google访问未验收。
- relay重启时发现hostname解析可能选到internal接口，导致host edge不可达；修为按默认路由接口绑定，重启后A/B health200。此为测试relay修复，未修改上游Hermes源码。
- 模型累计46/50（沿用E04计数，包含失败/辅助请求），停止新增模型调用。证据位于ignored evidence/hermes-reuse/e05/google-real-final.json、google-refresh-verified.json、google-access-negative.json、a-calendar.json。Python编译与git diff --check见本轮收尾检查；完整上游测试未运行。
- 仍未验收：朋友独立账号首次连接、产品注册及可信身份路由、手机产品入口、真实取餐闭环、生产容量/长停机及运行中未知外部结果恢复。本轮成功不等同项目v0.1完成。


## H01-E07 · 可信身份路由与手机产品入口

- 日期：2026-10-30；状态：进行中；路线继续验证、未采用。用户明确要求继续推进“可信身份路由 → 手机产品入口 → 朋友独立首连”。
- Hypothesis：独立 trusted portal 可用受邀账号及服务端 session，把用户固定映射到 E05 独立 tenant；无需修改 Hermes 核心即可提供手机聊天与连接入口。
- 成功条件：受邀激活、登录/退出/过期、稳定 user_id 与唯一 tenant 绑定；双账号 HTTP 越权/伪造 owner/会话检查；聊天记录刷新与重启保留；手机尺寸浏览器可操作；首次连接有明确可执行路径。真实朋友与手机操作单独验收。
- 投入边界：本机 loopback 独立 portal、private SQLite 与配置；复用 E05 容器，不改试玩入口或上游源码；合成账户/消息优先，模型仍沿用46/50总计数，不增加预算，不主动发送朋友消息，不创建云资源/对外开放端口。真实服务授权由本人完成，不复用 A 凭证给 B。
- 停止条件：无法保持可信侧与 tenant 隔离、缺公开 HTTPS/Web OAuth client 或本人授权时停止对应真实连接部分；继续独立工程验证。手机不能使用 Desktop loopback 回调完成远端连接，需验证 Web OAuth 路线。

### E07 implementation and observed results

Recorded 2026-10-31; implementation and runtime checks performed 2026-10-30. Result: **passed for the limited local identity/routing/chat gate; evidence insufficient for independent friend onboarding**. Route: continue validation, not adopted for multi-user production.

- Added `scripts/hermes-portal/`: trusted Python HTTP backend, private SQLite state, responsive browser UI, and a separate per-owner Web OAuth preparation module. Hermes upstream source was not modified.
- Invitations are expiring, single-use, and bound to a preconfigured tenant. Activation creates a stable internal UUID; passwords use salted scrypt. Server-side sessions expire and can be invalidated by logout. Tenant selection and upstream credentials remain on the trusted host; browser-supplied owner/tenant/model/session authority is rejected or never forwarded.
- Chat turns are persisted before dispatch. Concurrent/replayed request IDs do not create another dispatch; changed content conflicts. A timeout or interrupted running turn becomes `needs_review` and blocks further submissions for that owner. This is a conservative local admission check, not proof of external-order idempotency or automatic recovery.
- Eleven automated test cases passed (`python3 scripts/hermes-portal/check.py`), covering activation/replay, distinct identities, ownership, forged authority, Origin/CSRF/Host checks, logout/expiry, login throttling, persistence, concurrent admission, replay conflicts, unknown results, and synthetic Web OAuth. The OAuth cases include PKCE, exact read-only scopes, owner/session binding, expiry/denial/replay, refresh failure and disconnect invalidation. Tests use synthetic tokens and mocked Google responses; they make no real Google or model calls.
- Two actual browser chats through the portal reached E05 A/B respectively and returned `H07-PORTAL-A-OK` / `H07-PORTAL-B-OK`. Independent SQLite inspection confirmed each marker in the intended Hermes runtime and absence of the other marker. A's conversation was absent after logging into B. Browser reload and a controlled portal restart retained login and conversation.
- Real model count increased **46 → 48 / 50** (one bounded no-tools message per tenant). The E07 budget is the local E04–E07 counter; cloud HC01 uses separate configuration and accounting. Do not reset or combine these counters.
- Browser viewport 390×844 was checked. An initial layout placed the connection card above chat and pushed the composer down; adjusted mobile ordering to prioritize chat. The send button was then visible within the viewport, with no observed horizontal overflow. This is browser emulation, not physical-phone keyboard/touch acceptance. Upload support is not implemented in this portal.
- First automated run exposed an SQL placeholder count error: chat returned 500 before reaching the runtime. Corrected the insert and reran the affected suite, then the expanded 11-case suite passed. No model calls were consumed by this failure. The initial mobile layout and SQL failure remain recorded here.
- Web OAuth code is prepared for a Google **Web application** client with the exact callback `<portal-origin>/oauth/callback`, private per-owner token files, and local disconnect. It deliberately does not import the founder's E06 Desktop credential/token. No real Web OAuth client was configured or used, and no friend was invited/contacted. The UI correctly shows connection setup required.
- The prepared portal Calendar query returns only a calendar count. It is **not yet wired into a per-owner Hermes MCP bridge**; E06's existing A-only bridge is a separate experiment. End-to-end agent use of a friend's new connection remains unimplemented/unverified.
- Evidence: ignored `docs/delivery/evidence/hermes-reuse/e07/real-routing.json`, `mobile-390.jpg`, `mobile-390-viewport.jpg`; private QA state in `private/hermes-portal-qa/`. Logs suppress request bodies, credential values and OAuth query strings. QA startup was observed at loopback `http://127.0.0.1:9171`; availability was not rechecked on 2026-10-31.

### E07 remaining work and next attempt

1. Establish the product entry/deployment route. HC01 separately delivered owner-only native cloud access on a different installed revision; local E07 evidence does not validate that deployment's multi-user routing. Record an ADR before adopting the multi-user route and synchronize architecture.
2. Prepare clean, independently owned environments and private invitations for the actual users; the current A/B accounts and homes are synthetic QA fixtures. Deploy the trusted portal plus isolated tenant routes behind authenticated HTTPS, with restart/ownership checks on that exact deployment.
3. Configure a Google Web application OAuth client and exact HTTPS callback. Complete real consent, refresh, local disconnect/reconnect and Google-side revocation checks independently for each user. Keep client/token data out of chat and tenants.
4. Connect the new per-owner credential vault to a restricted per-tenant MCP bridge; verify A/B negative cases and actual agent reads. Read at least one authorized nonempty test event if event comprehension is part of acceptance; the existing E06 event query returned zero events.
5. Verify real Android/iPhone input, touch, navigation and relevant attachment flow. Cloud HC02 currently records Android soft-keyboard typing failure and an in-progress fix; neither HC01 viewport inspection nor E07 browser emulation closes that issue.
6. Have the friend independently activate, sign in, connect their own account and complete a real read-only task. Record every assistance point. User authorization is required before contacting the friend; no message has been sent.

Still outside this limited gate: real notification delivery; relative-time task reliability and task changes/completion; in-flight crashes/long outages/unknown external results; cloud backup/restore, cost/capacity; Luckin order confirmation, single submission, payment and both real pickups. Full upstream test suite has not been run.

Documentation closeout (2026-10-31): synchronized delivery, implementation-plan, validation-log, root README and portal operator README. Re-ran Python compilation, JavaScript syntax check and `git diff --check`: all passed. The 11-case runtime suite and real browser checks above were performed on 2026-10-30, not rerun during this documentation-only closeout. No additional model, Google, cloud or device checks were made.
