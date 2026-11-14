> Related notes and trials (not sourced facts): Feishu Personal Agent → "01 Market & Competitors" (https://jcn6q1v5652h.feishu.cn/wiki/ETB9wTP4VirGY2kj1OdctBllnSd). This file keeps the sourced facts decisions rely on.

# Personal agent products and their open-source copies (2026-11)

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

Status: research note, checked 2026-11-05. Mostly secondary sources (news and blogs); the vendors' own pages were not read in this session. Purpose: record what the leading personal agents have in common and which open-source repos copy them. Facts only; the standard is [Muse standard](../product/muse-standard.md), the conclusions are in [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md).

## The products have converged on one shape

| Product | Launched | Where the agent runs | Background | Trust parts | Open-source copy | Sources |
| --- | --- | --- | --- | --- | --- | --- |
| Meta Muse | 2026-09-08, US | Own cloud computer (Secure VM) per user | Yes, on schedule and events | Sentinel outside the agent, authd for credentials, browser broker | nanoMuse (device-based, not Muse-shaped), chyroc/open-muse (cloud, on Volcano Ark), CopilotKit/OpenMuse (one owner) | [muse-yardstick](../product/muse-standard.md) |
| OpenAI Dots | 2026-09-29 (DevDay) | "Each dot has its own cloud computer, its own browser"; work continues "while personal devices are switched off"; user can inspect or take over | Yes; background research read-only, account-changing actions checked | Approvals; optional link to a personal computer | none found | [The Next Web](https://thenextweb.com/news/openai-dots-always-on-ai-agents-cloud-computers-devday), [Android Headlines](https://www.androidheadlines.com/2026/09/openai-launches-dots-always-on-ai-agents.html) |
| Anthropic Claude Duet | 2026-10-21, research preview | Cloud VM per user (one report: micro-VM) with a browser | Yes; polling every few hours reported | Working agent, credential service, dedicated cloud browser (as reported); approval before send, pay, sign, delete | open-duet (single owner when self-hosted) | [forklog](https://forklog.com/en/news/anthropic-unveils-personal-ai-agent-claude-duet), [aicybr](https://aicybr.com/blog/claude-duet-research-preview-availability-security-cloud-agent-guide) |
| Manus Cue | about 2026-09-28, early access | Each agent gets its own computer, email, phone number and wallet; Manus "Cloud Computer" keeps running with the laptop off | Yes; triggers from email and calendar events | not described | none found | [The Next Web](https://thenextweb.com/news/manus-2-0-cue-ai-agents-email-phone-wallet), [woshipm](https://www.woshipm.com/ai/6472113.html) |
| Instinct | invite only | Persistent cloud computer with a browser; you reach it by iMessage, WhatsApp or phone call. A Mac app for local tasks reported, unconfirmed | Yes | Stored credentials for connected services | open-instinct (built on US services: Maritime microVMs, Inkbox, Composio) | [Built In](https://builtin.com/articles/instinct-ai), [runtimewire](https://runtimewire.com/article/instinct-mac-app-imessage-local-browser-whoop) |
| Today (China) | about 2026-09-24 | **Not found.** Owner observed it reminds through the phone's own alarm and calendar | unknown | unknown | none found | [scale-and-cost note](personal-agent-scale-and-cost.md#today-ai) |

Common shape (five of six; Today unknown): **a cloud computer per user (or per agent) + its own browser + connected accounts + work that continues with the user's devices off + approvals for risky actions + the user can look in or take over.** In these products the phone, chat app or glasses is only the front end.

## See also

- The seven properties used to compare them: [Muse standard](../product/muse-standard.md).
- Scores of the open-source copies: [desk review](muse-clone-repos-2026-11.md).
- Why GUI operation is not used, and what platforms did: [GUI agents and platform openness](gui-agents-and-platform-openness.md).
- What we decided from this: [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md); how the layers map to our design: [system architecture](../design/platform/system-architecture.md#direction-update-2026-11-05-adr-0018).
- Not found in public sources: Today's architecture; official pages for Dots, Duet and Cue (all facts above are from news and blogs).
