"""Concurrent same-key synthetic submissions against upstream API; compare real results."""
import concurrent.futures,json,time,urllib.request,urllib.error
from pathlib import Path
r=Path(__file__).resolve().parents[2];e=r/'docs/delivery/evidence/hermes-reuse/e04'
key=next(x.split('=',1)[1] for x in (r/'work/hermes-state/e03/.env').read_text().splitlines() if x.startswith('API_SERVER_KEY='))
prompt='请实际创建文件 /Users/lll/Desktop/personal-agent/work/hermes-state/e03/workspace/H04-idempotency.txt，内容精确为 H04-IDEMPOTENCY-OK，然后简短报告。'
body=json.dumps({'model':'hermes-agent','messages':[{'role':'user','content':prompt}],'stream':False}).encode()
headers={'Authorization':'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'H04-idempotency-1','X-Hermes-Session-Key':'H04-idempotency-session'}
def send(payload=body):
 req=urllib.request.Request('http://127.0.0.1:9132/v1/chat/completions',data=payload,headers=headers)
 try:
  with urllib.request.urlopen(req,timeout=120) as res:return {'status':res.status,'body':json.loads(res.read())}
 except urllib.error.HTTPError as ex:return {'status':ex.code,'body':json.loads(ex.read())}
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:send(),range(2)))
results.append(send())
(e/'idempotency.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
print(json.dumps(results,ensure_ascii=False))
f=r/'work/hermes-state/e03/workspace/H04-idempotency.txt';assert f.read_text().strip()=='H04-IDEMPOTENCY-OK'
assert all(x['status']==200 for x in results)
assert all(x['body']['choices']==results[0]['body']['choices'] for x in results)
import sqlite3
c=sqlite3.connect(r/'work/hermes-state/e03/state.db')
assert c.execute("select count(*) from session_admissions where request_id like '%H04-idempotency-1'").fetchone()[0]==1
print('PASS: concurrent same-key and later replay same terminal choices and one durable admission, file exists')
