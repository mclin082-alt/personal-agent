# WS01 · Web search in chat: which provider answers student questions best

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

**中文摘要：** 给 chat 加通用 `web_search`（像 Google 一样想搜什么搜什么）。先用 30 个学生会问的问题，同时测 DeepSeek Search 和百度 AI 搜索（可再加智谱），按结果质量选一家。**你要做的：**注册 DeepSeek 开放平台和百度千帆，用环境的安全表单填 key。

- **Experiment status:** planned (2026-11-09)
- **Route status:** candidate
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

### WS01-E01 · Compare providers on 30 questions (planned)

- Candidates: DeepSeek Search (cheapest), Baidu AI Search (largest Chinese index, free daily quota). Optional third: Zhipu `search_std`.
- Needs from the owner: accounts and keys for the candidates, entered through the environment's secure form.
- Result: —
