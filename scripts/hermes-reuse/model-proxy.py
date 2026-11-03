"""Local experiment inference proxy: credentials stay here; hard request budget configurable per attempt."""
import json,os,subprocess,threading,urllib.request,urllib.error
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from pathlib import Path
root=Path(__file__).resolve().parents[2];e=root/'docs/delivery/evidence/hermes-reuse'/os.environ.get('HERMES_ATTEMPT','e03');e.mkdir(parents=True,exist_ok=True)
source="""import asyncio,json
from sqlalchemy import select
from src.infrastructure.database.session import AsyncSessionLocal
from src.domains.llm_config.models import ProviderApiKey
from src.core.security.utils import decrypt_data
async def main():
 async with AsyncSessionLocal() as db:
  row=await db.scalar(select(ProviderApiKey).where(ProviderApiKey.provider=='qwen'))
  print('PRIVATE:'+json.dumps({'key':decrypt_data(row.encrypted_key)}))
asyncio.run(main())
"""
r=subprocess.run(['docker','exec','personal-agent-lia-api','python','-c',source],capture_output=True,text=True,check=True)
key=json.loads(next(x for x in r.stdout.splitlines() if x.startswith('PRIVATE:')).split(':',1)[1])['key'];r=None
limit=int(os.environ.get('HERMES_REQUEST_LIMIT','20'))
lock=threading.Lock();count=json.loads((e/'count.json').read_text()) if (e/'count.json').exists() else 0
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  body=json.dumps({'count':count,'limit':limit}).encode();self.send_response(200);self.end_headers();self.wfile.write(body)
 def do_POST(self):
  global count
  body=self.rfile.read(int(self.headers.get('Content-Length',0)));data=json.loads(body)
  with lock:
   if count>=limit or data.get('model')!='qwen3.8-flash':
    self.send_response(429);self.end_headers();self.wfile.write(b'{"error":{"message":"experiment budget or model denied"}}');return
   count+=1;n=count;(e/'count.json').write_text(json.dumps(count))
  req=urllib.request.Request('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',data=body,headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'})
  try:
   res=urllib.request.urlopen(req,timeout=100);out=res.read();status=res.status;ctype=res.headers.get('Content-Type','application/json')
  except urllib.error.HTTPError as ex: out=ex.read();status=ex.code;ctype='application/json'
  self.send_response(status);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(out)));self.end_headers();self.wfile.write(out)
  (e/f'request-{n}.json').write_text(json.dumps({'status':status,'model':data['model'],'stream':data.get('stream',False)}));print('request',n,'status',status,flush=True)
print('MODEL_PROXY_READY 9131',flush=True);ThreadingHTTPServer(('127.0.0.1',9131),Handler).serve_forever()
