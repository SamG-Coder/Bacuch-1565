"""domyluj.py PAGE : homes and rooms to domy.json, and what found no place"""
import os,sys,json,subprocess
K=os.environ['K']; sys.argv=[sys.argv[0]]+sys.argv[1:]
sys.path.insert(0,'tools/look'); import threading,functools,http.server
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=os.getcwd()+'/..')); threading.Thread(target=srv.serve_forever,daemon=True).start()
js=sys.argv[2]
json.dump(dict(steps=[dict(viewport=[600,400,1],url='?pause=1&hud=0',label='D',eval=js)],minutes=10),open(K+'/d.json','w'))
r=subprocess.run(['node','tools/shot.mjs',f'http://localhost:{srv.server_address[1]}/bohemia/'+sys.argv[1],K+'/d.json',K],capture_output=True,text=True).stdout
for l in r.splitlines():
    if l.startswith('D '): print(l[2:])
