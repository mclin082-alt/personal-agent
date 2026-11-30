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


def tree(tok, depth=3, indent=0):
    for n in children(tok):
        print("  " * indent + n["title"], n["node_token"], sep="\t")
        if depth > 1 and n.get("has_child"):
            tree(n["node_token"], depth - 1, indent + 1)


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


USAGE = """usage:
  feishu.py tree <node> [depth]            page tree (default depth 3)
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
    cmd, args = argv[1], argv[2:]
    if cmd == "tree":
        tree(args[0], int(args[1]) if len(args) > 1 else 3)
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
