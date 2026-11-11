# WeChat personal AI-contact channel: the HTTP protocol

> Language: English. Checked 2026-11-11.

**Conclusion: the channel is a plain HTTPS API. A QR scan yields a per-user bot token; messages arrive by long poll; a reply needs the context token of an inbound message. Text and images are enough for our first release.**

**Source:** the code of Tencent's own plugin `@tencent-weixin/openclaw-weixin` version 2.4.10 (npm, MIT licence, author "Tencent", repository `github.com/Tencent/openclaw-weixin`), downloaded and read on 2026-11-11. Its README says a protocol document exists in the repository (`docs/protocol.md`); it is not in the npm package and was not read.

## What the code shows

| Topic | Fact |
| --- | --- |
| Host | `https://ilinkai.weixin.qq.com`. The login reply may name another host (`baseurl`, or `redirect_host` while polling). |
| Start login | `POST ilink/bot/get_bot_qrcode?bot_type=3` returns `qrcode` (an id) and `qrcode_img_content` (the text to show as a QR code; a `liteapp.weixin.qq.com` link in our one real call). |
| Wait for the scan | `GET ilink/bot/get_qrcode_status?qrcode=...` is a long poll of about 35 s. States: `wait`, `scaned`, `need_verifycode` (the phone shows digits to type back, sent as `verify_code`), `scaned_but_redirect`, `expired`, `verify_code_blocked`, `binded_redirect`, `confirmed`. |
| Login result | `confirmed` carries `bot_token`, `ilink_bot_id`, `ilink_user_id` (the person who scanned) and `baseurl`. |
| Headers | `AuthorizationType: ilink_bot_token`, `Authorization: Bearer <bot_token>`, `X-WECHAT-UIN` (random), `iLink-App-Id`, `iLink-App-ClientVersion`. |
| Receive | `POST ilink/bot/getupdates` with `get_updates_buf` (a cursor; empty at first). Long poll, about 35 s. Returns `msgs` and the next cursor. |
| Login ended | `errcode` or `ret` of `-14` means the session is stale; the plugin then pauses that account for an hour. |
| Message | `message_id` (64-bit), `from_user_id`, `message_type` (1 user, 2 bot), `group_id`, `context_token`, `item_list`. |
| Item types | 1 text, 2 image, 3 voice (may carry a transcript), 4 file, 5 video. |
| Reply | `POST ilink/bot/sendmessage` with `to_user_id`, `context_token`, `message_type` 2, `message_state` 2 and one item. |
| Images | Downloaded from a CDN (`novac2c.cdn.weixin.qq.com/c2c` or a `full_url`), encrypted with AES-128-ECB; the key is in the message. |
| Identification | Every request carries `base_info.bot_agent`, a free-text name "for observability only". We send `PersonalAgent/0.1`. |

## What this does not prove

- **Terms.** Nothing in the package says who may use the channel or for what. Whether a multi-user product may connect its users is unknown.
- **Limits.** No rate limits, message size limits or reply time window are stated in the code.
- **Login lifetime.** How long a bot token lasts is not stated.
- **Message shapes we care about.** How a forwarded group notice, a merged chat record, a mini-program card or a PDF arrives is not shown; this needs real messages ([S6 record](../delivery/stage1-s6.md)).
- **Stability.** The plugin changes often (2.4.x); the wire format may change without notice.
