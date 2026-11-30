---
name: chendian
description: 沉淀 — turn a discussion into the owner's Feishu notes. Use when the owner says 沉淀, /chendian, or asks to write a discussion (from this chat or pasted from Muse, ChatGPT or elsewhere) into a Feishu page.
---

# 沉淀: turn a discussion into notes the owner can recall

Why this flow: the owner only remembers what they put into words themselves. A page the agent writes alone is read once and forgotten. So the owner writes the core in one or two sentences, and the agent does everything else (finding the page, structure, sources, merging). The owner can edit any page in Feishu, and the agent never overwrites those edits.

This skill counts as the owner asking for Feishu (AGENTS.md, "Feishu"). Write only what the discussion covered.

## Steps

1. **Ask first, then stop.** Ask exactly: "用你自己的话，这次你想明白了什么？一两句就行，说得乱也没关系。" Wait for the answer. Do not write anything before it. If the owner says to skip, leave the conclusion block empty, with the placeholder 「（待我自己写）」.

2. **Find the page.** One question per page, current state only (ADR 0040).
   - Look at the whole Personal Agent wiki, not one folder: `feishu.py tree JDLAwuWGUi0hb9kO6NMcxi7mnxh 2`. The owner moves pages around, so never rely on a remembered location.
   - Rough map (check the tree, it changes): job hunting (`DZ9xwMXsniCLl3kAuMVcPVHjnPc`): who to apply to and how, 通用材料, 决策记录. 01 PA product strategy: what the product is and the bet. 02 Market → Product Landscape: other products (Muse, Toki, 理旦…). 03 Users. 04 Ideas. 05 Growth. 06 Business & Metrics: money and monetization.
   - Many titles end with a status in brackets: （Current）（Thinking）（Built）（Replaced）（Dropped）（Empty）. Keep that convention: give a new page a status if its siblings have one, and never write into a （Replaced） or （Dropped） page.
   - If a page already answers the same question, merge into it. Do not open a second page on the same question. Look for near-duplicates too (for example, a monetization note may already live under 06 Business & Metrics).
   - If there is no such page, create one under the right parent (`feishu.py new <parent_node> <title>`). If it is unclear where it goes, propose the place in one line and ask.

3. **Read the whole target page before writing** (`feishu.py read <node>`). Save the old text to the scratchpad as a backup.

4. **Write.** The page has this layout:
   - Title: the question the page answers, or a short clear name.
   - A line: `最后更新：YYYY-MM-DD。来源：…` (which discussion, which tools), plus links to related pages.
   - **「我的结论（我自己写）」**, at the top: the owner's sentence, word for word. Fix typos only. Never rephrase it, shorten it or "improve" it. Add the new sentence above older ones, with its date.
   - Below it, the agent's sections: reasons, data, examples, what is still open. Write in the first person, as the owner's own notes, not as a chat reply ("你…"). Plain Chinese.
   - Label every fact: 已核实 / 官网说法 / 第三方估计 / 单一来源 / 我的猜想（未验证）, with a link or source name.
   - Current state only. Replace a superseded claim in place; do not stack the old answer and the new one. If something was **decided**, it also goes into 决策记录, and only when the owner actually decided it.

5. **Never overwrite the owner's edits.**
   - 「我的结论」 is the owner's. Never delete or change it.
   - Anything else on the page that differs from what the agent wrote in this conversation counts as the owner's edit: keep it. If the new discussion contradicts it, ask before changing it. Never resolve the conflict silently.
   - Prefer targeted edits: insert or update the blocks the discussion is about (`feishu.py insert`, `feishu.py update-block`). Rewrite a whole page only when it is new, when it is only a pasted chat reply, or when the owner says so.

6. **Merging pages.** When one question is spread over several pages, merge them into one. Leave each merged-away page with a single pointer line (`已合并（日期）：见「…」`) and prefix its title with 「（已合并）」. Never delete a page; the owner decides.

7. **Report and log.**
   - Give each page's title and full wiki URL, with one line on what changed.
   - Add a Timeline line to today's daily file (`docs/delivery/daily/`): what was written, and why.
   - Commit and push as AGENTS.md says.

8. **Later, recall before showing.** When a page is about to be used (writing material for a company, preparing an interview), first ask the owner to recall its conclusion in their own words, then show the page. Do not skip this when it fits, and do not overdo it either.

## Tools

`feishu.py` in this folder. It reads `FEISHU_APP_ID` / `FEISHU_APP_SECRET` from the environment. Never print, log or commit them.

```bash
python3 .claude/skills/chendian/feishu.py tree <node_token> [depth]  # page tree with node tokens
python3 .claude/skills/chendian/feishu.py list <node_token>          # child pages: node, doc id, title, URL
python3 .claude/skills/chendian/feishu.py read <node_token>          # plain text of a page
python3 .claude/skills/chendian/feishu.py blocks <node_token>        # block ids, types and text (for targeted edits)
python3 .claude/skills/chendian/feishu.py new <parent_node> <title>  # create a child page; prints node and URL
python3 .claude/skills/chendian/feishu.py retitle <node_token> <title>
python3 .claude/skills/chendian/feishu.py insert <node_token> <index> <blocks.json>   # insert blocks under the page at index
python3 .claude/skills/chendian/feishu.py update-block <node_token> <block_id> <elements.json>
python3 .claude/skills/chendian/feishu.py rewrite <node_token> <blocks.json>          # replace the whole page (see step 5)
```

The block JSON is a list of Feishu docx blocks. From Python, build them with the helpers in `feishu.py`: `T` (text), `H` (heading 2), `B` (bullet), `O` (numbered). Each takes parts: a string, `("bold",)`, or `("text", "https://link")`. Link URLs are URL-encoded automatically.

Wiki base URL: `https://jcn6q1v5652h.feishu.cn/wiki/<node_token>`.
