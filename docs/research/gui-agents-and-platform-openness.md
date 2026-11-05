# GUI agents and platform openness in China (evidence)

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

Status: research note, checked 2026-11-05. Sources are industry press and vendor documentation found by search; no platform statement was found. Used by [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md). This note holds facts only; the choice is in the ADR.

## What was found

| Fact | Source type | What it does not prove | Source |
| --- | --- | --- | --- |
| The first Doubao phone assistant (豆包手机助手, released 2025-12-01) operated apps through the screen (reading it and simulating taps). On 2025-12-03 users reported WeChat logging out abnormally and refusing to log in again after the assistant sent messages and red packets. Within about 48 hours WeChat, Taobao and Alipay were reported to have crashed it or restricted it | Industry press | The exact mechanism (risk control, account action), and any official statement from the platforms | [woshipm](https://www.woshipm.com/ai/6306384.html), [lanjinger](https://www.lanjinger.com/d/1785319778550379903), [36kr](https://eu.36kr.com/zh/p/3580978646121604) |
| The second generation (nubia NaviX Ultra, on sale 2026-09-16) is reported to no longer read the screen or simulate taps in WeChat, Taobao and Alipay; it connects only to apps that offer their own MCP service | Industry press | Which apps now offer MCP; the report is one article | [woshipm](https://www.woshipm.com/ai/6302872.html) |
| Amap (高德) runs an official MCP server; any MCP client can use it with an Amap key (docs updated 2026-03-17) | Official documentation | Anything about other map or life-service platforms | [Amap MCP docs](https://lbs.amap.com/api/mcp-server/gettingstarted) |
| Official MCP or agent interfaces for domestic Alipay and Meituan were **not found** in one search. The Alipay MCP found belongs to Alipay+ (Ant International, international payments, third-party open source); the Meituan MCP found is a third-party hosted wrapper | Search results | That no such official interface exists; one search is not a survey | [Alipay+ MCP wrapper](https://lobehub.com/mcp/alipay-global-alipayplus-mcp), [Meituan wrapper](https://vinkius.com/apps/meituan-waimai-open-api-mcp/with/mastra-ai) |
| Amazon blocked Muse from shopping on its site | Press, one source | Whether this is current policy | see [Muse standard](../product/muse-standard.md) press list |
| Our own earlier route to order from Luckin (R01) never placed a real order and never proved the account belonged to the user | This project's records | Anything about other brands | [R01](../experiments/R01-connection.md), [Luckin research](luckin-integration.md) |
| Measured cost of screen operation in nanoMuse's own showcase: for example a task reading the weather and then replying in WeChat took 21 model calls and 155 seconds; one run spent 210k tokens on a single line | Upstream project documentation | Cost in a different setup or with a cheaper model | [nanoMuse showcase README](https://github.com/nano-muse/nanoMuse/blob/main/demo/showcase/README.md) |

## Open items

- Official statements from WeChat, Meituan or Alipay on agent access.
- Whether any domestic platform runs an application or partner programme for third-party personal agents.
- Which student-relevant services (school systems, express lockers, libraries) have an interface of any kind. This is task N11 in the [Implementation Plan](../delivery/implementation-plan.md).

## Update, later on 2026-11-05

The row above saying official Alipay and Meituan interfaces were "not found in one search" is outdated. A wider search found an official Luckin AI open platform (MCP, Skill, CLI, since 9 June 2026), an Alipay payment MCP (2025-04) and AI open platform, official map MCP servers, and WeChat's AI-ecosystem programme; Meituan and DiDi sources disagree. See [Chinese consumer services that offer agent interfaces](china-service-agent-interfaces.md).
