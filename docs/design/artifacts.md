# Artifacts: documents in the Libraries tab

> Language: English. Status: **implemented locally 2026-11-11, not on the pilot host, no real-model run yet.** Owner request 2026-11-11 (daily file [2026-11-11](../delivery/daily/2026-11-11.md)); backlog item B10 in [implementation-plan.md](../delivery/implementation-plan.md).

**In one line: the student asks for a document ("帮我调研一下…，整理成一份报告"); the assistant searches the web, writes a report, saves it, shows a card in chat, and the Libraries tab lists every document with Word, PDF and Markdown downloads.** It is a small version of deep research, modelled on how Claude's artifacts work: the document is its own object, separate from the chat text, opened in a reader and downloadable.

## What the student sees

| Place | What |
| --- | --- |
| Chat | Reply text plus a **document card**: kind and date, title, first lines, buttons Word / PDF / Markdown. Tapping the card opens the reader |
| Reader | Full screen: back, title, the document rendered from Markdown, downloads, delete |
| Libraries tab | All documents, newest first, same cards. Empty state explains how to ask and offers a prompt that opens chat with it filled in |
| Ideas tab | One more "try" prompt: 写一份调研报告 |

## How it works

1. **Tool choice.** The chat tool list gains `write_document` (title, request, search_query or null). Offered to everyone with a model key unless `DOCUMENTS_ENABLED=false`.
2. **Research.**
   - One-call chat: if `search_query` is set and web search is configured and the daily search cap is not reached, one search runs.
   - Agent runtime (ADR 0028, listed users only): the model is told to search one to three times first; the writer gets every `web_search` result of the run, de-duplicated by URL, at most 10.
3. **Writing.** A separate model call (`DOCUMENT_SYSTEM_PROMPT`) with a larger output budget (`DOCUMENT_MAX_OUTPUT_TOKENS`, default 3000) and longer timeout (`DOCUMENT_TIMEOUT_MS`, default 120 s). It writes Markdown, cites results as `[n]`, and must not state specific dates or rules without results. Search results and the request are data, not instructions.
4. **Sources come from the server, not the model** (same rule as ADR 0025). The server strips any source list the model added and appends `## 参考来源` from the actual results.
5. **Saving.** Table `artifacts` (migration 0010, RLS like every user table, ADR 0015). The chat reply links to it through `messages.artifact_id`. Deleting a document leaves the chat reply; its card disappears.
6. **Metering.** The writing call counts like any model call for the message (ADR 0014: one message counts once against the daily and weekly limits) and goes into the monthly budget. The search counts against the daily search cap.

## Format: one Markdown subset, three outputs

`packages/domain/src/artifacts.ts` parses a small Markdown subset: headings (3 levels), paragraphs, lists, quotes, code blocks, rules, tables; bold, italic, code, http(s) links. The same parser feeds:

| Output | How |
| --- | --- |
| Web reader | React elements, no HTML injection; only http(s) links survive |
| Word (.docx) | `docx` library (new dependency) |
| PDF | Skia PDF via `@napi-rs/canvas` (already a dependency); own line layout with CJK line breaking. **Needs a Chinese font on the host**: the Docker image now installs `fonts-wqy-zenhei`; `ARTIFACT_PDF_FONT` can point to another font |
| Markdown (.md) | The stored body |

## Verified and not verified

| Check | Status |
| --- | --- |
| Integration tests: tool offered / switched off, search then write, server-made sources, Word / PDF / Markdown downloads, other students get 404, delete, failed writing saves nothing, agent run writes from all its searches | **Pass** locally (`app/server/test/artifacts.test.ts`) |
| Parser unit tests | **Pass** (`packages/domain/src/artifacts.test.ts`) |
| RLS isolation test covers `artifacts` | **Pass** |
| PDF and Word render correctly with Chinese, a table, lists, links | **Checked by eye** locally (Word through LibreOffice) |
| Phone-size UI: chat card, reader, Libraries list | **Checked by eye** in a phone-size browser with seeded data |
| A real model writing a real report | **Not done**: no working model key in this session |
| Docker image builds with the font | **Not done** here |

## Open questions

- **Quality of a one-search report.** One search gives 2 to 8 results; agent-runtime users get up to three. Whether that is "deep" enough is for the owner to judge on real runs.
- **Editing and versions.** Claude's artifacts can be revised in place with versions. Not built: a new request writes a new document.
- **Cost.** About 3,000 output tokens per document; at the configured price that is a few fen. Watch the usage report after the first real week.
- **PRD.** Documents are not in PRD v0.2. Built at the owner's request as a product experiment; a PRD update is needed if it stays.
