# Reminder channels: what a web app can use (2026-11-16)

> Language: English. Checked 2026-11-16 from public pages; nothing here was tested by us.

**Conclusion: from our web app, the lock-screen notification (built) is the only channel that needs nothing new. A phone call to the student can be sent from the server but needs a limited-liability company. An alarm needs a native App. Apple Calendar can be reached from a web page only one-way, by a subscription link.**

Why this was asked: users of two competitors (Today, 理旦) say they miss reminders that stay inside the app and ask for an alarm, a phone call or calendar sync (Feishu table "Feedback & Competitors", rows of 2026-11-16).

## Summary

| Channel | From a web app? | What it needs | Main limit |
| --- | --- | --- | --- |
| Lock-screen notification (Web Push) | **Yes, built** | Site on the home screen, permission | Easy to miss: one banner, no repeat |
| Phone call to the student | **Yes, from the server** | A cloud voice service; **a limited-liability company**; approved wording; the student's phone number | Not open to individuals |
| Alarm | **No** | A native iPhone App (AlarmKit, iOS 26) | Web pages cannot set alarms |
| Apple Calendar, subscription link | **Yes, one-way** | The student taps a link once | Edits in Apple Calendar do not come back; refresh is not instant; alerts may be removed |
| Apple Calendar, two-way (CalDAV) | Server-side only | An app-specific password made by the student | Heavy setup; our own try was refused by Apple (HC03, 2026-10-31) |
| Apple Calendar, native | No | A native App | Needs the App and 备案 (filing) |

## 1. Phone call (voice notification)

How it works: our server calls a cloud API; the service phones the number and reads a sentence from an approved template (text to speech).

| Fact | Source | What it does not prove |
| --- | --- | --- |
| Alibaba Cloud voice service is **not open to individuals**: 「个人用户（含学生毕业设计等场景）不支持使用语音服务」 | [Alibaba Cloud, qualification page](https://help.aliyun.com/zh/document_detail/60846.html) (search summary, 2026-11-16) | That every other vendor has the same rule |
| **个体工商户 (sole trader) and one-person firms are also refused**, in both public and dedicated mode; the page tells them to change to a limited-liability company first | same page | Whether a review would pass for our use case |
| The voice qualification is a separate review from account real-name verification, usually one working day | same page | |
| Price, voice notification in mainland China: **¥0.11 per minute**, a call under one minute counts as one minute. Public mode has no number fee; dedicated mode needs a number at ¥35 per month | [Alibaba Cloud, voice pricing in China](https://help.aliyun.com/zh/vms/product-overview/voice-services-pricing-in-china) (read 2026-11-16) | Whether an unanswered notification call is charged (the page says "not charged" only for verification codes) |
| Dedicated numbers are short in supply; the vendor advises public mode for notifications | [Alibaba Cloud, number FAQ](https://help.aliyun.com/zh/vms/support/number-using-the-faq) (search summary) | |
| Tencent Cloud voice message: rules for individuals and the price were **not found** | searched 2026-11-16 | Anything about Tencent |
| Huawei Cloud voice call: about ¥0.18 per minute | [Huawei Cloud price PDF](https://support.huaweicloud.com/price-voicecall/Voicecall-price.pdf) (search summary) | Its account rules |

Reading: at 10 students with 2 calls a day the cost is about ¥66 a month; cost is not the problem. **The gate is the company.** Not checked: SMS as a lighter channel, the template review rules for reminder wording, and whether public-mode calls are marked as spam by phones.

## 2. Alarm

| Fact | Source | What it does not prove |
| --- | --- | --- |
| iOS 26 has AlarmKit: a third-party App can schedule alarms and timers after the user allows it | [Apple, AlarmKit](https://developer.apple.com/documentation/alarmkit), [MacRumors, 2025-06-11](https://www.macrumors.com/2025/06/11/ios-26-third-party-alarm-apps/) | |
| Such alarms are reported to sound through Silent mode and Focus | secondary guides only; not confirmed on Apple's page | The exact behaviour |
| Developers report alarms that fire late or not at all in some cases | [Apple developer forum](https://developer.apple.com/forums/thread/825427) | How common it is |
| A web page or home-screen web app has no way to set an alarm | no web API exists for it | |

Reading: alarm belongs to the native App (N07). Apple Calendar's own "alert" is a notification, not a Clock alarm.

## 3. Apple Calendar from a web page

| Fact | Source | What it does not prove |
| --- | --- | --- |
| A subscribed calendar is **fetched, not pushed**; the default interval is unclear (sources say 15 minutes, hourly, or "Automatic, on Wi-Fi") | [nocal guide](https://nocal.app/help/ics-and-subscriptions/why-subscribed-calendars-dont-update-instantly) and others, which disagree | How soon a new item shows on a student's iPhone |
| A subscribed calendar is read-only on the phone | standard behaviour of subscriptions | |
| Older iOS had a per-calendar "Remove Alarms" switch for subscriptions | [Hebcal guide](https://hebcal.com/home/?p=563) (old) | Whether current iOS keeps or removes our alerts by default |
| Two-way sync with iCloud uses CalDAV and an app-specific password | our own record [HC03](../delivery/hermes-cloud.md) | Apple refused our fresh password with HTTP 401 on 2026-10-31; cause unknown |

Reading: the subscription link is cheap to try but two things decide whether it is useful, and neither can be read from a page: **how late items appear, and whether the alert survives.** Both need a test on a real iPhone (this is close to RM01 part A, which was shelved without running).

## Open, for an experiment or the owner

1. Does the owner have, or plan, a limited-liability company? Without one the phone call stops here.
2. Subscription link on a real iPhone: delay until a new item shows; alert kept or removed.
3. SMS as a channel: account rules and price, not checked.
