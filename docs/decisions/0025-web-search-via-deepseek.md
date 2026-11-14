# ADR 0025 · General web search in chat, through DeepSeek's Search API

> Language: English. 中文摘要：**chat 加了通用联网搜索 `web_search`，用最便宜的 DeepSeek Search（约 ¥5/千次），不做对比测试，用着不好再换。** 答案由模型根据搜索结果写，来源列表由服务器从结果生成。**你要做的：**在香港服务器的 `deploy/.env` 里填 `WEB_SEARCH_API_KEY`（DeepSeek 的 key），然后重启。

Date: 2026-11-09. Status: **Accepted** (owner decisions in chat, 2026-11-09).
Relates to: [chat-input design](../design/features/chat.md) (the `web_search` row, listed as "later"), [web search APIs research](../research/web-search-apis-2026-11.md), experiment [WS01](../experiments/WS01-web-search-provider.md), plan task N15.

## Context

The chat had one tool per outside topic (weather). The owner asked for a general search "like Google": ask anything that needs live information. Google and Bing are not usable from mainland China. Five Chinese providers were compared from their official pages; at pilot size all cost tens of yuan a month, so quality would decide, and no public source measures it. The agent proposed a 30-question comparison; **the owner declined: use the cheapest, ship, and switch if it is bad.**

## Decision

1. **Tool `web_search(query)`**, offered when a key is configured. The model writes the query; the server searches; **a second model call answers from the numbered results only** and cites them as [n].
2. **Sources come from the results, not the model.** The server appends up to 3 cited sources (title, site, date, URL); citation marks that point to no result are removed.
3. **Provider: DeepSeek Search API** (`POST /v1/tools/search`, $0.75 per 1,000 successful calls, launched 2026-10-17). Behind a `WebSearch` interface; switching is one new client.
4. **Limits:** 10 searches per student per day (`WEB_SEARCH_DAILY_LIMIT`). Each search is recorded in `llm_usage` with its fee (0.55 fen), so the monthly budget breaker includes it. The answering call is a normal metered model call for the same message.
5. **Safety:** results are data inside a `<search_results>` block; the answering call has no tools; data-changing tools still need a confirm card. The query is never logged. The prompt forbids personal details in queries.
6. **Weather keeps its own tool** (structured card, more reliable).

## Alternatives

- **Compare 2–3 providers on 30 questions first** (WS01-E01 as planned). Declined by the owner; kept as the fallback if answers are poor.
- **The model's built-in search** (DashScope `enable_search`). Rejected: sources cannot be shown or capped.
- **Baidu, Zhipu, Alibaba IQS, Bocha.** Not rejected; candidates if DeepSeek's quality is poor ([research](../research/web-search-apis-2026-11.md)).

## Consequences

- One more key to keep secret (`WEB_SEARCH_API_KEY`; DeepSeek keys also work for its models).
- The answer text is model-written. This is an exception to chat-input rule 2 ("facts come from tools"), limited by answering only from results and showing the sources.
- Search queries go to DeepSeek. Its privacy policy says inputs may be used to improve models; queries carry no user id.
