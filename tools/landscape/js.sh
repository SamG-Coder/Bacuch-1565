# js.sh PAGE QUERY VIEW 'JS expression (after the view is set)' : prints the value
cd "$(dirname "$0")/../.."
python3 - "$@" <<'P'
import os,sys,json,subprocess,threading,functools,http.server
K=os.environ['K']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=os.getcwd()+'/..')); threading.Thread(target=srv.serve_forever,daemon=True).start()
v=sys.argv[3].split(',')
num=lambda a,i:'SK.land.height(%s,%s)+%s'%(a[0],a[2],a[1][1:]) if a[i][0]=='g' else a[i]
p='['+','.join(num(v[:3],i) for i in range(3))+']'; t='['+','.join(num(v[3:6],i) for i in range(3))+']'
js="(async()=>{await __sk.view(%s,%s,%s,'15.23');__sk.advance(30);return JSON.stringify(await (async()=>{%s})())})()"%(p,t,v[6],sys.argv[4])
json.dump(dict(steps=[dict(viewport=[1512,786,2],url='?pause=1&hud=0&'+sys.argv[2],label='D',eval=js)],minutes=10),open(K+'/d.json','w'))
r=subprocess.run(['node','tools/shot.mjs',f'http://localhost:{srv.server_address[1]}/bohemia/'+sys.argv[1],K+'/d.json',K],capture_output=True,text=True).stdout
for l in r.splitlines():
    if l.startswith('D ') or 'rror' in l: print(l[:6000].replace('\\"','"').replace('\\\\n','\n'))
P
