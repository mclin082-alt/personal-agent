"""Local test-only Google Calendar OAuth. Tokens stay outside Hermes tenant mounts."""
import argparse,base64,hashlib,hmac,json,os,secrets,threading,time,urllib.parse,urllib.request
from http.server import BaseHTTPRequestHandler,HTTPServer
from pathlib import Path
SCOPES=('https://www.googleapis.com/auth/calendar.calendarlist.readonly','https://www.googleapis.com/auth/calendar.events.readonly')
ROOT=Path(__file__).resolve().parents[2]
VAULT=ROOT/'secrets/hermes-google-calendar/a'
AUTH='https://accounts.google.com/o/oauth2/v2/auth'
TOKEN='https://oauth2.googleapis.com/token'
REDIRECT='http://127.0.0.1:9160/oauth/callback'
def save_private(path,data):
 path.parent.mkdir(parents=True,exist_ok=True,mode=0o700);path.parent.chmod(0o700)
 fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600)
 with os.fdopen(fd,'w') as f:json.dump(data,f)
 path.chmod(0o600)
def load_client(path):
 d=json.loads(path.read_text());c=d.get('installed')
 if not isinstance(c,dict) or not c.get('client_id','').endswith('.apps.googleusercontent.com') or not c.get('client_secret'):
  raise ValueError('A Google Desktop OAuth client JSON is required')
 return c
def form_post(url,data):
 req=urllib.request.Request(url,data=urllib.parse.urlencode(data).encode(),headers={'Content-Type':'application/x-www-form-urlencoded'})
 with urllib.request.urlopen(req,timeout=25) as res:return json.loads(res.read())
def auth_params(client,state,verifier):
 challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
 return {'client_id':client['client_id'],'redirect_uri':REDIRECT,'response_type':'code','scope':' '.join(SCOPES),'state':state,'code_challenge':challenge,'code_challenge_method':'S256','access_type':'offline','prompt':'consent','include_granted_scopes':'false'}
def valid_callback(query,state,expires,used):
 q=urllib.parse.parse_qs(query,keep_blank_values=True)
 if used or time.monotonic()>expires or set(q)-{'state','iss','code','scope','authuser','prompt'}:return None
 if 'iss' in q and q['iss']!=['https://accounts.google.com']:return None
 if len(q.get('state',[]))!=1 or len(q.get('code',[]))!=1:return None
 if not hmac.compare_digest(q['state'][0],state) or not q['code'][0]:return None
 return q['code'][0]
def accept_token(data):
 granted=set(str(data.get('scope','')).split())
 if granted!=set(SCOPES) or not data.get('access_token'):raise ValueError('Granted scopes differ from the requested Calendar read-only scopes')
 return data|{'expires_at':time.time()+int(data.get('expires_in',3600))}
def start(client_path):
 c=load_client(client_path);save_private(VAULT/'client.json',{'installed':c})
 state=secrets.token_urlsafe(32);verifier=secrets.token_urlsafe(64);expires=time.monotonic()+600;used=False
 url=AUTH+'?'+urllib.parse.urlencode(auth_params(c,state,verifier))
 save_private(VAULT/'authorize.json',{'url':url})
 class Handler(BaseHTTPRequestHandler):
  def log_message(self,*a):pass
  def page(self,status,text):
   out=('<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Calendar connection</title><p>'+text+'</p>').encode()
   self.send_response(status);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'");self.end_headers();self.wfile.write(out)
  def do_GET(self):
   nonlocal used
   parsed=urllib.parse.urlsplit(self.path)
   if self.headers.get('Host')!='127.0.0.1:9160':self.page(400,'Invalid host');return
   if parsed.path=='/':self.page(200,'等待本人在 Google 页面确认 Calendar 只读授权。');return
   if parsed.path!='/oauth/callback':self.page(404,'Not found');return
   code=valid_callback(parsed.query,state,expires,used)
   if code is None:self.page(400,'授权已过期、取消或校验失败，请重新发起。');return
   used=True
   try:
    data=form_post(TOKEN,{'client_id':c['client_id'],'client_secret':c['client_secret'],'code':code,'code_verifier':verifier,'redirect_uri':REDIRECT,'grant_type':'authorization_code'})
    save_private(VAULT/'token.json',accept_token(data))
   except Exception:
    self.page(400,'授权交换失败，未建立连接。');print('OAUTH_EXCHANGE_FAILED (details suppressed)',flush=True);return
   self.page(200,'Calendar 只读连接已保存。可以返回 Codex；无需复制任何验证码或 token。');print('CALENDAR_AUTHORIZED_READONLY',flush=True)
 print('OAuth loopback callback ready on 127.0.0.1:9160; authorization URL saved privately',flush=True)
 HTTPServer(('127.0.0.1',9160),Handler).serve_forever()
def credentials():
 data=json.loads((VAULT/'token.json').read_text());c=load_client(VAULT/'client.json')
 if time.time()>data.get('expires_at',0)-60:
  if not data.get('refresh_token'):raise ValueError('Reconnection required')
  refreshed=form_post(TOKEN,{'client_id':c['client_id'],'client_secret':c['client_secret'],'refresh_token':data['refresh_token'],'grant_type':'refresh_token'})
  refreshed.setdefault('scope',' '.join(SCOPES));data=accept_token(data|refreshed);save_private(VAULT/'token.json',data)
 return data['access_token']
def fetch_calendars():
 # Deliberately no write API: metadata only; never dump calendar/event details into logs.
 req=urllib.request.Request('https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=10',headers={'Authorization':'Bearer '+credentials()})
 with urllib.request.urlopen(req,timeout=25) as res:d=json.loads(res.read())
 return {'items':[{k:v for k,v in item.items() if k in ('id','summary','primary','timeZone')} for item in d.get('items',[])]}
def readonly_server(address=('127.0.0.1',9161),bridge_key=None):
 if bridge_key is None:
  key_path=VAULT/'bridge-key.json'
  if not key_path.exists():save_private(key_path,{'key':secrets.token_urlsafe(32)})
  bridge_key=json.loads(key_path.read_text())['key']
 class Handler(BaseHTTPRequestHandler):
  def log_message(self,*a):pass
  def answer(self,status,data):
   out=json.dumps(data).encode();self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(out)));self.end_headers();self.wfile.write(out)
  def do_POST(self):self.answer(405,{'error':'read_only'})
  def do_PUT(self):self.answer(405,{'error':'read_only'})
  def do_PATCH(self):self.answer(405,{'error':'read_only'})
  def do_DELETE(self):self.answer(405,{'error':'read_only'})
  def do_GET(self):
   auth=self.headers.get('Authorization','')
   if not hmac.compare_digest(auth,'Bearer '+bridge_key):self.answer(401,{'error':'unauthorized'});return
   if self.path!='/calendars':self.answer(404,{'error':'not_found'});return
   if not (VAULT/'token.json').exists():self.answer(409,{'error':'not_connected'});return
   try:self.answer(200,fetch_calendars())
   except Exception:self.answer(502,{'error':'calendar_read_failed'})
 return HTTPServer(address,Handler)
def serve_readonly():
 print('Read-only Calendar bridge ready on 127.0.0.1:9161; local credential kept private',flush=True)
 readonly_server().serve_forever()
def selftest():
 from tempfile import TemporaryDirectory
 v='a'*64;s='synthetic-state';p=auth_params({'client_id':'test.apps.googleusercontent.com'},s,v)
 assert set(p['scope'].split())==set(SCOPES) and p['code_challenge_method']=='S256'
 q=urllib.parse.urlencode({'state':s,'code':'synthetic-code'})
 assert valid_callback(q,s,time.monotonic()+60,False)=='synthetic-code'
 assert valid_callback(q+'&iss=https%3A%2F%2Faccounts.google.com',s,time.monotonic()+60,False)=='synthetic-code'
 assert valid_callback(q+'&iss=https%3A%2F%2Fevil.invalid',s,time.monotonic()+60,False) is None
 for args in [(q,'wrong',time.monotonic()+60,False),(q,s,time.monotonic()-1,False),(q,s,time.monotonic()+60,True),(q+'&code=second',s,time.monotonic()+60,False)]:assert valid_callback(*args) is None
 try:accept_token({'scope':'https://www.googleapis.com/auth/calendar','access_token':'synthetic'})
 except ValueError:pass
 else:raise AssertionError('Broad scope was accepted')
 with TemporaryDirectory() as t:
  path=Path(t)/'token.json';save_private(path,{'synthetic':True});assert path.stat().st_mode&0o777==0o600
 server=readonly_server(('127.0.0.1',0),'synthetic-key');thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
 base='http://127.0.0.1:'+str(server.server_port)
 try:
  for method,expected in [('GET',401),('POST',405),('PUT',405),('PATCH',405),('DELETE',405)]:
   try:urllib.request.urlopen(urllib.request.Request(base+'/calendars',method=method),timeout=3)
   except urllib.error.HTTPError as ex:assert ex.code==expected
   else:raise AssertionError('request unexpectedly accepted')
 finally:server.shutdown();server.server_close()
 print('PASS OAuth PKCE, HTTP auth/write-method rejection, exact read-only scopes, state/expiry/replay/duplicate rejection, private file mode; no real Google call')
if __name__=='__main__':
 p=argparse.ArgumentParser();g=p.add_mutually_exclusive_group(required=True);g.add_argument('--client-json',type=Path);g.add_argument('--serve-readonly',action='store_true');g.add_argument('--self-test',action='store_true');g.add_argument('--read-calendars',action='store_true');a=p.parse_args()
 if a.self_test:selftest()
 elif a.serve_readonly:serve_readonly()
 elif a.read_calendars:print(json.dumps({'readonly_calendar_list_ok':True,'calendar_count':len(fetch_calendars()['items'])}))
 else:start(a.client_json)
