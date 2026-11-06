# ADR 0021 · Pilot host: a self-managed Hong Kong VM, and the freeze is lifted for S7a

> Language: English.

Date: 2026-11-06. Status: **Accepted** (owner decision in conversation, 2026-11-06).
Relates to: [ADR 0019](0019-outward-first-four-weeks.md) (freeze, partly lifted here), [DR01](../experiments/DR01-deployment-region.md), plan task S7a.

## Context

Without a server no student can use the product. The local happy path (S0–S4, N09) is already done, so the remaining packaging work is small, and the owner wants the product reachable now. The owner has free usage on Alibaba Cloud and already owns Hong Kong instances.

## Decision

1. **The freeze of ADR 0019 is lifted for S7a only** (cloud deployment). Everything else in ADR 0019 stands, including the outside-signal rule for new ideas. The 2026-12-06 review date is unchanged.
2. **Region: Hong Kong** (owner, as already recommended in DR01). The phone measurements of DR01 are not a precondition; they run after the app is up, and DR01's stop conditions still apply (if mainland networks fail, switch to a mainland host).
3. **Host: one self-managed VM on Alibaba Cloud**, running the existing Docker Compose setup (`deploy/`), paid from the owner's free usage first. Not the Hermes VM (it holds a personal WeChat connection). A purchase beyond the free usage needs the owner's approval of the specific order (DR01).
4. The Docker image stays the packaging format, so moving to another host later is cheap.
5. Secrets (database passwords, model key) are entered by the owner on the host in `deploy/.env`; they never go into chat, Git or logs.

## Alternatives

- **Free application platforms** (Vercel, Render, Fly, Railway and similar): not chosen for the pilot. The app needs a long-running worker and job queue, PostgreSQL with custom roles and row-level security, a persistent disk for uploads, and good reachability from mainland China; free tiers often sleep idle services, have no persistent disk, and sit overseas. Current free-tier terms were not checked; revisit if the owner prefers not to manage a server.
- **Mainland host**: needs ICP filing (weeks); kept as the fallback in DR01.
- **Per-user VM / sandbox (VM01, PE01)**: a different, paused line of work; Stage 1 is one shared host.

## Consequences

The agent may now prepare S7a: Caddy for HTTPS and serving the web app, `trustProxy`, model defaults, deploy and backup scripts, an image build in CI. The unresolved items stay in the plan's carried-over table until done. We take on server upkeep (updates, backups, monitoring).

## Validation / Revisit

S7a is done when the app is reachable over HTTPS from a phone, a registered test user completes the happy path, and one backup has been restored. Revisit with the 2026-12-06 review, or earlier if DR01 fails.
