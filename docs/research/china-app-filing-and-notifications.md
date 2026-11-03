# 中国 App 备案、上架与手机提醒

核查日期：2026-11-03（web search；多数为二手报道与开发者文章，未取得工信部、Apple、各商店当前官方页面原文）。用途：支撑 [ADR 0011](../decisions/0011-web-first-and-phone-native-reminders.md)。**标「待核实」的条目不得当作已确认规则。**

## 备案与上架

| 事实 | 可信度 | 能证明 / 不能证明 | 来源 |
| --- | --- | --- | --- |
| 工信部 2023 年起要求境内提供互联网信息服务的 App 先备案再上线；未备案不得提供服务，分发平台不得提供下载 | 多家报道一致 | 证明需要备案；不证明当前细则 | [澎湃](https://www.thepaper.cn/newsDetail_forward_24155262)、[安全内参](https://www.secrss.com/articles/57613) |
| 备案经接入商（如阿里云）系统提交，按平台与包名区分（Android package、iOS Bundle ID 分别备案），不按应用商店重复办理；省通信管理局 20 个工作日内审核 | 多家报道一致 | 不证明各商店都直接接受同一备案号（**待核实**） | [阿里云开发者](https://developer.aliyun.com/article/1466572)、[人人都是产品经理](https://www.woshipm.com/it/5922271.html) |
| Android 各商店（华为、小米、OPPO、vivo、应用宝）各自账号与审核；部分要求软件著作权 | 二手说法，来源不一致 | 软著是否必须**待核实** | [AppInChina](https://appinchina.co/blog/how-to-upload-my-app-to-huawei-xiaomi-oppo-vivo-tencent-app-store-2022)、[人人都是产品经理](https://www.woshipm.com/it/5922271.html) |
| 官网直接分发 APK 不等于免备案（备案义务针对 App 主办者） | 条文推断 | **待核实** | [V2EX 讨论](https://v2ex.com/t/964070)、工信部通知（同上） |
| App Store 中国大陆要求有效备案号；2023 年下架百余款 ChatGPT 类应用，理由涉及生成式 AI 规定 | 多家报道一致 | 不证明当前审核细则 | [MacRumors](https://www.macrumors.com/2023/10/03/apple-adopts-tighter-china-app-store-rules/)、[MacTech](https://www.mactech.com/2023/10/03/new-apps-must-have-a-government-license-before-being-offered-in-chinas-apple-app-store) |
| TestFlight 面向中国大陆测试者是否需要备案 | 未找到资料 | **待核实**（App Store Connect「Mainland China compliance」文档或 Apple 支持） | [AppInChina](https://appinchina.co/blog/how-can-i-publish-on-the-apple-app-store-china/) |
| 通过 API 调用已备案模型的生成式 AI 应用，由属地网信办登记；上线后需在显著位置公示模型名称与备案号 / 上线编号 | 官方制度，多家报道 | 不证明小规模受邀 pilot 是否适用（**待核实，建议咨询法律意见**） | [国家网信办](https://www.cac.gov.cn/2024-04/02/c_1713729983803145.htm)、[IT之家](https://www.ithome.com/0/911/987.htm) |
| 境内服务器托管的网站需 ICP 备案；香港服务器不需要 | 常识级 | 当前 VM 在香港 | — |
| 生成式 AI 登记与应用商店上架可能需要公司主体 | 推断 | **待核实** | — |

## 提醒与通知

| 事实 | 可信度 | 说明 |
| --- | --- | --- |
| Android 浏览器 Web 推送通常经 Google FCM，中国大陆不可用 | 广泛认知 | 国产浏览器是否有替代**待 RM01 实测** |
| iPhone 主屏 Web App（iOS 16.4+）支持 Web 推送，经 Apple 推送服务 | Apple 公开能力 | 在中国大陆的实际到达**待 RM01 实测** |
| 原生 iPhone App 可通过 EventKit 写入日历 / 提醒事项；iOS 17 起可申请「仅添加」日历权限 | Apple 公开 API | 原生阶段使用 |
| iOS 26 起第三方 App 可通过 AlarmKit 设置系统级闹钟 | Apple 公开 API | 原生阶段，仅用于关键截止 |
| 日历文件（.ics，含 VALARM）可由手机导入自带日历 | 标准格式 | 导入后是否保留并按时响铃、重复导入是否更新或重复，**待 RM01 实测** |
| 鸿蒙 NEXT 设备不能运行 Android App | 公开报道 | Web 是覆盖这类设备的唯一首版方式 |
| 微信个人 AI 渠道不能由我们主动先发消息 | 用户实测确认（2026-11-03） | 见 [ADR 0010](../decisions/0010-wechat-as-one-channel.md) |
| TODAY 使用手机本地闹钟 / 提醒 / 日历提醒用户 | 用户观察 | 实现方式未核实 |
