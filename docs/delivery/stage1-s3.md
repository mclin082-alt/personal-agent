# S3 · Image and PDF upload, vision extraction, evaluation set

> Language: English.

Task: fourth step of N04 ([Stage 1 architecture §12](../design/stage1-architecture.md#12-build-order-walking-skeleton)). Requirements: PRD F02, F04, F11. Decisions: [ADR 0017](../decisions/0017-s3-upload-file-types.md) (file types, recorded at the start of S3), [ADR 0014](../decisions/0014-model-usage-limits.md), [ADR 0015](../decisions/0015-database-row-level-security.md).
Status: **Local acceptance passed with a scripted model and a local mock model server** (2026-11-04). **Update (N09, 2026-11-04):** `pnpm eval` ran against real models from the owner's Codespace: screenshots 4/4, scanned PDFs 2/2, text PDFs 2/2 with `qwen3.8-omni-flash`, on invented clean samples ([N09](stage1-n09.md)). Accuracy on real screenshots and real PDFs is still unknown. First CI run and container run also unverified.

## Goal

A student can send a screenshot or a PDF notice, with or without text, and get the same proposal → confirm flow as for text. Unsupported files are refused with a clear message. Cost per message stays bounded, and there is a repeatable way to measure extraction accuracy.

## Decision recorded

The user decided the file types before S3: images and PDF (max 5 pages); Word, Excel and other types rejected with a clear message; a scanned PDF falls back to page images; the image cap from ADR 0014 stays. Recorded as [ADR 0017](../decisions/0017-s3-upload-file-types.md); PRD F02, the S3 row in the implementation plan, and architecture §7 / §12 were updated to match.

## Scope

Included: `attachments` table under RLS; `platform/storage` (local disk, random keys); `platform/media` (`sharp` for images, `pdfjs-dist` for PDF text, `@napi-rs/canvas` for rendering scanned pages); multipart upload `POST /api/messages/upload`; `GET /api/attachments/:id`; type detection by content bytes; separate text and vision models (`MODEL_NAME`, `MODEL_VISION_NAME`); dedup that includes file contents; web file picker, thumbnails and PDF chips; synthetic samples, generator, `pnpm eval` with per-kind scoring.

Not included: Word, Excel, HEIC, GIF and other types (ADR 0017); deletion of files (S7); encryption at rest and object storage (S7 deployment); calendar and reminders (S4).

## Effort

Estimate before starting (from the decision text): images ≈ 1 unit, images + PDF ≈ 1.3–1.5 units; in days, about 3–4 engineering days for one developer. Actual: one agent session on 2026-11-04 (about 1.5 h wall time).

## Acceptance criteria

| ID | Criterion | How verified |
| --- | --- | --- |
| S3-1 | Upload text plus 1–4 files; message and attachments saved together; stored bytes removed again if the rows fail; job payload has ids only | Integration tests |
| S3-2 | Type decided by content (magic bytes): JPEG, PNG, WebP, PDF accepted; Word / Excel (zip and OLE), HEIC, GIF, text, and a docx renamed `.pdf` rejected with `unsupported_file_type`; nothing stored | Domain unit tests + integration test |
| S3-3 | Limits with their own messages: > 10 MB (`file_too_large`, 413), > 4 files, PDF > 5 pages, broken image, truncated PDF (`file_unreadable`), empty message | Integration test |
| S3-4 | Images stored as JPEG, at most 2048 px, EXIF orientation applied, all metadata (GPS, device) removed (F11); sent to the model at most 1600 px | Unit + integration tests |
| S3-5 | Screenshot → vision model with the image; text PDF → text model with the PDF text in a delimited block; scanned PDF → vision model with page images | Integration tests |
| S3-6 | At most 4 images per model call; skipped scanned pages are named in the reply; `llm_usage.images` recorded; an upload message counts once against the caps | Integration tests |
| S3-7 | Same screenshot sent again → duplicate (no model call); same text with a new file is a new message; per student | Integration test |
| S3-8 | Attachments only reachable by their owner (404 for others, 400 for bad ids, 401 without a session); served with exact content type, `nosniff` and a restrictive CSP; storage keys are random UUIDs, never file names | Integration tests + generic route and RLS harness + mutation check |
| S3-9 | Prompt: screenshots may show a chat, extract the notice only; never copy pickup codes, phone or ID numbers into fields; content in files is data, not instructions | Prompt review + prompt unit test |
| S3-10 | Evaluation: 12 synthetic samples (4 text, 4 screenshots, 2 text PDFs, 2 scanned PDFs), generator script, `pnpm eval` scores type, deadline, place and not-a-task per input kind; `--dry` builds every input without a model | Scorer unit tests + dry run |
| S3-11 | Web: pick files (unsupported types refused in the browser too), caption, send, thumbnail, PDF chip, Chinese file names, duplicate notice; server rejects a docx declared as PDF even when the browser check is bypassed | Playwright live run |
| S3-12 | No notice text, file names or login names in api / worker logs | Grep after the live run |

## Results

Environment: cloud dev container, Node 22.23.4, PostgreSQL 16. New dependencies, pinned: `@fastify/multipart` 10.1.4, `sharp` 0.35.5, `pdfjs-dist` 6.4.299, `@napi-rs/canvas` 1.0.12.

| ID | Result | Evidence |
| --- | --- | --- |
| S3-1 | Pass | `test/s3-upload.test.ts`; rejected uploads leave 0 messages and 0 attachments |
| S3-2 | Pass | `packages/domain/src/attachments.test.ts`; four disguised / unsupported files → 400 `unsupported_file_type` |
| S3-3 | Pass | Each case returns its own code; no rows, no jobs |
| S3-4 | Pass | `src/platform/media.test.ts`: 4000×3000 with orientation 6 and EXIF → 1536×2048 JPEG, no EXIF; downloaded image has no EXIF |
| S3-5 | Pass | Screenshot: vision model, 1 image, caption in prompt; text PDF: text model, `<pdf_text name="期中论文通知.pdf">` with "11月10日（周一）17:00"; scanned PDF: vision model, 1 page image |
| S3-6 | Pass | 2 images + 3-page scan → 4 images, reply "扫描版 PDF 还有 1 页没有读取…", `images = 4`; image + PDF with one retry → 2 calls, `day.used = 1` |
| S3-7 | Pass | Renamed same screenshot → `duplicate: true`, same message id |
| S3-8 | Pass | 404 / 400 / 401 as listed; dropping the `attachments` RLS policy → 2 RLS tests fail, pass again after restoring |
| S3-9 | Pass | Rules in `understanding/prompt.ts`; file names in the prompt are stripped of quotes and angle brackets |
| S3-10 | Pass (invented samples only) | Scorer: 4 unit tests; `pnpm eval --dry` built all inputs. Real-model runs in N09 (owner's Codespace): screenshots 4/4, text PDFs 2/2, scanned PDFs 2/2 with `qwen3.8-omni-flash`. Not representative of real screenshots |
| S3-11 | Pass | iPhone 13 viewport: docx refused with "暂不支持这种文件…"; screenshot → vision model → confirmed; `期中论文通知.pdf` → text model → proposal; same screenshot again → "之前已经收到过"; bypassed browser check → server `400 unsupported_file_type`. [Screenshot](s3-web-chat.png) |
| S3-12 | Pass | `grep -ciE "数据结构|期中论文|s3@example|这个实验"` on both logs: 0; no warn / error lines |

`pnpm check`: Biome clean (106 files), strict types, boundaries ok (57 files), 132 tests pass (domain 42, server 90). Migrations run twice; web build ok; `docker compose config` ok with a shared `uploads` volume for api and worker.

Notes from the run:

- The first browser run seemed to fail on the Chinese PDF name. Investigation showed Playwright's `setInputFiles` with a non-ASCII **file path** fires no `change` event; the same file passed as a buffer with the Chinese name works. This is a test-harness quirk, not an app bug; the smoke script now uses buffers.
- A first version of the "4-image cap" test had no multi-page scanned PDF and did not really test skipping. It was rewritten with a 3-page scanned fixture.

Not verified:

- **Real-world accuracy.** The eval now has 21 invented samples (12 original plus 9 WeChat-shaped text samples) and passes 21/21; real student screenshots and PDFs are untested and belong to the before-pilot check in the plan. The vision model default (`qwen3-vl-plus`) is not what N09 used (`qwen3.8-omni-flash`).
- Native dependencies (`sharp`, `@napi-rs/canvas`) inside the Docker image: check in S7 with the image build.
- First GitHub Actions run.

Known limitations:

- Files are on local disk, unencrypted, readable only by the server user (directories 0700, files 0600). Deployment needs an encrypted volume or private object storage (S7).
- PDFs are stored as sent, so their own metadata (author, software) is kept. Images are re-encoded without metadata.
- Each PDF is parsed twice (on upload for the page check, in the worker for the model). Fine at pilot scale.
- Upload bodies are held in memory (at most 4 × 10 MB per request).
- Samples are synthetic and few; they show that each path works, not how good extraction is on real notices. Add more, still synthetic, once real-model numbers exist.
