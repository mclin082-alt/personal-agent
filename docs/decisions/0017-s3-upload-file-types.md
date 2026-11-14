# ADR 0017 · S3 uploads: images and PDF (max 5 pages); other file types rejected

> Language: English.

Date: 2026-11-04. Status: **Accepted** (user decision 2026-11-04, given with the S3 build request).
Numbering: written as 0016 and renumbered to 0017 on 2026-11-04, because ADR 0016 (Web phase without reminders) was written the same day on a parallel branch.
Related: [PRD v0.2](../product/prd-v0.2.md) F02, F04, F11, F13; [ADR 0014](0014-model-usage-limits.md); [Stage 1 architecture §5, §7](../design/platform/architecture.md); [S3 record](../delivery/stage1-s3.md).

## Context

PRD F02 said the App "can send text, images and files" without saying which file types. Before S3 the user and the agent compared the cost of each type. The storage side (the `attachments` table, storage, size limit, per-user access) is shared and costs about the same for any type. Most of the extra work for a file type is getting the model to understand it:

| Step | Image | PDF | Word / Excel / other |
| --- | --- | --- | --- |
| Upload, store, show in the conversation | Easy | Same as image | Same as image |
| Give it to the model | Easy: the vision model reads it directly | Medium: extract the text, or turn pages into images | Harder: convert to text first |
| Limits and cost control | Already designed (max 4 images, downscaled) | New rules: page count, size | More rules per type |
| Privacy (F11) | Same | Same | Same |
| Test samples | Screenshots | A few PDFs | A few of each type |

Rough effort: images only ≈ 1 unit; images + PDF ≈ 1.3–1.5; images + all file types ≈ 2 or more, because each type is its own conversion and its own source of bugs. Any extra type also makes accuracy numbers harder to read: a scanned PDF with no text layer, or a long document, gives unreliable results.

## Decision

1. **Images** are the main input: JPEG, PNG, WebP.
2. **PDF** is supported in S3, **at most 5 pages**. Text PDFs are read through their text layer. PDFs with little or no text (scans) fall back to page images.
3. **Every other type** (Word, Excel, PowerPoint, archives, HEIC and so on) is **rejected at upload with a clear "unsupported file type" message**. Nothing is stored and the model is not called.
4. **Cost limits stay as in ADR 0014:** at most 4 attachments per message, and at most 4 images per model call. A scanned PDF therefore sends at most its first 4 pages, and the reply says so. Images are downscaled before the call. PDF text is capped in length. One message still counts once against the daily and weekly caps.
5. File type is decided from the file's content (magic bytes), not from the name or the browser's declared type.

## Alternatives

- **Images only:** least work, but students do receive PDF notices (course announcements, office forms), so they would have to take screenshots.
- **All common office types:** convenient, but about twice the work, each type its own converter and failure mode, and accuracy numbers mix very different inputs. Not worth it for a 10–30 student pilot.
- **Send PDFs to the model as a file:** depends on provider-specific file APIs and is harder to cap. Not chosen.

## Evidence

User decision 2026-11-04. Feasibility checked in this session: `pdfjs-dist` extracted Chinese text from a synthetic PDF, and rendered its page to PNG through `@napi-rs/canvas`. Extraction quality on real notices is not measured yet (S3 adds the evaluation set; a real model call is still unverified, see S2 record).

## Consequences

- Benefit: one storage path for both types; bounded cost per message; a clear message instead of a silent failure for other types.
- Cost: two new native-binary dependencies (`sharp` for images, `@napi-rs/canvas` for PDF rendering) plus `pdfjs-dist`; they must also work in the deployment image (check in S7).
- New obligations: test samples for text and scanned PDFs; the evaluation set reports PDF results separately from screenshots.

## Validation / Revisit

- S3 acceptance: each supported type reaches the model in the intended form; unsupported types, oversize files and PDFs over 5 pages are rejected with their own message; limits hold.
- Revisit after the pilot if students often try to send other types (count the rejections).
