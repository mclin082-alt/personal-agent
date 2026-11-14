# WeChat

> Language: English.

中文摘要：学生在「设置 → 连接」扫码，把自己的微信 AI 联系人连到我们；之后在微信里发的文字和图片进同一个聊天，回复也发回微信。任务仍在 App 里确认。现在只对名单里的学生开放，还没用真实微信号测过。

**Status:** built 2026-11-11; tested only against a scripted WeChat. Off for everyone on the host (`WECHAT_USER_IDS` empty). Decision: [ADR 0031](../../decisions/0031-wechat-channel-per-student-connection.md).

## What the student sees

1. Settings → Connectors → WeChat → a QR code.
2. Scan it in WeChat; the AI contact is now linked to this account.
3. Text and images sent there appear in the app's chat; the reply comes back in WeChat with what was understood and a link to the App to confirm.
4. Voice, files and video get one fixed reply asking for text or a screenshot.
5. Disconnect in the same place.

## How it works

- **One connection per student.** Scanning gives a login (a bot token) for WeChat's personal AI-contact channel. The worker keeps one receive loop per login and reconnects on drop; an expired login is marked as needing a new scan.
- We speak the channel's HTTP API directly from our `channels` module (format read from Tencent's MIT-licensed plugin). We do not run OpenClaw.
- Messages go through the same inbox and upload checks as the App ([chat](chat.md)).

## Rules and limits

- Only the person who scanned is accepted. Other WeChat ids, groups and the bot's own messages are dropped before the inbox.
- Logins are sealed with AES-256-GCM; the key `CHANNEL_CREDENTIAL_KEY` lives only in `deploy/.env`. Without it the feature is off. No key rotation tool: changing the key ends every connection.
- `WECHAT_USER_IDS`: empty = nobody, a list = those students, `*` = everyone. A student taken off the list is disconnected at the next poll.
- WeChat cannot send first, so notifications never go through WeChat ([notifications](notifications.md)).
- Credentials never enter the model, the logs or job payloads.

## Where the code is

| Part | File |
| --- | --- |
| Connection manager, client, sealing, routes | `app/server/src/modules/channels/` |
| Connector card | `app/web/src/pages/WechatCard.tsx` |
| Tests (scripted WeChat) | `app/server/test/wechat.test.ts` |

## Open questions

- Should a WeChat reply be able to confirm a card? Default today: confirm in the App (PRD open question 1).
- A real-account test: which message types arrive (PDF, merged chat history, mini-program cards).
