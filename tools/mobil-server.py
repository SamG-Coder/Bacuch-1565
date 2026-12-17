"""Serves the game to a phone on the same Wi-Fi.   python3 tools/mobil-server.py [page=index.html]
   With tools/cert/mobil.pem and mobil-key.pem (made by mkcert) it speaks HTTPS on 8443, without them HTTP on 8080. Only the game's own folder is served, only what the page needs. Ctrl+C ends it."""
import http.server, os, socket, ssl, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); page = sys.argv[1] if len(sys.argv) > 1 else 'index.html'; pem, key = R + '/tools/cert/mobil.pem', R + '/tools/cert/mobil-key.pem'
OK = ('/assets/', '/icons/', '/bake/', '/manifest.webmanifest', '/favicon.ico')
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=R, **k)
    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin'); self.send_header('Cross-Origin-Embedder-Policy', 'require-corp'); self.send_header('Cache-Control', 'no-cache'); super().end_headers()
    def do_GET(self):
        p = self.path.split('?')[0]
        if p == '/': self.send_response(302); self.send_header('Location', '/' + page + '?profil=mobil'); self.end_headers(); return
        if '..' in p or not (p == '/' + page or p.startswith(OK)): self.send_error(404); return
        super().do_GET()
    def log_message(self, *a): pass
safe = os.path.exists(pem) and os.path.exists(key); port = 8443 if safe else 8080; s = http.server.ThreadingHTTPServer(('0.0.0.0', port), H)
if safe: c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(pem, key); s.socket = c.wrap_socket(s.socket, server_side=True)
u = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
try: u.connect(('10.255.255.255', 1)); ip = u.getsockname()[0]
except OSError: ip = '127.0.0.1'
print(f"Na mobile otvor:  http{'s' if safe else ''}://{ip}:{port}/"); s.serve_forever()
