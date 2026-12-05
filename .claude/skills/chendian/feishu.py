"""Small Feishu wiki/docx helper for the chendian skill.

Credentials come from FEISHU_APP_ID / FEISHU_APP_SECRET. Never print them.
Run `python3 feishu.py` without arguments for usage.
"""

import json
import os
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


def walk(include_archive=False, fresh=False):
    """Every node of the main-work space as a flat list with "_path" (parent titles).
    Skips the archive unless include_archive. Cached in the temp dir for CACHE_TTL seconds."""
    import tempfile

    cache = os.path.join(tempfile.gettempdir(), f"feishu_walk_{SPACE}_{int(include_archive)}.json")
    if not fresh and os.path.exists(cache) and time.time() - os.path.getmtime(cache) < CACHE_TTL:
        with open(cache, encoding="utf-8") as f:
            return json.load(f)
    out = []

    def go(parent, path):
        for n in _kids(parent):
            n["_path"] = path
            out.append(n)
            if n.get("has_child") and (include_archive or n["node_token"] != ARCHIVE_NODE):
                go(n["node_token"], path + [n["title"]])

    go("", [])
    with open(cache, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    return out


def _line(n):
    when = time.strftime("%Y-%m-%d", time.localtime(int(n.get("obj_edit_time") or 0)))
    where = " › ".join(n["_path"]) or "(top)"
    return "\t".join([n["title"], where, when, WIKI + n["node_token"]])


def find(words, include_archive=False, fresh=False):
    words = [w.lower() for w in words]
    for n in walk(include_archive, fresh):
        if all(w in n["title"].lower() for w in words):
            print(_line(n))


def recent(days=7, include_archive=False, fresh=False):
    since = time.time() - days * 86400
    hits = [n for n in walk(include_archive, fresh) if int(n.get("obj_edit_time") or 0) >= since]
    for n in sorted(hits, key=lambda n: -int(n.get("obj_edit_time") or 0)):
        print(_line(n))


def read(tok):
    return api("GET", f"/docx/v1/documents/{doc_of(tok)}/raw_content")["content"]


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
    doc = doc_of(tok)
    for i in range(0, len(new_blocks), 40):
        api(
            "POST",
            f"/docx/v1/documents/{doc}/blocks/{doc}/children?document_revision_id=-1",
            {"children": new_blocks[i : i + 40], "index": index + i},
        )
        time.sleep(0.4)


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
  feishu.py map                            read 地图, the main-work space's front page (read it first)
  feishu.py tree [node|root] [depth]       page tree (default: space root, depth 3; archive not opened)
  feishu.py find <word> [word...]          pages whose title holds every word: title, path, last edit, URL
  feishu.py recent [days]                  pages edited in the last N days (default 7), newest first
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
    every, fresh = "--all" in flags, "--fresh" in flags
    if cmd == "map":
        print(read(MAP_NODE))
    elif cmd == "tree":
        tree(args[0] if args else "", int(args[1]) if len(args) > 1 else 3, include_archive=every)
    elif cmd == "find":
        find(args, every, fresh)
    elif cmd == "recent":
        recent(float(args[0]) if args else 7, every, fresh)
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
