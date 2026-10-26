# R01-E03 · 单用户远端浏览器 spike

状态：真实ECS公网HTTPS/WSS、本次Android官方登录、自动凭证交接、auth context关闭后的门店只读及断开/退出清理已验证。worker/Caddy已停，ECS保留。账号归属、官方撤销、双真实账号、iPhone及托管规则未验证；正式路线尚未采用。

## 路线与边界

一台专用于本次实验的 Linux VM，运行两个容器：Caddy 提供 HTTPS；worker 内运行单个受邀者的 Chromium、Xvfb、x11vnc、websockify、连接服务和鉴权 gateway。产品页与 noVNC 使用同一 origin；用户在手机浏览器打开专属登录窗口，在官方页面输入手机号、验证码和协议确认。模型不观察登录界面。

全部 HTTP / WebSocket 请求必须通过同一高熵 Basic invitation；gateway 校验 Host、Origin，WebSocket 必须带同源 Origin。gateway 去掉客户端的 Authorization，只向 loopback 产品 server 传递进程内随机 gateway secret；server 由固定配置的内部 owner 建立 Secure / HttpOnly / SameSite=Strict 会话。它是单用户实验身份，尚未接入正式产品登录。一个 stack 只给一位受邀者；第二位用户必须另建独立 VM / stack 与 invitation。合成双用户测试沿用 local preflight；未验证双真实账号。

noVNC 只向当前实验者传送登录画面，不向模型提供截图或 DOM。x11vnc `-nosel` 禁用剪贴板同步；capture hook 等待 VNC 进程退出、既有 WebSocket 断开后，才点击创建 / 查看或复制 Token。进程内 bridge 不写 OS clipboard；auth context 关闭后再加密保存并调用 MCP。录屏、trace、downloads、普通请求日志和 container logs 均关闭。账号识别仍需独立品牌侧证据。

凭证和 key 放在 `/tmp` tmpfs，目录 0700、文件 0600；退出清理，container 删除后不保留 vault。正常断开只删除本地凭证，官方 Token 需用户在官方控制台撤销。cloud provider / VM 管理员仍具有基础设施访问权；没有 KMS、物理内存擦除或 provider snapshot 审计承诺。禁止启用 VM 快照、外部 session recording 和远程调试端口。

worker 非 root、read-only rootfs、drop ALL capabilities、no-new-privileges、Chromium sandbox 开启、core limit 0。`seccomp.json` 基于 [Playwright v1.62.1 官方 profile](https://github.com/microsoft/playwright/blob/v1.62.1/utils/docker/seccomp_profile.json)；增加无条件允许 `chroot` syscall，供 Chromium 在自己的 user namespace 内初始化 sandbox。外层未授予 SYS_CHROOT / SYS_ADMIN。原版 profile 在 cap_drop ALL 下使 Chromium `sys_chroot` 失败，保留运行 01 失败证据。需要 VM 内核允许 unprivileged user namespaces；失败即停止，不降级为 `--no-sandbox`。

## 本地合成验证

从项目根目录运行；均无真实登录：

```sh
node scripts/connection/test.mjs
node scripts/connection/cloud/test.mjs
docker build --build-arg DEBIAN_MIRROR=mirrors.tuna.tsinghua.edu.cn -t personal-agent-r01-cloud:spike -f scripts/connection/cloud/Dockerfile scripts/connection
node scripts/connection/cloud/smoke.mjs
CONNECTION_DOMAIN=r01.example.invalid docker compose -f scripts/connection/cloud/compose.yaml config --quiet
```

主回归 7 组、cloud gateway / hooks 回归 4 组、真实 Linux 容器合成 smoke 6 组通过。容器 smoke 在 127.0.0.1:3098 上运行、测试结束删除容器；当前 harness 在 macOS 使用 bundled Playwright 路径，未承诺 Linux host harness 可直接复用。容器本身不依赖宿主 Playwright。

初次 Debian HTTP 源被本机 Docker 代理拒绝；HTTPS 重试还暴露 slim 镜像缺 CA。最终从固定 Caddy 镜像引入 CA，使用可访问的 Debian 清华镜像，保持 TLS 与 Debian 签名校验。默认仍用 deb.debian.org；可通过 build arg 选择经核查镜像，不关闭 TLS / GPG。

## 实际部署步骤（尚未执行）

由开发者操作，用户只需登录云账号并在手机完成瑞幸身份验证。准备一台独立 Debian 12 VM，建议 2 vCPU / 4 GiB / 至少 20 GiB disk，Docker Engine + Compose。AMD64 尚未实测；首次云端先执行合成检查。防火墙仅开放 HTTPS 443、证书签发 80，以及限制来源的 SSH；不要发布 3091 / 5900 / 6080 / 8080 / CDP。禁用备份 / 快照 / 录屏。

将 `scripts/connection/` 与所需项目目录结构复制到 VM，不复制整个 `work/`、本机 vault 或任何历史凭证。项目根目录由 root 执行准备（生成私有 invitation；不会打印密码）：

```sh
node scripts/connection/cloud/prepare.mjs
```

`work/connection-cloud/private/access.json` 交给 UID 1000 的 worker 只读；`invitation.txt` 保持 0600，仅供实验者直接查看，不贴入聊天 / prompt。真实部署不要设置 `CONNECTION_SYNTHETIC_TEST`。

设置 `CONNECTION_DOMAIN` 为指向 VM 的 hostname。短时实验可评估 `<公网IP>.sslip.io`，无需先购买域名；这是第三方公共 DNS，实际 DNS / TLS / 手机可达性必须先测。域名来源见 [官方说明](https://nip.io/)。不能取得合法 HTTPS 时不输入真实验证码。

```sh
export CONNECTION_DOMAIN='<本次实验域名>'
docker compose -f scripts/connection/cloud/compose.yaml build
docker compose -f scripts/connection/cloud/compose.yaml up -d
```

使用 DNS / TLS / 无鉴权 401 检查，确认只开放受保护入口，再由用户打开 HTTPS 页面、输入实验 invitation、点击连接及专属窗口。手机侧只操作官方 UI；不截图或录屏。成功后回产品页查看固定结果，保存 `/evidence/latest-cloud.json` 脱敏状态。业务只读只允许官方文档示例公共地点的 queryShopList；只保存数量与状态。若 schema / 返回格式不符，停止并保留固定失败状态，不猜测内部 API。

每次 worker 最多 30 分钟。到时关闭连接 / 浏览器 / 显示服务；**不会自动删除 VM，Caddy 也可能仍运行，VM 会继续计费**。实验结束开发者立即 `docker compose ... down -v`，按明确资源授权删除临时 VM、相关磁盘 / IP / 备份，并从云控制台核对无剩余计费资源。保留脱敏证据后删除 invitation、access config 与临时工作目录。官方 Token 由用户在官方控制台撤销；服务端撤销效果另测。

## 候选资源与费用（2026-10-24 核查，未开通）

候选 DigitalOcean Basic / Regular 2 vCPU + 4 GiB，官方列价 $0.03571 / 小时，月上限 $24；2 小时纯计算约 $0.07142。最小计费为 60 秒或 $0.01，取较高者。税、账号验证 / 预授权、额外服务及真实可选规格以购买页为准。关机仍计费，需销毁资源停止该 VM 计费。不开额外备份、volume 或负载均衡。

来源：[价格](https://www.digitalocean.com/pricing/droplets)、[计费规则](https://docs.digitalocean.com/products/droplets/details/pricing/)、[区域](https://docs.digitalocean.com/platform/regional-availability/)。新加坡是候选区域，尚未验证瑞幸云出口是否被接受。云供应商会处理该 VM 中的登录流量和内存；用户需在开通前同意此短时数据处理边界。官方多消费者托管许可仍未确认，技术准备不构成许可结论。

## 云供应商优先级更新

2026-10-24 用户要求优先人民币支付的国内服务商，DigitalOcean 注册 / 付费推进暂停，保留上方历史候选报价。当前先只读核对阿里云中国站 ECS 香港试用资格，腾讯轻量备选，AgentBay 另作能力验证。详见 [云资源复核](../../../docs/research/cloud-selection-r01.md)。未取得明确批准前不领取会开通后付费的权益、不充值、不创建可能收费的资源。

## 2026-10-25 实际云端状态

用户已创建阿里云香港 Ubuntu22.04 / AMD64 的2核4GiB ECS；构建与六组cloud_vm_synthetic检查通过，完整JSON见项目delivery/evidence。私有production-mode worker启动及无鉴权401通过，尚未实际官方登录。用户选择保持私有，80/443待提交规则已取消，公网HTTPS未启动。临时worker已停止并清理tmpfs vault；源码、镜像与私有访问配置保留。手机私有接入通道尚未配置。未销毁ECS，保留运行会继续消耗试用额度；不得据本次合成结果宣称手机、有效Token只读或账号归属通过。

## 已搁置：私有手机接入 · run05（2026-10-25）

产品目标为Android与iPhone浏览器；当前只用发起者的Android实测。用户已明确同意本次采用Tailscale私网方案，官方客户端1.104.2已安装于现有ECS；账号登录、手机安装和VPN由本人完成。比较、费用与数据处理边界见[调研](../../../docs/research/private-mobile-r01.md)。

该路线因用户安装、登录和VPN步骤过多而搁置。ECS客户端已停止并卸载；不再要求用户安装或登录Tailscale；删除活动private compose配置。准备过程和证据保留于experiment与delivery，重新启用需用户明确提出。

## 当前：浏览器 HTTPS 入口 · run06

用户已在安全组提交时明确确认：仅为现有ECS向公网开放TCP80/443，其他规则不变。采用原 `compose.yaml` / Caddy / 高熵invitation；手机使用普通浏览器，不需VPN或新服务账号。80仅用于ACME证书签发与HTTPS跳转，443的产品/API/noVNC/WSS全部由gateway鉴权。worker、VNC与CDP不发布到宿主。

先用单独合成access与evidence目录覆盖worker挂载，设置 `CONNECTION_SYNTHETIC_TEST=1`，验证公网CA TLS、HTTP跳转、401、Secure cookie、WSS/RFB、捕获前断流及断开。`public-smoke.mjs`只认固定合成invitation，不读取真实配置或vault。合成预检结束后停止并清理合成worker，再使用原私有invitation配置启动真实worker；此时必须移除合成环境变量与覆盖挂载。真实登录只由本人操作，不观察其登录画面。

实验仍限30分钟；Caddy与VM不会随worker自动释放。结束时停止worker和HTTPS容器，核查tmpfs凭证已清理；ECS按用户选择保留，仍消耗额度。

### run06 已执行结果与已知UX问题

真实手机官方登录后自动交接成功，MCP8工具及queryShopList8家门店通过；用户断开后凭证记录为0，停止worker/Caddy后tmpfs清理、80/443不再监听。账号归属仍not_verified。

聊天链接的cross-site导航曾触发Basic密码框循环；gateway现只允许带有效invitation且无Origin的GET首页navigate/document请求，跨站API/fetch/POST仍拒绝，本地5组和云端7项检查通过，手机重试成功。

当前原始noVNC窗口在凭证捕获前主动断流后仍显示Failed to connect，用户需切回原连接页查看结果/断开；后续应改为明确的完成提示。本次未改变这项UI，也未重新启动服务。
