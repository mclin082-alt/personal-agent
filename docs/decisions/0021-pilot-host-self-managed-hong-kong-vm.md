# ADR 0021 · Pilot host: a self-managed VM in Hong Kong, not a free application platform

> Language: English.

Date: 2026-11-06. Status: **Accepted** (owner decision in conversation, 2026-11-06).
Relates to: [DR01](../experiments/DR01-deployment-region.md) (region), plan task S7a. The decision to lift the repository freeze for deployment is recorded in the [2026-11-06 daily file](../delivery/daily/2026-11-06.md), not here.

## Context

Students need a server to reach the Stage 1 web app. The app is one shared system, not one environment per user: an API, a background worker with a job queue (pg-boss), PostgreSQL with row-level security and separate `pa_app` / `pa_system` roles (ADR 0015), a persistent disk for uploaded screenshots and PDFs, and the built web files. It is packaged as Docker images (`deploy/`).

The owner asked why a VM is used and not a free platform made for builders. Answer first: **the VM is not there for the Muse-style agent.** The per-user environment ideas (VM01, PE01, ADR 0018) are a separate, paused line of work. Stage 1 is an ordinary web app that any host could run. The VM was assumed because the owner already owned Hong Kong instances; this ADR records the comparison that was not made at the time.

## Decision

1. Run the pilot on **one self-managed Alibaba Cloud VM in Hong Kong** (owner, 2026-11-06), with the existing Docker Compose setup, paid from the owner's free trial quota first. Not the Hermes VM: it holds a personal WeChat connection and must not mix with student data.
2. Keep Docker as the packaging format, so moving to another host later stays cheap.
3. Secrets (database passwords, model key) are entered by the owner on the host in `deploy/.env`; never in chat, Git or logs.
4. A purchase beyond the free quota needs the owner's approval of the specific order (DR01).

## Alternatives

| Option | Why not (for the pilot) |
| --- | --- |
| Free application platforms (Vercel, Render, Fly, Railway and similar) | Needs checking against our app: (a) free tiers often sleep idle services, which would delay the worker's model jobs; (b) uploads sit on a local disk and many free tiers have no persistent disk, so it needs a code change to object storage; (c) the database needs custom roles and a superuser for the first migration, which not every managed Postgres allows; (d) hosts are mostly overseas, so reachability from mainland China is doubtful and is what DR01 measures; (e) less control over where student files live and how they are backed up. **Current free-tier terms were not checked**, so this is a reasoned preference, not a measured result. |
| Mainland China host | ICP filing takes weeks; kept as the fallback in DR01. |
| Per-user VM or sandbox (VM01, PE01) | A different design, paused; Stage 1 is one shared host. |

## Consequences

We own server upkeep: updates, backups, HTTPS, monitoring. In return: no sleeping, a disk we control, no new cost while the trial quota lasts, and the app runs as built. Done in the repository: Caddy proxy, `TRUST_PROXY`, model defaults, deploy and backup scripts, an image build in CI ([stage1-s7a.md](../delivery/stage1-s7a.md)).

## Validation / Revisit

S7a is done when the app is reachable over HTTPS from a phone, a test user completes the happy path, and one backup has been restored. Revisit if the owner prefers not to manage a server (then compare a platform with a persistent service, Postgres and disk, measured from a phone in China), if DR01 fails, or at the 2026-12-06 review.

2026-12-05: the trial credit ends 2027-01-24. Host options and the filings were researched in [hosting after the trial credit](../research/hosting-renewal-2026-12.md); the owner deferred the choice to next week, or earlier if the credit runs low. This ADR stands until then.
