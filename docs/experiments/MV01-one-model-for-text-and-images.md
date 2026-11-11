# MV01 · One model for text and images (DeepSeek Flash instead of the Qwen vision model)

> Language: English.

Status: **planned** (owner agreed 2026-11-11). Route: **candidate**. Not run.
Related: [model pricing note, addendum 2026-11-11](../research/model-pricing-2026-11-04.md#addendum-2026-11-11-images-on-deepseek-flash-and-what-bailian-charges); [N09 eval record](../delivery/stage1-n09.md); [ADR 0017](../decisions/0017-s3-upload-file-types.md).

## Decision recorded (owner, 2026-11-11)

**中文摘要：** 上线当天不换图片模型。先在百炼控制台看清两个模型的真实价格，并充一点余额；发帖之后再用现有样本测「DeepSeek Flash 一个模型同时处理文字和图片」，效果不差就切换。

1. **Launch day: no model change.** Text stays `deepseek-v4.1-flash`, images and scanned PDFs stay `qwen3.8-omni-flash`, both through Bailian.
2. **Before the post (owner):** read the real price of both models on their Bailian console pages (the help pages do not print it) and add a small balance, so calls continue as paid when the free quota ends.
3. **After the post:** run the test below. If it passes, switch images to DeepSeek Flash.
4. **Why not switch now:** the image model was tested (N09) and DeepSeek Flash was not, on our samples; and two models each have their own free quota until mid-December.

## Hypothesis

`deepseek-v4.1-flash` on Bailian extracts tasks from our image and scanned-PDF samples as well as `qwen3.8-omni-flash`, so one model can serve both jobs (simpler setup, one price to watch).

Basis: Bailian's help page lists text and image input for this model; DeepSeek's own price page lists vision for Flash; the owner's manual try in DeepSeek's chat read a UI screenshot correctly (2026-11-11). None of this is on our samples.

## Test (E01)

- Owner runs, from a machine that can reach Bailian (the agent's container cannot): `MODEL_VISION_NAME=deepseek-v4.1-flash pnpm eval`, keeping `MODEL_EXTRA_BODY={"enable_thinking":false}`.
- Compare with the N09 run 4 baseline: 4/4 screenshots and 2/2 scanned PDFs correct; vision calls 2.4 to 3.7 s.
- Also note tokens per image call from `pnpm admin usage` or the eval output.

**Success:** all 6 image and scanned-PDF samples correct, no JSON failures, latency at most about 5 s per call.
**Stop / reject for now:** any image sample wrong, a JSON failure, or images refused by the model. Then keep Qwen and record the failure here.
**Effort limit:** 30 minutes including setup. One run; no prompt changes to make it pass.

## If it passes

Set `MODEL_VISION_NAME=deepseek-v4.1-flash` in the host's `deploy/.env` and the defaults (`config.ts`, `.env.example`, `compose.yaml`), with a short ADR. Then re-check with 2 or 3 real screenshots on the live app.

## Results

(none yet)
