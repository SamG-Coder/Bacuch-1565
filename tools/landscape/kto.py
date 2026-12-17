"""kto.py PAGE QUERY VIEW : what each part really costs, by leaving it out (ms per frame)"""
import os,sys,json,subprocess,threading,functools,http.server
K=os.environ['K']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=os.getcwd()+'/..')); threading.Thread(target=srv.serve_forever,daemon=True).start()
v=sys.argv[3].split(',')
def num(a,i): return 'SK.land.height(%s,%s)+%s'%(a[0],a[2],a[1][1:]) if a[i][0]=='g' else a[i]
p='['+','.join(num(v[:3],i) for i in range(3))+']'; t='['+','.join(num(v[3:6],i) for i in range(3))+']'
js="""(async()=>{await __sk.view(%s,%s,%s,'15.23');__sk.advance(30);const C=__sk.engine.customs,o={},N=24;const b=()=>{__sk.advance(4);const a=[0,0,0].map(()=>__sk.bench(N).msPerFrame).sort((x,y)=>x-y);return a[1]};o.vsetko=b();o.troj=__sk.stats().triangles;
for(const n of [...new Set(C.map(c=>c.name))]){const q=C.filter(c=>c.name===n),w=q.map(c=>c.visible);q.forEach(c=>c.visible=false);o[n]=b();q.forEach((c,i)=>c.visible=w[i])}
SK.NOHILLS=1;o.hory=b();SK.NOHILLS=0;SK.NONEAR=1;o.near=b();SK.NONEAR=0;o.vsetko2=b();return JSON.stringify(o)})()"""%(p,t,v[6])
json.dump(dict(steps=[dict(viewport=[int(x) for x in os.environ.get('OKNO','1512,786,2').split(',')],url='?pause=1&hud=0&'+sys.argv[2],label='D',eval=js)],minutes=10),open(K+'/d.json','w'))
r=subprocess.run(['node','tools/shot.mjs',f'http://localhost:{srv.server_address[1]}/bohemia/'+sys.argv[1],K+'/d.json',K],capture_output=True,text=True).stdout
for l in r.splitlines():
    if l.startswith('D '):
        s=l[2:]
        try:
            q=json.loads(s); q=json.loads(q) if isinstance(q,str) else q; A=(q['vsetko']+q['vsetko2'])/2; print('spolu',q['vsetko'],q['vsetko2'],'troj',q['troj'])
            for k,x in sorted(q.items(),key=lambda a:a[1]):
                if k not in('vsetko','vsetko2','troj') and A-x>.15: print('  %-14s %5.2f'%(k,A-x))
        except Exception as e: print(e,s[:900])
