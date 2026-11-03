"""Fixed-upstream relay for internal tenant networks; contains no provider credentials."""
import urllib.request,urllib.error,socket,threading,fcntl,struct
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):self.forward()
 def do_POST(self):self.forward()
 def forward(self):
  if self.path not in ('/v1/chat/completions','/v1/models','/models'):
   self.send_error(404);return
  body=self.rfile.read(int(self.headers.get('Content-Length',0))) if self.command=='POST' else None
  req=urllib.request.Request('http://host.docker.internal:9131'+self.path,data=body,method=self.command,headers={'Content-Type':'application/json'})
  try:res=urllib.request.urlopen(req,timeout=110)
  except urllib.error.HTTPError as ex:res=ex
  out=res.read();self.send_response(res.status);self.send_header('Content-Type',res.headers.get('Content-Type','application/json'));self.send_header('Content-Length',str(len(out)));self.end_headers();self.wfile.write(out)
class EdgeHandler(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):self.forward()
 def do_POST(self):self.forward()
 def forward(self):
  body=self.rfile.read(int(self.headers.get('Content-Length',0))) if self.command=='POST' else None
  headers={k:v for k,v in self.headers.items() if k.lower() in ('authorization','content-type','x-hermes-session-key','x-hermes-session-id','idempotency-key')}
  req=urllib.request.Request(self.server.target+self.path,data=body,method=self.command,headers=headers)
  try:res=urllib.request.urlopen(req,timeout=180)
  except urllib.error.HTTPError as ex:res=ex
  out=res.read();self.send_response(res.status);self.send_header('Content-Type',res.headers.get('Content-Type','application/json'));self.send_header('Content-Length',str(len(out)));self.end_headers();self.wfile.write(out)
class CalendarHandler(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_POST(self):self.send_error(405)
 def do_PUT(self):self.send_error(405)
 def do_PATCH(self):self.send_error(405)
 def do_DELETE(self):self.send_error(405)
 def do_GET(self):
  if self.path!='/calendars':self.send_error(404);return
  req=urllib.request.Request('http://host.docker.internal:9161/calendars',headers={'Authorization':self.headers.get('Authorization','')})
  try:res=urllib.request.urlopen(req,timeout=35)
  except urllib.error.HTTPError as ex:res=ex
  out=res.read();self.send_response(res.status);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(out)));self.end_headers();self.wfile.write(out)
calendar_server=ThreadingHTTPServer(('0.0.0.0',9161),CalendarHandler)
threading.Thread(target=calendar_server.serve_forever,daemon=True).start()
default_iface=next(line.split()[0] for line in open('/proc/net/route').read().splitlines()[1:] if line.split()[1]=='00000000')
with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as probe:
 edge_ip=socket.inet_ntoa(fcntl.ioctl(probe.fileno(),0x8915,struct.pack('256s',default_iface.encode()[:15]))[20:24])
for port,target in [(9152,'http://hermes-e05-a:8642'),(9153,'http://hermes-e05-b:8642')]:
 server=ThreadingHTTPServer((edge_ip,port),EdgeHandler);server.target=target
 threading.Thread(target=server.serve_forever,daemon=True).start()
print('MODEL_RELAY_AND_EDGE_READY',flush=True);ThreadingHTTPServer(('0.0.0.0',9131),Handler).serve_forever()
