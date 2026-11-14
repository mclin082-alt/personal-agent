# Security

> Language: English (rewritten 2026-11-14 from the Chinese v0.1 of 2026-10-24, which covered the Luckin plan).

中文摘要：要保护的是学生的账号、消息、文件、事项和外部登录凭证。主要做法：每个学生只能碰自己的数据（应用 + 数据库两层），模型只能提议，外部文字只是数据，凭证不进模型和日志，学生可以要求删号。

**Status:** controls below are built and tested unless marked otherwise.

## What we protect

Accounts and sessions; messages, screenshots and PDFs; items and goals; memory; WeChat and Luckin credentials; the student's decision on anything that acts for them (an order, a payment).

**Boundaries:** student and server · one student and another · our server and outside services (model, search, WeChat, Luckin, Apple Push) · the model and our rules.

## Risks and controls

| Risk | Control | Checked by |
| --- | --- | --- |
| One student reads or changes another's data | `UserScope` + row-level security ([data](data.md)); notification worker sends under the owner's scope | Isolation harness, two students, every route and table |
| The model changes data on its own | Cards and the state machine ([guardrails](../agent/guardrails.md)) | Integration tests |
| Prompt injection in a notice, search result or tool output | Wrapped as data; only the tools listed; rule 1 limits damage to a card | Regression and integration tests with injected text |
| Credentials leak into the model or logs | Keys only in the server environment; WeChat logins sealed (AES-256-GCM); redacting logger; no text in logs | Log check tests |
| Session abuse | HTTPS, secure cookies, login and sign-up rate limits, session expiry, logout removes the device's push subscription | Identity tests |
| Double order or unclear outcome (Luckin) | Confirm-once endpoint bound to the preview; never retry an unknown outcome | `luckin.test.ts` |
| Fake push endpoint | Only Apple, Google, Mozilla and Microsoft push hosts accepted | Reminder tests |
| Uploads that are not what they claim | Type checked from bytes; JPEG, PNG, WebP, PDF only; size and page limits | Upload tests |
| Data kept too long | Owner deletes an account on request; memory deletable by the student | Deletion test |
| Owner sees student text | `pa_system` has no text columns; stats are counts only | Owner-stats test |

## Rules

- Knowing a phone number or a membership id is not permission to act for anyone.
- The student pays for anything real; the student confirms each order.
- Operating third-party sites, a shell or a general browser for students is out until a new ADR.
- New capabilities that act outside (browser, files, email) need a new security review first.

## Where the code is

Controls live in the modules they protect; see [architecture](architecture.md).

## Open questions

- Key rotation for `CHANNEL_CREDENTIAL_KEY`.
- Encryption at rest; who can read backups.
- Self-service deletion; data retention periods.
