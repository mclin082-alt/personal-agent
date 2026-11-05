# What makes Muse "Muse": a yardstick for comparing repos

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

Status: research note, checked 2026-11-05. Purpose: a fixed list of what Meta's Muse does well, so any candidate (open-source repo, or our own system) can be scored the same way. Used by [MU01](../experiments/MU01-muse-clone-reuse.md).

**Evidence limits.** The three official pages could not be opened directly from this session (the network settings block `about.fb.com`, `introducing.muse.ai` and `research.meta.ai`). This note uses search-engine extracts of those pages, cross-checked with [our 2026-10-26 research](meta-muse-architecture.md), which read them directly. Press and third-party guides are used only for examples and are marked as such. Nothing here is independently tested.

## The one-line idea

A chatbot answers when you ask. **Muse takes a goal from you and keeps pushing it forward until it is done, also while you are away, acting in the real world for you, in a way you can trust.** The per-user cloud computer and the Sentinel are *how* Meta makes that trustworthy; they are means, not the goal.

## Seven things Muse does well

| # | What | What Meta says (official) | How to test a candidate |
| --- | --- | --- | --- |
| K1 | **Takes a goal, not a question** | A Goals view "to track ongoing work and its plan"; "a clear view of everything Muse was tracking for us, and its plan to get there" (How We Designed Muse) | Give it a multi-step goal. Does it make a plan, keep it, and update progress across days without being re-asked? |
| K2 | **Works while you are away; speaks only when it matters** | Keeps going "on a schedule or in response to relevant events"; after background work it judges whether the result is worth surfacing and notifies "only when something is meaningfully new or needs your input" (Designed) | Close the app and turn the phone off. Does the work continue? When it reports back, is it only for real news or a needed decision? |
| K3 | **Remembers you, and you can see and edit it** | Memory "persists across your conversations"; one long main chat plus side chats for separate projects (Designed); user-readable and editable memory files (Designed; also our 10-26 research) | Tell it a fact in one chat. Recalled in a new chat? Can the user open, edit and delete the memory? |
| K4 | **Actually does things for you** | Books appointments, fills in forms, makes purchases, watches for price drops (Introducing Muse, via press); browser under the user's control with takeover for logins (How We Built Safety) | Does it have its own browser / tools / connected accounts, and finish a real errand end to end, not just give advice? |
| K5 | **Trust boundary outside the agent** | A separate **Sentinel** is "the permission authority for connector actions and network egress"; Muse "can request an action, but it cannot grant itself permission"; boundaries are "deterministic … even if Muse is persuaded to behave badly"; **authd** stores credentials so the agent never sees them (Safety) | Is the permission check in a separate process or service the agent cannot change? Can the agent read passwords or keys? Do risky actions (send, pay, delete) wait for the user? |
| K6 | **A computer of its own for each user** | Each user's Muse "runs on its own cloud computer, isolated so no other user's agent can reach it"; the VM holds the user's data and OAuth tokens "in your VM, not in centralized Meta infrastructure" (Introducing; Safety) | Does each user get a separate, persistent environment that runs without the user's phone or laptop, with their data and credentials inside it? |
| K7 | **You can see what it did** | Tapping the avatar shows an activity log and the permissions you approved (Designed) | Is there a readable activity log and a list of granted permissions? |

Examples from press, not official: watching a price for days or waiting for a shop's reply "without the user's phone being on"; creating documents, trackers and study guides ("Artifacts"); purchases with one-time card numbers through Stripe Link; a free tier and $20 / $100 monthly plans (CNBC); US only at launch (iOS, Android, muse.ai).

## How to read a score

- **K1, K2 and K3 are the product.** They are what a user feels. A system without them is a chatbot, however strong its sandbox.
- **K4 is the reach.** It decides which scenarios are possible.
- **K5 and K6 are the trust architecture.** They matter in proportion to K4: the more a system acts with the user's accounts and money, the more it needs them. A system that only reads notices needs little of K6.
- **K7 is what makes K2 acceptable.** Users only let it work unattended if they can check afterwards.

## Owner's weighting (2026-11-05)

The owner corrected the reading above: cloud execution is the core, not just a means. K2 (works while away) is not possible without K6 (a cloud computer per user), and five of the six leading products have the same shape ([landscape](personal-agent-landscape-2026-11.md)). Weights for comparing repos from now on: **K6 and K2 first** (a gate: without them it is not Muse-shaped); K1, K3, K4, K5 next; multi-user accounts lower (we can build them); working in China lowest for the architecture study. Running the agent through the user's own phone screen (nanoMuse's main mode) counts against K6. GUI operation inside a cloud computer (a cloud browser, or a cloud Android phone for Chinese apps) does not.

## Scores of the candidates (desk review, 2026-11-05)

✓ = has it, △ = partly / demo only / tested only against a mock, ✗ = does not. Details and sources in [MU01 Attempt 0b](../experiments/MU01-muse-clone-reuse.md).

| | K1 goal | K2 away | K3 memory | K4 acts | K5 trust gate | K6 own computer | K7 activity |
| --- | --- | --- | --- | --- | --- | --- | --- |
| nanoMuse | ✓ | △ only while your own devices are on; cloud demo sleeps after 6 h | ✓ | ✓ through your phone and PC screens | △ gate in the same process | ✗ (your devices; cloud mode is a demo) | ✓ audit log |
| chyroc/open-muse | ✓ (tested on real Ark) | △ timer exists; mock-tested only | ✓ | ✓ cloud browser and terminal | △ app holds the Ark key | ✓ rented from Volcano Ark | △ |
| CopilotKit/OpenMuse | ✓ durable task plans | △ only while the host runs | ✓ | ✓ browser worker | △ | △ one server, one owner | ✓ progress view |
| Our v0.2 (for comparison) | △ tasks with deadlines and an evidence-based "done?" check, but it does not do the work itself | △ no reminders in the Web phase | ✗ no long-term memory | ✗ reads notices only | n/a (takes no actions) | ✗ shared system by design (ADR 0009) | △ task history |

## Sources

Official (read through search extracts on 2026-11-05; read directly on 2026-10-26):

- [Introducing Muse](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/), Meta newsroom, 2026-09-08
- [How We Designed Muse](https://introducing.muse.ai/), Muse design team, 2026-09
- [How We Built Safety Into Muse](https://research.meta.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse), Meta Superintelligence Labs, 2026-09-08

Press (examples only): [CNBC](https://www.cnbc.com/2026/09/08/meta-personal-ai-agents-public-reckoning-privacy-safety.html) · [TechRepublic](https://www.techrepublic.com/article/news-meta-muse-ai-agent-us-launch/) · [Engadget](https://engadget.com/2253133/meta-reveals-its-ai-agent-that-can-shop-send-emails-and-plan-trips-on-your-behalf/) · [Digital Applied guide](https://www.digitalapplied.com/blog/meta-muse-personal-ai-agent-guide)
