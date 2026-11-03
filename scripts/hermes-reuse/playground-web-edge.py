"""Loopback-only host exposure of the tenant dashboard; no provider credentials."""
import socketserver,socket,threading
class Relay(socketserver.BaseRequestHandler):
 def handle(self):
  try: upstream=socket.create_connection(('127.0.0.1',9119),timeout=10)
  except OSError:return
  upstream.settimeout(None)
  def pump(src,dst):
   try:
    while True:
     data=src.recv(65536)
     if not data:break
     dst.sendall(data)
   except OSError:pass
   finally:
    try:dst.shutdown(socket.SHUT_WR)
    except OSError:pass
  t=threading.Thread(target=pump,args=(self.request,upstream),daemon=True);t.start()
  pump(upstream,self.request);t.join();upstream.close()
class Server(socketserver.ThreadingTCPServer):
 allow_reuse_address=True
 daemon_threads=True
Server(('0.0.0.0',9149),Relay).serve_forever()
