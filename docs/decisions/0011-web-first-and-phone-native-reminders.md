# ADR 0011 · Web 优先，提醒使用手机自带能力

> **Status update 2026-11-04: partly superseded by [ADR 0016](0016-web-phase-dashboard-without-reminders.md).** Decision 3 (Web-phase reminders) and the rule "Android decided from RM01" no longer apply: the Web phase sends no reminders and RM01 A / C / D are shelved. Decisions 1 (platform order), 2 (reminder principle) and 4 (native-App reminders) still stand.

日期：2026-11-03。状态：**Accepted**（策略）；具体提醒方式待 [RM01](../experiments/RM01-reminders-and-channels.md) 验证。关联：[PRD v0.2](../product/prd-v0.2.md)、[调研](../research/china-app-filing-and-notifications.md)。

## Context

微信不能主动推送（[ADR 0010](0010-wechat-as-one-channel.md)），提醒必须来自我们自己的产品。2026-11-03 讨论：

- 用户认为 Web 是必须的（任何手机都能用）；iPhone 需要；Android 因应用商店多、每家审核费时，不确定。
- 调研（[research](../research/china-app-filing-and-notifications.md)）：App 备案按平台一次办理（经接入商，不按商店重复），但 Android 各商店分别审核；App Store 中国区要求备案号；Android Web 推送依赖在中国大陆不可用的 Google 服务；iPhone 主屏 Web App 自 iOS 16.4 支持推送；调用已备案模型的生成式 AI 应用需属地网信办登记。
- 用户提出参考 TODAY：用手机本地的闹钟、提醒事项或日历提醒用户。具体如何实现无法从公开资料核实。

## Decision

1. **平台顺序：** 手机 Web（PWA）首版必做 → pilot 后 iPhone 原生 App → Android 原生 App 暂缓，依 RM01 Android 结果再定。
2. **提醒原则：** 我们的系统保存真实任务与状态；手机自带的日历 / 提醒事项 / 闹钟只保存**提醒副本**。任务完成、取消或变更时同步更新或移除副本。
3. **Pilot（Web 阶段）提醒：**
   - 每个任务提供「加入手机日历」按钮（带提醒的日历文件），iPhone 与 Android 通用。
   - iPhone 主屏 Web App 推送作为第二渠道。
4. **iPhone 原生 App 阶段提醒：** 写入系统日历 / 提醒事项（EventKit，申请「仅添加」日历权限，不读取其他日程）与本地定时通知；系统闹钟（AlarmKit，iOS 26+）仅用于学生标记「绝不能错过」的截止。
5. **不采用：** 服务器通过 iCloud CalDAV 写学生日历。需每位学生生成 Apple 专用密码，且 [HC03](../delivery/hermes-cloud.md) 实测被 Apple 以 401 拒绝。

## Alternatives

- **原生 App 优先：** 提醒与分享菜单更强，但 pilot 前需备案、商店审核与可能的生成式 AI 登记，周期长。
- **Android 原生 App 同步做：** 备案一次但需五家以上商店审核与可能的软著；pilot 前成本最高。
- **短信提醒：** 可靠但有费用与模板审核；RM01 结果不理想时作为 Android 备选。
- **微信小程序：** 订阅消息需逐条授权；暂不采用。

## Evidence

见 [research](../research/china-app-filing-and-notifications.md)（含「待核实」项）。本 ADR 未执行新实验；TODAY 的实现方式未核实。

## Consequences

- 收益：pilot 无需上架应用商店；所有手机可用；提醒由手机系统发出，不依赖国内 Android 推送。
- 代价：Web 阶段的日历提醒需学生逐个任务点一次；截止变更需重新加入，可能产生重复副本；Web 无法进入 iPhone 分享菜单，pilot 依赖微信转发与 App 内上传。
- 新增义务：iPhone 原生 App 前完成 App 备案与合规准备，预留约一个月。

## Validation / Revisit

RM01 A / C / D 结果出来后更新本 ADR 的提醒细节。若日历文件提醒在主流手机上不响，或 iPhone Web 推送在中国不可用，重审 pilot 提醒方案（候选：短信、提前做 iPhone 原生 App）。
