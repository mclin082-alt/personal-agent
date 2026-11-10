# RT01 · Our own agent runtime, tested on form filling

> Language: English. 中文摘要：**这是一个提议，还没有决定。** 你建议现在建 runtime、用填表做练习场；本文件只写了每一级的成功条件、停止条件和投入上限，没有执行。2026-11-10 你说先做技术调研和架构设计，文档以后再说，所以本文件暂停在这里。

Task: [N16](../delivery/implementation-plan.md). Opened 2026-11-10 from the owner's suggestion in chat (**not a decision**; the agent first recorded it as one, corrected the same day). Status: **proposal, on hold until the runtime design is agreed; not run**. Route disposition: candidate.
Related: [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md) (decisions 5 and 7 forbid operating and submitting on third-party sites), [ADR 0002](../decisions/0002-independent-runtime.md) and [M0](M0-runtime.md) (an earlier multi-step loop, on the old LibreChat base), [PE01](PE01-per-user-environment.md) (per-user environment), [chat-input design](../design/chat-input.md) (today's single tool call).

> **Update 2026-11-10 (later the same day):** the owner accepted the runtime design ([ADR 0028](../decisions/0028-own-agent-runtime-shared-brain-per-task-hands.md), [design](../design/agent-runtime.md)). The loop is build step 1 and is tracked in N16, not here. This ladder now tests **build step 2, the browser hand**; it has not started, and its effort limit is still to be set by the owner.

## Why now (owner's argument, 2026-11-10; advice, not a decision)

1. A personal agent needs a runtime (the loop in which the model observes, acts and observes again) whatever scenario wins. Without it the product is a wrapper around one model call.
2. Form filling is a good test ground: the difficulty rises one step at a time, and the result can be checked field by field.
3. Forms appear in school, employer and government errands, so the skill carries over.

What this experiment does **not** claim: that students want job-application filling. That is a separate question, checked by the owner's outward work (Feishu, 02 Users). RT01 tests whether we can build the runtime, not whether the scenario sells.

## What "runtime" means here

- **In scope:** the loop (model call → tool call → result → next call) with caps on steps, tokens and time; a small set of browser tools; saving the run after each step so it can pause and resume; pausing to ask the user; a per-step log; a scorer that compares the filled form with the expected values.
- **Out of scope:** the per-user sandbox and its lifecycle (PE01), credential storage, a take-over view for the student, any product UI. The browser runs in one local headless Chromium.
- **Build or borrow (proposal).** Write the loop ourselves: it is small, and the caps, the pause and the log are the product rules. Borrow the browser driver (Playwright). ADR 0002 chose LangGraph for the loop; this departs from it, so adopting RT01's loop needs an ADR.
- **Where the code goes.** `scripts/agent-runtime-rt01/` first, outside the product modules, like PE01. It moves into `app/server` only after an ADR.

## Ladder

Each level is one attempt, written up below when run. A level starts only after the previous one passes.

| Level | Form | What it adds | Passes when |
| --- | --- | --- | --- |
| E01 | Our own one-page form (text, select, radio, date), served locally | The loop and the scorer | 10 of 10 runs: every field correct, within 15 steps |
| E02 | Our own three-page form with required-field errors and one dependent dropdown | Reading errors and recovering; step cap | 9 of 10 runs all fields correct; no run exceeds the cap without stopping cleanly |
| E03 | E02 plus a login page and one field the profile does not contain | Pause, ask the user, resume from the saved run after a process restart | 5 of 5 runs pause at both points and finish after the answer; the model never sees the password |
| E04 | One real recruitment site, the owner's own account, **fill only, never submit** | Real-world pages | Needs the owner's explicit go and an exemption from ADR 0018 decision 5 recorded here before running; conditions written then |

Measured at every level: fields correct / total, steps, model calls, tokens, cost in fen, wall time.

## Stop conditions and effort limit

- **Effort limit: 3 working days of agent time for E01 to E03** (proposal; the owner sets it). At the limit, stop and write up whatever level was reached.
- Stop if E01 does not pass after 1 day: the approach (how the page is shown to the model) is wrong; record and rethink.
- Stop if one E02 run costs more than 100 fen: too expensive for a student product at this design.
- No real third-party site before E04's go. No submit on any third-party site in RT01 at all.
- No real personal data: the profile is invented.

## What it cannot show

Whether real recruitment sites block automation or forbid it in their terms; whether students want this; the cost and safety of a per-user browser in the cloud; behaviour with captchas. Test forms we write ourselves are easier than real ones.

## Attempts

None yet.
