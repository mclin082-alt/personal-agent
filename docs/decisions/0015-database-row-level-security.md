# ADR 0015 · Database-level isolation: PostgreSQL Row-Level Security from S1

> Language: English.

Date: 2026-11-04. Status: **Accepted** (user confirmed 2026-11-04). Implementation: S1; nothing built yet.
Related: [PRD v0.2](../product/prd-v0.2.md) F01; [Stage 1 architecture §5](../design/stage1-architecture.md#5-data-model-main-tables); [ADR 0012](0012-stage1-code-architecture.md); [ADR 0013](0013-pilot-invite-and-login.md); [ADR 0014](0014-model-usage-limits.md).

## Context

PRD F01 requires that no student can read or change another student's messages, tasks, reminders, connections or usage. The Stage 1 design enforces this in application code: every user-data repo function takes a `UserScope` whose `user_id` comes only from the server session. That is one line of defense. One missed `where user_id = ...` in any query, written by a person or an AI coding agent, would leak data across students, and screenshots contain pickup codes and third-party information.

The design left open (architecture §13 item 4) whether to add PostgreSQL Row-Level Security (RLS) as a second line. On 2026-11-04 the user approved it.

## Decision

1. **Enable RLS on every table that holds user data,** from the first user table in S1 onward (`users`, `sessions`, `password_resets`, `channel_connections`, `messages`, `attachments`, `task_proposals`, `tasks`, `task_events`, `reminders`, `push_subscriptions`, `pilot_events`, `llm_usage`, and any later user table). Each table gets `ENABLE` and `FORCE ROW LEVEL SECURITY` and a policy allowing rows where `user_id` equals the current request's user.
2. **The current user is set per transaction from `UserScope`.** All user-scoped database work runs inside a transaction that first runs `SET LOCAL app.user_id = '<id>'`. Policies read it with `current_setting('app.user_id', true)`. With no setting, the value is null and no rows match: a forgotten scope returns nothing instead of everything. `SET LOCAL` ends with the transaction, so pooled connections never carry one student's identity into the next request.
3. **Two database roles.**
   - `pa_app`: used for all user-scoped access. It is not the owner of the tables and has no `BYPASSRLS`, so RLS always applies to it.
   - `pa_system`: has `BYPASSRLS`. Used only by an explicit allowlist of code paths that legitimately work across users or before a user is known:
     - login and registration lookups before a session exists (find a user by normalized login name, validate an invite code);
     - admin command-line tools (create invite codes, create password-reset links);
     - the reminder and follow-up schedulers that find due items across all users (each item is then processed under its owner's `UserScope` with `pa_app`);
     - the global monthly budget breaker in ADR 0014 (sums `llm_usage` across users);
     - pilot metrics aggregation.
   Migrations run as the table owner, a third role that the app never uses at runtime.
4. **The allowlist is enforced in code.** Only files on the allowlist may import the `pa_system` database handle; the existing module boundary check (S0) is extended to fail otherwise. Adding a path to the allowlist requires a reason in the code review.
5. **System tables stay outside RLS.** `system_heartbeats` and the job queue schema (`pgboss`) hold no user data.

## Alternatives

- **Application-level checks only (`UserScope`):** simpler, no transaction per request; but a single missed filter leaks data, and nothing catches it at runtime.
- **One database or schema per student:** strongest separation, but migrations, connection pools and cross-user jobs (reminder scheduling, budget breaker) become much harder; not justified for a 10–30 student pilot.
- **RLS with a single role that has `BYPASSRLS` turned on for some requests:** fewer roles, but every connection could bypass, so the guarantee depends on code again.

## Evidence

User decision on 2026-11-04. Reasoned from PostgreSQL's documented RLS behavior (owners bypass RLS unless `FORCE` is set; `SET LOCAL` is transaction-scoped). **Not yet verified in this project**; S1 acceptance tests will check it.

## Consequences

- Benefit: a missing `user_id` filter in application code returns no rows instead of another student's data; isolation is checked by the database, not only by reviewers.
- Cost: every user-scoped request or job runs in a transaction with one extra `SET LOCAL`; negligible at pilot scale. Cross-user paths must be designed explicitly through `pa_system`, which adds some ceremony.
- New obligations: create the three roles in migrations and deployment; extend the boundary check with the `pa_system` allowlist; every new user table must ship with its RLS policy in the same migration.

## Validation / Revisit

S1 acceptance must show, against a real PostgreSQL:

- a query run as `pa_app` with no `app.user_id` set returns zero rows from every user table;
- with student A's scope, a raw `select * from <table>` (no `where`) returns only A's rows, and inserts or updates of B's rows are rejected;
- `pa_app` is not the owner of any user table and has no `BYPASSRLS`;
- a pooled connection reused after A's transaction does not carry A's identity into B's request;
- importing the `pa_system` handle outside the allowlist fails `pnpm check`.

Revisit if RLS measurably slows queries at a larger scale, or if the allowlist keeps growing (a sign that cross-user paths need a different design).
