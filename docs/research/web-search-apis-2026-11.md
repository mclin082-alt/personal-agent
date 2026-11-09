# Web search APIs for the chat tool `web_search` · 2026-11-09

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

**Conclusion: price does not decide this.** At pilot size every candidate costs a few tens of yuan a month, and the model reading the results costs about as much as the cheapest search. **What decides is result quality for Chinese student questions**, which no public source measures. So: **test 2 to 3 candidates on our own questions** ([WS01](../experiments/WS01-web-search-provider.md)), starting with **DeepSeek Search** (cheapest, new) and **Baidu AI Search** (largest Chinese index, 100 free calls a day).

**Decision (owner, same day):** no comparison; DeepSeek Search was built as the cheapest, to be replaced if answers are poor ([ADR 0025](../decisions/0025-web-search-via-deepseek.md)).

Question: which search API should back the chat tool `web_search` ([chat-input](../design/chat-input.md#tools)) so a student can ask anything that needs live information? Checked 2026-11-09 by the agent. Prices change often; check the console before paying.

## Candidates

Prices in CNY per 1,000 calls unless noted. "Official" = read on the vendor's own page today; "secondary" = news or third-party only.

| Candidate | Price | Source quality | Results | Notes |
| --- | --- | --- | --- | --- |
| **DeepSeek Search** (+ Fetch) | **$0.75** (about ¥5.3); Chinese news reports ¥5. Only HTTP 200 with a non-empty result is billed | Official (English guide; currency of the Chinese page not checked) | 1–50 per call; title, url, snippet, a 600–800 char `summary` meant for a model, date, site, `authority` | Launched 2026-10-17, billed from 2026-11-01. 100 QPS search, 25 QPS fetch. Query 1–128 chars; `site:`, `lang:`, `after:` inside the query. Separate account and key at `api.deepseek.com` (we call the model through DashScope, so this is a new key). Early users: cheap but quality "not very good"; sensitive queries return nothing; ranking score barely depends on the query (secondary) |
| **Baidu AI Search** (Qianfan) | ¥36 (¥0.036 per call); **100 free calls a day**; cap 100,000 a day | Official price page | Not checked | News (2026-10-30): "enhanced" ¥4.9 and "flagship" ¥9.9 per 1,000 as a promotion until 2026-12-31; **not on the official page**; price after December unknown |
| **Zhipu Web Search** | `search_std` ¥10, `search_pro` ¥30, Sogou or Quark ¥50 | Official docs | 1–50; title, link, content, publish date, site | Has a recency filter and a domain filter as parameters. Also offered as an MCP endpoint |
| **Alibaba Cloud IQS** | Lite ¥8, Auto ¥18, Generic ¥42 (falls with volume), Global ¥56 | Official billing page | Generic about 10 results | Same cloud account as our model (DashScope). Free trial mentioned by third parties only |
| **Bocha** (博查) | ¥36 (¥0.036 per call); prepaid | Vendor PDF on Alibaba marketplace (undated); official price page needs a Feishu login, not read | 1–n; name, url, snippet, summary, date, site | Widely used by Chinese AI apps; one tester (2026-04, from mainland China) found it the most stable domestic option. Bing-style response format |
| Google, Bing, DuckDuckGo | — | Secondary | — | **Not usable.** Bing Search API was retired in 2025; Google Custom Search and DuckDuckGo timed out from mainland China in a 2026-04 test. Serper (Google results, $2 per 1,000) is reachable but weak for Chinese |
| Model's built-in search (DashScope `enable_search`) | Token-based | Official docs (not read in detail) | Hidden inside the model | Rejected for now: we cannot show sources or cap calls, and it works only on some models |

## Cost at pilot size

Assume 50 students × 3 searches a day ≈ 4,500 searches a month.

| | Per 1,000 | Per month |
| --- | --- | --- |
| DeepSeek Search | ¥5.3 | about ¥24 |
| Zhipu `search_std` | ¥10 | about ¥45 |
| Baidu / Bocha | ¥36 | about ¥160 |
| **Model reading the results** (10 results ≈ 6k input tokens, `deepseek-v4.1-flash` peak $0.30 per M, [model pricing](model-pricing-2026-11-04.md)) | about ¥13 | about ¥60 |

So the search fee and the model fee are of the same size, and both are small. Price matters only past thousands of students.

## What no source tells us

- **Quality on our questions**: campus news, exam and policy dates, "明天会不会停课", local events. No public benchmark covers this.
- Whether results from the Hong Kong pilot host ([ADR 0021](../decisions/0021-pilot-host-self-managed-hong-kong-vm.md)) differ from mainland results.
- Terms: whether search queries are kept or used for training. DeepSeek's general privacy policy says inputs may be used to improve models (opt-out exists); the search endpoints have no terms of their own.

## Sources

- DeepSeek Search guide: https://api-docs.deepseek.com/guides/search (official, read 2026-11-09)
- DeepSeek launch and CNY price: https://www.ithome.com/1/014/587.htm (news, 2026-10-18)
- DeepSeek early user notes: https://www.eesel.ai/blog/deepseek-search-api (secondary)
- Baidu Qianfan prices: https://cloud.baidu.com/doc/qianfan-docs/s/Jm8r1826a (official, read 2026-11-09)
- Baidu promotion: https://www.infoq.cn/article/HJgTwfsPAugNBJ2jUefj , https://www.ithome.com/1/020/165.htm (news, 2026-10-30)
- Zhipu Web Search: https://docs.bigmodel.cn/cn/guide/tools/web-search (official, read 2026-11-09)
- Alibaba Cloud IQS billing: https://help.aliyun.com/zh/document_detail/2862023.html (official, read 2026-11-09)
- Bocha: https://open.bochaai.com/ (response format) and vendor PDF https://netmarket.oss-cn-hangzhou.aliyuncs.com/f0f21b3fc270430796edaa67e49fe203.%E5%8D%9A%E6%9F%A5%E6%90%9C%E7%B4%A2api%E4%BA%A7%E5%93%81%E6%9C%8D%E5%8A%A1%E6%96%87%E6%A1%A3v1.0.0.pdf (price)
- Reachability test from mainland China, 2026-04: https://www.cnblogs.com/itech/p/19918043 (third party)
