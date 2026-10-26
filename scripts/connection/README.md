# R01-E03 · Local connection preflight

隔离 worker 的本地 spike，独立于 LibreChat 和模型。对应 [experiment](../../docs/experiments/R01-connection.md#r01-e03--隔离云浏览器登录与凭证交接)。不代表正式底座、云部署或 P02 已通过。

## 运行

需要 Node 24、Chrome、Playwright；默认复用本机 Codex bundled dependency。其他机器通过 `CONNECTION_NODE_MODULES` 指定包含 Playwright 的 node_modules 绝对路径。

```sh
node scripts/connection/test.mjs
node scripts/connection/run.mjs
```

启动器打开一个专用 Chrome 产品窗口；只能用该窗口访问，普通新标签页不会获得实验会话。点「连接瑞幸」后在新开的官方窗口完成人工登录和协议确认，随后 worker 经公开 UI 自动创建 / 查看 Token，触发官方复制按钮，将结果写入进程内通道，不写 OS clipboard。关闭官方浏览器 context 后，凭证先加密保存，再执行 MCP `initialize`、`notifications/initialized`、`tools/list`，随后只调用 queryShopList（官方文档的公共示例坐标）。不调用其他业务工具，不下单。用户无需处理 Token。不要在登录期间截图、检查 DOM、抓网络响应、打开 DevTools 或通过聊天传验证码。

30 分钟后实验自动关闭。登录等待上限 10 分钟。关闭专用 Chrome 或发送 SIGINT 会断开本地连接并删除本次凭证。官方侧 Token 不会自动撤销；用户可在官方控制台删除，官方服务端撤销效果另测。

## 边界

- 仅绑定 `127.0.0.1:3091`。随机 HttpOnly / SameSite=Strict 会话由启动器注入；身份由启动器生成。没有 HTTP 注册、任意 user_id 或 bootstrap 入口。这是开发会话，未接入产品真实登录；不能作为 ID01 完成证据。
- 独立的非持久化 browser context；不复用用户已有 Chrome profile。worker 不导出截图、DOM、trace、Cookie、Token 或 MCP 原始结果；不调用模型。该隔离是 context 与模块职责隔离，尚无独立 OS worker / container 边界；同一 Node 进程有 UI server 与凭证服务。
- `work/connection-spike/private/`（Git 忽略）保存 AES-256-GCM 密文与独立 key 文件（目录 0700，文件 0600）。两者均由同一 OS 用户访问，尚无 KMS、独立密钥权限或生产轮换。用户归属加入 AAD，跨用户读写被拒绝。
- 正常退出删除本次凭证；SIGKILL / 机器崩溃可能留下密文，启动器不恢复旧连接，崩溃后需手工清理此实验目录，必要时官方删除 Token。JS 字符串不能承诺内存可靠清零；没有开启 heap dump、core dump 或 tracing。浏览器临时 profile 清理由 Playwright 管理，磁盘取证级清除未验证。
- 手机截图只证明 390px 布局；实际手机输入与云端风控未验证。浏览器直接在本机显示，尚无远端 live view 或敏感输入代理。
- MCP 协议检查成功不证明服务端校验了凭证，也不证明原会员账号归属。新版本已实现固定公共地点门店只读查询，但真实有效凭证查询仍待新登录；删除后服务端拒绝和双真实账号隔离未验证。
- 只使用官方公开 UI 和 MCP endpoint；未调用未公开 API，未绕过验证码或反自动化。多消费者托管规则仍待核查；尚未选云供应商或付费。

## 证据

`docs/delivery/evidence/r01-e03/preflight-tests.json` 是合成数据测试结果；`mock-mobile.png` 是 mock 页面。真实运行仅保存 `latest-real-preflight.json` 的固定状态枚举、协议检查布尔值与工具数量，不保存真实账号信息、凭证、原始响应或错误详情。该文件不包含云端、会员归属或业务查询通过结论。

## 2026-10-24 继续验证

真实 cloud + 手机路线的部署包、边界、资源与步骤见 [cloud README](cloud/README.md)。本机 Linux 容器合成链路通过，尚未创建 cloud computer。当前优先完成云端新登录，暂不启动本地真实重登。

`node scripts/connection/public-probe.mjs` 只用明确无效的合成凭证作官方 MCP 负向对照，实际返回 HTTP 401；不读取旧 vault，不证明原会员账号归属。业务只读实现核对 tool schema 和成功响应，只保留 shop_count；未知格式 fail closed。官方 8 工具无 profile / 会员标识查询，账号归属仍须补品牌侧证据，不猜订单 ID。
