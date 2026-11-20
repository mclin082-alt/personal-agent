# Feishu: access and structure

How an agent reads and writes the owner's Feishu. Moved out of AGENTS.md on 2026-11-20 so AGENTS.md holds only stable working rules. Write to Feishu only when the owner asks.

## Access

The owner's Feishu app `claude-lark` can read and write Feishu docs and wiki pages. No secret is stored in the repo.

- Credentials come from the cloud environment variables `FEISHU_APP_ID` and `FEISHU_APP_SECRET`. Never print, log or commit them. Sessions must run in the environment that holds them.
- Get a token (valid 2 hours; fetch a new one when it expires): `POST https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal` with `{"app_id","app_secret"}` → `tenant_access_token`.
- Resolve a wiki link: `GET /open-apis/wiki/v2/spaces/get_node?token=<token from the URL>`; `obj_token` is the docx document id.
- List a section: `GET /open-apis/wiki/v2/spaces/{space}/nodes?parent_node_token=<node>`.
- Read: `GET /open-apis/docx/v1/documents/{id}/raw_content`.
- Write: `POST /open-apis/docx/v1/documents/{id}/blocks/{id}/children` (append blocks; `index: 0` puts a line at the top).
- New page: `POST /open-apis/wiki/v2/spaces/{space}/nodes`. Move: `POST .../nodes/{node}/move` (needs the app to be a space administrator, else code 131006).
- `forBidden` (code 1770032) on write means the app is not an editor there; ask the owner to add `claude-lark` in the space's Settings → Members.
- Writable as of 2026-11-06: the tree under "Planning + Execution" and the wiki spaces road to freedom (7632852360653442000), Software (7634398281237285841), Hardware (7641641375745706975), Society (7645698809305025724), Global (7687932165564173612).
- Do not reset the App Secret in the Feishu console without updating the environment variable.

## Structure of Personal Agent (ADR 0037)

- Sections, one question each: `01 Strategy` (what we bet on and why), `02 Market` (what others do), `03 Users` (who and what hurts), `04 Ideas` (what could we build), `05 Growth` (how people hear of it and start), `06 Business & Metrics` (does it work, can it pay), `90 Reference` (learning).
- The tree is the index. A new page goes under one section, never at the top level. A page never moves when built, replaced or dropped.
- Status after the title, in brackets, only on things we might do (bets, theses, rules, ideas, plans): `Current`, `Thinking`, `Empty`, `Built`, `Replaced`, `Dropped`. For Built, Replaced and Dropped the first line is `→ <link>`.
- Feedback and competitor features: Base "Feedback & Competitors" (https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe; guide https://jcn6q1v5652h.feishu.cn/wiki/ErpowLsPJiUltSkCn1WcAzhjnfh), tables `Competitor Features` and `User Feedback`. Record new feedback there first; the repo backlog holds only B-ID, one line and the link.
