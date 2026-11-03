# Personal Agent repo 重选型 · 2026-10-29

状态：公开文档初筛，未固定 commit、未 clone 或运行候选。排序是下一轮验证优先级，非部署验收结论；不覆盖 2026-10-24 的历史评估与 ADR。

## 需求基线

依据用户提供的 Product Discovery Brief PDF、Task Catalog V0.2、当前项目 vision / PRD / implementation-plan / system-architecture。新方向优先研究学生作业、上课、取件；原瑞幸需求保留历史，本轮不自动修改产品基线。

选型目标：本地少量修改后部署阿里云，尽量复用完整产品。优先：手机/Web 输入文字图片文件、跨聊天 memory、持久事务与完成证据、日历/任务/提醒、离线后的主动跟进、用户服务连接、朋友独立账号和数据、可部署性。首次连接的用户体验同样计入改造量。1000注册/20执行仍是后续容量目标，任何候选本轮都未证明达到。

## 建议验证顺序

1. **LIA-Assistant**：完整多用户产品优先。官方文档列出独立账号/连接/memory、PWA、个人首页、Google/Apple/Microsoft 邮件日历任务、周期提醒、主动跟进、MCP、Linux Docker Compose 安装。预计重点验证中文、国内服务/微信渠道、学生任务完成证据和安装复杂度。AGPL-3.0，采用前确认产品分发和源码提供方式。未验证实际质量。
2. **HKUDS/nanobot**：轻量、渠道优先。官方列出 WebUI、memory、cron/heartbeat、长期目标、MCP、微信/飞书等渠道、Docker 部署，MIT。微信指南明确扫码与长轮询，不能由此推导所有账号可用或无限主动发送。待核查独立用户数据隔离、日历任务插件、产品 Agenda；README 是 current source，不能假定 stable 都有。
3. **OpenClaw**：广泛 channels、memory、automation、tools/plugins、Gateway，MIT。官方 team setup 明确一个 Gateway 一个 trust domain，互不信任的用户需分开 Gateway。省掉许多 runtime/渠道开发，但独立用户托管与注册连接流程仍需核查。
4. **Hermes Agent**：memory/skills、cron 与消息投递、多个 execution backend，MIT。适合直接部署个人 agent；面向消费者的独立账号、Agenda 和服务连接流程本轮未证明现成。
5. **CopilotKit/OpenMuse**：MIT，现成手机/Web、任务进度/审批、memory、Gmail/Calendar adapters、浏览器和 Linux workspace。明确 Alpha，Rich Threads 需要 CopilotKit Intelligence key；官方验证主要为 fictional workspace，live Google 验收未涵盖，device push 仍列 roadmap。产品形态契合，端到端成熟度待实测。
6. **nanoMuse**：现成手机/桌面/Web、memory、routines、国内模型与飞书/钉钉/企微、可自托管 relay，GPL-3.0-or-later。运行方式强调设备本地 agent + relay；纯云端多用户 web 产品部署和 calendar/task 连接覆盖需继续核实。
7. **openai/codex**：适合作为嵌入式 agent runtime；App Server 提供会话、认证、审批和流式事件。完整消费产品 UI、日历任务域、消息渠道和调度仍需上层产品提供。优先配合有现成产品层的项目，不以它替代全部产品建设。

条件调整：如果明确以微信两人试用为首个里程碑，nanobot 提到第一；如果 AGPL 不符合发布计划，LIA 需调整顺位。上述都是基于公开材料的工程判断，尚无可信工时估算。

## 排除与纠正

Open Assistant 上轮曾被列为开源候选；本轮查到根 LICENSE 标 BSL 1.1，具体文本限制商业产品/第三方商业服务，撤回其默认推荐。LibreChat 保留为已有可用聊天资产，但目前缺少证据证明继续围绕它补全比上述完整产品更省工作。

## 下一轮实验建议（尚未执行）

先试 LIA 与 nanobot。各限半个工作日，固定版本后原样启动；同一套合成作业通知测试输入、记忆、提醒、变更/去重、完成确认、重启保留与第二用户隔离。先配置/现有插件，遇到需大改核心或主要路径为 demo 就保留失败证据并转下一候选。阿里云兼容性要验证容器、持久卷、HTTPS、后台进程及目标地区模型/外部服务连通性；Linux/Docker 支持仅证明可移植路径。本轮没有启动云资源、调用真实模型或发消息。

## 官方来源（核查日 2026-10-29）

- [LIA README](https://github.com/jgouviergmail/LIA-Assistant)、[部署](https://github.com/jgouviergmail/LIA-Assistant/blob/main/docs/guides/GUIDE_SELF_HOSTING.md)、[LICENSE](https://github.com/jgouviergmail/LIA-Assistant/blob/main/LICENSE)
- [nanobot](https://github.com/HKUDS/nanobot)、[微信接入](https://github.com/HKUDS/nanobot/blob/main/docs/guides/wechat-ai-agent.md)、[部署](https://github.com/HKUDS/nanobot/blob/main/docs/deployment.md)
- [OpenClaw](https://github.com/openclaw/openclaw)、[Team trust boundary](https://docs.openclaw.ai/start/teams)、[Automations](https://docs.openclaw.ai/automation/cron-jobs)
- [Hermes](https://github.com/NousResearch/hermes-agent)
- [CopilotKit/OpenMuse](https://github.com/CopilotKit/OpenMuse)、[验证边界](https://github.com/CopilotKit/OpenMuse/blob/main/docs/VERIFICATION.md)
- [nanoMuse](https://github.com/nano-muse/nanoMuse)
- [Codex App Server](https://learn.chatgpt.com/docs/app-server)
- [Open Assistant LICENSE](https://github.com/open-assistant-org/open-assistant/blob/main/LICENSE)
