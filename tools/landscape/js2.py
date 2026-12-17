"""js2.py PAGE QUERY VIEW : where the processor spends a frame while walking (self time by function, ms per frame)"""
import os,sys,json,subprocess,threading,functools,http.server,collections
K=os.environ['K']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=os.getcwd()+'/..')); threading.Thread(target=srv.serve_forever,daemon=True).start()
v=sys.argv[3].split(',')
def num(a,i): return 'SK.land.height(%s,%s)+%s'%(a[0],a[2],a[1][1:]) if a[i][0]=='g' else a[i]
p='['+','.join(num(v[:3],i) for i in range(3))+']'; t='['+','.join(num(v[3:6],i) for i in range(3))+']'
st=[dict(viewport=[1512,786,2],url='?pause=1&hud=0&'+sys.argv[2],label='D',eval="(async()=>{await __sk.view(%s,%s,%s,'15.23');__sk.advance(30);return 1})()"%(p,t,v[6])),
 dict(cdp=[['Profiler.enable',{}],['Profiler.setSamplingInterval',dict(interval=200)],['Profiler.start',{}]]),
 dict(label='W',eval="(()=>{const c=__sk.camera;for(let i=0;i<60;i++){c.pos[0]+=.05;c.pos[2]+=.06;c.yaw+=.004;__sk.advance(1)}return 1})()"),
 dict(cdp=[['Profiler.stop',{}]],say='PROF')]
json.dump(dict(steps=st,minutes=10),open(K+'/d.json','w'))
r=subprocess.run(['node','tools/shot.mjs',f'http://localhost:{srv.server_address[1]}/bohemia/'+sys.argv[1],K+'/d.json',K],stdout=open(K+'/prof.out','w'),stderr=subprocess.DEVNULL); r=open(K+'/prof.out').read()
for l in r.splitlines():
    if l.startswith('PROF '):
        q=json.loads(l[5:])['profile']; N={n['id']:n for n in q['nodes']}; par={c:n['id'] for n in q['nodes'] for c in n.get('children',[])}; slf=collections.Counter(); tot=collections.Counter(); src=open(sys.argv[1]).read().split('\n')
        nm=lambda n:(n['callFrame']['functionName'] or '?')+':'+str(n['callFrame']['lineNumber']+1)
        for s,d in zip(q['samples'],q['timeDeltas']):
            slf[nm(N[s])]+=d; seen=set(); i=s
            while i:
                k=nm(N[i]); 
                if k not in seen: tot[k]+=d; seen.add(k)
                i=par.get(i)
        f=60*1000.
        print('VLASTNY'); [print('  %-38s %6.2f'%(k,x/f)) for k,x in slf.most_common(28)]
        print('CELY'); [print('  %-38s %6.2f'%(k,x/f)) for k,x in tot.most_common(45)]
