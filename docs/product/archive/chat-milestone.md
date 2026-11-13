> Archived 2026-11-13 ([ADR 0037](../../decisions/0037-feishu-and-repo-split-by-question-and-one-front-door.md)): historical, kept as written; the current design / requirements are listed in [project-map §0](../../project-map.md).

# C01 · 云端聊天里程碑

2026-10-26 用户确认：先交付最基础的云端多用户 Chatbot，随后联网搜索、memory、后台任务与个人环境，再接瑞幸。长期平台方向和瑞幸业务需求保留。

状态：已完成（2026-10-26）。

## 用户验收

本人和朋友通过同一个 HTTPS 网址，用各自账号登录并与真实模型聊天。两人各自保存历史，退出后重新登录可以找回；关闭开发电脑后仍能使用。后端不得允许读取另一账号的聊天。

本轮模型提供方已选千问；具体地域 / 业务空间、模型与授权由安全配置确定。朋友自己设置密码，开发者不代发消息、不要求朋友配置 API key。

本轮不含联网搜索、memory、品牌连接和订单。两人真实试用不代表平台 1,000 注册 / 20 执行环境目标通过。

执行：[C01](../../delivery/cloud-chat-c01.md)。

## 验收结果

- 发起者在桌面浏览器使用自己的账号完成两轮真实千问聊天，刷新和服务重启后历史完整。
- 朋友通过邮箱绑定的单次邀请，在真实手机上自行完成注册和登录，并完成两轮真实千问聊天；Chat History 显示自己的会话。
- 自动化普通用户验证了按 conversation / messages ID 和历史列表的跨账号拒绝；API 与 Mongo 重启后原会话恢复。
- 证据与失败历史见 [C01 执行记录](../../delivery/cloud-chat-c01.md)。本结论只覆盖最基础云端多用户 Chatbot，不覆盖联网搜索、memory、后台任务、个人环境或瑞幸。
