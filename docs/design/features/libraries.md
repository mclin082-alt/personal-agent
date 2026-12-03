# Libraries: documents

> Language: English.

中文摘要：学生说「帮我写一份……报告」，助手先联网搜索，再写一份文档，存在「资料库」里，可以下载 Word、PDF、Markdown。来源列表由服务器根据搜索结果生成，不由模型编。

**Status:** on the host since 2026-11-11; worked for a real user on 2026-11-12. Outside PRD v0.2 (product experiment, B10).

## What the student sees

| Place | What |
| --- | --- |
| Chat | A reply and a **document card**: kind, date, title, first lines, Word / PDF / Markdown. Tap opens the reader |
| Reader | Full screen: title, the document, downloads, delete |
| 资料库 → 文档 | Muse's card wall (ADR 0044): a preview on top, the title and 「文本 · N 分钟前」 under it, newest first; 新建文档 opens Chat with 「帮我写一份」; the side search filters by title and first lines. Empty state explains how to ask and offers a prompt |

## How it works

1. The model calls `write_document` (title, request, search query or null).
2. **Research:** if there is a query, search is configured and the daily cap is not reached, one search runs. In the agent runtime the model searches one to three times; the writer gets every result of the run, de-duplicated, at most 10.
3. **Writing:** a separate model call, plain text mode, up to 3,000 output tokens and 120 s. It writes Markdown and cites results as `[n]`; it must not state dates or rules without a result.
4. **Sources:** the server removes any source list the model wrote and appends `## 参考来源` from the real results.
5. **Saving:** table `artifacts` (RLS); the chat reply points to it. Deleting a document leaves the reply; its card goes.

**One Markdown subset, three outputs** (`packages/domain/src/artifacts.ts`): headings, paragraphs, lists, quotes, code, rules, tables, bold, italic, links (http and https only). It feeds the web reader (no HTML injection), Word (`docx`) and PDF (Skia via `@napi-rs/canvas`, with a Chinese font in the Docker image, `fonts-wqy-zenhei`).

## Rules and limits

- The writing call counts within the same message (one message, one count); the search counts against the daily search cap.
- Switch: `DOCUMENTS_ENABLED`.
- No editing or versions: a new request writes a new document.

## Where the code is

| Part | File |
| --- | --- |
| Writer, prompt, sources | `app/server/src/modules/understanding/document.ts` |
| Storage, routes, Word and PDF export | `app/server/src/modules/artifacts/` |
| Markdown parser | `packages/domain/src/artifacts.ts` |
| Library page (documents, system files), reader, card | `app/web/src/pages/LibrariesPage.tsx`, `SystemFiles.tsx`, `Artifacts.tsx`, `Markdown.tsx` |

## Open questions

- Is one search "deep" enough? The owner judges on real runs.
- If documents stay, the PRD needs a line for them.
