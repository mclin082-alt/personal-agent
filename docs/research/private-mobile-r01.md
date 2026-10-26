# R01 · 手机私有接入候选（已搁置）

核查日期：2026-10-25。本次测试设备：用户自用 Android；未确认已有 VPN / SSH 客户端。产品面向 Android 与 iPhone 浏览器，测试设备不限定目标用户范围。当前未开通新服务。

| 候选 | 手机设置与 HTTPS/WSS | 安全边界、费用及第三方 | 当前判断 |
| --- | --- | --- | --- |
| Tailscale + Serve | 安装官方手机客户端、登录、同意系统 VPN；浏览器访问 ts.net HTTPS；Android 与 iPhone 均需分别实测 WSS 和输入体验 | ECS 不新增公网入站规则；私网策略仅手机到 ECS TCP443，另保留应用 invitation。引入 Tailscale coordination / 可能的 DERP relay、身份提供商及证书 CA | 优先候选；需要用户同意新服务、亲自登录 |
| 手机 SSH local forwarding | 安装支持转发的 SSH app、导入专用受限密钥、保持后台；另解决手机浏览器可信 HTTPS 与域名指向 | 可复用现有22端口，不需新 VPN SaaS；客户端是否免费取决于具体产品；当前没有现成手机 SSH 凭证 / TLS 路径 | 设置更多，本轮暂不实现；不能以忽略证书警告替代 TLS |
| 自建 WireGuard | 手机客户端、密钥与配置导入；另准备可信 HTTPS | 无新增 VPN SaaS，但通常需要可达 UDP 入站端口 | 当前不满足“不扩大公网访问”，搁置 |
| 阿里云 Workbench / Cloud Assistant 转发 | 已有电脑 Workbench Shell；官方电脑客户端支持 loopback 端口转发；手机文档描述 SSH/RDP 登录 | 可沿用云供应商，但官方资料未证明手机浏览器可直接访问本 worker 的 HTTPS/WSS | 证据不足；不能把能打开手机 Shell 当作 noVNC 可用 |

## Tailscale 候选的具体边界

- Serve 仅在 tailnet 内提供本地服务，适用 tailnet access controls；Funnel 是另一个公网发布功能。本实验不启用 Funnel，核对 Serve 配置没有 AllowFunnel，tailnet policy 不授权 funnel capability。只允许本次 Android 节点访问 ECS TCP443；不沿用默认全互通策略承载真实登录。不启用 exit node、subnet route 或 Tailscale SSH。
- 官方说明通常无需开放防火墙入站；不能直连时可经 DERP 中转，延迟可能影响画面。DERP 转发 WireGuard 密文；Tailscale 仍处理账号、设备、公钥、连接元数据。ECS 上的 Serve 终止 TLS，阿里云管理员及 ECS 管理员保留基础设施访问能力。
- Serve 要求 tailnet HTTPS。证书会公开节点与 tailnet 的完整 DNS 名称到 Certificate Transparency；使用中性名称如 r01-mobile，不放姓名、手机号或品牌凭证。公开域名记录不使网站公开可访问。
- 官方 Personal 价格页为 $0，适用个人非商业用途；仅在实际账号确认为该免费计划时继续本次个人 spike，不启动收费 trial / 绑定支付 / 升级。后续产品商业部署需重新评估许可与费用。现有 ECS 仍消耗试用额度，网络流量按原 ECS 规则。
- 手机可能已有其他 VPN；Android 的 VPN 冲突与国内网络下 Tailscale 登录 / DERP 可达性均待实测。可达性不成立就记录失败，不改用公网 tunnel。
- worker 通过独立 compose.private.yaml 只映射 ECS loopback 3099。不启动原 compose 的 Caddy；Host / Origin 使用实际 ts.net HTTPS origin。Serve 转发 Basic auth、Host、Origin 与 WebSocket 的实际行为必须先用合成数据检查。

## 进入真实登录前的 gate

同账号两节点与最小访问策略 → 有效 HTTPS（手机无警告）→ 无 invitation 401 → 有 invitation 产品页与 Secure cookie → 同源 WSS/RFB 可用、跨 Origin 拒绝 → 捕获前关闭现有画面连接 → 全程不截图 / DOM dump / 录屏 / 日志 → 用户亲自登录。30分钟 worker 上限保留。

账号归属仍独立待验证：公开 queryShopList 成功不能证明会员身份。当前官方自动捕获会迅速关闭登录画面，尚无安全的账号核验暂停点；若官方 UI 没有可核对证据，保留未验证，不采集个人资料、不猜私有接口。断开后检查本地引用、vault、后续查询拒绝与后台停止，官方撤销另测。

## 官方来源与证据边界

- [Serve](https://tailscale.com/docs/features/tailscale-serve)：tailnet 范围、access control、HTTPS 与 Funnel 区别；不证明本项目 WSS 已通过。
- [HTTPS](https://tailscale.com/docs/how-to/set-up-https-certificates)：MagicDNS、证书与 CT 名称公开。
- [Android](https://tailscale.com/docs/install/android)：官方安装渠道、SSO 和 VPN 设置。
- [防火墙](https://tailscale.com/docs/reference/faq/firewall-ports)、[DERP](https://tailscale.com/docs/reference/derp-servers)：无需新增入站的候选依据及中转加密，不保证当前网络可达。
- [价格与用途](https://tailscale.com/pricing)：当前 Personal 免费计划与非商业范围，实际账号尚未核对。
- [阿里云客户端转发](https://www.alibabacloud.com/help/en/ecs/user-guide/use-alibaba-cloud-client-to-manage-ecs-instances)、[手机 Workbench](https://help.aliyun.com/en/ecs/user-guide/login-using-the-workbench-instance-on-ali-cloud-app)：不构成手机 Web/WSS 转发支持证据。

## 产品验收范围澄清（用户确认）

Tailscale 是当前“保持私有入口”条件下的实验接入依赖，尚未决定作为产品要求。若朋友首次连接也必须安装 VPN，则须记录为额外步骤并评价是否满足 P02；不能把实验成功写成纯浏览器首次连接已通过。Android 与 iPhone 浏览器均在产品目标范围；当前没有 iPhone 真机证据。

2026-10-25后续处置：用户明确要求砍掉VPN/新客户端流程，改用简单浏览器入口，并在实际安全组提交前确认开放80/443。Tailscale候选不再推进，客户端已从ECS停止并卸载；本页保留研究历史，不是当前方案。
