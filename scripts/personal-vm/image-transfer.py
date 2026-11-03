"""Temporary private-VPC transfer of the unmodified public runtime image; no credentials."""
from http.server import HTTPServer, BaseHTTPRequestHandler
from pathlib import Path
import shutil
import socket
import time

image = Path('/root/personal-agent-chat/scripts/personal-vm/private/runtime-image.tar.gz')

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.client_address[0] != '172.18.188.161' or self.path != '/runtime-image.tar.gz':
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Length', str(image.stat().st_size))
        self.end_headers()
        with image.open('rb') as source:
            shutil.copyfileobj(source, self.wfile)

    def log_message(self, *_):
        pass

server = HTTPServer(('172.17.74.70', 18444), Handler)
server.timeout = 5
deadline = time.monotonic() + 600
while time.monotonic() < deadline:
    server.handle_request()
