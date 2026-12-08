"""Render a Feishu wiki page to a self-contained HTML file for PDF export.

usage: render.py <node> <out.html> [--style doc|resume] [--byline TEXT]
                 [--drop "<heading prefix>"]... [--drop-text "<exact text>"]...
                 [--sub "<old>=><new>"]... [--swap-mermaid "<code contains>=><file.mmd>"]...

- --drop skips a top-level heading2 section (title starts with the prefix) up to the next heading2.
- --drop-text skips a paragraph or list item whose whole text matches.
- --sub replaces text everywhere (wording for outside readers, e.g. internal names).
- --swap-mermaid replaces a Feishu diagram with a hand-made compact one for print.
- Links to feishu.cn and claude.ai become plain text: readers outside cannot open them.
- doc style: title + byline. resume style: title is the name line, the first paragraph is the
  contact line, tighter spacing, no footer page count needed.
The HTML loads node_modules/mermaid relative to itself: run `npm i mermaid@11` in the output folder.
"""
import html, json, os, sys, urllib.parse
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "chendian"))
import feishu

args = sys.argv[1:]
node, out = args[0], args[1]
drops, drop_text, subs, swaps, style, byline = [], [], [], [], "doc", ""
i = 2
while i < len(args):
    k, v = args[i], args[i + 1] if i + 1 < len(args) else ""
    if k == "--drop": drops.append(v)
    elif k == "--drop-text": drop_text.append(v)
    elif k == "--sub": subs.append(tuple(v.split("=>", 1)))
    elif k == "--swap-mermaid": swaps.append(tuple(v.split("=>", 1)))
    elif k == "--style": style = v
    elif k == "--byline": byline = v
    else:
        i += 1; continue
    i += 2

blocks = feishu.blocks(node)
by = {b["block_id"]: b for b in blocks}
page = blocks[0]
KEY = {2: "text", 4: "heading2", 5: "heading3", 12: "bullet", 13: "ordered"}


def plain(els):
    return "".join(e.get("text_run", {}).get("content", "") for e in els)


def inline(els):
    parts = []
    for e in els:
        tr = e.get("text_run")
        if not tr:
            continue
        t = tr["content"]
        for a, b in subs:
            t = t.replace(a, b)
        h = html.escape(t)
        st = tr.get("text_element_style", {})
        url = urllib.parse.unquote(st["link"]["url"]) if st.get("link") else ""
        if url and not any(d in url for d in ("feishu.cn", "claude.ai")):
            h = f'<a href="{html.escape(url)}">{h}</a>'
        if st.get("bold"):
            h = f"<strong>{h}</strong>"
        if st.get("inline_code"):
            h = f"<code>{h}</code>"
        parts.append(h)
    return "".join(parts)


def cell_html(cid):
    kids = [by[k] for k in by[cid].get("children", [])]
    return "<br>".join(inline(k[KEY[k["block_type"]]]["elements"]) for k in kids if k["block_type"] in KEY)


def table_html(b):
    p = b["table"]["property"]
    cols, cells = p["column_size"], b["children"]
    h = ["<table>"]
    for r in range(p["row_size"]):
        tag = "th" if r == 0 and p.get("header_row") else "td"
        h.append("<tr>" + "".join(f"<{tag}>{cell_html(c)}</{tag}>" for c in cells[r * cols:(r + 1) * cols]) + "</tr>")
    return "".join(h) + "</table>"


body, list_kind, skipping, has_mermaid, seen_heading = [], None, False, False, False


def close_list():
    global list_kind
    if list_kind:
        body.append(f"</{list_kind}>")
        list_kind = None


for cid in page.get("children", []):
    b = by[cid]
    t = b["block_type"]
    if t == 4:
        seen_heading = True
        skipping = any(plain(b["heading2"]["elements"]).strip().startswith(d) for d in drops)
    if skipping or (t in KEY and plain(b[KEY[t]]["elements"]).strip() in drop_text):
        continue
    if t in (12, 13):
        kind = "ul" if t == 12 else "ol"
        if list_kind != kind:
            close_list(); body.append(f"<{kind}>"); list_kind = kind
        body.append(f"<li>{inline(b[KEY[t]]['elements'])}</li>")
        continue
    close_list()
    if t == 2:
        txt = inline(b["text"]["elements"])
        if txt.strip():
            cls = ' class="contact"' if style == "resume" and not seen_heading else ""
            body.append(f"<p{cls}>{txt}</p>")
    elif t == 4:
        body.append(f"<h2>{inline(b['heading2']['elements'])}</h2>")
    elif t == 5:
        body.append(f"<h3>{inline(b['heading3']['elements'])}</h3>")
    elif t == 31:
        body.append(table_html(b))
    elif t == 40:
        code = json.loads(b["add_ons"]["record"])["data"]
        for match, path in swaps:
            if match in code:
                code = open(path).read()
        has_mermaid = True
        body.append(f'<div class="fig"><pre class="mermaid">{html.escape(code)}</pre></div>')
close_list()

title = plain(page["page"]["elements"])
DOC_CSS = """
@page { size: A4; }
body { font-family: "Noto Sans CJK SC", "WenQuanYi Zen Hei", sans-serif; font-size: 10.5pt; line-height: 1.72; color: #1f2328; }
h1 { font-size: 19pt; margin: 0 0 2pt; color: #0b3b66; }
.byline { color: #6a737d; font-size: 9.5pt; margin-bottom: 12pt; border-bottom: 2px solid #0b3b66; padding-bottom: 6pt; }
h2 { font-size: 13.5pt; color: #0b3b66; margin: 16pt 0 5pt; padding-left: 7pt; border-left: 4px solid #2f6fb0; break-after: avoid; }
h3 { font-size: 11.5pt; color: #24476b; margin: 11pt 0 3pt; break-after: avoid; }
p { margin: 4pt 0 6pt; }
strong { color: #0b2540; font-weight: 700; }
ul, ol { margin: 3pt 0 7pt; padding-left: 18pt; }
li { margin: 2pt 0; }
a { color: #2f6fb0; text-decoration: none; }
table { border-collapse: collapse; width: 100%; margin: 6pt 0 9pt; font-size: 9.5pt; line-height: 1.5; }
tr { break-inside: avoid; }
th { background: #eaf1f8; color: #0b3b66; text-align: left; font-weight: bold; }
th, td { border: 1px solid #c9d6e3; padding: 4pt 6pt; vertical-align: top; }
.fig { text-align: center; margin: 8pt 0 10pt; break-inside: avoid; }
.fig svg { max-width: 100%; height: auto; max-height: 125mm; }
"""
RESUME_CSS = DOC_CSS + """
body { font-size: 9.6pt; line-height: 1.52; }
p.contact a { white-space: nowrap; }
h1 { font-size: 20pt; margin: 0 0 3pt; }
p.contact { color: #444c56; font-size: 9.5pt; margin: 0 0 8pt; padding-bottom: 6pt; border-bottom: 2px solid #0b3b66; }
h2 { font-size: 11.5pt; margin: 9pt 0 3pt; }
p { margin: 5pt 0 2pt; }
ul { margin: 2pt 0 4pt; padding-left: 16pt; }
li { margin: 1.5pt 0; }
"""
css = RESUME_CSS if style == "resume" else DOC_CSS
head = f"<h1>{html.escape(title)}</h1>" + (f'<div class="byline">{html.escape(byline)}</div>' if byline else "")
script = """<script src="node_modules/mermaid/dist/mermaid.min.js"></script>
<script>
mermaid.initialize({ startOnLoad: false, theme: "neutral", fontFamily: "Noto Sans CJK SC", flowchart: { htmlLabels: true, useMaxWidth: true, wrappingWidth: 280 } });
mermaid.run({ querySelector: ".mermaid" }).then(() => { document.body.dataset.ready = "1"; }).catch(e => { document.body.dataset.ready = "err:" + e; });
</script>""" if has_mermaid else '<script>document.body.dataset.ready = "1";</script>'
doc = f"""<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8"><title>{html.escape(title)}</title>
<style>{css}</style></head><body>
{head}
{''.join(body)}
{script}</body></html>"""
open(out, "w").write(doc)
print(title, len(body), "parts")
