# Personal agent scale and cost: public data (Muse, Today, Qwen pricing)

> Language: English.

Checked: 2026-11-04. Scope: public usage, funding and cost data for Meta Muse and Today AI, and Qwen model pricing, used as inputs to our own cost model in [Stage 1 architecture §15](../design/stage1-architecture.md#15-cost-model-and-usage-limits) and [ADR 0014](../decisions/0014-model-usage-limits.md).

**Evidence boundary.** In this session, fetching the primary pages failed for several hosts (thenextweb.com, windowsreport.com, cryptobriefing.com, t.cj.sina.com.cn are outside the session's allowed network domains). The facts below come from web search result summaries, not from reading each article in full. Every row is therefore **to be verified** against the original page before it is used in a decision that depends on the exact number. Usage reports are not used to infer VM counts, hardware or Meta's real costs (same rule as [Muse architecture research](meta-muse-architecture.md)).

## Meta Muse

| Fact | Source type | What it does not prove | Source |
| --- | --- | --- | --- |
| Launched 2026-09-08 in the US on iOS, Android, web and WhatsApp; basic use free | Multiple news reports | — | [PBS](https://www.pbs.org/newshour/nation/meta-launches-personal-ai-agent-muse-to-help-with-everyday-tasks), [Fox Business](https://www.foxbusiness.com/technology/meta-introduces-muse-personal-ai-agent-can-send-emails-book-travel) |
| Paid tiers at $20 and $100 per month, aimed at heavy users | Secondary report | Not the actual cost per user | [Cryptobriefing](https://cryptobriefing.com/meta-muse-compute-costs-susan-li/) |
| Q3 2026 earnings call (as reported): more than 10 million people in the US and Canada set up a Muse agent in about six weeks; about 25% use it daily | Company statement, reported second-hand | "About 2.5 million daily users" is our derivation, not a Meta figure; "set up" is not "registered" or "active" | [Fourweekmba](https://fourweekmba.com/ai-muse-tops-10m-users-meta-targets-10x-compute-efficiency/), [Mezha](https://mezha.ua/en/news/meta-muse-10-mln-users-316412/) |
| Similarweb estimate: about 700,000 daily users in late September, with service issues at the same time | Third-party estimate | Methodology unknown; disagrees with other estimates | [Windows Report](https://windowsreport.com/meta-muse-hits-700000-daily-users-as-service-issues-appear/) |
| Sensor Tower estimate: about 1.8 million daily users and more than 6.6 million downloads by early October | Third-party estimate | Same | [Cryptobriefing](https://cryptobriefing.com/meta-muse-app-store-retention/) |
| The Information (as reported): more than 3 million weekly users and 5 million downloads | Third-party report | Same | [TNW](https://thenextweb.com/news/meta-muse-3-million-weekly-users-information) |
| Meta aims to improve Muse compute cost efficiency by more than 10x within a year and is building capacity "to serve more than a billion people over the next few years" | Company statement, reported second-hand | No per-user cost, VM spec or token volume disclosed | [Fourweekmba](https://fourweekmba.com/ai-muse-tops-10m-users-meta-targets-10x-compute-efficiency/) |
| Outside estimate: about 65,000 CPUs and 75 PB DRAM, about $2.8 billion of infrastructure, to serve 100 million users (about $28 per user) | Third-party back-of-envelope | Rests on assumed per-user allocations; not a Meta disclosure | [TIKR](https://www.tikr.com/blog/just-do-the-math-metas-muse-needs-2-8-billion-compute-to-serve-100-million-users-facebook-has-3-billion) |

**Not public:** per-user VM size and disk, tokens per user per day, internal inference cost, Muse team size, Muse share of Meta capex. These are exactly the variables that decide its running cost, so Muse's cost can only be bounded to an order of magnitude (see §Muse order-of-magnitude below), not estimated accurately.

## Today AI

| Fact | Source type | What it does not prove | Source |
| --- | --- | --- | --- |
| Founder 齐俊元 (Qi Junyuan), former Teambition founder and former head of the Doubao PC product at ByteDance; positioned as a personal AI agent OS | Multiple Chinese reports | — | [Sohu](https://www.sohu.com/a/1090534607_118792), [Tencent News](https://news.qq.com/rain/a/20260306A05CP400) |
| Registered in Shanghai; reports name two entities, 此间无限（上海）智能科技 and 汇翮（上海）智能科技, both with 齐俊元 as legal representative | Business registration as reported | Which entity operates the product | [Sohu](https://www.sohu.com/a/1090534607_118792), [Zhihu](https://zhuanlan.zhihu.com/p/2096292995024828408) |
| Raised more than $200 million in total; investors reported include IDG, Tencent, Ant Group, Sequoia China, 5Y Capital, Transsion | Investor disclosure as reported | Round-by-round amounts and dates | [Sina](https://www.sina.cn/weibo/detail/5356809453306493.html) |
| Internal test from July 2026; official launch around 2026-09-24; China version 2026-09-24 or 09-25 (reports disagree; one says a global version launched 09-08) | Multiple reports, inconsistent | Exact dates | [Sohu](https://www.sohu.com/a/1090534607_118792) |
| No public user numbers; one commentary says Chinese personal agent products still mostly spread among AI enthusiasts | Commentary | — | [The Paper](https://www.thepaper.cn/newsDetail_forward_34336776) |

Team size: not found. A Huxiu article titled "个人Agent火了，上海徐汇两个新秀拿下大融资" may be relevant but was not read: [Huxiu](https://www.huxiu.com/article/4901143.html).

## Qwen model pricing (Alibaba Cloud Model Studio, 百炼)

| Fact | Source type | What it does not prove | Source |
| --- | --- | --- | --- |
| qwen3-max, 0–32K input tier: ¥2.5 per million input tokens, ¥10 per million output tokens | Official price page (as summarized) | Prices of the vision models we plan to use | [Alibaba Cloud](https://help.aliyun.com/zh/model-studio/model-training-and-deployment-billing) |
| Qwen-VL Max / Plus prices from third-party aggregators range from about $0.14 to $0.80 per million input tokens and $0.41 to $3.20 per million output tokens | Third-party, mutually inconsistent | Official RMB prices | [pricepertoken](https://pricepertoken.com/pricing-page/model/qwen-qwen-vl-max), [OpenCode](https://opencode.ai/data/alibaba/qwen-vl-max.md) |

Our cost model therefore uses a range of **¥1–6 per million input tokens and ¥4–20 per million output tokens**. Check the Model Studio console for the exact model before S3.

## Muse order-of-magnitude (our estimate, not public data)

Using the formula in [Stage 1 architecture §15](../design/stage1-architecture.md#15-cost-model-and-usage-limits), with every unknown as a wide guess:

| Item | Assumption | Per year |
| --- | --- | --- |
| Model inference | ~2.5M daily users; 300K–1M tokens per user per day; internal cost $0.2–1 per million tokens | ~$50M–900M |
| VM storage | 10M environments, 5–20 GB each, mostly suspended | ~$3M–25M |
| VM runtime | ~100K environments running on average | ~$10M–30M |
| Team | 300–1,000 people (a guess) | ~$120M–400M |
| **Total** | | **~$0.2B–1.4B** |

The range spans 7x, driven by inference and people. The point it supports: per-user VMs are not the expensive part; agent-loop inference is. Our Stage 1 product runs no agent loop and no per-user VM.

## Open items

- Re-read the Muse and Today primary articles once the hosts are reachable, and replace "as reported" rows.
- Get official Model Studio prices for the vision model chosen in S3.
- Whether a small invite-only pilot needs generative-AI app registration remains open in [China app filing research](china-app-filing-and-notifications.md) (row on API-based generative AI apps).
