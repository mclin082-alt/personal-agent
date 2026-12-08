---
name: feishu-pdf
description: Export a Feishu page (an analysis, a PRD, a resume) to a print-quality PDF for outside readers such as a hiring team. Use whenever the owner asks to export, print or send a Feishu page as PDF.
---

# Feishu page → PDF for outside readers

The owner liked this look (2026-12-08: the Personal Agent analysis, the memory PRD and the resume) and asked for it every time. Keep the look; change only what the page needs.

## What an outside reader must not see

The PDF is for someone outside the project. The Feishu page stays as it is; leave things out only in the PDF:

- Change logs (修订记录) and any "known weaknesses / open questions" section that is our own to-do.
- Notes that only we can open (internal Muse notes, chats) and internal test status ("冒烟验收未做"): say the plain state instead ("尚无真实用户用过").
- Feishu and claude.ai links become plain text (the reader cannot open them). GitHub, the demo and public sources stay clickable.
- Never change the wording the owner agreed on. If something reads badly, tell the owner; do not fix it in the PDF.

If unsure whether something is "ours", ask the owner before sending.

## Steps

1. Setup (once per container):
   - `apt-get update && apt-get install -y fonts-noto-cjk` (WenQuanYi has no bold; the look needs Noto Sans CJK SC).
   - Work folder in the scratchpad, e.g. `<scratchpad>/pdf`; there run `npm i mermaid@11` (only if the page has diagrams).
2. Render the page to HTML from the work folder (`S=.claude/skills/feishu-pdf`, absolute path):
   - Documents: `python3 $S/render.py <node> doc.html --byline "<姓名> ｜ <职位> ｜ <年月>" --drop "修订记录" [--drop "<section prefix>"] [--drop-text "<exact line>"] [--sub "<old>=><new>"]`
   - Resume: `python3 $S/render.py <node> resume.html --style resume` (title = name line, first paragraph = contact line).
   - A wide Mermaid diagram prints tiny. Make a compact copy (multi-line nodes instead of subgraphs that run side by side; see `examples-prd-overview.mmd`) and pass `--swap-mermaid "<text in the original code>=><file.mmd>"`.
3. Print: documents `node $S/topdf.cjs --footer "<姓名>" doc.html:doc.pdf`; resume `node $S/topdf.cjs --no-footer --margin 13 resume.html:resume.pdf` (keep a resume to one page).
4. Look before sending: `pdftoppm -r 80 -png doc.pdf p` and read every page image. Check diagrams are legible (zoom with `-r 200` and crop), tables do not split badly, nothing internal slipped through.
5. Copy to a readable name (`<姓名>-<标题>.pdf`) and send with SendUserFile. Tell the owner what was left out and anything you noticed but did not change.

Names and contact details come from the page or the owner at run time; do not write them into this skill.
