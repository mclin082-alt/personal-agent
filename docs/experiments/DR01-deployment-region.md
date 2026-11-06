# DR01 · Deployment region for the pilot

> Language: English.

Delivery task: S7a (cloud deployment) in the [implementation plan](../delivery/implementation-plan.md). Open question: PRD open question 3, [architecture §11](../design/stage1-architecture.md#11-deployment).
Experiment status: **Planned** (written 2026-11-04); owner chose Hong Kong on 2026-11-06 ([ADR 0021](../decisions/0021-pilot-host-self-managed-hong-kong-vm.md)), measurements to run after deployment. Route status: Hong Kong = **candidate**; mainland China = **candidate (fallback)**.

## Question

Where should the one pilot host run so that students in mainland China can use the Web App reliably, without the pilot waiting weeks for ICP filing (备案, the mainland domain/hosting registration)?

| Option | For | Against |
| --- | --- | --- |
| Hong Kong | No ICP filing; the project already runs two Hong Kong ECS instances | Speed and stability from mainland networks are unmeasured; cross-border links often congest in the evening |
| Mainland China | Fast and stable for students; model endpoint is nearby | ICP filing (several weeks) before the domain works; may need a company entity (N05) |

The agent recommended Hong Kong for the pilot, with measurement first; the owner accepted it on 2026-11-04.

Not decided by this experiment: generative-AI service registration and whether a company entity is needed. Those can apply wherever the host is and belong to N05; if N05 says the host must be in the mainland, this experiment stops (see stop conditions).

## Hypothesis

A Hong Kong host gives students in mainland China fast enough and reliable enough access, on the main carriers and at evening peak, and reaches the model endpoint quickly, so the pilot can start without ICP filing.

## Method

The network can be measured before the app is deployable (the S7a gaps, such as Caddy and serving the web app, do not block this):

1. On the staging host, run Caddy with HTTPS (for example `<public-ip>.sslip.io`, see [cloud selection research](../research/cloud-selection-r01.md#地域与临时-https)) and one static page, `ping.html`, which fetches a small URL 20 times and shows median, p90 and failures. The agent writes the page; it collects no personal data.
2. The owner (and, if willing, one or two friends; the agent does not contact anyone) opens the page on phones in mainland China and sends a screenshot of the numbers.
3. On the host, run `pnpm model:check` and `pnpm eval` against the model endpoint.

Staging host: prefer the **stopped older Hong Kong ECS**, if its cost or trial credit allows (check first, read-only). Do **not** use the Hermes VM: it holds the owner's personal WeChat connection and must not mix with student data.

## Success conditions (all must hold)

| ID | Condition |
| --- | --- |
| DR01-1 | From at least 3 mainland networks (at least 2 different carriers among China Mobile, China Unicom and China Telecom, including one mobile data and one Wi-Fi): the HTTPS page opens; 20 pings with median ≤ 300 ms, p90 ≤ 800 ms, 0 failures |
| DR01-2 | The same holds once at evening peak (20:00–23:00 Beijing time) on at least 2 of those networks |
| DR01-3 | From the host: `pnpm eval` 21/21 with median ≤ 2 s and no timeouts (N09 baseline from a Codespace: median 1.2 s, max 3.7 s) |
| DR01-4 | The host's monthly cost fits the budget the owner sets before any purchase |

These thresholds are working guesses for a dashboard-style app with short API calls; revise them here, before measuring, if they look wrong.

## Stop conditions

- Any network fails DR01-1 or DR01-2 on two different days: Hong Kong is rejected for the pilot; switch to a mainland host and start ICP filing at once.
- The model endpoint is unreachable or times out from the host, and the international endpoint (with an international key) does not fix it: stop and record.
- N05 advice says the service must be hosted in the mainland: stop; Hong Kong may remain a staging host only.

## Effort and spending bounds

- Agent: at most 1 working day after the host is reachable (Caddy, ping page, model checks, record).
- Elapsed: at most 3 days for the phone measurements.
- Money: no purchase, trial claim or top-up without the owner's explicit approval of the specific order. Reference price from [VM01](VM01-personal-vm.md) (2026-10-28 page): about ¥0.28 per running hour for 2 vCPU / 4 GiB in Hong Kong, roughly ¥200 per month if left running; recheck before deciding.

## Attempts

| # | Date | What | Result | Evidence |
| --- | --- | --- | --- | --- |
| 1 | 2026-11-06 | Informal: owner used the deployed app from a phone in mainland China at about 21:41 (Wi-Fi/mobile data not recorded); a model proposal came back in about 1 s with no perceived wait | **Encouraging, not a pass**: one phone, one network, no numbers; DR01-1 to DR01-3 still need the measured page and 3 networks | Owner's report, 2026-11-06; [S7a record](../delivery/stage1-s7a.md) |

## Disposition

Pending. When a route is adopted, write an ADR and update architecture §11.
