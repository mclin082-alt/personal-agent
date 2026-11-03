"""Local experiment inference proxy: credentials stay here; hard request budget configurable per attempt."""
import json,os,subprocess,threading,urllib.request,urllib.error
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from pathlib import Path
root=Path(__file__).resolve().parents[2];e=root/'docs/delivery/evidence/hermes-reuse'/'playground';e.mkdir(parents=True,exist_ok=True)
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
limit=50
catalog=set()
def load_models():
 global catalog
 req=urllib.request.Request('https://dashscope.aliyuncs.com/compatible-mode/v1/models',headers={'Authorization':'Bearer '+key})
 with urllib.request.urlopen(req,timeout=30) as res:
  data=json.load(res)
 catalog={row['id'] for row in data.get('data',[]) if isinstance(row,dict) and isinstance(row.get('id'),str)}
 return data

lock=threading.Lock();count=json.loads((e/'count.json').read_text()) if (e/'count.json').exists() else 0
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  if self.path in ('/v1/models','/models'):
   try: data=load_models()
   except urllib.error.HTTPError as ex:
    self.send_response(ex.code);self.end_headers();self.wfile.write(ex.read());return
   except Exception:
    self.send_error(502,'Model catalog unavailable');return
  elif self.path in ('/','/health'):
   data={'count':count,'limit':limit}
  else:
   self.send_error(404);return
  body=json.dumps(data).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
 def do_POST(self):
  global count
  if self.path!='/v1/chat/completions':
   self.send_error(404);return
  body=self.rfile.read(int(self.headers.get('Content-Length',0)));data=json.loads(body)
  if not catalog:
   try:load_models()
   except Exception:
    self.send_error(502,'Model catalog unavailable');return
  with lock:
   if count>=limit or data.get('model') not in catalog:
    self.send_response(429);self.end_headers();self.wfile.write(b'{"error":{"message":"experiment budget or model denied"}}');return
   count+=1;n=count;(e/'count.json').write_text(json.dumps(count))
  req=urllib.request.Request('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',data=body,headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'})
  try:
   res=urllib.request.urlopen(req,timeout=100);out=res.read();status=res.status;ctype=res.headers.get('Content-Type','application/json')
  except urllib.error.HTTPError as ex: out=ex.read();status=ex.code;ctype='application/json'
  self.send_response(status);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(out)));self.end_headers();self.wfile.write(out)
  (e/f'request-{n}.json').write_text(json.dumps({'status':status,'model':data['model'],'stream':data.get('stream',False)}));print('request',n,'status',status,flush=True)
print('MODEL_PROXY_READY 9148',flush=True);ThreadingHTTPServer(('127.0.0.1',9148),Handler).serve_forever()
