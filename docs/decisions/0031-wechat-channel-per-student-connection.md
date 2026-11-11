# ADR 0031 · WeChat channel: one connection per student, text and images, confirm in the App

> Language: English.

Date: 2026-11-11. Status: **Accepted** for points 1 to 5 (owner decision 2026-11-11: connect WeChat now; input is text or image, as in the App). Point 6 is the agent's default and **waits for the owner's answer**.
Related: [ADR 0010](0010-wechat-as-one-channel.md) (WeChat is one input channel), [ADR 0015](0015-database-row-level-security.md) (RLS), [ADR 0017](0017-s3-upload-file-types.md) (upload checks), [protocol note](../research/wechat-ai-channel-protocol.md), [S6 record](../delivery/stage1-s6.md).

## Decision

**中文摘要：** 微信接入已经写好并通过本地测试，但还没有用真实微信号收发过消息。学生在「设置 → Connectors → WeChat」扫码，把自己的微信 AI 联系人连到我们；之后在微信里发的文字和图片会进入同一个聊天，回复也会发回微信；任务仍然要在 App 里点确认。你要做三件事：在服务器的 `deploy/.env` 里加一把密钥 `CHANNEL_CREDENTIAL_KEY` 并更新服务器；用你自己的微信扫码试一遍（[步骤](../delivery/stage1-s6.md#owner-steps)）；回答「微信里回复"确认"能不能直接生效」。

1. **Mechanism: one connection per student.** WeChat's personal AI-contact channel issues a login (a bot token) when a student scans a QR code. We keep one login per student and one receive loop per login in the worker. This is the "one connection per student" option of architecture §6; the "one bot, many senders" option does not exist on this channel.
2. **We speak the channel's HTTP API directly,** from our own `channels` module. The wire format was read from Tencent's open-source plugin (`@tencent-weixin/openclaw-weixin`, MIT). We do not run OpenClaw.
3. **Input is text and images only.** They go through the same inbox and the same upload checks as the App. Voice, files and video get one fixed reply asking for text or a screenshot.
4. **Only the person who scanned is accepted.** Messages from any other WeChat id, from groups and from the bot itself are dropped before the inbox.
5. **Logins are stored sealed.** AES-256-GCM with a key from the environment variable `CHANNEL_CREDENTIAL_KEY` (32 random bytes). The key lives only in `deploy/.env` on the host. Without it the feature is off. Disconnecting deletes the login from the row. There is no rotation tool yet: changing the key ends every connection and students scan again.
6. **A task is confirmed in the App, not by a WeChat reply (default, open).** The WeChat reply shows what was understood and a link to the App. This answers PRD open question 1 with the safe option for now.

## Context

- The owner wants WeChat connected now, because forwarding inside WeChat is the lowest-effort way for a student to hand over a notice.
- S6 was blocked on three open items: the connection mechanism, the confirmation question, and where the credential key lives (architecture §13 items 2 and 8).
- The channel cannot send first ([ADR 0010](0010-wechat-as-one-channel.md)); a reply needs the context token of a message the student sent.

## Alternatives

- **Run OpenClaw or Hermes as a gateway in front of our system.** Rejected: a second runtime to host and secure for each student, and the login would live outside our RLS and deletion rules.
- **Official Account, WeCom or a mini-program.** Needs registration and review; still the fallback if this channel closes to us (ADR 0010).
- **Confirm by replying "确认" in WeChat.** Lower effort for the student. Not chosen as the default because a wrong task would be created without the student seeing the fields, and the reply would have to be matched to the right proposal. Cheap to add later: confirmation is already a user event that can come from any channel.
- **Key in the database or in the repo.** Rejected: a database dump or a repo leak would then open every login.

## Consequences

- **Benefit:** a student can forward a notice without opening the App. App and WeChat messages share one conversation and one task list.
- **Cost:** the worker holds one long-poll request per connected student. Fine for about 100 accounts; needs a look before more.
- **Run exactly one worker.** Two workers would poll the same connection twice.
- **A student who already uses another AI assistant in WeChat must choose one** (WeChat allows one connection per account, HC04).
- **New duty:** keep `CHANNEL_CREDENTIAL_KEY` safe and backed up separately from the database. Losing it only costs a re-scan.
- **Terms risk, not checked.** The channel was published for OpenClaw. We found no developer terms that say whether a multi-user product may connect its users this way. If WeChat blocks or forbids it, this ADR is revisited with the ADR 0010 fallbacks.

## Evidence

- `pnpm check` passes (2026-11-11): 25 server test files, 192 tests (after merging main). `test/wechat.test.ts` (14 tests) covers connect, verification digits, receive, reply, images, redelivery, strangers, expiry, disconnect, two-student isolation and the off switch, **against a scripted WeChat**.
- One real call: from the development container the real WeChat endpoint returned a QR code for our request and the Settings page showed it (2026-11-11).
- **Not proven:** a real scan, a real inbound message, a real reply, real image download, how long a login lasts, behaviour on the Hong Kong host. See the [S6 record](../delivery/stage1-s6.md).

## Validation / Revisit

The owner's real-account test in the S6 record decides whether this stands. Revisit if the scan or the reply fails with a real account, if WeChat publishes terms for this channel, or when connected students pass about 100.
