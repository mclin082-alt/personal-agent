# R01-E03 · Connection preflight 执行记录

日期：2026-10-24—25；负责人：Codex。状态：真实ECS + Android官方短信登录、自动凭证交接、关闭context后真实门店只读、用户断开与退出清理已验证；账号归属、官方撤销、双真实账号及托管许可仍未验证，R01-E03仍进行中。

关联：[Experiment Ledger](../experiments/R01-connection.md#r01-e03--隔离云浏览器登录与凭证交接) · [脚本与边界](../../scripts/connection/README.md)。

## 本次交付

初版 `scripts/connection/` 新建最小连接页、loopback HTTP server、独立官方 browser context、UI Token 交接、AES-GCM vault 和协议检查。与 LibreChat 无耦合，没有模型调用、业务工具或创建订单入口。正式代码导入与底座决策保持待定。

用户点连接，在瑞幸官方窗口完成登录；worker 经官方公开的「点击创建或者查看Token」和「复制 Token」按钮接收凭证。替换页面的 clipboard.writeText 目的地，将数据留在 worker 控制的进程内通道，不进入 OS clipboard。凭证加密后，官方 browser context 关闭，后续协议检查不依赖浏览器 Cookie。

本机 Chrome、Node v24.14.1、Codex bundled Playwright。启动服务只监听 127.0.0.1:3091，启动器生成开发身份并向专用产品 browser context 注入 HttpOnly 会话。首次用户操作尚未完成；本次未配置云供应商、云端环境或远端 live view。

## 已执行检查

命令：`node scripts/connection/test.mjs`。最终运行 7 组检查全部通过：

1. 密文不含合成凭证；重载 key 后可解密；跨用户与修改 owner 的密文均拒绝。
2. HTTP 无会话、跨 Origin、伪造 Host、跨用户查询 / 断开均拒绝；正常断开删除凭证。
3. 等待登录可取消；并发重复开始被拒绝；模拟 MCP 抛出含合成凭证的错误后，对外只返回固定错误并删除密文。
4. 用相同 worker 对 mock 官方页面执行按钮捕获，收到合成凭证后 auth context 确已关闭；不写 OS clipboard。官方真实按钮尚待验证。
5. 模拟 MCP SSE 响应被正确解析；实际调用范围严格为 initialize、notifications/initialized、tools/list。
6. 390px 产品 UI 使用 mock adapter 可连接、刷新恢复 connection_id、断开；页面无合成凭证。截图已人工检查，无横向溢出或重叠。
7. 正常关闭后，本次测试连接密文全部删除。

证据：[机器结果](evidence/r01-e03/preflight-tests.json) · [mock 手机尺寸截图](evidence/r01-e03/mock-mobile.png)。

调试记录：初次 harness 的 Host 负向测试使用 fetch（未实际发送指定 Host），改用原生 HTTP request 后通过；mock HTML 起初遗漏 UTF-8，导致中文按钮匹配 timeout，补 charset 后通过。均为本地测试工具问题，未执行真实登录或触发业务操作。失败不作为真实路线失败记录。

## 实际结果与边界

本地合成数据 preflight 通过；真实运行 02 已完成官方登录、自动凭证交接、关闭官方 context 后的 MCP initialize 与 tools/list（8 个工具）。固定状态保存于 [运行 02](evidence/r01-e03/real-preflight-02.json)。尚未证明 MCP 对无效凭证的拒绝、原会员账号归属或真实业务只读查询。

此版本未接入产品可信登录、独立 OS worker、云浏览器、手机敏感输入，也未验证托管规则。key 和密文由同一 OS 用户管理；异常崩溃可能留下密文。边界与清理说明见 [脚本 README](../../scripts/connection/README.md)。正常关闭只删除本地凭证，不自动撤销官方 Token。

## 下一步

补原会员账号归属的品牌侧证据、官方撤销和托管许可，随后按R01完成规则安排独立用户与iPhone复测。改进远程登录窗口在主动关闭后的完成提示，避免noVNC通用报错使用户误判。临时worker与HTTPS已停止；ECS保留运行，仍消耗试用额度。D02待开始。

## 真实运行 01：官方登录成功，自动交接未完成

- 用户报告登录成功并提供官方 AI 控制台截图；可确认官方登录与 Token 页面可到达。截图未复制进 repo，不提取或保留其中的凭证片段。
- worker 的固定状态仍为 waiting_for_user，MCP 为 not_started；尚无自动交接成功证据。保留 [运行 01 状态](evidence/r01-e03/real-preflight-01.json)。
- 根因尚未确认。原先控件等待使用 accessible name 与 `.or().first()`；为消除 icon label 差异和隐藏重复控件影响，改用官方 `title` 属性且先过滤 visible。新增带不同 aria-label 和隐藏重复控件的 mock 回归，最终 7 组检查再次通过。
- 正常停止旧 worker，关闭临时 context 后启动修复版；真实登录需要用户重做。增加固定阶段枚举，便于区分等待登录、创建 / 查看 Token 与捕获阶段，不输出页面正文或凭证。最新运行见 [脱敏状态](evidence/r01-e03/latest-real-preflight.json)。
- 当前结论：官方登录成功；自动交接尚未完成，R01-E03 保持进行中。

## 真实运行 02：本地自动交接与 MCP 协议检查通过

- 用户在修复版窗口重新完成官方登录；worker 从公开 UI 自动接收凭证，用户无需复制 Token。
- 机器状态：`login_and_capture=completed_auth_context_closed`、`mcp=protocol_checks_passed`；initialize 与 tools/list 均通过，返回 8 个工具。凭证先加密保存，MCP 调用发生在 auth context 关闭后。
- 证据：[运行 02 固定状态](evidence/r01-e03/real-preflight-02.json)。不保存 Token、Cookie、验证码、手机号或原始 MCP 响应。
- 没有执行真实业务工具、创建订单或付款。此结果支持继续验证“浏览器首次连接 + 后续官方 MCP”的路线；云端登录、目标手机、账号归属与独立用户仍待验证，尚不建立 Accepted ADR。
- 官方 Token 不自动撤销；本地凭证在断开或实验正常退出时删除。当前运行上限 30 分钟，不承诺本次开发连接可持久恢复。

## 继续运行 03：只读能力、cloud 部署包与合成预检

- 用户本次明确优先真实 cloud + 手机；暂无已知云资源。未读取或复用运行 02 的临时凭证，未重新启动真实登录。准备完成后停在云资源开通、用户登录 / 付费参与点。
- 只读：将 MCP transport 拆出，按官方公开文档实现唯一 business allowlist `queryShopList`；参数固定为官方示例公共地点，无用户位置。核对工具名、schema、必填参数与业务成功结构，异常停止；只保留 shop_count 和固定状态，不输出原始结果。当前尚无有效新凭证下真实业务查询通过证据。
- 真实负向对照：用明确无效的合成 Bearer 调用官方 MCP，被 HTTP 401 拒绝；[机器结果](evidence/r01-e03/invalid-credential-control.json)。它证明当前入口拒绝该无效凭证，未验证已撤销 Token、有效凭证业务查询或会员归属。
- 账号归属：公开 8 工具无 profile / 会员账号标识工具；门店成功不能单独建立原会员账号归属。停止在证据缺口，不通过猜订单 ID、访问私有接口或个人数据 dump 补证。后续需在专用 UI 取得官方可核对的账号 / 权益证据，或官方支持资料。
- cloud 候选实现：单用户专属 VM + Docker；Caddy HTTPS；非 root / sandbox Chromium + Xvfb + noVNC；高熵 invitation 保护全部 HTTP 与 WebSocket，固定实验 owner，server 仅信任内部 gateway；不暴露 CDP / VNC / vault。VNC 剪贴板同步关闭；捕获前等待 VNC 退出并断开既有 socket；密钥和凭证放 tmpfs；关闭 context 后查 MCP。运行上限 30 分钟，退出删除本地 vault，VM 销毁需单独执行。
- 合成验证：原 preflight 7 组；cloud gateway / hooks 4 组；真实 Linux ARM64 容器 smoke 6 组通过，包括 RFB 握手、捕获前断流、断开删除、SIGTERM 清理。见 [gateway 检查](evidence/r01-e03/cloud-preflight-tests.json)、[容器结果](evidence/r01-e03/cloud-container-smoke.json)。390px mock 截图已复查。
- 失败保留：首次包下载因 Docker 代理失败，HTTPS 重试缺 CA；引入固定镜像 CA 并改用可达 Debian 镜像后构建通过。容器运行 01 在 Chromium user namespace 的 chroot 被 seccomp 拒绝处失败，未登录，见 [运行 01](evidence/r01-e03/cloud-container-attempt-01.json)；在保留 cap_drop ALL / sandbox 的前提下允许所需 syscall 后启动通过。运行 02 的 harness 缺 ws dependency，见 [运行 02](evidence/r01-e03/cloud-container-attempt-02.json)；改用 Node 原生 TCP 做 WebSocket / RFB 握手后通过。不覆盖这些失败。
- 未执行：真实 cloud 创建 / TLS 签发、AMD64 运行、目标手机软键盘与短信、云端官方风控、多消费者托管许可、有效凭证业务查询、原会员归属、官方撤销后的拒绝、双真实账号。没有创建订单、取消、付款或扩大 LibreChat 功能。
- 资源建议与处理边界：候选 DigitalOcean 2 vCPU / 4 GiB 短时 VM，费用和临时域名方案已整理，但未选定 / 购买供应商。用户只需处理云账号登录及付费确认；部署由开发承担。云供应商具有基础设施访问能力，无录屏、快照或凭证持久化需求；细节见 [部署说明](../../scripts/connection/cloud/README.md)。

## 云资源选择复核：人民币支付优先

2026-10-24：按用户最新要求，暂停 DigitalOcean 注册与付费推进，优先核对国内云。建议先检查阿里云中国站 ECS 中国香港免费试用资格，腾讯轻量作为备选；AgentBay 单独评估手机接管与记录关闭，不等同于 VM。官方权益、费用、不确定项与商业化判断见 [云资源复核](../research/cloud-selection-r01.md)。本轮只读公开资料，未领取权益、开通后付费、注册付费服务、充值或创建云实例；用户批准前不执行这些动作。R01 验收标准与现有失败记录保留。

## 真实云部署运行 04（2026-10-24—25，进行中）

- 用户已自行创建阿里云香港经济型 e、2 vCPU / 4GiB、40GiB ESSD Entry、Ubuntu22.04 AMD64实例，按页面参考价0.306元/小时由试用权益抵扣，并明确要求继续实验。10月25日控制台显示仍在运行；未新增其他实例、域名或收费附加服务。
- 经用户单独批准，创建官方 Workbench 服务关联角色，使用官方免密远程连接；始终使用纯 Shell，未使用 Workbench Agent。云端 Docker29.1.3、Compose2.40.3安装成功。
- 10月24日文件上传尝试未完成，保留为浏览器上传通道问题；10月25日标准文件选择器上传成功。源码包 SHA256：`1308324364be95a4a4102fa9885b446d2cf0099da8f8aec8eba58b211c753bdf`，云端校验后解压。只传 scripts/connection，不传 work 中历史vault、品牌凭证或整份用户工作目录。
- 云端AMD64镜像构建通过（本次短镜像ID `77aeed60c205`），Node24.22.0可用；公共临时域名DNS解析指向该实例。构建期间保留TLS及Debian包签名校验，未使用本机镜像结果替代云端构建。
- 正在运行真实云主机上的合成容器smoke，尚未计为真实瑞幸登录或业务成功；公网80/443规则仅准备，未提交。仍无HTTPS与目标手机验收证据，也未启动真实官方登录。

### run 04 实际结果 · 2026-10-25

- 真实阿里云香港 AMD64 VM 上的六组合成检查全部通过；实际机器JSON经官方Workbench下载到项目，见 [cloud VM synthetic smoke](evidence/r01-e03/cloud-vm-synthetic-smoke.json)。这证明真实云机器的容器部署、sandbox、noVNC/RFB通道、捕获前断流、auth context关闭、断开删除与SIGTERM清理；登录及MCP部分为合成数据，不计真实品牌业务通过。
- 生产模式worker在私有Docker网络成功启动，ready=true、live_view=off、login=not_started；无鉴权请求返回401。access config实际权限0600 / UID1000，证据目录0700 / UID1000。
- 云主机可访问官方公开MCP页面（HTTP200）；使用明确无效的合成凭证访问官方MCP返回HTTP401。未使用真实Token、验证码、Cookie或历史vault。固定观察见 [云检查摘要](evidence/r01-e03/cloud-vm-checks.json)。
- 用户在实际公网规则提交前明确选择“先保持私有入口”。待提交的TCP80/443规则已取消，核对安全组没有新增80/443；HTTPS服务未启动、未签发公网证书，未改变既有SSH/RDP/ICMP规则。此项是用户网络边界选择，不记为云技术路线失败。
- 私有验证完成后正常停止临时worker，确认stopped=true、local_credentials=deleted、live_view=off、login=not_started。保留源码、镜像、私有实验访问配置和脱敏证据以便后续复测；未销毁用户ECS，也未删除其云资源。ECS保留运行，仍消耗试用额度。
- 剩余条件：手机尚无到私有worker的接入通道；需明确并授权私有接入方案后，才能继续目标手机和真实官方登录。HTTPS、有效凭证业务只读、账号归属、官方撤销及双真实用户仍未验证。R01保持进行中，D02待开始。

## run05 · 私有手机浏览器接入准备（2026-10-25）

- 核对现有ECS运行状态、原worker正常退出、源码和镜像保留；安全组未新增80/443，未读取或复用旧品牌凭证。
- 用户自有Android用于本轮测试；产品仍包含Android和iPhone浏览器。VPN是当前实验依赖，朋友若需要安装须计入首次连接步骤，尚无iPhone实测证据。
- 比较Tailscale Serve、手机SSH转发、自建WireGuard与Workbench，见[调研](../research/private-mobile-r01.md)。用户明确同意本次Tailscale私网方案及免费用途限制。
- 独立private compose在本机及真实ECS渲染检查通过：仅worker、loopback3099、原安全限制保留，不启动公网Caddy。机器摘要见[本机配置检查](evidence/r01-e03/private-compose-checks.json)；ECS检查为Workbench现场观察，无独立机器JSON下载，不能提升为端到端验证。
- 本轮7组本地preflight、4组gateway/hook合成回归通过；证据时间分别为2026-10-25T11:39:20Z及11:39:07Z。中断后无测试进程；本机Docker daemon不可用，新的容器smoke未执行。原云端6组结果保留历史日期。
- ECS通过官方stable签名APT源安装Tailscale1.104.2；未启用公网Funnel、未新建资源或付费服务。已打开官方登录页，等待用户亲自登录电脑与手机、允许VPN。worker保持停止。
- 尚未执行：节点注册、最小访问策略、Serve证书、手机HTTPS/WSS、真实云端官方登录、有效凭证只读、归属、真实断开/撤销与双真实账号。R01进行中，D02待开始。

## run06 · 简单浏览器 HTTPS 入口（2026-10-25）

- 用户要求砍掉VPN/新客户端路线；Tailscale daemon停止并卸载官方包，活动private compose删除，保留历史记录。用户另在提交时明确确认仅开放现有ECS的TCP80/443；控制台核对两条规则已生效，其他规则未修改。
- 既有免费临时域名指向当前VM；Caddy使用公开CA证书。独立合成access/evidence覆盖环境启动，通过真实公网入口5项检查：CA/TLS、HTTP308跳HTTPS、无鉴权401、受保护noVNC/Secure cookie/跨Origin拒绝、WSS/RFB握手、捕获时既有WSS断开、HTTPS断开状态。见[机器报告](evidence/r01-e03/public-https-synthetic.json)。此为真实云基础设施上的合成登录，不是手机或品牌业务通过。
- 首次云端配置写入因Workbench去除多行粘贴换行而Python syntax error，未启动容器或登录；改为单行代码后通过，保留失败。没有降低TLS或sandbox。
- 停止合成worker并核对stopped=true、credentials=deleted、view=off后，切换原真实访问配置启动全新worker；检查环境中不含CONNECTION_SYNTHETIC_TEST，无品牌登录、未读取历史vault。
- 交接临时访问invitation时Workbench文件会话过期，正在刷新；不把密码打印到终端或聊天。临时invitation保护公网入口，用户无需接触瑞幸Token。
- 尚未验证手机新登录、有效凭证只读、账号归属和真实断开；R01进行中、D02待开始。

- run06交接补充：Workbench会话已按原免密角色重连；下载事件等待曾超时，后经原生下载菜单核对invitation.txt已完成并落到用户Downloads（0600）。未读取其内容，已给用户手机入口和操作指引，等待本人官方登录。真实worker于2026-10-25T11:55:03Z启动，仍受30分钟上限约束。

### run06 修复：手机密码框循环（2026-10-25）

- 用户报告输入临时name/password后重复弹窗，尚未进入官方登录。内部仅使用临时invitation进行真实HTTPS状态检查（不输出密码），复现普通GET200、聊天来源cross-site/navigate/document GET401、cross-site fetch401。定位gateway过度拒绝跨站顶层导航；未采集手机原始请求，手机复测仍必需。
- 修复仅放行带有效Basic、无Origin、GET首页、navigate/document的跨站导航；原Host/Origin、API、POST、iframe、WebSocket限制保留。首次回归HEAD200预期错误，收窄为GET首页并保留HEAD拒绝后，本地5组合成检查通过。
- ECS现场重建镜像短ID2e7a8e577d6e并替换worker；旧worker此前login=not_started、mcp=not_started、view=off。未复用品牌凭证，当前worker为新30分钟窗口。
- 部署后真实公网TLS入口7项状态检查全部通过：直接首页200、聊天导航200；无鉴权/外部Origin/跨站API/fetch/POST均401。固定IP连接并正常校验证书，见[机器结果](evidence/r01-e03/chat-navigation-fix.json)。仅验证gateway，未执行品牌登录。
- 已请用户关闭旧页重新打开，临时密码不变；等待手机复测。R01仍进行中，D02待开始。

- 手机复测结果：用户确认“已进入连接页”，密码循环问题在本次手机访问中解除。已交接本人在专属官方窗口进行短信登录；账号归属、自动凭证交接、业务只读和真实断开尚待后续结果，不提升为R01通过。

### run06 真实手机登录与只读成功（2026-10-25）

- 用户确认Android浏览器进入连接页，并在专属官方窗口完成短信登录后回到连接页。Codex仅读取后台固定状态，未观察官方登录画面或读取凭证。
- 实际云端状态：started_at=2026-10-25T12:09:31.704Z；login_and_capture=completed_auth_context_closed；live_view=off；mcp=protocol_and_shop_read_passed。MCP initialize/tools_list=true，工具8个，固定公共示例地点queryShopList通过、shop_count=8。没有下单、取消或付款。
- 原机器白名单报告已保存于ECS的docs/delivery/evidence/r01-e03/cloud-phone-real-06.json；本地[观察转录](evidence/r01-e03/cloud-phone-real-06-observation.json)明确标记来源，配套[Workbench固定状态截图](evidence/r01-e03/cloud-phone-read-success.png)。未将转录冒充下载原件。
- 此次通过范围：真实云端、当前Android手机、官方短信登录、自动凭证交接、画面关闭、auth context关闭后的真实协议及门店只读。账号归属仍为not_verified；8家门店不能证明原会员身份。
- 已交接用户点击断开，待核对vault清理；官方撤销、双真实账号、朋友独立连接、iPhone真机及托管许可仍未验证。E03/R01不标通过，D02待开始。

### run06 真实断开及收尾（2026-10-25）

- 用户先误停留在已主动关闭的noVNC窗口，截图显示Failed to connect to server；后台已成功交接和只读，live_view=off。这是登录后主动断流的通用报错造成的UX问题，未记为品牌登录失败。指导切回原连接页后，用户确认“断开了”。待后续将该窗口改为明确的完成/返回提示；本次未实现这项UI改进。
- 在停止进程之前，docker exec仅统计vault中的.json凭证文件数量：连接成功后为1；用户断开后为0。未读取密文、密钥或真实Token。随后正常停止worker与Caddy，固定退出结果stopped=true/local_credentials=deleted/live_view=off；docker ps无本实验运行容器，ss显示80/443不再监听。见[清理证据](evidence/r01-e03/cloud-phone-cleanup.png)。
- 原脱敏机器报告已在ECS补充断开和退出结果；Workbench文件会话再次过期，原件本轮未下载，本地保留明确标注的[观察转录](evidence/r01-e03/cloud-phone-real-06-observation.json)和截图，不把转录称为原件。
- 本次断开删除的是本地凭证，未调用官方撤销；并未再尝试用Token调用官方接口。此spike没有持续业务后台任务，退出后实验入口与进程停止；正式产品调度停止及双真实用户验收不能据此宣称完成。
- ECS、代码、镜像、TLS卷和临时入口访问配置保留；80/443安全组规则为用户已批准状态，当前服务已停。ECS仍运行消耗试用额度。未下单、取消或付款；R01进行中、D02待开始。

## 用户请求ECS节省停机（2026-10-25—26，待安全验证）

- 用户明确要求停止ECS以保留试用额度，需要时再启动；保留磁盘、代码及镜像，不释放实例或新购资源。
- 10月25日尝试选择节省停机时，工具自动审批因用量限制未能完成，动作未执行；不能据此前表单准备认为已关机。
- 10月26日重新检查控制台仍显示运行中；选择正常停止+节省停机模式并提交，随后阿里云弹出安全验证。当前停机尚未完成，已交给用户本人验证；不把“提交”记为“已停止”。
- 控制台说明：节省停机停止CPU/内存等计算资源计费，保留系统盘并继续计费；重新启动公网IP可能改变，受当时库存影响。不创建EIP或快照来维持原入口。
- [当前待验证截图](evidence/r01-e03/ecs-stop-security-pending-20261026.png)。官方规则参考：https://help.aliyun.com/zh/ecs/user-guide/economical-mode 。

- 2026-10-26停机续查：用户报告安全验证一直空白。关闭并刷新控制台，关闭未请求的安全/备份推广（未开通），重新确认仍运行后再次选择正常停止+节省停机并提交；安全验证仍空白。停机未确认成功，需要用户重新登录控制台完成验证。未绕过验证使用其他通道关机，避免误称进入节省停机。
