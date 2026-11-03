"""Exercise unmodified LIA APIs using isolated synthetic accounts.

Secrets and cookies remain in ignored private state. Evidence contains only
test descriptions, status codes and synthetic business data. No provider is mocked.
"""

import html
import base64
import fcntl
import http.cookiejar
import json
import re
import secrets
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CHECKOUT = ROOT / "work/LIA-Assistant"
STATE = CHECKOUT / ".local-spike/accounts.json"
EVIDENCE = ROOT / "docs/delivery/evidence/lia-reuse/api-checks.json"
BASE = "http://localhost:3090/api/v1"


def record(name, passed, **facts):
    result = {"check": name, "passed": bool(passed), "at": datetime.now(UTC).isoformat(), **facts}
    with EVIDENCE.with_suffix(".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        report = json.loads(EVIDENCE.read_text()) if EVIDENCE.exists() else []
        report.append(result)
        temporary = EVIDENCE.with_suffix(".tmp")
        temporary.write_text(json.dumps(report, ensure_ascii=False, indent=2))
        temporary.replace(EVIDENCE)
    print(json.dumps(result, ensure_ascii=False), flush=True)


class Client:
    def __init__(self, label):
        self.label = label
        self.jar = http.cookiejar.MozillaCookieJar(str(CHECKOUT / f".local-spike/cookies-{label}.txt"))
        if Path(self.jar.filename).exists():
            self.jar.load(ignore_discard=True, ignore_expires=True)
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def request(self, method, path, data=None, content_type="application/json"):
        payload = data if isinstance(data, bytes) else json.dumps(data).encode() if data is not None else None
        req = urllib.request.Request(BASE + path, data=payload, method=method,
            headers={"Content-Type": content_type, "Origin": "http://localhost:3090", "Accept-Language": "zh"})
        try:
            response = self.opener.open(req, timeout=65)
        except urllib.error.HTTPError as error:
            response = error
        body = response.read().decode(errors="replace")
        self.jar.save(ignore_discard=True, ignore_expires=True)
        Path(self.jar.filename).chmod(0o600)
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            parsed = {"text": body}
        return response.code, parsed


def persist(state):
    STATE.write_text(json.dumps(state))
    STATE.chmod(0o600)


def login(client, account):
    status, body = client.request("POST", "/auth/login", {"email": account["email"], "password": account["password"]})
    record(f"{client.label}: login", status == 200, status=status)
    assert status == 200, "Login failed; response retained only locally."
    return body


def setup():
    state = json.loads(STATE.read_text()) if STATE.exists() else {
        label: {"email": f"lia-spike-{label.lower()}@example.org", "password": "AZ19!!" + secrets.token_hex(16)}
        for label in ("admin", "A", "B")}
    persist(state)
    admin_account = state["admin"]
    result = subprocess.run(["docker", "exec", "-i", "personal-agent-lia-api", "python", "-m", "scripts.data.create_admin",
                             "--email", admin_account["email"], "--name", "Local Spike Admin"],
                            input=admin_account["password"] + "\n", text=True, capture_output=True)
    record("admin bootstrap via upstream operator command", result.returncode == 0, exit_code=result.returncode)
    assert result.returncode == 0
    admin = Client("admin")
    login(admin, admin_account)
    for label in ("A", "B"):
        account = state[label]
        client = Client(label)
        status, body = client.request("POST", "/auth/register", {"email": account["email"], "password": account["password"], "full_name": f"Synthetic {label}", "language": "zh-CN", "timezone": "Asia/Shanghai"})
        errors = [{"loc": error.get("loc"), "type": error.get("type"), "msg": error.get("msg")} for error in body.get("detail", []) if isinstance(error, dict)] if isinstance(body.get("detail"), list) else []
        record(f"{label}: registration", status == 201, status=status, validation_errors=errors)
        assert status == 201
        account["id"] = body["user"]["id"]
        persist(state)
        status, _ = client.request("GET", "/memories")
        record(f"{label}: inactive account denied", status == 403, status=status)
        with urllib.request.urlopen("http://127.0.0.1:8026", timeout=5) as response:
            mails = json.load(response)
        candidates = [mail for mail in mails if mail["recipient"] == account["email"]]
        token = next((match.group(1) for mail in reversed(candidates)
                      if (match := re.search(r"[?&]token=([^\s\"<>]+)", html.unescape(mail["body"])))), None)
        assert token, "Verification message absent from private synthetic mail capture."
        status, _ = client.request("POST", "/auth/verify-email?" + urllib.parse.urlencode({"token": urllib.parse.unquote(token)}))
        record(f"{label}: email verification through local capture", status == 200, status=status)
        status, _ = admin.request("PATCH", f"/users/admin/{account['id']}/activation", {"is_active": True})
        record(f"{label}: upstream admin activation", status == 200, status=status)
        login(client, account)
    persist(state)


def resources():
    state = json.loads(STATE.read_text())
    a, b, anon = Client("A"), Client("B"), Client("anonymous")
    login(a, state["A"])
    login(b, state["B"])
    memory = {"content": "我喜欢无糖拿铁，测试标记 LIA-G4-A。", "category": "preference"}
    status, body = a.request("POST", "/memories", memory)
    record("A: persist preference through memory management API", status == 201, status=status)
    if status == 201:
        state["memory_id"] = body["id"]
    status, body = a.request("POST", "/workboard/tickets", {"title": "高数第4章作业 LIA-G3-A", "description": "提交 PDF；此任务由验收脚本显式录入，未证明自然语言理解。", "due_at": "2026-10-30T15:59:00Z", "assignee": "me"})
    record("A: persist synthetic assignment via task API", status == 201, status=status)
    if status == 201:
        state["ticket_id"] = body["id"]
    persist(state)
    targets = []
    if state.get("memory_id"):
        targets.append(("memory", f"/memories/{state['memory_id']}", {"content": "不应成功的修改"}))
    if state.get("ticket_id"):
        targets.append(("task", f"/workboard/tickets/{state['ticket_id']}", {"title": "不应成功的修改"}))
    for kind, path, change in targets:
        for client in (b, anon):
            for method, payload in (("GET", None), ("PATCH", change), ("DELETE", None)):
                status, _ = client.request(method, path, payload)
                record(f"{client.label}: reject {method} A {kind}", status in (401, 403, 404), status=status)
    if state.get("memory_id"):
        path = f"/memories/{state['memory_id']}"
        status, body = a.request("PATCH", path, {"content": "我改为喜欢燕麦拿铁，测试标记 LIA-G4-A。"})
        record("A: modify stored preference", status == 200 and "燕麦" in body.get("content", ""), status=status)
    status, body = b.request("GET", "/memories")
    record("B: memory list excludes A marker", status == 200 and "LIA-G4-A" not in json.dumps(body), status=status)
    if state.get("ticket_id"):
        status, _ = b.request("POST", "/workboard/tickets", {"title": "forged-owner", "owner_user_id": state["A"]["id"]})
        record("B: refuse forged task owner field", status in (400, 403, 422), status=status)
    for path in ("/connectors", "/conversations/me/messages", "/agents/runs/active"):
        status, _ = anon.request("GET", path)
        record(f"anonymous: reject {path}", status in (401, 403), status=status)
    status, _ = b.request("POST", "/agents/chat/stream", {"message": "forged-owner probe", "user_id": state["A"]["id"], "session_id": "synthetic-forged"})
    record("B: refuse forged chat owner before model call", status == 403, status=status)
    boundary = "lia-spike-multipart"
    image = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=")
    payload = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="synthetic.png"\r\nContent-Type: image/png\r\n\r\n'.encode() + image + f'\r\n--{boundary}--\r\n'.encode())
    status, attachment = a.request("POST", "/attachments/upload", payload, f"multipart/form-data; boundary={boundary}")
    record("A: upload synthetic attachment", status == 201, status=status)
    if status == 201:
        state["attachment_id"] = attachment["id"]
        persist(state)
        for client in (b, anon):
            for method in ("GET", "DELETE"):
                status, _ = client.request(method, f"/attachments/{attachment['id']}")
                record(f"{client.label}: reject {method} A attachment", status in (401, 403, 404), status=status)


def schedule():
    state = json.loads(STATE.read_text())
    a, b = Client("A"), Client("B")
    start = datetime.now(UTC)
    state["schedule_at"] = start.isoformat()
    state["reminders"] = []
    for label, offset in (("offline", 120), ("cancelled", 120), ("rescheduled", 120), ("restart", 240)):
        due = start + timedelta(seconds=offset)
        status, body = a.request("POST", "/reminders", {"content": f"LIA-G5-{label}", "original_message": f"测试提醒 {label}", "trigger_at": due.isoformat()})
        record(f"A: schedule {label}", status == 201, status=status)
        if status != 201:
            continue
        reminder = {"label": label, "id": body["id"], "trigger_at": body["trigger_at"]}
        state["reminders"].append(reminder)
        for method, data in (("PATCH", {"content": "不应成功的修改"}), ("DELETE", None)):
            status, _ = b.request(method, f"/reminders/{body['id']}", data)
            record(f"B: reject {method} A reminder {label}", status in (403, 404), status=status)
        if label == "cancelled":
            status, _ = a.request("DELETE", f"/reminders/{body['id']}")
            record("A: cancel reminder", status in (200, 204), status=status)
        elif label == "rescheduled":
            new_due = start + timedelta(seconds=240)
            status, changed = a.request("PATCH", f"/reminders/{body['id']}", {"trigger_at": new_due.isoformat(), "content": "LIA-G5-rescheduled-updated"})
            record("A: postpone reminder and change text", status == 200 and changed.get("content") == "LIA-G5-rescheduled-updated", status=status)
            reminder["trigger_at"] = changed.get("trigger_at")
    persist(state)


def verify():
    state = json.loads(STATE.read_text())
    a, b = Client("A"), Client("B")
    for label in ("A", "B"):
        status, body = Client(label).request("GET", "/auth/me")
        record(f"{label}: session and stable identity survive restart", status == 200 and body.get("id") == state[label]["id"], status=status)
    if state.get("ticket_id"):
        status, body = a.request("GET", f"/workboard/tickets/{state['ticket_id']}")
        record("A: assignment survives restart", status == 200 and body.get("ticket", {}).get("title") == "高数第4章作业 LIA-G3-A", status=status)
    if state.get("memory_id"):
        path = f"/memories/{state['memory_id']}"
        status, body = a.request("GET", path)
        record("A: changed memory survives restart", status == 200 and "燕麦" in body.get("content", ""), status=status)
    status, body = a.request("GET", "/conversations/me/messages?limit=100")
    messages = body.get("messages", [])
    record("A: read notification archive", status == 200, status=status)
    for reminder in state.get("reminders", []):
        hits = [m for m in messages if f"LIA-G5-{reminder['label']}" in str(m.get("content", ""))]
        if reminder["label"] == "cancelled":
            record("cancelled reminder absent from archive", not hits, count=len(hits))
        else:
            lag = None
            if len(hits) == 1:
                lag = (datetime.fromisoformat(hits[0]["created_at"].replace("Z", "+00:00")) - datetime.fromisoformat(reminder["trigger_at"].replace("Z", "+00:00"))).total_seconds()
            record(f"{reminder['label']}: one archived reminder within 60 seconds", len(hits) == 1 and lag is not None and 0 <= lag <= 60, count=len(hits), lag_seconds=lag)
    status, body = b.request("GET", "/conversations/me/messages?limit=100")
    record("B: A reminders absent from history", status in (200, 404) and "LIA-G5-" not in json.dumps(body), status=status,
           note="404 means this synthetic account has no conversation; 200 must exclude A markers.")


def observe_offline():
    state = json.loads(STATE.read_text())
    due = datetime.fromisoformat(next(r for r in state["reminders"] if r["label"] == "offline")["trigger_at"].replace("Z", "+00:00"))
    deadline = due + timedelta(seconds=60)
    while datetime.now(UTC) <= deadline:
        status, body = Client("A").request("GET", "/conversations/me/messages?limit=100")
        hits = [m for m in body.get("messages", []) if "LIA-G5-offline" in str(m.get("content", ""))]
        if hits:
            record("closed-page reminder archived by background scheduler", len(hits) == 1, count=len(hits))
            return
        time.sleep(5)
    record("closed-page reminder archived by background scheduler", False, count=0)
    raise SystemExit(1)


def cleanup_check():
    state = json.loads(STATE.read_text())
    a = Client("A")
    if state.get("memory_id"):
        path = f"/memories/{state['memory_id']}"
        status, _ = a.request("DELETE", path)
        record("A: delete test preference", status in (200, 204), status=status)
        status, _ = a.request("GET", path)
        record("A: deleted preference unavailable", status == 404, status=status)
    status, _ = a.request("POST", "/auth/logout")
    record("A: logout", status in (200, 204), status=status)
    status, _ = a.request("GET", "/memories")
    record("A: private data denied after logout", status in (401, 403), status=status)


if __name__ == "__main__":
    {"setup": setup, "resources": resources, "schedule": schedule, "observe-offline": observe_offline, "verify": verify, "cleanup-check": cleanup_check}[sys.argv[1]]()
