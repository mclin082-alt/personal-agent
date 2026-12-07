# Design

> Language: English. Rules: [ADR 0037 §6](../decisions/0037-feishu-and-repo-split-by-question-and-one-front-door.md).

How the product works now. One document per concept; each states the current design only.

- **`agent/`**: How does the AI think and act?
- **`features/`**: What does the student get?
- **`platform/`**: What does it run on?

Every document follows one outline: 中文摘要 · Status · What the student sees · How it works · Rules and limits · Where the code is · Open questions · Change log. A change not yet built is one section at the top, `Proposed change`. Reasons go to [decisions](../decisions/), checks and results to [delivery](../delivery/).

How it is written (the general rule is in [AGENTS.md](../../AGENTS.md), "Writing"):

- **Headings carry the conclusion.** Keep the outline name, then the point: `How it works: five layers, three go into every chat`. Subheadings are conclusions too.
- **An overview diagram first** (Mermaid, after 中文摘要) when the concept has a structure to show; the sections follow its order. Elsewhere a diagram or table only where deleting it would lose information.
- **Dates only in the closing `Change log`** (date · what changed · why or source), not in headings or the body. Existing documents move to this when they are next edited.
