# 开源底座评估

状态：公开资料初筛；LibreChat D01 已固定源码并通过本地 mock smoke，D02 能力核实待执行。
核查日期：2026-10-24。

## 评估标准

服务第一阶段完整用户流程，同时保留后续生活任务扩展空间。重点检查用户隔离、MCP 用户凭证、memory、操作审批、后台可靠性、移动端体验与商业二次开发许可。

## 候选与当前判断

| Repo | 公开资料中的可复用能力 | 当前缺口 / 限制 | 判断 |
| --- | --- | --- | --- |
| [LibreChat](https://github.com/LibreChat-AI/LibreChat) | 多用户、Agents、MCP、用户凭证、memory、skills；当前文档含审批和后台任务 | 交易业务与消费 UI；部分文档为 Latest/dev；后台执行可靠性需核实 | 首选候选 |
| [Hermes](https://github.com/NousResearch/hermes-agent) | 个人 memory、skills、cron、消息渠道、MCP | 消费者产品层、多租户与交易系统仍需建设 | runtime 备选 |
| [OpenClaw](https://github.com/openclaw/openclaw) | Personal agent 与工具 / 消息生态 | 默认可信操作者边界，多用户托管需专门设计 | 独立实例路线备选 |
| [nanoMuse](https://github.com/nano-muse/nanoMuse) | 多端个人助理、memory、MCP、审批与设备操作 | GPL、各端差异、生产稳定性和维护投入 | 交互研究参考 |
| [Kortix / Suna](https://github.com/kortix-ai/suna) | 完整 agent 平台、sandbox、connectors、审批与 triggers | 当前授权及 white-label 基础设施条件；产品偏组织项目 | 不作默认底座 |
| [LobeHub](https://github.com/lobehub/lobehub) | 产品界面和 agent 平台 | 当前衍生开发与分发的商业许可条件 | 授权明确后再评估 |

## License 证据

核查时 LibreChat、Hermes 主 LICENSE 为 MIT；仍需检查固定版本、依赖、第三方素材和品牌标识。Kortix LICENSE 为 Elastic License 2.0，README 另列有 white-label 条件；LobeHub 当前为 Community License；nanoMuse 为 GPL-3.0-or-later。不能把历史文章中的许可直接用于当前代码。

- [LibreChat LICENSE](https://github.com/LibreChat-AI/LibreChat/blob/main/LICENSE)
- [Hermes LICENSE](https://github.com/NousResearch/hermes-agent/blob/main/LICENSE)
- [Kortix LICENSE](https://github.com/kortix-ai/suna/blob/main/LICENSE) 与 [README](https://github.com/kortix-ai/suna#readme)
- [LobeHub LICENSE](https://github.com/lobehub/lobehub/blob/main/LICENSE)
- [nanoMuse LICENSE](https://github.com/nano-muse/nanoMuse/blob/main/LICENSE)

## LibreChat 功能证据与注意事项

- [MCP configuration](https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/mcp_servers)：Streamable HTTP、headers、customUserVars 与用户级凭证。
- [User Memory](https://www.librechat.ai/docs/features/memory)：需配置；用户 memory 管理。
- [Agents configuration](https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/agents)：审批、后台任务、checkpointer 等。
- [Scheduled Chats](https://www.librechat.ai/docs/features/scheduled_chats)：实验性、默认关闭。
- [OpenClaw 操作者边界](https://docs.openclaw.ai/start/onboarding)：个人 / 多用户部署边界参考。

上面的公开能力必须逐项在固定 tag/commit 上验证，尤其确认审批是否能绑定业务快照、工具能否绕过代理、凭证是否进入模型及进程重启后的行为。底座自带通用审批不等于订单确认已经完整实现。

## 下一步证据

记录选择的 tag、commit、运行环境、启动结果、功能 smoke check 和 license 核查，再更新 [ADR 0001](../decisions/0001-agent-foundation.md)。

2026-10-24 D01：已固定 v0.8.8 / `e8f3be08623663d4ad7f7241e693c94469b63bb0`（上游 Pre-release），官方镜像 BUILD_COMMIT 一致。基础运行、注册/登录、mock 聊天及刷新/重启恢复通过。根 LICENSE 为 MIT；workspace metadata 差异及第三方依赖条目有待分发前复核，见 [执行记录](../delivery/foundation-d01.md)。本次未证明表中 memory、审批、后台等能力可直接复用。
