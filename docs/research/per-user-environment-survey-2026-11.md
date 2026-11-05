# Per-user cloud environment: runtimes and lifecycle managers (survey, 2026-11-05)

> Language: English.

Task: N12. Checked: 2026-11-05. Experiment: [PE01](../experiments/PE01-per-user-environment.md). Direction: [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md).

**Evidence boundary.** Rows marked *first-hand* were read on the primary page or in the repository's own README or licence file on 2026-11-05. Rows marked *search* come from search-result summaries only and must be re-read before a decision depends on them. Nothing here was deployed, except the small Docker test in PE01-E01. Prices are list prices on the date read, not quotes.

## 1. What we are looking for

The owner's framing (2026-11-05): a **management system for the cloud computers' runtime** that decides when each one starts and when it sleeps. It has two layers, and they can be chosen separately:

| Layer | Job | Examples |
| --- | --- | --- |
| Lifecycle manager (control plane) | Create one environment per user; sleep it when idle; wake it on a timer or an event with the user's devices off; upgrade, recover, cap cost; record who owns what | E2B's API and orchestrator, Kubernetes agent-sandbox controller, our own worker with a timer table |
| Runtime (data plane) | The isolated "computer" itself and its pause/resume mechanics | Firecracker microVM, Kata / gVisor container, plain container, full VM |

One finding shapes everything below: **none of the runtimes wakes itself on a schedule.** E2B, CubeSandbox and the cloud services wake a sleeping sandbox when traffic or an API call arrives; the "at 08:00, wake Zhang's environment and run the reminder" part is always a durable timer in the application's own control plane. That part we write in every option, and our Stage 1 design already has it: a PostgreSQL-backed job queue whose source of truth is a table and which "only wakes up at the due time; nothing is lost or double-sent across restarts" ([stage1-architecture §reminders](../design/stage1-architecture.md)).

## 2. How Manus does it (first-hand)

The owner remembered a Manus technical post. Read 2026-11-05:

- [Understanding Manus sandbox – your cloud computer](https://manus.im/blog/manus-sandbox) (Manus blog, 14 January [2026]):
  - "a fully isolated cloud virtual machine that Manus allocates **for each task**", not for each user.
  - **Lifecycle, stated as a policy:** *Create* on demand in a new session → *Sleep/Awake*: when inactive "it will automatically go to sleep", and is "automatically woken up" when the user returns and Manus needs it; files unchanged across sleep → *Recycle/Recreate*: a sandbox that keeps sleeping "may be recycled (Free users: 7 days; Manus Pro: 21 days)"; on return a new one is created and Manus restores artifacts, uploads and project files, but **not** intermediate code and temporary files.
  - Because sandboxes sleep, long-running services are pushed out to a separate deployment feature.
  - Zero-trust inside: the user and the agent have root in the sandbox; "your session/account data cannot be accessed from the Sandbox"; on an unrecoverable error a new sandbox replaces it.
  - Holds user tokens for the task ("tokens uploaded by users, or tokens assigned by Manus").
- [Introducing Cloud Computer](https://manus.im/blog/manus-cloud-computer) (Manus blog, 30 April [2026]):
  - A second, **paid, opt-in** tier: a persistent Ubuntu VM that "stays on 24/7", shares one disk across tasks, runs bots and scheduled jobs ("daily at 4 AM"); plans Basic / Standard / Advanced; command line only, SSH or web terminal; upgrading restarts the VM; stop paying and the files are deleted.
  - "Every task starts in a temporary sandbox. Manus decides on a task-by-task basis whether to use the sandbox or the Cloud Computer."
- [How Manus uses E2B](https://e2b.dev/blog/how-manus-uses-e2b-to-provide-agents-with-virtual-computers) (E2B blog, 6 May 2025, a vendor case study):
  - Manus's runtime is **E2B on Firecracker microVMs, self-hosted** on Manus's own machines.
  - Docker was tried first and dropped: 10–20 s to start and "doesn't have full functionality of an operating system" (installing packages).
  - ~150 ms to start a sandbox; pause/resume used when the agent waits for the user, credentials or a "verify you are human" check.
  - "Building it themselves would have needed 3–5 full-time infra engineers" (E2B's claim).

**Reading for us.** Manus does not keep a VM running per user. Its default is *per-task, sleep when idle, recycle after days, restore only the important files* — the cost of an idle user is a stored snapshot, and after 7 or 21 days only a few files. The always-on machine is a separate paid product. Its lifecycle policy is its own; its runtime is open-source E2B.

## 3. Runtimes and managers we could build on (open source)

| Candidate | What it is | Licence | Isolation | Sleep / wake | Needs | Source |
| --- | --- | --- | --- | --- | --- | --- |
| **E2B runtime** (`e2b-dev/infra`, README now titled "E2B Runtime") | The whole E2B backend: API (Postgres, Redis), per-node orchestrator driving Firecracker, in-VM agent `envd`, edge proxy, template builder. Single-machine package "Embed" (Docker Compose); Terraform for GCP, AWS, Azure; Kubernetes manifest | Apache-2.0 (licence file read) | Firecracker microVM per sandbox, own cgroup and network namespace, per-sandbox egress firewall | Pause stores a memory + disk diff in object storage; resume ~1 s class; **idle sandboxes auto-pause and incoming traffic wakes them**; secrets kept off the API; persistent volumes | Linux with **KVM** | first-hand: [README](https://github.com/e2b-dev/infra), [persistence docs](https://e2b.dev/docs/sandbox/persistence) |
| **CubeSandbox** (Tencent Cloud) | Sandbox service on RustVMM + KVM; single node or cluster; **compatible with the E2B SDK**; <60 ms create, <5 MB overhead (its claims) | Apache-2.0 except listed third-party parts (licence file read) | Hardware (KVM) per sandbox | v0.7: cross-node pause/resume via S3 (preview); create from snapshot; Kubernetes deployment since v0.6 | KVM | first-hand: [README](https://github.com/TencentCloud/CubeSandbox) |
| **OpenSandbox** (Alibaba) | Sandbox server + SDKs (Python, Java, TS, C#, Go), CLI, MCP; Docker locally, Kubernetes in a cluster; resource pools; credential vault | Apache-2.0 (licence file read) | Docker locally; Firecracker "fast sandbox" on Kubernetes | Firecracker sandboxes pause/resume with memory and disk | Docker; KVM for Firecracker | first-hand: [README](https://github.com/alibaba/OpenSandbox) |
| **Kubernetes agent-sandbox** (`kubernetes-sigs`, SIG Apps) | A `Sandbox` custom resource and controller: one stateful pod with stable identity and persistent storage; `SandboxTemplate`, `SandboxClaim`, `SandboxWarmPool` | Apache-2.0 (licence file read) | Delegates to gVisor or Kata via `RuntimeClass` | Controller handles creation, scheduled deletion, pause and resume; v1.0.2 shown in install docs | Kubernetes ≥1.29 recommended | first-hand: [README](https://github.com/kubernetes-sigs/agent-sandbox) |
| **Daytona** | Sandbox platform; auto-stop after 15 min idle by default, auto-archive after stop to drop disk cost | **Unclear**: third-party sources disagree (AGPL-3.0, or a 2026 closed-source move); licence file not found at the path tried | — | Stop / archive / start | — | search only |
| Plain Docker + our own manager | What PE01-E01 tested | — | runc shares the host kernel: **not** a safe boundary between users for code the agent runs | `docker stop` (no memory kept) or `docker pause` (memory kept, frozen) | nothing special | PE01-E01 |
| Full VM per user (ECS) | What VM01 did by hand | — | Strong | Cloud "stop, save-cost mode": compute stops billing, disk keeps billing; boot is minutes | a cloud account | [VM01](../experiments/VM01-personal-vm.md) |

## 4. Rented sandbox services

| Service | Region | What we know | Source |
| --- | --- | --- | --- |
| **E2B Cloud** | US (not mainland China) | Per-second billing of a running sandbox: $0.000014/s per vCPU, $0.0000045/s per GiB RAM; Hobby free tier (20 concurrent); Pro $150/month + usage, 100 concurrent, up to 1,100 for +$1,000/month; Enterprise from $2,000/month. **Paused sandboxes incur no compute charge, do not count toward concurrency, are kept indefinitely**; auto-pause on timeout is a create option (`lifecycle.onTimeout: 'pause'`) | first-hand: [pricing](https://e2b.dev/pricing), [FAQ](https://e2b.dev/docs/faq/paused-sandboxes-concurrency), [persistence](https://e2b.dev/docs/sandbox/persistence) |
| **Tencent Cloud Agent Runtime** | China | Code, browser, mobile, computer and custom sandboxes; lifecycle "start, pause, resume, timeout deletion, automatic idle reclaim; pause releases resources"; session snapshots; SDK, CLI, MCP, REST; **compatible with E2B and other community sandbox protocols**. Prices: see §5b | first-hand: [overview](https://cloud.tencent.com/document/product/1814/129423) |
| **Alibaba Cloud AgentRun** (Function Compute) | China | Sandbox API includes `ResumeSandbox` (`PUT /2025-09-10/sandboxes/{id}/resume`); cloud-sandbox billing reportedly switched to Eco/Std/Pro tiers from 2026-07-31; Function Compute "light sleep" bills about 10–20 % of active for a frozen instance (that is for FC instances; not confirmed for AgentRun) | search: [API](https://help.aliyun.com/zh/agentrun/api-agentrun-2025-09-10-resumesandbox), [CLS](https://www.cls.cn/detail/2432373), [light sleep](https://developer.aliyun.com/article/1708851) |
| **Huawei Cloud AgentSphere** | China | Sandbox instance management through the E2B SDK | search: [SDK reference](https://support.huaweicloud.com/sdkreference-agentsphere/agentsphere_05_0002.html) |
| **PPIO Agent Sandbox** | China | E2B-compatible; auto-pause on timeout and auto-resume on next use | search: [docs](https://ppio.com/docs/sandbox/sandbox-auto-persistence) |
| **Volcano Engine veFaaS sandbox / Ark Managed Agents** | China | Docs list "cloud sandbox", sandbox warm pools, application start and stop; page bodies not readable through search | search: [BytePlus FaaS](https://docs.byteplus.com/en/docs/faas/Pay-as-you-go) |

**Pattern.** The E2B API has become the common interface: E2B's own cloud, its open-source runtime, Tencent's CubeSandbox and Agent Runtime, Huawei AgentSphere and PPIO all accept it. If our code talks the E2B protocol, switching between renting (in China) and running our own (CubeSandbox or E2B runtime) is a configuration change, not a rewrite. This is the main way to keep "build or rent" open.

## 5. Cost per user (estimates, not measurements)

Assumptions: a small environment (1 vCPU, 1 GiB RAM, a few GB of disk); an active user's environment runs 30 minutes a day (15 h a month); the rest of the time it sleeps. Exchange rate ¥7.1 per US dollar. Our Stage 1 [cost model](../design/stage1-architecture.md#15-cost-model-and-usage-limits) shows model calls dominate anyway.

| Option | Idle user / month | Active user / month (15 h running) | Notes |
| --- | --- | --- | --- |
| Full VM always on (VM01 shape, 2 vCPU / 4 GiB, Hong Kong, list price) | ¥220 | ¥220 | First-hand price from VM01 (2026-10-28). Rules itself out above a handful of users |
| Full VM, stopped when idle (save-cost mode) | ≈ ¥21 for a 40 GiB disk; ≈ ¥2.6 for 5 GiB (pro rata, unverified) | + ¥4 compute | Boot takes minutes; wake on a timer needs our own manager plus cloud API calls |
| E2B Cloud, auto-pause | compute ¥0; snapshot storage cost not stated on the pages read | 15 h × $0.0666/h ≈ $1.0 ≈ ¥7 | Plus $150/month base for Pro. Not in mainland China |
| Self-hosted microVM (E2B runtime or CubeSandbox) on KVM hosts | snapshot in object storage, order of ¥0.1–0.5 for 1–4 GB (object storage list price assumed ≈ ¥0.12/GB/month, **not checked**) | share of a KVM host | Needs bare-metal or nested-virtualisation hosts and someone to run them (E2B: "3–5 infra engineers" for Manus-scale) |
| Light design: state in PostgreSQL, short-lived shared workers, no per-user machine | rows in our existing database, ≪ ¥0.1 | share of the shared worker | What Stage 1 already is. Works for reminders, follow-ups, reading notices, API calls; no place to run untrusted code or a browser per user |

## 6. How Today runs its agent

Not found. Two more searches (Chinese, "Today 此间无限 agent 云端 沙箱") returned only general 2026 commentary: a Zhihu overview says personal agents have converged on "one cloud computer per person + browser + always-on background + human approval for sensitive actions", and a 53AI article argues a personal agent does not need a 24/7 dedicated host when on-demand sandboxes exist ([Zhihu](https://zhuanlan.zhihu.com/p/2099535415644631392), [53AI](https://www.53ai.com/news/LargeLanguageModel/2026102604698.html), search only). Neither is about Today.

## 5b. China sandbox services: first-hand prices (second pass, read 2026-11-05)

Pages read in full: [Tencent Agent Runtime billing](https://cloud.tencent.com/document/product/1814/133249), [PPIO pricing](https://ppio.com/docs/sandbox/pricing), [Alibaba Cloud Agent Sandbox billing](https://help.aliyun.com/zh/agent-sandbox/product-overview/billing-overview), [Alibaba Function Compute cloud sandbox: hibernation](https://help.aliyun.com/zh/functioncompute/hibernation-and-recovery) and [new billing announcement](https://help.aliyun.com/zh/functioncompute/cloud-sandbox-new-billing-model-online-announcement). List prices, not quotes.

| | Running | Paused ("sleeping") | Notes |
| --- | --- | --- | --- |
| **Tencent Agent Runtime** | CPU ¥0.000081/core/s (¥0.29/core/h); memory ¥0.000025/GiB/s (¥0.09/GiB/h); disk 15 GiB free while running | CPU and memory stop. Storage ¥0.0021/GiB/h (about ¥1.5/GiB/month), **no free allowance**. Pause with memory is billed on **disk used + declared memory size**; pause without memory on disk used | Same price in every region. Pause/resume is a first-class feature. Its open-source twin CubeSandbox speaks the same protocol (exit path to self-hosting) |
| **PPIO Agent Sandbox** | 1 vCPU ¥0.00003/s (¥0.108/h); 1 GiB memory ¥0.000015/s (¥0.054/h); 20 GB local disk free | Compute stops. Templates and snapshots are "persistent storage": 60 GB free per account, then ¥0.0005/GB/h (about ¥0.36/GB/month). The overview page says paused sandboxes are billed by the day; the pricing page does not say how a paused sandbox is counted | Cheapest compute; resume "about 1 s" (their page). Smaller company; E2B-compatible |
| **Alibaba Cloud Agent Sandbox** (container service ACS) | Mainland, Economy: vCPU ¥0.060/h, memory ¥0.030/GiB/h (Default tier ¥0.078 and ¥0.039); disk 15 GiB free | **Deep sleep**: no CPU or memory charge; storage on **memory size + disk size** at ¥0.0021/GiB/h, no free allowance. Shallow sleep (fast edition only): keeps charging memory and disk | Whether this product speaks the E2B protocol was not checked |
| **Alibaba Function Compute cloud sandbox** (E2B SDK) | New tiers Eco / Std / Pro from 2026-07-31 (rolled out by region). **Unit prices not found** | `pause()` = deep sleep (no CPU and memory charge, storage still charged). Shallow sleep is Pro only. The page promises **no fixed resume time** and says retention of deep-sleeping sandboxes depends on the plan; users cannot set an expiry | Existing E2B-SDK users are moved to Pro automatically |

**Per user per month**, same assumptions as §5 (1 vCPU, 1 GiB memory, 2 GiB disk in use, 15 hours running, paused the rest of the month with memory kept):

| Service | Running 15 h | Paused (about 705 h) | Total |
| --- | --- | --- | --- |
| Tencent Agent Runtime | ¥5.7 | 3 GiB × ¥0.0021 × 705 = ¥4.4 | **about ¥10** |
| Alibaba Agent Sandbox (Economy) | ¥1.35 | ¥4.4 | **about ¥5.8** |
| PPIO | ¥2.4 | up to ¥1.1 (3 GB beyond the free 60 GB; zero for the first ~20 users) | **about ¥2.4–3.5** |
| E2B Cloud (US) | about ¥7 | storage price not found | about ¥7+ |

**What this changes.**
- **Sleeping is not free.** On Tencent and Alibaba, a paused sandbox costs about ¥1.5 per GiB per month, and the memory size counts too. Keeping every user's sandbox paused for a month costs about as much as running it for several hours. With 1,000 users that is roughly ¥4,400 a month in storage alone on Tencent.
- **At pilot scale (10–30 students) none of this matters:** under ¥300 a month in any case. Cost becomes a deciding factor only in the thousands of users.
- Cheaper than "pause for a month" is Manus's rule: recycle after N days and keep only the important files in our own storage.

## 8. Which option for which task type (conclusion of the second pass)

| Work | Needs a per-user computer? | Choice |
| --- | --- | --- |
| PRD v0.2 tasks T01 Submit, T02 Attend, T03 Collect: understand a notice, remind, follow up, record evidence (v0.2 does not submit, sign in, collect or pay for the student) | No | **Light design** (state in PostgreSQL, timers in the job queue, shared workers). Cost close to zero. Already built (S0–S4) |
| Reading public school or course pages | No per-user state; a browser is needed | One shared, stateless browser worker (allowed by [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md) decision 7); no user credentials in it |
| Acting through a service with the user's own token (Luckin, DiDi, Meituan Paotui): preview, user confirms, user pays | Not necessarily. The risk is the token, not the computer | Start with a token vault in our database (row-level security, encrypted) and a short-lived action worker behind a permission gate that the agent cannot change (K5). A per-user sandbox is the stronger boundary but is not required for an API call. Still blocked by N11's open question: may we hold many users' tokens? |
| Muse-style general agent: runs code, keeps files, long-running goals (K2, K6 in full) | **Yes** | **Rent an E2B-compatible service in China first; keep the manager ours.** Pause only for short waits; recycle after N days and keep important files in our storage |
| Self-hosting microVMs (E2B runtime, CubeSandbox) | — | **Not now.** Needs KVM hosts (not confirmed for Alibaba or Tencent cloud instances), operations staff, and only a competitor's analysis says it beats renting above about 2,000 sandbox-hours a month; a pilot of 100 users at 15 hours is 1,500 |

**Which rented service to test first (PE01-E02):** Tencent Agent Runtime as the main candidate, because it comes with an open-source twin (CubeSandbox) and the same protocol, so renting now does not lock us out of self-hosting later; PPIO as the cheap comparison (about a third of the cost, smaller company). Alibaba is a third option once its E2B-SDK prices are found. The test costs a few yuan.

## 7. Open items

Status after the second pass (2026-11-05, later the same day):

- Done: prices of Tencent, PPIO and Alibaba Agent Sandbox (§5b).
- Still open: Alibaba Function Compute cloud sandbox unit prices (E2B SDK route); E2B snapshot storage price; Daytona's current licence (sources disagree).
- **How long a paused sandbox is kept, and real resume time after days of pause, on Tencent and PPIO**: not stated on the pages read; Alibaba promises neither. Must be measured in PE01-E02.
- **Whether Alibaba Cloud or Tencent Cloud instances in the deployment region offer KVM** (bare metal or nested virtualisation): not found in two searches. Only matters if we self-host; ask the cloud console or support when needed.
- Where each service stores the data, and whether a sandbox holding a user's token passes the compliance review (N05).
- How Today runs its agent: not found.
- Whether "per task, recycle after N days" (Manus) or "one long-lived environment per user" fits our scenarios better: §8 suggests the first, with most work needing no computer at all.
