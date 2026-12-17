"""cast.py PAGE QUERY VIEW [JS] : processor ms of every part (draw of each custom, and the GL calls that take longest), standing"""
import os,sys,json,subprocess,threading,functools,http.server
K=os.environ['K']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=os.getcwd()+'/..')); threading.Thread(target=srv.serve_forever,daemon=True).start()
v=sys.argv[3].split(',')
def num(a,i): return 'SK.land.height(%s,%s)+%s'%(a[0],a[2],a[1][1:]) if a[i][0]=='g' else a[i]
p='['+','.join(num(v[:3],i) for i in range(3))+']'; t='['+','.join(num(v[3:6],i) for i in range(3))+']'
js="""(async()=>{%s;await __sk.view(%s,%s,%s,'15.23');__sk.advance(30);const E=__sk.engine,gl=document.querySelector('canvas').getContext('webgl2');const R={},G={};const N=40;
 const run=(w)=>{for(let i=0;i<N;i++){if(w){const c=__sk.camera;c.pos[0]+=.05;c.pos[2]+=.06;c.yaw+=.004}__sk.advance(1);if(i%%4===3)E.finish()}};
 const t0=performance.now();run(0);const base=(performance.now()-t0)/N;
 const un=[];for(const c of E.customs)for(const f of ['draw','steps','drawShadow'])if(c[f]){const g=c[f],n=c.name+'.'+f;un.push([c,f,g]);if(f==='steps')c[f]=function*(...a){const it=g.apply(this,a);for(;;){const t=performance.now(),r=it.next();R[n]=(R[n]||0)+performance.now()-t;if(r.done)return r.value;yield r.value}};else c[f]=function(...a){const t=performance.now(),q=g.apply(this,a);R[n]=(R[n]||0)+performance.now()-t;return q}}
 run(0);const s=Object.entries(R).map(([k,x])=>[k,+(x/N).toFixed(2)]).sort((a,b)=>b[1]-a[1]).slice(0,14);for(const [c,f,g] of un)c[f]=g;
 const P=Object.getPrototypeOf(gl),old={};for(const k of Object.getOwnPropertyNames(P)){const d=Object.getOwnPropertyDescriptor(P,k);if(typeof d.value!=='function')continue;const f=d.value;old[k]=f;P[k]=function(...a){const t=performance.now(),q=f.apply(this,a);const e=G[k]||(G[k]=[0,0,0]);const x=performance.now()-t;e[0]+=x;e[1]++;if(x>e[2])e[2]=x;return q}}
 run(0);for(const k in old)P[k]=old[k];const g=Object.entries(G).map(([k,x])=>[k,+(x[0]/N).toFixed(2),+(x[1]/N).toFixed(0),+x[2].toFixed(1)]).sort((a,b)=>b[1]-a[1]).slice(0,14);
 return JSON.stringify({base:+base.toFixed(1),casti:s,gl:g})})()"""%(sys.argv[4] if len(sys.argv)>4 else '0',p,t,v[6])
json.dump(dict(steps=[dict(viewport=[1512,786,2],url='?pause=1&hud=0&'+sys.argv[2],label='D',eval=js)],minutes=10),open(K+'/d.json','w'))
r=subprocess.run(['node','tools/shot.mjs',f'http://localhost:{srv.server_address[1]}/bohemia/'+sys.argv[1],K+'/d.json',K],capture_output=True,text=True).stdout
for l in r.splitlines():
    if l.startswith('D '):
        o=json.loads(json.loads(l[2:])) if l[2]=='"' else l; 
        if isinstance(o,dict):
            print('base',o['base']); print('CASTI'); [print('  %-28s %6.2f'%tuple(x)) for x in o['casti']]; print('GL'); [print('  %-28s %6.2f ms  %5d x  max %5.1f'%tuple(x)) for x in o['gl']]
        else: print(o)
