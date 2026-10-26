# C01 · 最基础的云端多用户 Chatbot

状态：已完成。开始：2026-10-26。完成：2026-10-26。负责人：Codex。

## 本轮交付

你和朋友分别用手机登录同一个 HTTPS 网址，与真实模型聊天；各自保留聊天记录，退出 / 重新登录与服务重启后可恢复，无法读取对方记录。关闭开发电脑后云端仍可使用。

联网搜索、memory、浏览器执行和瑞幸交易属于后续阶段。本轮模型来源与云端资源待核实；不宣称具备完整 Personal Agent 平台或 1,000 / 20 容量。

| 任务 | 状态 | 完成条件 |
| --- | --- | --- |
| C01-1 现状与源码检查 | 已完成 | 固定源码、Docker 已启动；现有 ECS 已只读核查，有 32 GiB 可用磁盘 |
| C01-2 独立部署配置 | 已完成 | app/chat 独立配置、无凭证部署包、云端配置与 fail-closed preflight 已验证 |
| C01-3 真实模型 | 已完成 | 本机与云端两轮千问检查通过；发起者完成两轮真实聊天 |
| C01-4 两用户与邀请 | 已完成 | 发起者与朋友分别自设密码登录；普通 QA 账号跨用户隔离通过 |
| C01-5 云端 HTTPS | 已完成 | 可信 HTTPS 可访问；仅 Caddy 发布 80 / 443，API 与 Mongo 不发布公网端口 |
| C01-6 技术验收 | 已完成 | 云端真实模型、刷新、越权拒绝、API / Mongo 重启恢复与手机宽度均通过 |
| C01-7 本人和朋友验收 | 已完成 | 本人桌面端与朋友真实手机分别完成真实聊天；朋友 Chat History 可见自己的会话 |

## 执行记录

2026-10-26：开始检查。固定源码 tracked 文件干净；登录、邀请、会话与消息归属接口已有代码，运行证据待补。Docker Desktop 已发起启动；尚未执行本轮容器测试。最新 ECS 历史记录为停机安全验证未完成，实际状态待复核。模型 API 提供方与安全授权待用户提供。

Experiment：[C01-E01](../experiments/C01-cloud-chat.md)。

### 本机合成验收与云端准备

- `app/chat` 使用固定官方镜像和自有配置，未修改上游源码；生产、smoke 和 D01 / R01 分开使用数据卷。
- `node app/chat/smoke.mjs` 最终 9 项 PASS：关闭公开注册、邮箱绑定单次邀请、两账号 UI 聊天、双向按 conversation/message ID 与列表越权拒绝、匿名拒绝、刷新恢复、手机宽度输入、退出后刷新凭证消失、API / Mongo 重启后两人重新登录恢复。手机截图已检查，非真机验收。
- 失败历史保留：首次 mcpServers / remoteAgents 布尔配置不符合 schema；邀请 helper 缺少 createModels 初始化；测试注册超额触发 429（仅合成环境提高请求额度，生产不变）；测试 API 登录 cookie 导致自动跳过表单；手机侧栏未展开；退出 refresh 无 cookie 的上游响应为 200 文本，原测试预期错误；用户 B 重启后仍有 cookie，原测试错误地等待登录页。修正配置 / 测试后通过，未据此声称底座有对应产品漏洞。
- 本机安全配置页首次真实提交显示“请求来源无效”，未写入 key。修复同源表单的 Referrer-Policy 后，`node app/chat/setup-test.mjs` 用独立临时文件与合成 key 验证真实浏览器保存成功；跨站、缺失 Origin、错误 CSRF 仍拒绝。待用户重新填写，本轮不读取输入框或请求正文。
- 云控制台核查原实例已在节省停机模式；本轮为聊天部署启动同一实例，未购买资源。Workbench 沿用既有免密连接角色，纯 Shell；Docker 29.1.3、AMD64、根盘剩余 32 GiB，无运行容器。
- 无凭证源码包已上传 `/root/chat-deploy.tar.gz`，SHA-256 与本机一致，解压至 `/root/personal-agent-chat`；包记录见 `evidence/c01/deploy-package.json`。临时域名在云端解析到本轮公网 IP；本机代理 DNS 返回合成 IP，未作为域名真实解析证据。
- Caddy、LibreChat 与 MongoDB 三个固定镜像在云端均已准备完成。最终 r2 无凭证包 SHA-256 校验与解压通过，宿主机 Node 可用；云端生成独立秘密并配置临时 HTTPS origin，`cloud config --quiet` 通过。
- 本机合并后的 cloud 配置检查通过：仅 Caddy 发布 80 / 443，API / Mongo 不发布端口，关闭公开注册、日志与 mock，启用 secure cookie；[静态结果](evidence/c01/config-checks.json)。Caddy 配置语法验证通过并完成官方格式化。此处仍非真实 TLS 证书或服务可用性证据。
- 真实启动新增 fail-closed preflight：模型 key / 地址或 HTTPS origin 缺失时拒绝 up。本机尚未保存模型授权，未调用千问；云端服务未启动、没有创建真实用户或发送邀请。当前等待本人在修复后的本机安全配置页重新提交。
- 在该准备节点，ECS 保持运行并使用既有试用额度；没有新购资源或更改安全组。[运行状态](evidence/c01/ecs-running-status.png)。本机合成容器在验收后停止并保留数据卷；真实千问、HTTPS 与真实登录当时尚未执行，后续结果见“真实云端验收”。

### 配置页第二次改进与授权交接

用户第二次提交被通用格式检查拒绝，未保存。将北京兼容接口和 qwen-plus 预填，用户仅需粘贴 key；字段错误改为同页显示并保留表单，兼容完整 chat/completions URL 的归一化。真实浏览器合成测试三项通过：跨站 / Origin / CSRF 拒绝；默认值、字段提示与不跳页；合成 key 保存并从成功页面移除。未采集失败时的真实字段内容，无法断言先前是哪个字段填错。

用户于 2026-10-26 14:46 提供“已安全保存”截图并回复 done，进入真实模型与云部署验证。key 不进入聊天、文档或源码包。

### 真实云端验收

- 千问 `qwen-plus` 本机和 ECS 两轮检查均得到非空回复；检查记录不保存回复正文或 key。
- `https://chat.47.76.111.236.sslip.io/` 使用可信 HTTPS 对外服务。公开检查 7 项通过：健康检查、登录页、关闭公开注册、匿名会话 / 消息 / endpoint 拒绝、客户端响应无模型 key、HTTP 跳转 HTTPS。
- 发起者使用自己的账号完成 `hello?` 与 `1 + 1 = ?` 两轮真实聊天；刷新和 API / Mongo 重启后四条消息仍完整显示。
- 创建一个严格匹配 `.test` 域名的临时普通用户用于自动验收。它能登录、看到 `qwen-plus`、完成一次真实千问聊天并在刷新后恢复；它按 founder conversation ID、messages 查询和历史列表均无法读取或发现发起者会话。
- 重启 API 与 Mongo 后，临时账号重新登录仍能打开重启前的原会话；发起者现有浏览器会话刷新后历史也完整。机器证据：[重启前](evidence/c01/cloud-check.json)、[重启后](evidence/c01/cloud-check-restored.json)、[手机宽度](evidence/c01/cloud-qa-mobile-restored.png)。
- 失败历史：模型默认列表不会展开环境变量，新增只替换模型名的 renderer；Linux 上 root 创建的 runtime YAML 最初为 `0600`，API UID 1000 无法读取，导致模型未选择且输入框禁用。runtime YAML 只含公开模型名与环境变量引用，改为 `0644` 后恢复；`.env` 保持 `0600`。Workbench 文件会话过期导致首次 QA 文件上传失败，刷新并重新免密连接后上传成功。
- 15:42 根据用户提供的朋友邮箱生成邮箱绑定、单次使用的注册链接；未发送邮件或代替朋友注册。邀请保存在本机私有文件，token 未进入聊天或文档。
- 15:47 用户确认朋友验收成功。截图显示真实手机 HTTPS 页面上两轮真实千问聊天，以及该账号 Chat History 中自己的会话。朋友自行完成邀请注册、登录和聊天；开发者未接触朋友密码。[手机聊天](evidence/c01/friend-mobile-chat.jpg)、[聊天历史](evidence/c01/friend-mobile-history.jpg)。
- 结合此前自动化跨账号拒绝、刷新和 API / Mongo 重启恢复证据，C01 全部 gate 通过，状态改为 `已完成`。下一阶段为联网搜索；memory、后台任务、个人环境与瑞幸仍不在本次完成范围。
