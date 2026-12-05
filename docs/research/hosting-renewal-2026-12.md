# Hosting after the trial credit: research and the deferred decision

> Language: English. 中文摘要：阿里云试用额度 2027-01-24 到期，今天调研了"换到哪台机器"。**结论：这周不决定，下周或额度快用完时再定**；分岔点是"Today 试用后有没有真实用户"。没有用户：买一台年付、能跑起来的香港小机器，或把现在这台转包年包月，不备案。有用户：搬回大陆，ICP 备案、自己的域名、生成式 AI 登记一起办。12-03 推荐的"99 元 ECS e 实例"只在大陆地域卖，对香港不成立，已更正。所有价格都是第三方文章，未登录控制台核实，未下任何单。

Checked: 2026-12-05 (web search; mostly third-party articles, a few official help pages). Status: **research, decision deferred by the owner** (2026-12-05, in chat). Nothing was bought or changed on any cloud account.
Relates to: [ADR 0021](../decisions/0021-pilot-host-self-managed-hong-kong-vm.md) (pilot host in Hong Kong), [ADR 0028](../decisions/0028-own-agent-runtime-shared-brain-per-task-hands.md) (shared runtime, per-task hands), [DR01](../experiments/DR01-deployment-region.md) (region), [deployment](../design/platform/deployment.md), [China app filing](china-app-filing-and-notifications.md).

## Question

The production host is an Alibaba Cloud ECS in Hong Kong paid from the free trial credit, which ends on 2027-01-24 (about ¥59.8 left on 2026-12-03). Where should the app run after that, and at what cost?

## What the host has to do

The owner asked for the workload in Muse's words and in common agent terms, not ours. This is that mapping.

| In our code | In Muse | Common agent term | What it does |
| --- | --- | --- | --- |
| `api` process | the door the clients come in by (web, app, WhatsApp) | gateway / API server | takes the web app's requests |
| `worker` process | **the agent itself**, alive when you are not talking to it | agent runtime | the agent that does the work, always on |
| — understanding, agent steps | conversation | agent loop | answers and carries out tasks |
| — per-minute reminder job | cron tasks | scheduled tasks | reminds on time |
| — proactive looks | the morning dashboard refresh, the reply watcher | proactive / heartbeat | checks for things to do while the user is silent |
| — memory upkeep | the look back after a conversation | memory consolidation | turns a conversation into memory |
| — WeChat loops | the WhatsApp channel | channel | another way in, same agent |
| — Web Push | notifications | notifications | pushes to the phone |
| PostgreSQL | the VM's disk: memory files, file system | memory / state store | memory, tasks, conversations |
| `uploads` volume | files on the VM | file storage | screenshots and PDFs |
| DashScope | the model layer (Meta's data centers) | model provider | the thinking; not on our host |
| search, weather, Luckin | connectors | tools / connectors | the agent's hands, all APIs today |
| (none yet) | terminal and browser | sandbox / computer use | hands that click pages or run code |

**The difference from Muse.** Muse gives every user one cloud computer that holds the agent, its memory and its sandbox, always on. We run one agent runtime for all users on one host, separated by database rules (multi-tenant, RLS), and open a sandbox only when a task needs one (ADR 0028). So the host only needs to be one small, always-on Linux machine that runs Docker Compose.

**Hard needs:** always on (no sleeping platforms); a disk and a PostgreSQL we control (custom roles, RLS); reachable from phones in mainland China and close to DashScope; no ICP filing for now; cheap with a locked price, run by one person.

**Memory note.** `deploy/update.sh` builds the images on the host. With 2 GB of RAM the build plus PostgreSQL may run out of memory: plan 4 GB, or 2 GB plus swap.

## Three different filings

The owner's summary, corrected only on the third row.

| Filing | Authority | Triggered by | Notes |
| --- | --- | --- | --- |
| ICP filing (ICP 备案) | MIIT | **the server is in mainland China** | Not by where users are, not by charging. Alibaba's FAQ: a domain resolving to a Hong Kong server needs no ICP filing but needs a public-security network filing (公安联网备案); not checked further. Enforcement is technical: mainland clouds block unfiled domains on 80/443 (HTTP shows a filing page, HTTPS is reset by SNI); a bare IP may work for a while until scanned. |
| ICP operating licence (ICP 经营许可证) | MIIT / provincial bureau | **charging (commercial service)** | Usually needs a company; on top of the filing. |
| Generative-AI registration (生成式 AI 登记) | CAC, local office | **service offered to the public in mainland China** | Independent of server location. An app that calls a filed model (Qwen) registers with the local office rather than filing a model. The rule names services "面向境内公众…具有舆论属性或者社会动员能力". **No user-count threshold** was found; enforcement in practice is through app stores and mini-program platforms that ask for the number before listing. Whether an invite-only pilot is in scope is **not settled** (N05; not legal advice). |

## Options found

All prices from third-party articles unless marked; confirm on the order page.

| Option | Price | Usable now? |
| --- | --- | --- |
| Alibaba ECS e instance (¥99 plan) | 2 vCPU / 2 GB, ¥99/year, renewal at the same price | **Mainland only**: nine regions (Beijing, Hangzhou, Shanghai, Shenzhen, Guangzhou, Chengdu, Heyuan, Ulanqab, Hohhot); Hong Kong not listed. Needs ICP filing. |
| Alibaba Simple Application Server | 2 vCPU / 2 GB, ¥38/year flash sale (¥68 regular), renewal ¥68–79 | Mainland only; needs ICP filing. |
| Alibaba Simple Application Server, Hong Kong | 2 vCPU / 1 GB, about ¥24–25/month or ¥288–300/year | No filing, but 1 GB is too small for our stack. |
| Tencent Lighthouse, mainland | 2 vCPU / 4 GB ¥188/year, same-price renewal once | Needs ICP filing. |
| Tencent overseas nodes | one article lists 2 vCPU / 2 GB about ¥99/year, 2 vCPU / 4 GB about ¥199/year | **Not stated to be Hong Kong**: check the order page with the region set to 中国香港. Would mean a vendor change and a fresh deploy. |
| Convert the current trial ECS to a yearly subscription (按量转包年包月) | Hong Kong list price, not found | No migration at all; price to read in the console. |
| Google Cloud always-free e2-micro | free | US regions only, 1 GB. No. |
| AWS free plan (accounts from 2025-07-15) | up to US$200 credit, 6 months | Has a Hong Kong region (opt-in); whether the free plan covers it was not found. Free for about six months, then pay AWS prices or move again. New accounts only. Not recommended. |
| Azure | US$200 credit for 30 days | Too short. |
| Oracle Always Free (Ampere A1) | free; reported halved in 2026 to 2 OCPU / 12 GB | An instance with 95th-percentile CPU under 20% for 7 days counts as idle and may be reclaimed. Our host idles most of the time. No. |
| Run on the owner's computer with a tunnel | free | The computer must stay on; tunnels from mainland are unreliable. A one-week stopgap at most. |
| Static web only, no server | free | Loses reminders, proactive looks, WeChat, cross-device memory, and the model key would sit in the browser. It becomes a chat box, not an agent (ADR 0028). No. |

**Keeping the address when changing machines (official).** The site address is an `sslip.io` name that embeds the IP; a new IP means a new origin, so home-screen installs, push subscriptions and sessions are lost. Alibaba can convert the instance's fixed public IP to an EIP ("转换过程中，公网 IP 地址保持不变"), then unbind it and bind it to another instance in the same region. Costs: the EIP is billed separately; the conversion cannot be undone; a subscription instance must use pay-by-traffic bandwidth for the conversion.

**Per-task sandboxes, for later (official, vendor pages).** Alibaba AgentRun (on Function Compute) offers a browser sandbox over CDP and an all-in-one browser-plus-code sandbox, created on demand and billed by use; an instance lives at most 6 hours and is released early when idle. PAI-Sandbox offers MicroVM sandboxes. This fits ADR 0028's "hands attached per task"; nothing to do now.

## Correction to the 2026-12-03 advice

On 12-03 the agent recommended moving to the ¥99 ECS e instance. That ignored the region: the host is in Hong Kong to avoid ICP filing (ADR 0021), and the ¥99 plan appears to be mainland only. The recommendation does not hold as given.

## Decision (owner, 2026-12-05)

Nothing changes this week; the current host carries the Today trial. Decide next week, or earlier if the trial credit runs low. The fork:

- **No real users after the Today trial:** keep a cheap Hong Kong host, no filings. Compare (A) converting the current instance to a yearly subscription (no migration) with (B) a new yearly Hong Kong machine of at least 2 vCPU / 4 GB, moved over with the EIP and the existing backup/restore. Agent's lean: A unless B is clearly cheaper over two years, renewal included.
- **Real users:** move to mainland and do ICP filing, an owned domain and the generative-AI registration together; then the cheap mainland plans become usable. Until then, keep any real-user trial invite-only, capped and not promoted.

## Open checks

| Check | Who | Why |
| --- | --- | --- |
| How much trial credit is used per day | owner, console | If the instance draws on the credit at the Hong Kong rate (about ¥0.28/hour for 2 vCPU / 4 GB, about ¥6.7/day), ¥59.8 runs out around mid-December, well before 01-24. |
| Yearly price of converting the current instance, and of a new 2 vCPU / 4 GB in Hong Kong (first year and renewal) | owner, order page | Options A and B. |
| Tencent overseas node prices with region 中国香港 | owner, order page | Whether the ¥199/year figure is Hong Kong. |
| Whether the Today team files or registers its AI product | owner, in conversation | First-hand practice for small teams. |
| Whether an invite-only pilot falls under the generative-AI registration | N05 | Before any public opening. |

## Sources

- Alibaba ¥99 plan, regions and renewal (third-party): [99计划](https://developer.aliyun.com/article/1708574), [99元和199元规则](http://developer.aliyun.com/article/1704078), [常见问题](https://developer.aliyun.com/article/1733174), [99元续费同价](https://developer.aliyun.com/article/1771678)
- Alibaba Simple Application Server and Hong Kong prices (third-party): [38元起与续费规则](https://developer.aliyun.com/article/1712511), [轻量年付月付](https://developer.aliyun.com/article/1770600), [香港收费](https://developer.aliyun.com/article/1712992)
- Tencent (third-party): [轻量优惠汇总](https://cloud.tencent.com/developer/article/2657565), [轻量价格表](https://cloud.tencent.com/developer/article/2776128), [轻量对比](https://wehosts.cn/article/lightweight-server-comparison-2026)
- Public IP to EIP (official): [转换为 EIP](https://help.aliyun.com/document_detail/156287.html), [ConvertNatPublicIpToEip](https://help.aliyun.com/zh/ecs/developer-reference/api-ecs-2014-05-26-convertnatpubliciptoeip), [绑定与解绑 EIP](https://help.aliyun.com/zh/ecs/user-guide/associate-or-disassociate-an-eip)
- ICP filing (official FAQ and forum reports): [阿里云 ICP 备案 FAQ](https://help.aliyun.com/knowledge_detail/102270.html), [V2EX: unfiled domain blocked](https://v2ex.com/t/760169), [V2EX: filing per provider](https://www.v2ex.com/t/1162418)
- Generative-AI registration: [CAC announcement 2026-07/08](https://www.cac.gov.cn/2026-09/14/c_1791136833136332.htm), [CAC announcement 2026-05/06](https://www.cac.gov.cn/2026-07/10/c_1785427810632554.htm), [备案与登记指南 (third-party)](https://zhuanlan.zhihu.com/p/2072642978825368197)
- Overseas free tiers: [Google Cloud free](https://docs.cloud.google.com/free), [AWS free tier 2026 (third-party)](https://landingpage.spot.rackspace.com/blog/aws-free-tier), [free tiers 2026 (third-party)](https://freetier.co/articles/cloud-provider-free-tiers-2026), [Oracle Always Free](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm), [Oracle A1 halved (report)](https://www.linuxtoday.com/blog/oracle-quietly-cuts-free-tier-ampere-a1-resources-in-half/)
- Sandboxes (official): [什么是 AgentRun](https://help.aliyun.com/zh/functioncompute/what-is-agentrun), [AIO Sandbox](https://help.aliyun.com/zh/functioncompute/aio-sandbox)
