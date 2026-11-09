# LK01 · Luckin order through the official MCP, end to end

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

**中文摘要：** 用瑞幸官方 MCP，在我们的 App 里从一句话「来杯冰美式」走到一个真实订单（预览卡 → 一键「下单并去付款」→ 你自己付款 → 状态有证据）。只用你自己的账号。**你要做的：**在服务器 `.env` 里填瑞幸 token 和常用位置；读瑞幸用户协议中关于自动化 / 第三方的段落；授权一次真实下单测试。

- **Experiment status:** in progress (started 2026-11-09)
- **Route status:** candidate
- **Owner request:** 2026-11-09, "give the agent some ability to really get things done" ([daily 2026-11-09](../delivery/daily/2026-11-09.md))
- **Relation to the plan:** outside PRD v0.2 (purchase is out of scope for the first release) and outside the W2 week plan. It is an experiment, not a product commitment. Adding ordering to the product needs an ADR.
- **Muse standard:** tests K4 ("actually does things") with the K5 rule that the agent cannot place an order the user has not confirmed ([Muse standard](../product/muse-standard.md)).
- **Background:** the October Luckin attempt [R01](R01-connection.md) had no official interface. Since June 2026 Luckin has one ([interface inventory](../research/china-service-agent-interfaces.md#luckin-read-from-the-official-site-first-hand-2026-11-05)).

## Hypothesis

A student-facing chat app can turn one sentence ("来杯冰美式") into a real, paid Luckin pickup order through the official MCP. The user sees exactly what will be ordered before it is created, presses one button and pays. The app records the order status from Luckin, not from the model.

## Success conditions

1. One sentence in the app's chat gives a preview card: store name and address, drink with options, price after coupons, estimated pickup time. All of it comes from Luckin's `previewOrder`, none from the model.
2. One button, "下单并去付款", creates the order with **exactly** the previewed store and items and opens payment. The user pays in WeChat.
3. The order status (paid, making, ready, done) is read back from Luckin and shown in the app.
4. A second press of the button, a second browser tab or another user cannot create a second order from the same card.
5. A timeout or unclear failure on create never leads to an automatic retry. The card says "result unknown, check the Luckin app".
6. The token is never visible to the model, never in Git, never in logs.

## Stop conditions and budget

- **Budget:** about 5 hours of agent coding for the minimum version (E01 and E02), plus one real order paid by the owner.
- **Stop if:** the Luckin agreement forbids use by a third-party tool; the MCP returns errors for normal calls on two separate days; or one real order cannot be completed after two attempts.
- **Not in scope:** students' accounts or tokens (owner only), delivery orders, picking coupons, cancelling from the app, OAuth-style login (Luckin offers none).

## Attempts

### LK01-E01 · Read-only calls with the owner's token

- **Status:** passed (2026-11-09)
- **What was done:** the token was saved through the cloud environment's secure form, and the network proxy adds it to requests to `gwmcp.lkcoffee.com`. The agent never handled the value. From the cloud session: `initialize`, `tools/list`, then `queryShopList` near a Beijing campus, `searchProductForMcp` ("冰美式") and `previewOrder` for one item.
- **Result:** all calls returned `code 0`. The endpoint needs no MCP session id and answers plain JSON (no event stream). `tools/list` gives the same 8 tools as the website. The preview applied a coupon automatically and returned the store, the item with its options as one line ("大杯/冰/…"), the price and an estimated pickup time.
- **Findings that shape the design:**
  - `createOrder` takes the store and items again. It does not take a preview id. So the binding between what the user saw and what is ordered must be ours: the server stores the exact arguments with the preview and sends only those.
  - There is no "list my orders" tool. If `createOrder` times out, the order id is lost. So: never retry; mark the order "unknown".
  - `createOrder` also needs a position (longitude, latitude), and `queryShopList` needs one to find stores. E02 uses a fixed position from server configuration (the owner's usual place). A position from the phone is later work.
  - Order states from `queryOrderDetailInfo`: 10 waiting for payment, 20 ordered, 30 making, 60 ready for pickup, 80 done, 100 cancelled.
- **Evidence boundary:** read-only; no order created. Store names, prices and the coupon code are not recorded here (README rule: no payment links, pickup codes or exact locations).

### LK01-E02 · Preview card and one-tap order in the app

- **Status:** built and tested with a scripted Luckin and a scripted model (2026-11-09); **the real order is not done yet** (needs the owner, see below)
- **What was built:**
  - Chat tool `order_luckin` (drink, optional store name). It is offered only to users in `LUCKIN_USER_IDS`; other students get the old tool list.
  - Server module `luckin`: finds the nearest open store near `LUCKIN_LOCATION`, takes the first product Luckin's search returns, calls `previewOrder` and saves a `luckin_orders` row (user-scoped, RLS in the same migration). The chat reply and the card come from the preview.
  - `POST /api/luckin/orders/:id/confirm`: one SQL update moves the row from `previewed` to `creating`, only if the preview is under 10 minutes old. Only the request that wins that update calls `createOrder`, with the saved arguments. Outcomes: `created` (order id, payment link), `failed` (Luckin said no, with its message), `unknown` (timeout, network or unreadable answer; never retried).
  - `POST …/refresh` renews an old preview; `GET …/status` reads the order status from Luckin. The pickup code is shown but not stored.
  - Web card: store, drink with options, price and original price, pickup time, one button "下单并去付款". The button opens a tab during the tap and points it at Luckin's WeChat payment link once the order exists.
  - Config: `LUCKIN_MCP_TOKEN`, `LUCKIN_USER_IDS`, `LUCKIN_LOCATION` (and `LUCKIN_MCP_URL`), passed through `deploy/compose.yaml`; placeholders in `.env.example` and `deploy/.env.example`.
- **Checks run:** `pnpm check` passes (lint, typecheck, boundaries, domain 53 tests, server 123 tests, local PostgreSQL 16). New tests (`app/server/test/luckin.test.ts`): tool offered only to enabled users; preview creates no order; two parallel confirms create exactly one order with the previewed arguments; another student sees no card and cannot confirm; timeout gives `unknown` with no retry; a Luckin refusal gives `failed`; an 11-minute-old preview is refused until refreshed; status from Luckin with the pickup code not stored; no matching drink gives a plain answer. The RLS test now covers `luckin_orders`.
- **Real Luckin, read-only:** the new client was run against the real endpoint with the owner's token (proxy-injected): store list, product search ("生椰拿铁") and a preview parsed correctly; a made-up order id came back as a refusal. No order was created.
- **Not checked:** the chat path with the real model (no model key in this session); the card in a real phone browser; whether Luckin's payment link opens outside WeChat (`payOrderUrl` is called a WeChat Pay URL; the card also keeps a "去付款" link); `createOrder` itself.
- **Known limits of the minimum version:** first search result only (no option switching such as 少冰; say the option in the drink text); one cup; a fixed location; no cancel from the app.

#### How the owner turns it on (on the Hong Kong host)

1. In `deploy/.env` set `LUCKIN_MCP_TOKEN` (a **new** token; delete the one pasted in chat), `LUCKIN_LOCATION` ("longitude,latitude" of your usual place) and `LUCKIN_USER_IDS` (your user id: `docker compose exec postgres psql -U pa -c "select id, login_identifier from users"`).
2. Pull, then rebuild and restart as in [stage1-s7a.md](../delivery/stage1-s7a.md). The migration `0004_luckin_orders` runs on start.
3. In the chat, type "来杯冰美式". Check the card. Press "下单并去付款" only if you want the order: **this creates a real order**, and you pay it in WeChat.
4. Tell the agent what happened (card right? payment page opened? status updated?). That result closes E02.
