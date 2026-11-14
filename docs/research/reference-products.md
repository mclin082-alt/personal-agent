> Related notes and trials (not sourced facts): Feishu Personal Agent → "01 Market & Competitors" (https://jcn6q1v5652h.feishu.cn/wiki/ETB9wTP4VirGY2kj1OdctBllnSd). This file keeps the sourced facts decisions rely on.

# 参考产品调研 · Muse 与 Instinct

状态：公开资料整理；未实际使用或独立审计这些产品。
核查日期：2026-10-24；以下来源来自本轮会话研究，需要在实施相关能力前复核。

文档职责：本文件整理外部产品与基础设施事实及证据边界；它为 experiment 提供输入，不替项目作正式路线决策。目录规则见 [Research README](README.md)。

## 整体系统架构

Muse 的系统组成、个人环境与共享平台边界、来源及未知事项，统一见 [Meta Muse 整体系统架构研究](meta-muse-architecture.md)（2026-10-26 核查）。本文件继续维护产品与集成路径概览。

## 可确认的路径

| 路径 | 一手资料描述 | 对本项目的启发 |
| --- | --- | --- |
| 浏览器代操作 | Meta 描述独立浏览器、用户接管、凭证存储及受控填入 | 服务缺少 API 时可能使用受支持网页流程；仍需处理验证码、风控和授权 |
| 统一钱包 | Stripe 列出 Muse、Instinct 使用 Link agent wallet | 支付连接可以跨商家复用；不等同于已获得每家商户账号权限 |
| 平台集成 | Shopify 文档描述 Meta / Muse direct checkout | 一个商业平台可覆盖多个符合条件的商家 |
| 游客购买 | Shopify 商家可选择是否强制登录结账 | 部分购买无需先创建或连接品牌账号 |

不能从「可以购物」推断「所有商家都免登录」「Meta 账号自动等于品牌会员账号」或「已有会员权益总能使用」。Instinct 的完整登录维护实现缺乏足够一手细节。

## Muse 安全原则

模型提出动作，独立权限系统决定是否执行；真实凭证隔离；批准绑定具体操作；最小权限与隔离限制损失；用户能接管和撤回。我们的具体落地见 [安全设计](../design/platform/security.md)。本项目尚未实现同等级安全能力。

## 一手来源

- [Meta：How We Built Safety Into Muse](https://research.meta.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse)：浏览器、凭证、Sentinel、购买批准及隔离。
- [Meta：Muse Shopping](https://ai.meta.com/muse/shopping)：购物、价格跟踪、退货等公开产品介绍。
- [Stripe：Helping personal agents shop more intelligently and reliably with Link](https://stripe.com/blog/helping-personal-agents-shop-more-intelligently-and-reliably-with-link)：Muse、Instinct 的 Link 集成。
- [Link agent wallet](https://link.com/agents) 与 [Privacy Center](https://link.com/privacy-center)：支付授权、使用范围和数据流；当前资料标注美国消费者适用。
- [Shopify：Selling on Meta](https://help.shopify.com/en/manual/online-sales-channels/agentic-storefronts/meta)：catalog、direct checkout、商家履约及跳转。
- [Shopify：Checkout form options](https://help.shopify.com/en/manual/checkout-settings/checkout-form-options)：登录要求由商家设置。
- [Instinct 官网](https://instinct.com/)：任务与设备操作的公开介绍；没有完整技术规范。

## 后续研究边界

评估浏览器路线时，需要单独验证目标网站允许的操作、会话维护、用户接管、凭证隔离和真实成功率。美国支付钱包经验不能直接作为国内支付可用性的证明。

## 2026-10-24 补充：云浏览器连接路线

用户提出在产品内提供云浏览器完成手机号短信登录，再由服务端自动配置 Token。本轮重新核查一手资料，形成以下候选依据；尚未实现或在云环境实测。

| 来源 | 可确认事实 | 证据范围 |
| --- | --- | --- |
| [Meta Muse 安全架构](https://research.meta.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse) | 每用户云环境；浏览器可接管；专用凭证 UI 将输入直接交给 authd；凭证与 agent runtime 隔离；用户接管或凭证填入期间暂停 agent | Meta 自述架构，不证明瑞幸适配 |
| [Instinct 官网](https://instinct.com/) | 宣称可操作手机和电脑、完成购物等任务 | 未公开足够信息确认登录、OTP、Token 获取与隔离的具体实现 |
| [Stripe Link](https://stripe.com/blog/helping-personal-agents-shop-more-intelligently-and-reliably-with-link) | 确认 Muse 和 Instinct 接入 Link agent wallet | 支付集成，不证明品牌登录机制或国内支付支持 |
| [Browserbase Live View](https://docs.browserbase.com/platform/browser/observability/session-live-view) | 实时用户接管，可嵌入产品；手机键盘需要额外适配 | 基础设施能力；不保证目标站点接受云浏览器 |
| [Browserbase Contexts](https://docs.browserbase.com/platform/browser/core-features/contexts) | 可跨 session 保存 cookies 与站点存储；站点仍可使登录失效；建议每站点每账号独立 Context | 登录态持久化，不等于自动续期 |
| [Cloudflare Human in the Loop](https://developers.cloudflare.com/browser-run/features/human-in-the-loop/) | 支持显式 handoff，用户处理登录或敏感输入后再恢复脚本 | 可复用交互模式，不代表我们的系统已实现暂停与隔离 |

### 可供本项目验证的候选

优先验证“云浏览器只承担首次连接，后续业务走官方 MCP”的混合路线。用户在产品的连接窗口操作瑞幸官方登录页，输入手机号和验证码；独立 connection worker 通过官方控制台已提供的 Token 操作取得凭证，直接存入按可信 user_id 分区的加密凭证存储。模型只获得 connection_id 和连接结果。验证码不进入聊天、memory、模型 payload、日志或录屏。

用户接管期间暂停 agent 的观察和操作；凭证操作期间关闭截图、DOM dump、trace、剪贴板同步及录屏等可能泄露凭证的路径。不同用户独立 browser context；前端不获得 CDP 地址或其他用户的 live-view 链接。若云浏览器供应商处理真实登录数据，需明确数据流、存储与访问边界。

先验证手机输入体验、云端登录成功、官方控制台 Token 安全交接、关闭浏览器后官方 MCP 只读成功、账号归属与双用户隔离、过期重连及断开撤销。未登录的门店查询成功不能单独证明账号绑定。Token 获取自动化及多消费者托管是否符合瑞幸接入规则仍待核查，不将技术可操作性当成官方许可。

研究材料支持先做最小 connection spike，再按真实手机测试比较托管浏览器与自建 Chromium worker；尚未选供应商。具体 experiment 定义与路线处置见 [R01-E03](../experiments/R01-connection.md#r01-e03--隔离云浏览器登录与凭证交接)。

## 2026-10-24 · R01-E03 自建短时 worker 候选核查

- [noVNC 官方说明](https://novnc.com/info.html) 描述现代手机浏览器支持；[websockify](https://github.com/novnc/websockify) 提供 WebSocket 到 VNC TCP 的桥接。当前部署包使用 Debian noVNC 1.3.0 与 websockify 0.10.0，本机 Linux 容器 RFB 链路已测，真实手机未测。公开支持声明不替代目标手机测试。
- [Playwright Docker](https://playwright.dev/docs/docker) 建议使用独立用户及所需 seccomp profile 保留 browser sandbox。项目固定 v1.62.1 profile，并为 cap_drop ALL 下 Chromium user namespace 的 sandbox 初始化增加 chroot syscall；具体失败与验证见 Delivery。
- [DigitalOcean Basic 价格](https://www.digitalocean.com/pricing/droplets)：2 vCPU / 4 GiB Regular 列价 $0.03571/hr、月上限 $24；2 小时纯计算约 $0.07142。官方[计费说明](https://docs.digitalocean.com/products/droplets/details/pricing/)说明关机仍计费，资源必须销毁才能停止该 VM 计费。最低 60 秒或 $0.01，取较高者。购买页税费 / 预授权 / 实际规格未核查，未开通账户或创建资源。
- [官方区域表](https://docs.digitalocean.com/platform/regional-availability/)列出 Singapore `sgp1`，作为短时候选；瑞幸对该地区 cloud IP 的接受情况未知。
- [sslip.io / nip.io 官方说明](https://nip.io/)提供 IP 嵌入 hostname 的公共 DNS，可作为无需购买域名的临时实验候选；实际 DNS、HTTPS 证书与手机连通性未测。
- 自建路线让登录画面、Cookie、Token 和 vault 留在用户授权的 VM；云供应商仍有基础设施访问能力。尚未完成云服务条款 / 数据处理条款评估，未确认瑞幸多消费者托管许可，因此只完成部署准备，未采用正式路线。
