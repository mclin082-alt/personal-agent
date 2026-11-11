# Stage 1 · S6 WeChat adapter

> Language: English.

**中文摘要：** 微信接入的代码和网页入口已完成，本地 192 个测试通过，并且真实微信服务器给我们返回了二维码。还没有用真实微信号扫码、收消息、收回复。你要做的在下面「Owner steps」：给服务器加一把密钥并更新，然后用自己的微信扫码发几条消息，把结果告诉我。

Date: 2026-11-11. Status: **built, tested against a scripted WeChat; real-account test not run.** Requirements: F03, F10. Decision: [ADR 0031](../decisions/0031-wechat-channel-per-student-connection.md). Protocol: [research note](../research/wechat-ai-channel-protocol.md).

## What was built

- **Settings → Connectors → WeChat:** a "连接" button shows a QR code (and a link for when the student is on the same phone). The page follows the scan, asks for the digits if WeChat shows any, and then shows "已连接" with a "断开" button.
- **Receiving:** the worker keeps one receive loop per connected student. Text and images enter the same conversation as App messages, through the same checks.
- **Replying:** the reply the student sees in the App is also sent to WeChat. If it shows a task, it ends with a link to the App, where the task is confirmed.
- **Other content** (voice, file, video): one fixed reply, "目前只能处理文字和图片…". An image that cannot be fetched gets "这张图片没有收下来…".
- **Disconnect:** removes the stored login; WeChat messages stop entering. A new scan replaces the old connection.
- **Safety:** only the person who scanned is accepted; the login is stored encrypted; logs carry ids only; a new table `channel_connections` has row-level security.

## Checks

| Id | Check | Result |
| --- | --- | --- |
| S6-1 | Connect by QR, including host redirect and verification digits; login stored sealed | Pass (scripted WeChat) |
| S6-2 | WeChat text → proposal in the same conversation → reply sent to WeChat with the App link; no task until confirmed | Pass (scripted) |
| S6-3 | Image goes through the upload checks and reaches the vision model | Pass (scripted) |
| S6-4 | Strangers, groups and the bot's own messages are dropped | Pass (scripted) |
| S6-5 | Redelivered message stored once; same text again gets a note and no model call | Pass (scripted) |
| S6-6 | Unsupported content and failed image get a clear reply | Pass (scripted) |
| S6-7 | WeChat ends the login → shown as expired, login removed | Pass (scripted) |
| S6-8 | Disconnect; only the owner of the connection can; second student sees nothing | Pass (scripted) |
| S6-9 | Off without the key: connector shows "Coming soon", connect refused | Pass |
| S6-10 | Wire format: headers, cursor, 64-bit ids, image decryption, refusal of non-WeChat hosts | Pass (unit tests) |
| S6-11 | Real WeChat returns a QR code for our request; the page shows it | **Pass, one real call** from the development container (2026-11-11) |
| S6-12 | Real scan, real inbound text and image, real reply | **Not run** (needs the owner's WeChat) |
| S6-13 | Which shapes arrive: forwarded group notice, merged chat record, mini-program card, PDF, voice | **Not run** |
| S6-14 | Works from the Hong Kong host; how long a login lasts | **Not run** |

`pnpm check` on 2026-11-11: lint, typecheck, module boundaries pass; 97 domain tests and 192 server tests pass (after merging main).

## Owner steps

Run on the host, in the deploy folder. **None of this has been run on the host.**

1. **Make the key** and add it to `deploy/.env` (keep a copy somewhere safe, not in the repo):
   ```bash
   echo "CHANNEL_CREDENTIAL_KEY=$(openssl rand -base64 32)" >> deploy/.env
   ```
2. **Open it for yourself only:** in `deploy/.env` set `WECHAT_USER_IDS=<your user id>` (find it with `docker compose -f deploy/compose.yaml --env-file deploy/.env exec postgres psql -U pa -c "select id, login_identifier from users"`). Empty = nobody, `*` = every student ([ADR 0032](../decisions/0032-account-deletion-and-launch-safety-values.md)); other students see "Coming soon".
3. **Update the host** as in [stage1-s7a.md](stage1-s7a.md) "Updating the running host". The update applies migrations 0011 and 0012. Keep exactly one `worker` container.
4. **Connect:** on a computer, open the site, Settings → Connectors → WeChat → 连接, and scan with your WeChat. If WeChat says an existing AI assistant will be replaced, decide whether that is acceptable for this account before confirming.
5. **Send from WeChat to the AI contact, one at a time,** and note for each whether it showed up in the App chat and what reply came back in WeChat:
   - a typed notice with a deadline;
   - a screenshot of a notice;
   - a notice forwarded from a group chat;
   - a merged chat record (合并转发);
   - a voice message, a PDF file, a mini-program card (expected: the "只能处理文字和图片" reply or nothing).
6. **Confirm the task in the App** and check it is in the task list.
7. **Disconnect** in Settings, send one more WeChat message, and check it does not show up.
8. **Tell the agent the results** (shape and outcome only, no private content). They go into the table above as S6-12 to S6-14.

## Known limits

- **Not proven with a real account** (S6-12 to S6-14).
- **Terms of the channel are unknown** (ADR 0031, consequences).
- **Replies that show a goal plan or a Luckin order card** are sent as text without the App link; the card itself is only in the App.
- **A reply is sent only while the connection is live** and after the student has sent at least one message; WeChat cannot send first (ADR 0010).
- **If the student sends in WeChat and then quickly in the App,** the reply to the WeChat message appears in the App only.
- **No key rotation tool.** Changing the key ends all connections.
- **One worker only.**
- The privacy notice does not yet mention WeChat; S7b covers the notice text.
