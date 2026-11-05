# ADR 0019 · Four outward-facing weeks: the repo is frozen to packaging

> Language: English.

Date: 2026-11-06. Status: **Accepted** (owner decision in discussion, 2026-11-06). Time-boxed: review on 2026-12-06.
Relates to: [ADR 0018](0018-cloud-resident-agent-no-gui.md) (long-term direction, unchanged) and the v0.2 plan (unchanged as a plan; its work is paused, not cancelled).

## Context

In the ten days before this decision the repository grew by 50+ commits and a large set of documents, while no outside person (employer, user, customer) had touched the product. The direction changed about five times in three days (student assistant, Muse clone, cloud agent, service interfaces, sandbox survey). A going-global tools plan dated 2026-11-02 to 11-07 was displaced without anyone noticing. The owner's own note on long-term consistency records the pattern; changing the way notes are kept did not stop it, because nothing outside the owner makes a change of course costly.

Evidence gathered on 2026-11-06 about quick income from agent-related work in China (search only; the search tool cannot see Xianyu or Xiaohongshu, so absence of results is not evidence of absence): installation services for open agent tools fell from about 500 to about 30 yuan within weeks, cloud vendors install for free, and reported side income from AI work is mostly under 800 yuan a month at first. It does not pay enough to be the main line.

## Decision

1. For four weeks (2026-11-06 to 2026-12-06) the **main line is finding a job on a team that builds agent products** (general agents, assistants, enterprise agents, agent infrastructure). The direction stays personal agents; the repository is the portfolio.
2. The repository is **frozen except for packaging**: a locally runnable happy path, a demo, a one-page README, removing what should not be public. DR01, S7a, N11 and N12 are paused. A freeze ends early only on an outside signal: an interviewer or a user asks for something specific.
3. New ideas, including new products and directions, go to the [parking lot](../delivery/parking-lot.md) with the date and reason. They are reviewed on the weekly review day (Sunday) and at the monthly review; they are not started in the middle of a week.
4. Only an **outside signal** changes the week's plan: an interview, a user, a payment, a reply from a target team. A new idea, a new article or a new tool is not one.
5. Each day starts with an outward action (contacts or applications) before any code or document. Planning is at most 15 minutes a day and looks at three numbers: contacts, real conversations, interviews.
6. Going-global tools and paid agent-setup services are parked, not rejected. Revisit on 2026-12-06 or earlier on an outside signal.

## Alternatives

- **Keep building toward paying users in China.** Rejected for these four weeks: platforms must open interfaces to a small team first (N11 is not settled), and the compliance steps (N05) take weeks; income would not arrive in time.
- **Going-global tools as the main line.** Parked: no overseas experience, distribution is the hard part, and it does not move the job search.
- **Paid agent-setup services.** Parked: price war and free installs (evidence above).
- **Any AI product job.** Not chosen: the owner wants agent-product teams; widening to adjacent agent roles is allowed.

## Consequences

Plan tasks DR01, S7a, N11, N12 keep their status and simply do not run. The agent must not start research or new work in the repository because the owner raised a new idea; it records the idea in the parking lot and asks what outside signal triggered it. Rule added to AGENTS.md.
