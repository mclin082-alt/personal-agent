# Evals: how answer quality is measured

> Language: English.

中文摘要：两套测试衡量模型的回答。**对话回归集**：曾经出错的真实对话，每个新版本都跑（`pnpm check` 里用脚本模型，发包前用真实模型），只加不删。**通知提取评测**：合成的通知样本，衡量截止时间和地点抽得准不准。

**Status:** both built. Regression set: 4 cases, passed with the real model on 2026-11-14.

## What it does

Unit and integration tests check our code. Evals check what the model does with our prompts, which changes when a prompt, a tool or the model changes.

## Chat regression set (owner rule, 2026-11-14)

- **What:** real conversations that once went wrong, each with the expected cards and replies. Today: the owner's six-message gym conversation word for word; the same said well in two messages; two requests in one message make two cards; a task keeps a deadline and no start.
- **When:** every version. Scripted model in `pnpm check`; the real host model before any package is sent:

```bash
REPLAY_MODEL_API_KEY=proxy-injected pnpm -F @pa/server replay:chat
```

- **Rule:** add a case whenever a real conversation goes wrong; never delete one.
- Output: each conversation printed (student / assistant) as evidence; fails on any problem.

## Notice extraction eval

- **What:** synthetic notices (text, WeChat-shaped text, several notices in one paste, image, PDF text, scanned PDF) with the expected type, title, deadline and place. No real student data.
- **When:** after a change to the extraction prompt or the vision model. It needs a model key; `--dry` only builds the inputs.

```bash
pnpm eval
```

- Results per input kind go to `app/server/eval/results/` (not in git).

## Rules and limits

- An eval result is evidence, recorded in the delivery record of the change.
- Neither eval covers `propose_goal`, `web_search` or `write_document` yet.

## Where the code is

| Part | File |
| --- | --- |
| Regression cases | `app/server/test/chat-regression/cases.ts` |
| Scripted and real runs | `app/server/test/chat-regression.test.ts`, `chat-regression-real.test.ts` |
| Extraction samples, scoring, runner | `app/server/eval/` |

## Open questions

- A tool-choice eval (right tool for 20 typed messages) was planned as TC01 and never run.
