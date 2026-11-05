# PE01 · Per-user cloud environment: lifecycle manager and runtime choice

> Language: English.

Task: [N12](../delivery/implementation-plan.md) (per-user cloud environment survey). Direction: [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md) decision 3 ("the form of the environment is open; N12 decides"). Desk research: [per-user environment survey](../research/per-user-environment-survey-2026-11.md). Earlier related work: [VM01](VM01-personal-vm.md) (one hand-made VM, stopped by hand, no automatic wake).

## The question, in the owner's words (2026-11-05)

"We are looking for a management system for the cloud computers' runtime: when they start and when they sleep." That is two layers:

1. **Runtime**: what each user's environment is (full VM, microVM, container with a sandbox runtime, a rented sandbox service).
2. **Lifecycle manager**: the part that creates, sleeps, wakes (on a timer or event, with the user's devices off), upgrades, recovers and caps the cost of many such environments.

The products the owner admires (Manus, Muse) separate them the same way: Manus rents or self-hosts E2B for the runtime and runs its own lifecycle policy on top (see the survey §2).

## PE01-E01 · Two users, timer wake with no client, on this session's container

- Status: **passed** (conditions written first, then run 2026-11-05 about 21:10, Asia/Shanghai; results below).
- Route disposition: continue testing (shows the lifecycle manager is small; says nothing yet about a safe runtime).
- Date, owner: 2026-11-05, the agent; task N12.
- **Hypothesis.** A small lifecycle manager (a timer table kept on disk, one container and one named volume per user) can wake a sleeping user's environment when a timer falls due, with no client connected, run the job, and put it back to sleep. Timers survive a restart of the manager. The other user stays asleep and cannot see the first user's data. A sleeping user costs only disk.
- **Success conditions.**
  1. A timer set for user A fires within 5 s of its due time, **although the manager was stopped and started again between setting the timer and its due time**, and no client is connected.
  2. A's job writes to A's volume; the output is still there after A goes back to sleep and is woken again.
  3. User B's environment stays stopped for the whole run; from A's environment, B's volume is not visible.
  4. While asleep, an environment uses no memory or CPU (container stopped); its disk size is measured.
  5. Wake-to-job-done time is measured for "stopped" (cold) and "paused" (frozen in memory) sleep.
- **Stop conditions and effort limit.** At most about 2 hours of agent time. No cloud resources are created or bought. Stop if Docker cannot run in this container.
- **What it cannot show.** This container has no KVM, so no microVM (Firecracker, Kata) can run here; plain Docker (runc) shares the kernel and is **not** a safe boundary between users. The isolation check is only "separate volumes, no network"; escape resistance is out of scope. Real cloud cost is estimated from published prices, not measured.
- **Execution.** Code: [`scripts/env-lifecycle-pe01/`](../../scripts/env-lifecycle-pe01/) (`manager.mjs` about 150 lines; `run-e01.sh` runs the scenario). Docker 29.9.2 started inside this session's container (runc, cgroup v1, 4 vCPU, 16 GB, no `/dev/kvm`). Each user: one `alpine:3.20` container, no network, read-only root, all capabilities dropped, 128 MB memory cap, one named volume at `/data`. Jobs are a fixed allowlist (a timer names a job; it never carries shell text). The first run stopped on two script bugs (log folder not created; a background-watcher kill), after the core timer had already fired correctly; fixed and the full scenario re-run. Numbers below are from the second run.

| Check | Result |
| --- | --- |
| 1. Timer survives manager restart, no client | Timer set for +10 s; manager ran 3 s and was stopped; 4 s with no manager and no client; manager started again; **timer fired 126 ms after its due time**. Pass |
| 2. Data survives sleep | Second cold wake read the log written by the first: line count 1 → 2. Pass |
| 3. Other user untouched and invisible | B's container was polled once a second: 30 of 30 samples "created" (never started). A's only mount is its own volume; `/proc/mounts` in A has 0 entries for B; A's only network interface is `lo`. Pass (within runc limits, see above) |
| 4. Sleeping cost | Stopped: no process, so no memory or CPU. Disk: A's volume 105 B, B's 0 B (plus the shared read-only image). Paused: **732 KiB** resident for a tiny Alpine shell; a real agent environment would keep its whole working memory resident while paused. Pass |
| 5. Wake-to-done time | Cold (stopped → start): wake 149–201 ms, job 86 ms, back to sleep ≈1.08 s (the 1 s stop timeout, because `sleep` ignores SIGTERM). Warm (paused → unpause): wake 59–69 ms, job 80–88 ms, back to sleep 36–39 ms. Timer lateness across 5 timers: 26–183 ms (250 ms polling) |

- **Evidence.** Run logs: kept in the session scratchpad only (no personal data; the numbers above are copied from them). Containers and volumes were removed after the run.
- **Conclusion and limits.** The **lifecycle manager is small and ordinary**: a timer table on disk, wake, run an allowlisted job, sleep, and re-fire a timer left half-done by a crash. This is the same pattern as the Stage 1 PostgreSQL job queue, so the manager does not need a new product. The hard parts are elsewhere: (1) a runtime that is a safe boundary between users (microVM or gVisor/Kata, which need KVM or a sandbox runtime not available here); (2) memory snapshots so that "pause" does not keep RAM reserved per user (E2B and CubeSandbox store the snapshot in object storage); (3) placement across many hosts. PE01-E01 does not show anything about (1)–(3), about cost on a real cloud, or about many users at once.

## Recommendation after E01 (proposal, not adopted; adoption needs an ADR)

1. **Own the lifecycle manager; do not own the runtime yet.** Keep timers, ownership, "when to wake and why", cost caps and the activity log in our own control plane (the Stage 1 worker and job queue grow an `environments` table). This is where product rules and per-user access checks live, so it should be our code.
2. **Talk to the runtime through the E2B protocol.** E2B Cloud, the open-source E2B runtime, Tencent CubeSandbox (open source) and Tencent Agent Runtime, Huawei AgentSphere and PPIO all accept it ([survey §4](../research/per-user-environment-survey-2026-11.md#4-rented-sandbox-services)). Renting in China first and self-hosting later then becomes a configuration change.
3. **Most wakes need no computer.** Reminders, follow-ups, reading a notice page and calling a service's API run as short jobs on shared workers with per-user state in the database ("light design"). Wake a per-user sandbox only for work that needs a computer (running code, a browser session, files the agent keeps). This is also how Manus works: every task starts in a temporary sandbox; the 24/7 machine is an opt-in paid tier.
4. **Copy Manus's retention policy as the starting point:** sleep when idle, recycle after N days of sleep, keep only important files across a recycle. The idle cost is then storage, not a running machine.

**Update, second pass (2026-11-05, later).** China service prices were read first-hand ([survey §5b, §8](../research/per-user-environment-survey-2026-11.md#5b-china-sandbox-services-first-hand-prices-second-pass-read-2026-11-05)). Changes to the proposal: (a) sleeping is billed (Tencent and Alibaba about ¥1.5 per GiB per month, memory included), so point 4 (recycle after N days, keep important files in our storage) matters more; (b) our v0.2 tasks need no per-user computer, so the sandbox is for the Muse-style agent that runs code or a browser, not for reminders; (c) self-hosting is postponed (no confirmed KVM hosts, and rent is cheaper at pilot scale). E02 below should rent first.

## PE01-E02 · Proposed next attempt (not started)

Run one KVM-capable runtime that speaks the E2B protocol, and point the E01 manager at it instead of Docker. Two ways, owner to choose:

- **Rent (no ops), now preferred:** a trial of Tencent Agent Runtime (main) and PPIO (cheap comparison) in mainland China; measure pause and resume time, whether a sandbox paused for 24 h and then 3 days still resumes with its files, and the bill for two users. Needs a cloud account and the owner's approval of any spend.
- **Self-host:** CubeSandbox or E2B Embed on one host with KVM (a bare-metal or nested-virtualisation instance). Needs the owner to create the host (VM01 showed paid resources must be created by the owner) and a price.

Success: the E01 checks pass on a microVM runtime; resume after a 24 h pause works; measured idle cost per user. Stop: no KVM host or trial within the agreed budget.
