"""Small Feishu wiki/docx helper for the chendian skill.

Credentials come from FEISHU_APP_ID / FEISHU_APP_SECRET. Never print them.
Run `python3 feishu.py` without arguments for usage.
"""

import datetime
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.error
import urllib.request

API = "https://open.feishu.cn/open-apis"
WIKI = "https://jcn6q1v5652h.feishu.cn/wiki/"
# The main-work space ("the road to freedom") and its fixed pages (ADR 0047).
SPACE = "7632852360653442000"
MAP_NODE = "VfJQwlfxqiWlPSkbZ7gcXtS0noc"  # 地图: read first
ARCHIVE_NODE = "C0bGwRTdqiG7R8k5humcd9dAnVe"  # 旧体系存档: skipped unless --all
# The owner's Planning + Execution space: the time map (month, week, day pages).
PLANNING_ROOT = "T5G9w679wiqFzPkTMoucpMsznHe"  # 调度室
START_HERE = "BzMbwrOr8iCbdAkfbU4c5lMun9b"  # system rules
# The jobs base (岗位 table), one row per application (skill jobs-base).
JOBS_NODE = "RCwNwrHhCihfJTk1GDmcSP1KnJD"
JOBS_TABLE = "tblFL823rTbJ2Z1V"
JOBS_CLOSED = {"结束", "我们不要", "观察"}
CACHE_TTL = 1800
_token = None


def _tk():
    global _token
    if _token is None:
        body = json.dumps(
            {"app_id": os.environ["FEISHU_APP_ID"], "app_secret": os.environ["FEISHU_APP_SECRET"]}
        ).encode()
        req = urllib.request.Request(
            API + "/auth/v3/tenant_access_token/internal", body, {"Content-Type": "application/json"}
        )
        _token = json.load(urllib.request.urlopen(req))["tenant_access_token"]
    return _token


def api(method, path, data=None):
    req = urllib.request.Request(
        API + path,
        json.dumps(data).encode() if data is not None else None,
        {"Authorization": "Bearer " + _tk(), "Content-Type": "application/json; charset=utf-8"},
        method=method,
    )
    try:
        d = json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        try:
            d = json.load(e)
        except ValueError:
            raise SystemExit(f"Feishu HTTP {e.code} on {path}")
    if d.get("code") != 0:
        raise SystemExit(f"Feishu error on {path}: code={d.get('code')} msg={d.get('msg')}")
    return d.get("data", {})


# ---- block builders -------------------------------------------------------

def _el(part):
    if isinstance(part, str):
        return {"text_run": {"content": part}}
    if len(part) == 1:
        return {"text_run": {"content": part[0], "text_element_style": {"bold": True}}}
    text, url = part
    return {
        "text_run": {
            "content": text,
            "text_element_style": {"link": {"url": urllib.parse.quote(url, safe="")}},
        }
    }


def _blk(block_type, key, *parts):
    return {"block_type": block_type, key: {"elements": [_el(p) for p in parts]}}


def T(*p):
    return _blk(2, "text", *p)


def H(*p):
    return _blk(4, "heading2", *p)


def B(*p):
    return _blk(12, "bullet", *p)


def O(*p):
    return _blk(13, "ordered", *p)


def TABLE(rows):
    """A table: rows is a list of rows, each a list of cells; the first row is the header.
    A cell is a string or a list of parts (as for T)."""
    return {"_table": rows}


# Feishu's 文本绘图 add-on, which renders Mermaid source.
MERMAID_COMPONENT = "blk_631fefbbae02400430b8f9f4"


def MERMAID(code):
    record = json.dumps({"data": code, "theme": "default", "view": "chart"}, ensure_ascii=False)
    return {"block_type": 40, "add_ons": {"component_type_id": MERMAID_COMPONENT, "record": record}}


def _table_descendants(rows):
    n_cols = max(len(r) for r in rows)
    desc, cells = [], []
    for i, row in enumerate(rows):
        for j in range(n_cols):
            cell = row[j] if j < len(row) else ""
            parts = [cell] if isinstance(cell, str) else cell
            if i == 0:
                parts = [(x,) if isinstance(x, str) else x for x in parts]
            cid, tid = f"c{i}_{j}", f"t{i}_{j}"
            cells.append(cid)
            desc.append({"block_id": cid, "block_type": 32, "table_cell": {}, "children": [tid]})
            desc.append({"block_id": tid, **T(*parts)})
    table = {
        "block_id": "tbl",
        "block_type": 31,
        "table": {
            "property": {
                "row_size": len(rows),
                "column_size": n_cols,
                "column_width": [max(100, 700 // n_cols)] * n_cols,
                "header_row": True,
            }
        },
        "children": cells,
    }
    return [table] + desc


# ---- wiki / docx ----------------------------------------------------------

def node(tok):
    return api("GET", f"/wiki/v2/spaces/get_node?token={tok}")["node"]


def doc_of(tok):
    return node(tok)["obj_token"]


def children(tok):
    sp = node(tok)["space_id"]
    out, page = [], ""
    while True:
        d = api("GET", f"/wiki/v2/spaces/{sp}/nodes?parent_node_token={tok}&page_size=50{page}")
        out += d.get("items", [])
        if not d.get("has_more"):
            return out
        page = "&page_token=" + d["page_token"]


def _kids(parent):
    """Children of a node in the main-work space; parent "" means the space root."""
    out, page = [], ""
    while True:
        q = f"/wiki/v2/spaces/{SPACE}/nodes?page_size=50" + (f"&parent_node_token={parent}" if parent else "")
        d = api("GET", q + page)
        out += d.get("items", [])
        if not d.get("has_more"):
            return out
        page = "&page_token=" + d["page_token"]


def tree(tok, depth=3, indent=0, include_archive=False):
    kids = _kids("") if tok in ("", "root") else children(tok)
    for n in kids:
        archived = n["node_token"] == ARCHIVE_NODE
        print("  " * indent + n["title"], n["node_token"], sep="\t")
        if depth > 1 and n.get("has_child") and (include_archive or not archived):
            tree(n["node_token"], depth - 1, indent + 1, include_archive)


def walk(include_archive=False, fresh=False, planning=False):
    """Every node of the main-work space (or, with planning, of the 调度室 tree) as a flat
    list with "_path" (parent titles). Skips the archive unless include_archive.
    Cached in the temp dir for CACHE_TTL seconds."""
    import tempfile

    key = "planning" if planning else f"{SPACE}_{int(include_archive)}"
    cache = os.path.join(tempfile.gettempdir(), f"feishu_walk_{key}.json")
    if not fresh and os.path.exists(cache) and time.time() - os.path.getmtime(cache) < CACHE_TTL:
        with open(cache, encoding="utf-8") as f:
            return json.load(f)
    out = []

    def go(parent, path):
        # The app is not a member of the Planning space, so walk it node by node.
        for n in children(parent) if planning else _kids(parent):
            n["_path"] = path
            out.append(n)
            if n.get("has_child") and (include_archive or n["node_token"] != ARCHIVE_NODE):
                go(n["node_token"], path + [n["title"]])

    go(PLANNING_ROOT if planning else "", [])
    with open(cache, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    return out


def _line(n):
    when = time.strftime("%Y-%m-%d", time.localtime(int(n.get("obj_edit_time") or 0)))
    where = " › ".join(n["_path"]) or "(top)"
    return "\t".join([n["title"], where, when, WIKI + n["node_token"]])


def find(words, include_archive=False, fresh=False, planning=False):
    words = [w.lower() for w in words]
    for n in walk(include_archive, fresh, planning):
        if all(w in n["title"].lower() for w in words):
            print(_line(n))


def recent(days=7, include_archive=False, fresh=False, planning=False):
    since = time.time() - days * 86400
    hits = [n for n in walk(include_archive, fresh, planning) if int(n.get("obj_edit_time") or 0) >= since]
    for n in sorted(hits, key=lambda n: -int(n.get("obj_edit_time") or 0)):
        print(_line(n))


_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
_WEEK = re.compile(
    r"([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,\s*(\d{4}))?\s*[~\-–—]\s*(?:([A-Za-z]{3})[a-z]*\.?\s+)?(\d{1,2})(?:,\s*(\d{4}))?"
)


def _today():
    """Today in Asia/Shanghai; the owner's day runs 04:00 to 04:00."""
    return (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8 - 4)).date()


def _week_range(title, year):
    m = _WEEK.search(title)
    if not m or m.group(1).lower() not in _MONTHS:
        return None
    m1 = _MONTHS.index(m.group(1).lower()) + 1
    m2 = _MONTHS.index(m.group(4).lower()) + 1 if m.group(4) and m.group(4).lower() in _MONTHS else m1
    y2 = int(m.group(6) or m.group(3) or year)
    y1 = int(m.group(3) or (y2 - 1 if m1 > m2 else y2))
    try:
        return datetime.date(y1, m1, int(m.group(2))), datetime.date(y2, m2, int(m.group(5)))
    except ValueError:
        return None


def plan(day=None):
    """Find the month page and that week's Daily page for a day, by rule: a month page is a
    child of 调度室 named after the month. From 12-14 there are no week pages: the week's
    Daily page sits under the month it starts in, titled by its dates ("Dec 14 ~ 20, 2026";
    the "Daily 调度室 |" prefix was dropped on 12-19), with that week's Review as its child.
    Older weeks have a week page under the month, with a "Daily ..." page as its child."""
    day = day or _today()
    months = [n for n in children(PLANNING_ROOT) if n["title"][:3].lower() in _MONTHS]
    month = next((n for n in months if _MONTHS.index(n["title"][:3].lower()) + 1 == day.month), None)
    print("今天", day.isoformat(), "(Asia/Shanghai, day starts 04:00)")
    print("当月页", (month["title"] + "\t" + WIKI + month["node_token"]) if month else "没找到（调度室下没有这个月的页）")
    prev = (day.replace(day=1) - datetime.timedelta(days=1)).month
    for m in [n for n in months if _MONTHS.index(n["title"][:3].lower()) + 1 in (day.month, prev)]:
        for w in children(m["node_token"]):
            r = _week_range(w["title"], day.year)
            if not (r and r[0] <= day <= r[1]):
                continue
            kids = children(w["node_token"]) if w.get("has_child") else []
            if w["title"].lower().startswith("daily") or not any(
                c["title"].lower().startswith("daily") for c in kids
            ):
                # From 12-14 there is no week page: the dated page under the month is the Daily.
                print("Daily", w["title"], WIKI + w["node_token"], sep="\t")
                for c in kids:
                    print("本周下", c["title"], WIKI + c["node_token"], sep="\t")
                return
            print("本周页", w["title"], WIKI + w["node_token"], sep="\t")
            for c in kids:
                tag = "Daily" if c["title"].lower().startswith("daily") else "本周下"
                print(tag, c["title"], WIKI + c["node_token"], sep="\t")
            return
    print("Daily", "没找到（当月和上个月的页下面都没有包含今天的 Daily 或周页）")


def read(tok):
    return api("GET", f"/docx/v1/documents/{doc_of(tok)}/raw_content")["content"]


def _cell(v):
    """A Base cell as one line of text."""
    if isinstance(v, list):
        return "".join(_cell(x) for x in v)
    if isinstance(v, dict):
        return str(v.get("link") or v.get("text") or "")
    if isinstance(v, (int, float)) and v > 1e11:  # a date, in ms
        tz = datetime.timezone(datetime.timedelta(hours=8))
        return datetime.datetime.fromtimestamp(v / 1000, tz).date().isoformat()
    return "" if v is None else str(v)


def _clip(text, width):
    text = " ".join(text.split())
    return text if len(text) <= width else text[: width - 1] + "…"


def jobs(words=()):
    """No words: the open rows, one short line each, by next-step date. With words: every
    field of the rows whose 岗位 holds all of them, ended rows included."""
    app = node(JOBS_NODE)["obj_token"]
    rows, page = [], ""
    while True:
        d = api("GET", f"/bitable/v1/apps/{app}/tables/{JOBS_TABLE}/records?page_size=500{page}")
        rows += [
            (r["record_id"], {k: _cell(v) for k, v in r["fields"].items()}) for r in d.get("items") or []
        ]
        if not d.get("has_more"):
            break
        page = "&page_token=" + d["page_token"]
    if words:
        hits = [r for r in rows if all(w.lower() in r[1].get("岗位", "").lower() for w in words)]
        for rid, f in hits:
            print("##", f.get("岗位", ""), rid)
            for k, v in f.items():
                if v and k != "岗位":
                    print(f"{k}: {v}")
        print(f"{len(hits)} 行匹配")
        return
    live = [f for _, f in rows if f.get("状态") and f["状态"] not in JOBS_CLOSED]
    for f in sorted(live, key=lambda f: f.get("下一步日期") or "9999"):
        print(
            f["状态"],
            _clip(f.get("岗位", ""), 40),
            f.get("判断") or "-",
            f.get("下一步日期") or "没有日期",
            _clip(f.get("下一步", ""), 50),
            sep="\t",
        )
    blank = sum(1 for _, f in rows if not f.get("状态"))
    print(f"进行中 {len(live)} 行，全表 {len(rows)} 行" + (f"，{blank} 行没填状态" if blank else ""))


def blocks(tok):
    doc = doc_of(tok)
    out, page = [], ""
    while True:
        d = api("GET", f"/docx/v1/documents/{doc}/blocks?page_size=500{page}")
        out += d.get("items", [])
        if not d.get("has_more"):
            return out
        page = "&page_token=" + d["page_token"]


def _text(b):
    for v in b.values():
        if isinstance(v, dict) and "elements" in v:
            return "".join(e.get("text_run", {}).get("content", "") for e in v["elements"])
    return ""


def insert(tok, index, new_blocks):
    """Insert blocks under the page at index. TABLE(...) items are created with nested cells."""
    doc = doc_of(tok)
    plain = []

    def flush():
        nonlocal index
        for i in range(0, len(plain), 40):
            api(
                "POST",
                f"/docx/v1/documents/{doc}/blocks/{doc}/children?document_revision_id=-1",
                {"children": plain[i : i + 40], "index": index},
            )
            index += len(plain[i : i + 40])
            time.sleep(0.4)
        plain.clear()

    for b in new_blocks:
        if "_table" not in b:
            plain.append(b)
            continue
        flush()
        api(
            "POST",
            f"/docx/v1/documents/{doc}/blocks/{doc}/descendant?document_revision_id=-1",
            {"index": index, "children_id": ["tbl"], "descendants": _table_descendants(b["_table"])},
        )
        index += 1
        time.sleep(0.4)
    flush()


def update_block(tok, block_id, elements):
    doc = doc_of(tok)
    api(
        "PATCH",
        f"/docx/v1/documents/{doc}/blocks/{block_id}?document_revision_id=-1",
        {"update_text_elements": {"elements": elements}},
    )


def rewrite(tok, new_blocks):
    doc = doc_of(tok)
    page = api("GET", f"/docx/v1/documents/{doc}/blocks/{doc}")["block"]
    n = len(page.get("children", []))
    if n:
        api(
            "DELETE",
            f"/docx/v1/documents/{doc}/blocks/{doc}/children/batch_delete?document_revision_id=-1",
            {"start_index": 0, "end_index": n},
        )
    insert(tok, 0, new_blocks)


def new_page(parent_tok, title):
    sp = node(parent_tok)["space_id"]
    n = api(
        "POST",
        f"/wiki/v2/spaces/{sp}/nodes",
        {"obj_type": "docx", "node_type": "origin", "parent_node_token": parent_tok, "title": title},
    )["node"]
    return n


def retitle(tok, title):
    sp = node(tok)["space_id"]
    api("POST", f"/wiki/v2/spaces/{sp}/nodes/{tok}/update_title", {"title": title})


USAGE = """usage (flags: --all also walks the archive; --fresh skips the 30-minute cache):
  feishu.py map                            read 地图: where work content is (the main entry; read it first)
  feishu.py plan [YYYY-MM-DD]              调度室: this month's page and this week's Daily page, found by date
  feishu.py start                          read START HERE: the rules of the owner's system
  feishu.py tree [node|root] [depth]       page tree (default: space root, depth 3; archive not opened)
  feishu.py find <word> [word...]          pages whose title holds every word: title, path, last edit, URL
                                           (--planning searches the 调度室 tree instead)
  feishu.py recent [days]                  pages edited in the last N days (default 7), newest first
  feishu.py jobs [word...]                 岗位表: open jobs, one line each; with words, every field of those rows
  feishu.py list <node>                    child pages
  feishu.py read <node>                    plain text
  feishu.py blocks <node>                  block ids, types, text
  feishu.py new <parent_node> <title>      create child page
  feishu.py retitle <node> <title>
  feishu.py insert <node> <index> <blocks.json>
  feishu.py update-block <node> <block_id> <elements.json>
  feishu.py rewrite <node> <blocks.json>"""


def _load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def main(argv):
    if len(argv) < 2:
        print(USAGE)
        return
    cmd = argv[1]
    flags = {a for a in argv[2:] if a.startswith("--")}
    args = [a for a in argv[2:] if not a.startswith("--")]
    # A page may be given as its full link: keep the token only.
    args = [a[len(WIKI) :].split("?")[0] if a.startswith(WIKI) else a for a in args]
    every, fresh, planning = "--all" in flags, "--fresh" in flags, "--planning" in flags
    if cmd == "map":
        print(read(MAP_NODE))
    elif cmd == "start":
        print(read(START_HERE))
    elif cmd == "plan":
        plan(datetime.date.fromisoformat(args[0]) if args else None)
    elif cmd == "tree":
        tree(args[0] if args else "", int(args[1]) if len(args) > 1 else 3, include_archive=every)
    elif cmd == "find":
        find(args, every, fresh, planning)
    elif cmd == "recent":
        recent(float(args[0]) if args else 7, every, fresh, planning)
    elif cmd == "jobs":
        jobs(args)
    elif cmd == "list":
        for n in children(args[0]):
            print(n["node_token"], n["obj_token"], n["title"], WIKI + n["node_token"], sep="\t")
    elif cmd == "read":
        print(read(args[0]))
    elif cmd == "blocks":
        for b in blocks(args[0]):
            print(b["block_id"], b["block_type"], _text(b)[:100], sep="\t")
    elif cmd == "new":
        n = new_page(args[0], args[1])
        print(n["node_token"], n["obj_token"], WIKI + n["node_token"], sep="\t")
    elif cmd == "retitle":
        retitle(args[0], args[1])
        print("ok")
    elif cmd == "insert":
        insert(args[0], int(args[1]), _load(args[2]))
        print("ok")
    elif cmd == "update-block":
        update_block(args[0], args[1], _load(args[2]))
        print("ok")
    elif cmd == "rewrite":
        rewrite(args[0], _load(args[1]))
        print("ok")
    else:
        print(USAGE)


if __name__ == "__main__":
    main(sys.argv)
