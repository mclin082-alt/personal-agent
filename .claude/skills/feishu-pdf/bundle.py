"""Bundle several exported PDFs into one, with a clickable contents page first and PDF bookmarks.

usage: bundle.py <out.pdf> --title "<title>" [--byline "<text>"] [--link "<label>=><url>"]
                 --part "<doc title>|<one-line subtitle>|<doc.html>|<doc.pdf>" ...
Each part's doc.html is the HTML that render.py made for doc.pdf: its h2/h3 headings become the
part's entries, found on their page by text. Page numbers are the bundle's own (contents = page 1).
Needs pypdf, pdftotext (poppler) and node with Playwright; run from the folder that holds the files.
"""
import html, json, os, re, subprocess, sys, unicodedata
import pypdf
from pypdf.generic import ArrayObject, DictionaryObject, FloatObject, NameObject, NumberObject

here = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:]
out, title, byline, link, parts = args[0], "", "", None, []
i = 1
while i < len(args):
    k, v = args[i], args[i + 1]
    if k == "--title": title = v
    elif k == "--byline": byline = v
    elif k == "--link": link = v.split("=>", 1)
    elif k == "--part": parts.append(v.split("|"))
    i += 2

norm = lambda s: re.sub(r"\s+", "", unicodedata.normalize("NFKC", s))
TAIL = ("来源", "参考")  # last sections: take the last page that mentions them


def page_texts(pdf):
    n = len(pypdf.PdfReader(pdf).pages)
    return [norm(subprocess.run(["pdftotext", "-f", str(p + 1), "-l", str(p + 1), pdf, "-"],
                                capture_output=True, text=True).stdout) for p in range(n)]


def build(start_after_toc):
    entries, start = [], 1 + start_after_toc
    for t, sub, h, pdf in parts:
        pages = page_texts(pdf)
        items, last = [], 0
        for m in re.finditer(r"<(h2|h3)>(.*?)</\1>", open(h).read()):
            text = re.sub("<[^>]+>", "", html.unescape(m.group(2)))
            key = norm(text)[:10]
            hits = [p for p in range(last, len(pages)) if key in pages[p]]
            if not hits:
                print("not found, kept on previous page:", text)
            pg = (hits[-1] if text in TAIL else hits[0]) if hits else last
            last = pg
            items.append((m.group(1), text, start + pg))
        entries.append((t, sub, start, items))
        start += len(pages)
    return entries


def toc_html(entries):
    rows = []
    for t, sub, p, items in entries:
        rows.append(f'<div class="doc"><a class="dt" data-page="{p}"><span>{html.escape(t)}</span><i></i><b>{p}</b></a>'
                    + (f'<div class="sub">{html.escape(sub)}</div>' if sub else ""))
        rows += [f'<a class="{l}" data-page="{pg}"><span>{html.escape(x)}</span><i></i><b>{pg}</b></a>' for l, x, pg in items]
        rows.append("</div>")
    by = html.escape(byline)
    if link:
        by += (" ｜ " if by else "") + f'{html.escape(link[0])}<a href="{html.escape(link[1])}">{html.escape(link[1])}</a>'
    by += (" ｜ " if by else "") + "点目录条目可跳转"
    return f"""<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8"><style>
body {{ font-family: "Noto Sans CJK SC", sans-serif; color: #1f2328; font-size: 9.6pt; line-height: 1.38; margin: 0; }}
h1 {{ font-size: 20pt; color: #0b3b66; margin: 0 0 2pt; }}
.byline {{ color: #6a737d; font-size: 9.5pt; padding-bottom: 6pt; border-bottom: 2px solid #0b3b66; margin-bottom: 8pt; }}
.byline a {{ color: #2f6fb0; text-decoration: none; }}
.doc {{ margin: 7pt 0 2pt; }}
a[data-page] {{ display: flex; align-items: baseline; color: inherit; text-decoration: none; padding: 0.6pt 0; }}
a i {{ flex: 1; border-bottom: 1px dotted #b8c4d0; margin: 0 5pt; transform: translateY(-3pt); }}
a b {{ font-weight: 400; color: #6a737d; min-width: 14pt; text-align: right; }}
a.dt {{ font-size: 12.5pt; font-weight: 700; color: #0b3b66; border-left: 4px solid #2f6fb0; padding-left: 7pt; }}
a.dt b {{ color: #0b3b66; font-weight: 700; }}
.sub {{ color: #6a737d; font-size: 9pt; margin: 0 0 3pt 11pt; }}
a.h2 {{ margin-left: 11pt; }}
a.h3 {{ margin-left: 25pt; font-size: 9.3pt; color: #444c56; }}
</style></head><body><h1>{html.escape(title)}</h1><div class="byline">{by}</div>{''.join(rows)}
<script>document.body.dataset.ready="1";</script></body></html>"""


MM = 14
MEASURE = r"""
const { chromium } = require('playwright'); const path = require('path');
(async () => { const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: Math.round((210 - 2 * %d) / 25.4 * 96), height: 1000 } });
  await p.goto('file://' + path.resolve(process.argv[2])); await p.emulateMedia({ media: 'print' });
  const r = await p.evaluate(() => [...document.querySelectorAll('a[data-page]')].map(a => { const q = a.getBoundingClientRect();
    return [Number(a.dataset.page), q.left, q.top, q.right, q.bottom]; }));
  console.log(JSON.stringify(r)); await b.close(); })();
""" % MM

entries = build(1)
for attempt in range(3):  # the contents may need more than one page; numbers shift with it
    open("bundle-toc.html", "w").write(toc_html(entries))
    subprocess.run(["node", os.path.join(here, "topdf.cjs"), "--no-footer", "--margin", str(MM), "bundle-toc.html:bundle-toc.pdf"], check=True, capture_output=True)
    n_toc = len(pypdf.PdfReader("bundle-toc.pdf").pages)
    if n_toc == 1 or attempt == 2:
        break
    entries = build(n_toc)

w = pypdf.PdfWriter()
for f in ["bundle-toc.pdf"] + [p[3] for p in parts]:
    w.append(f)
open("bundle-measure.cjs", "w").write(MEASURE)
rects = json.loads(subprocess.run(["node", "bundle-measure.cjs", "bundle-toc.html"], capture_output=True, text=True, check=True).stdout)
pt = 72 / 96
H = float(w.pages[0].mediabox.height)
page_h_px = (H - 2 * MM / 25.4 * 72) / pt
for pg, l, t, r, btm in rects:
    k = int(t // page_h_px)  # which contents page the row landed on
    t, btm = t - k * page_h_px, btm - k * page_h_px
    x0 = MM / 25.4 * 72
    rect = [x0 + l * pt, H - x0 - btm * pt, x0 + r * pt, H - x0 - t * pt]
    ann = DictionaryObject({NameObject("/Type"): NameObject("/Annot"), NameObject("/Subtype"): NameObject("/Link"),
        NameObject("/Rect"): ArrayObject([FloatObject(v) for v in rect]),
        NameObject("/Border"): ArrayObject([NumberObject(0)] * 3),
        NameObject("/Dest"): ArrayObject([w.pages[pg - 1].indirect_reference, NameObject("/Fit")])})
    page = w.pages[k]
    if "/Annots" not in page:
        page[NameObject("/Annots")] = ArrayObject()
    page["/Annots"].append(w._add_object(ann))
for t, sub, p, items in entries:
    parent = w.add_outline_item(t, p - 1)
    stack = parent
    for lvl, x, pg in items:
        if lvl == "h2":
            stack = w.add_outline_item(x, pg - 1, parent=parent)
        else:
            w.add_outline_item(x, pg - 1, parent=stack)
w.page_mode = "/UseOutlines"
w.write(out)
for f in ("bundle-measure.cjs",):
    os.remove(f)
print(out, len(w.pages), "pages,", len(rects), "contents links")
