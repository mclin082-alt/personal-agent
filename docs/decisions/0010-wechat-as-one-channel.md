# ADR 0010 · 微信是输入渠道之一，App 是主场

> **Note 2026-11-04:** RM01 part B was not run as a separate test ([ADR 0016](0016-web-phase-dashboard-without-reminders.md), [RM01](../experiments/RM01-reminders-and-channels.md)); inbound message types are recorded during S6 with real accounts. This decision is unchanged.

日期：2026-11-03。状态：**Accepted**。关联：[PRD v0.2](../product/prd-v0.2.md)、[RM01](../experiments/RM01-reminders-and-channels.md)。

## Context

Strategy Brief 原建议 pilot 由发起者运营一个微信号、人工审核后再提醒（concierge pilot）。2026-11-03 讨论中：

- 用户提供事实：微信官方支持个人 AI agent / chatbot 渠道，用户已实测 OpenClaw 与 TODAY 两个 personal agent 均可接入。每个用户可以有一个 AI 联系人，消息直接到达对应系统。
- 用户明确：**系统自己处理文字和图片，不由发起者人工处理**；不做 concierge pilot。
- 用户明确：要做的是 Muse 式产品，**有自己的 App**（提醒、日历、任务核对）；微信只是沟通渠道之一，不是全部。
- 用户确认：AI 渠道**不能由我们主动先发消息**给用户（原「测试 1」），只能在用户发消息后回复。
- [HC04 记录](../experiments/Hermes-cloud.md)：一个微信账号连接新的 AI agent 时，微信提示会移除既有连接（当时为 TODAY），即每个微信账号同时只有一个 AI 连接。

## Decision

1. 接入微信官方 AI agent 渠道，学生扫码把自己的微信 AI 联系人连到我们的系统。
2. 微信消息与 App 内消息进入**同一个收件箱**：同一会话、同一任务、同一状态。
3. 微信用于**接收**与**即时回复**（例如回复识别出的任务供确认）。提醒不依赖微信主动推送，由 App 与手机自带提醒承担（[ADR 0011](0011-web-first-and-phone-native-reminders.md)）。
4. 不使用非官方微信自动化工具。
5. 系统自动处理，不设人工审核环节；安全检查由学生本人确认任务承担（PRD F05）。

## Alternatives

- **Concierge pilot（Brief D5）：** 用户拒绝；目标是系统自动处理。
- **只做微信、不做 App（Instinct 式）：** 不符合 Muse 式产品目标；且微信不能主动推送，提醒无法只靠微信。
- **公众号 / 企业微信 / 小程序：** 需要额外注册与审核；小程序提醒需逐条订阅。暂不采用，个人 AI 渠道不可用时再评估。

## Evidence

用户实测（OpenClaw、TODAY）与本人确认的主动发送限制；HC04 单连接提示。**尚未在本项目系统中验证**：入站消息类型（文字、图片、PDF、合并转发聊天记录、小程序卡片）、多用户连接的承载与路由、回复时间窗口的具体规则。前两项列入 [RM01](../experiments/RM01-reminders-and-channels.md) 与后续 design。

## Consequences

- 收益：学生无需安装即可转发；一键转发降低输入成本。
- 代价：已在微信中使用其他 AI agent 的学生需二选一；每个连接是登录凭证，需安全保存、不进入模型 / 日志。
- 新增义务：渠道凭证存储与断开流程；多连接承载方案（design）。

## Validation / Revisit

RM01 B 部分确认入站消息类型；pilot 前完成多连接承载验证。若官方渠道政策变化或不支持多用户产品接入，重审本 ADR，候选为公众号 / 企业微信 / 小程序。
