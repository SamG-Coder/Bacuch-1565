import sys,os; sys.argv=['x']+sys.argv[1:]
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,ROOT+'/tools/look'); os.environ['CLOUDS']='1'; os.environ['DPR']='1'
import pohlady as P,threading,functools,http.server
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT+'/..')); P.PORT=srv.server_address[1]; threading.Thread(target=srv.serve_forever,daemon=True).start(); P.W,P.H=1512,850
page,out=sys.argv[1:3]; st=[dict(label='go '+k,eval=P.go(k),shot=k) for k in ('smrecina','zmiesany','smrek2','mix2')]; P.run(page,out,st); print('ok')
