# The Muse standard: what makes Muse "Muse"

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

Status: **Product standard** (owner weighting 2026-11-05). Moved here from `research/` on 2026-11-05: this is the yardstick we measure our own product and any candidate against, not an external fact. The facts about Meta's Muse that it rests on stay in [research](../research/meta-muse-architecture.md). Long-term direction: [vision](vision.md). Current acceptance baseline for the first release stays [PRD v0.2](prd-v0.2.md); this standard says what we are growing toward.

**Evidence limits.** The three official pages (Meta newsroom, the Muse design post, the Meta research safety post) could not be opened directly in the session that wrote this (network settings). The quoted points come from search extracts of those pages, cross-checked with [our 2026-10-26 research](../research/meta-muse-architecture.md), which read them directly. Press and guides are used only for examples and are marked. Nothing here is independently tested.

## The one-line idea

A chatbot answers when you ask. **Muse takes a goal from you and keeps pushing it forward until it is done, also while you are away, acting in the real world for you, in a way you can trust.**

## Seven things Muse does well (K1–K7)

| # | What | What Meta says (official) | How to test |
| --- | --- | --- | --- |
| K1 | **Takes a goal, not a question** | A Goals view "to track ongoing work and its plan"; "a clear view of everything Muse was tracking for us, and its plan to get there" (How We Designed Muse) | Give it a multi-step goal. Does it make a plan, keep it, and update progress across days without being re-asked? |
| K2 | **Works while you are away; speaks only when it matters** | Keeps going "on a schedule or in response to relevant events"; after background work it judges whether the result is worth surfacing and notifies "only when something is meaningfully new or needs your input" (Designed) | Close the app and turn the phone off. Does the work continue? When it reports back, is it only for real news or a needed decision? |
| K3 | **Remembers you, and you can see and edit it** | Memory "persists across your conversations"; one long main chat plus side chats for separate projects (Designed); user-readable and editable memory files (Designed; our 10-26 research) | Tell it a fact in one chat. Recalled in a new chat? Can the user open, edit and delete the memory? |
| K4 | **Actually does things for you** | Books appointments, fills in forms, makes purchases, watches for price drops (Introducing Muse, via press); a browser under the user's control with takeover for logins (How We Built Safety) | Does it have its own tools and connected accounts, and finish a real errand end to end, not just give advice? |
| K5 | **Trust boundary outside the agent** | A separate **Sentinel** is "the permission authority for connector actions and network egress"; Muse "can request an action, but it cannot grant itself permission"; boundaries are "deterministic … even if Muse is persuaded to behave badly"; **authd** stores credentials so the agent never sees them (Safety) | Is the permission check in a separate process or service the agent cannot change? Can the agent read passwords or keys? Do risky actions (send, pay, delete) wait for the user? |
| K6 | **A computer of its own for each user** | Each user's Muse "runs on its own cloud computer, isolated so no other user's agent can reach it"; the VM holds the user's data and OAuth tokens "in your VM, not in centralized Meta infrastructure" (Introducing; Safety) | Does each user get a separate, persistent environment that runs without the user's phone or laptop, with their data and credentials inside it? |
| K7 | **You can see what it did** | Tapping the avatar shows an activity log and the permissions you approved (Designed) | Is there a readable activity log and a list of granted permissions? |

Press examples, not official: watching a price for days or waiting for a shop's reply "without the user's phone being on"; documents, trackers and study guides ("Artifacts"); purchases with one-time card numbers through Stripe Link; a free tier and $20 / $100 monthly plans (CNBC); US only at launch.

## Weights (owner, 2026-11-05)

1. **Gate: K6 and K2.** Without a cloud environment per user, work cannot continue while the user is away. A system that fails the gate is not Muse-shaped, however good its other parts. Five of the six leading products have this shape ([landscape](../research/personal-agent-landscape-2026-11.md)).
2. **Product feel: K1, K3.** What the user notices every day. Without them it is a chatbot with a computer.
3. **Reach and trust: K4, K5.** Reach decides which scenarios are possible; the need for K5 grows with K4, since more action with the user's accounts and money needs a stronger outside gate.
4. **Transparency: K7.** What makes K2 acceptable to the user.
5. **Lower priority: multi-user accounts** (we can build sign-in and isolation ourselves; the hard part is running many environments, see K6) and **working in mainland China** (a constraint for the product, but not part of judging the architecture).

Running the agent through the user's own phone or computer screen does not count toward K6. Operating third-party apps through screenshots is rejected by [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md).

## How to use it

- To compare repos or products: score each K as ✓ / △ / ✗ with evidence. Scores of the repos found so far: [Open-source copies of Muse: desk review](../research/muse-clone-repos-2026-11.md).
- To judge our own system: where we are today is in the same file (row "Our v0.2"). Closing the gaps is planned through the tasks in [Implementation Plan](../delivery/implementation-plan.md), not here.

## Sources

Official: [Introducing Muse](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/) (Meta newsroom, 2026-09-08) · [How We Designed Muse](https://introducing.muse.ai/) (2026-09) · [How We Built Safety Into Muse](https://research.meta.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse) (2026-09-08).

Press (examples only): [CNBC](https://www.cnbc.com/2026/09/08/meta-personal-ai-agents-public-reckoning-privacy-safety.html) · [TechRepublic](https://www.techrepublic.com/article/news-meta-muse-ai-agent-us-launch/) · [Engadget](https://engadget.com/2253133/meta-reveals-its-ai-agent-that-can-shop-send-emails-and-plan-trips-on-your-behalf/) · [Digital Applied guide](https://www.digitalapplied.com/blog/meta-muse-personal-ai-agent-guide).
