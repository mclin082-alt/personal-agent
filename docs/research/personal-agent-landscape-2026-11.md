# Personal agent products and their open-source copies (2026-11)

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

Status: research note, checked 2026-11-05. Mostly secondary sources (news and blogs); the vendors' own pages were not read in this session. Purpose: see what the leading personal agents have in common, and how to treat the open-source repos that copy them. Yardstick: [What makes Muse "Muse"](muse-yardstick.md).

## The products have converged on one shape

| Product | Launched | Where the agent runs | Background | Trust parts | Open-source copy | Sources |
| --- | --- | --- | --- | --- | --- | --- |
| Meta Muse | 2026-09-08, US | Own cloud computer (Secure VM) per user | Yes, on schedule and events | Sentinel outside the agent, authd for credentials, browser broker | nanoMuse (device-based, not Muse-shaped), chyroc/open-muse (cloud, on Volcano Ark), CopilotKit/OpenMuse (one owner) | [muse-yardstick](muse-yardstick.md) |
| OpenAI Dots | 2026-09-29 (DevDay) | "Each dot has its own cloud computer, its own browser"; work continues "while personal devices are switched off"; user can inspect or take over | Yes; background research read-only, account-changing actions checked | Approvals; optional link to a personal computer | none found | [The Next Web](https://thenextweb.com/news/openai-dots-always-on-ai-agents-cloud-computers-devday), [Android Headlines](https://www.androidheadlines.com/2026/09/openai-launches-dots-always-on-ai-agents.html) |
| Anthropic Claude Duet | 2026-10-21, research preview | Cloud VM per user (one report: micro-VM) with a browser | Yes; polling every few hours reported | Working agent, credential service, dedicated cloud browser (as reported); approval before send, pay, sign, delete | open-duet (single owner when self-hosted) | [forklog](https://forklog.com/en/news/anthropic-unveils-personal-ai-agent-claude-duet), [aicybr](https://aicybr.com/blog/claude-duet-research-preview-availability-security-cloud-agent-guide) |
| Manus Cue | about 2026-09-28, early access | Each agent gets its own computer, email, phone number and wallet; Manus "Cloud Computer" keeps running with the laptop off | Yes; triggers from email and calendar events | not described | none found | [The Next Web](https://thenextweb.com/news/manus-2-0-cue-ai-agents-email-phone-wallet), [woshipm](https://www.woshipm.com/ai/6472113.html) |
| Instinct | invite only | Persistent cloud computer with a browser; you reach it by iMessage, WhatsApp or phone call. A Mac app for local tasks reported, unconfirmed | Yes | Stored credentials for connected services | open-instinct (built on US services: Maritime microVMs, Inkbox, Composio) | [Built In](https://builtin.com/articles/instinct-ai), [runtimewire](https://runtimewire.com/article/instinct-mac-app-imessage-local-browser-whoop) |
| Today (China) | about 2026-09-24 | **Not found.** Owner observed it reminds through the phone's own alarm and calendar | unknown | unknown | none found | [scale-and-cost note](personal-agent-scale-and-cost.md#today-ai) |

Common shape (five of six, Today unknown): **a cloud computer per user (or per agent) + its own browser + connected accounts + work that continues with the user's devices off + approvals for risky actions + the user can look in or take over.** The phone, chat app or glasses is only the front end. This supports the owner's view that cloud execution is the core, not an implementation detail.

## How to treat the open-source copies

Split every system into four layers and judge each layer on its own. A "clone" usually copies one layer well and rents or skips the others.

| Layer | What it is in Muse | Typical state in the copies |
| --- | --- | --- |
| L1 Agent runtime | Hatch: the agent loop, tools, memory, goals | Often good (nanoMuse, OpenMuse, Hermes) |
| L2 Cloud computer per user + fleet | Secure VM per user; a platform that creates, sleeps, wakes on schedule, upgrades and recovers many of them | **Missing or rented.** open-muse rents Volcano Ark; open-instinct rents Maritime; nanoMuse has a demo that cannot wake itself |
| L3 Trust services | Sentinel (permission authority outside the agent), authd (credentials), browser broker, inference proxy | Partly: usually inside the agent's process |
| L4 Front ends and accounts | Apps, web, glasses; sign-in; multi-user | Usually fine, or easy to add |

Rules:

1. **Copy logic, not services.** MIT / Apache code can be copied with notice; GPL code only if we accept GPL for what we ship. A rented service (Ark, Maritime, Composio) is not code: copying the client does not give us the layer.
2. **Score copies with the yardstick, with the owner's weights** (2026-11-05): K6 cloud computer and K2 works-while-away first; K1, K3, K4, K5 next; multi-user accounts lower (we can build them); "works in China" lowest for the architecture study.
3. **Look for L2 outside the "Muse clone" world.** Sandbox platforms that run one microVM or container per session (for example E2B, Daytona, or Firecracker / Kata based setups) are built for exactly this layer. Their licences and fit are **not checked yet**.

## How the agent acts: GUI or interfaces (2026-11-05)

Owner's view: operating apps through screenshots and taps (GUI) is a transition. It is slow and token-hungry, and in China the platforms will not allow it. The future is APIs, MCP and agent-to-agent links between a personal agent and merchants' agents.

Evidence found:

- **Platforms block GUI agents.** The first Doubao phone assistant (豆包手机助手, released 2025-12-01) operated WeChat, Taobao and Alipay through the screen. Within about 48 hours those apps triggered risk controls, forced logouts and blocked it. The second-generation phone (nubia NaviX Ultra, on sale 2026-09-16) reportedly no longer reads the screen or taps into those apps; it only connects to apps that offer their own MCP service. Sources: industry press, no platform statement found ([woshipm](https://www.woshipm.com/ai/6306384.html), [woshipm](https://www.woshipm.com/ai/6302872.html), [36kr](https://eu.36kr.com/zh/p/3580978646121604), [lanjinger](https://www.lanjinger.com/d/1785319778550379903)). Amazon also blocked Muse from shopping on its site (press, see [muse-yardstick](muse-yardstick.md)).
- **Some official interfaces exist.** Amap (高德) runs an official MCP server ([docs](https://lbs.amap.com/api/mcp-server/gettingstarted)). Official Alipay or Meituan agent interfaces for domestic use were **not found** in one search; the MCP projects found were third-party or Alipay+ (international).
- Our own history agrees: the Luckin route (R01) never placed a real order and never proved account ownership.

Agent view, recorded for the owner to judge:

- Agreed: GUI on someone else's app is not a route to build a product on in China, for ecosystem and compliance reasons more than technical ones. Actions go through interfaces the service owner grants.
- But the gate is the platform's interest, not the technique. The platforms that block GUI agents will not open APIs to a small third-party agent either; they are building their own agents. So "go through interfaces" moves the question to **which services will connect to us, and why**: long-tail merchants who want customers, services with official MCP servers (Amap), payment through licensed channels, the user's own accounts with real OAuth, and later merchant agents.
- A cloud browser that **reads** public web pages (school notice pages, course pages) stays useful; it is not the same as driving another company's app. Writing or submitting through someone else's site without an agreement stays out.
- Effect on the architecture: if actions go through interfaces, the per-user cloud environment is still needed (state, OAuth tokens, background work), but it can be lighter than a full desktop VM.

## Open questions

- Today's architecture (cloud or device).
- Whether any open-source project already provides L2 with wake-on-schedule (the part all copies lack).
- Official confirmation of the Dots, Duet and Cue details above.
