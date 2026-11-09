# WS01 · Web search in chat: which provider answers student questions best

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

**中文摘要：** 给 chat 加通用 `web_search`（像 Google 一样想搜什么搜什么）。原计划用 30 个问题对比几家；**你决定不测，直接用最便宜的 DeepSeek Search，不好再换。**已做好，本地 5 个问题实测都答对并带来源。**你要做的：**在香港服务器配上 key 后用手机试。

- **Experiment status:** E01 not run (owner declined the comparison); E02 passed locally (2026-11-09)
- **Route status:** adopted: DeepSeek Search ([ADR 0025](../decisions/0025-web-search-via-deepseek.md)); other providers stay candidates if answers are poor
- **Owner request:** 2026-11-09, "肯定要做": a general web search instead of one tool per topic ([daily 2026-11-09](../delivery/daily/2026-11-09.md)). Plan task N15 in [implementation-plan](../delivery/implementation-plan.md).
- **Relation to the plan:** outside the W2 week plan ("no new chat features"); the owner decided to do it. The tool was already listed as "later" in [chat-input](../design/chat-input.md#tools).
- **Facts used:** [web search APIs research](../research/web-search-apis-2026-11.md).

## Hypothesis

A search API called as a chat tool, with the model reading the results and citing them, answers live student questions (news, dates, policies, local events) correctly with sources, and one provider is clearly better than the others on Chinese questions.

## Design in short

- New tool `web_search(query)`. Unlike today's tools it does **not** end the turn: results go back to the model, which answers in a short text **with numbered source links**. At most 2 searches per message.
- Results are data: page text cannot grant permissions; tools that change data still need a confirm card (chat-input safety rules).
- Provider behind a `WebSearch` interface (like `Weather`), so switching is one client file. Key in the server environment only.
- Per-student daily cap on searches (number set with the token limits of ADR 0022).
- Weather keeps its own tool (structured, reliable card).

## Success conditions

1. Test set: 30 questions a student would ask (10 news / current events, 10 dates and rules such as exam or holiday notices, 10 local or campus life), written before running.
2. For the chosen provider: at least 24 of 30 answers are correct and every factual answer has at least one source link that supports it (checked by hand).
3. No answer states a fact that is not in the results (checked by hand on all 30).
4. Median time from send to answer under 8 seconds on the pilot host.

## Stop conditions and budget

- Budget: about 1.5 days of agent work (tool loop, provider clients, test run), plus search fees under ¥20.
- Stop and report if no provider reaches 20 of 30, or if the two-step tool loop breaks the existing tools' tests.

## Attempts

### WS01-E01 · Compare providers on 30 questions (not run)

- Candidates: DeepSeek Search (cheapest), Baidu AI Search (largest Chinese index, free daily quota). Optional third: Zhipu `search_std`.
- Needs from the owner: accounts and keys for the candidates, entered through the environment's secure form.
- Result: **not run.** Owner, 2026-11-09: "测什么测? 用最便宜的, 先有功能, 使用后不好再换". Kept as the fallback if students find the answers poor.

### WS01-E02 · DeepSeek Search, built and tried on 5 questions

- Status: passed locally; route adopted. Date 2026-11-09.
- Hypothesis: the cheapest provider answers ordinary student questions well enough to ship.
- Run: the owner's DeepSeek key, entered through the environment's secure form; DeepSeek's own model `deepseek-flash` (not the production DashScope endpoint) and DeepSeek Search, using the app's prompts and code.
- Result: 5 of 5 questions went to the right tool. CET-6 date (12 December 2026, three university notices cited), today's tech news (dated today, sources cited), Tsinghua winter break (answer noted that two sources disagree), "明天北京天气" went to `get_weather`, "你能做什么" answered in words and mentioned search. 4–5 seconds per search answer; about 2,200 + 1,300–2,400 input tokens.
- Evidence limits: 5 questions, read by the agent only; success conditions 1–4 above were written for E01 and are not claimed. Not yet run on the pilot host or with the production model.

#### How the owner turns it on (on the Hong Kong host)

1. In `deploy/.env` add `WEB_SEARCH_API_KEY=` followed by your DeepSeek key (the same kind of key as on platform.deepseek.com → API keys; a separate key for the server is better than reusing this session's).
2. Pull, then rebuild and restart as in [stage1-s7a.md](../delivery/stage1-s7a.md). No migration.
3. In the chat, ask something live, e.g. "今天有什么新闻" or "12 月六级是哪天". The answer should end with "来源：" and links.
