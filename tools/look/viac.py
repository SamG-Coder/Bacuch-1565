"""viac.py PAGE OUT "name=x,y,z,tx,ty,tz,fov,hour" "v0=JS" "v1=JS" ... : one place, one game, many variants, full size (files VIEW-VARIANT.png); views separated first (have commas and digits), variants start with v"""
import sys,os,json,threading,functools,http.server
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,ROOT+'/tools/look'); os.environ['CLOUDS']='1'; os.environ.setdefault('DPR','2')
import pohlady as P
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT+'/..')); P.PORT=srv.server_address[1]; threading.Thread(target=srv.serve_forever,daemon=True).start()
P.W,P.H=1512,786; page,out=sys.argv[1:3]; views=[a for a in sys.argv[3:] if a[0]!='v']; var=[a for a in sys.argv[3:] if a[0]=='v'] or ['v0=1']; st=[]
def num(a,i): return 'SK.land.height(%s,%s)+%s'%(a[0],a[2],a[1][1:]) if a[i][0]=='g' else a[i]
for w in views:
    k,_,v=w.partition('='); q=v.split(','); p='['+','.join(num(q[:3],i) for i in range(3))+']'; t='['+','.join(num(q[3:6],i) for i in range(3))+']'
    for x in var:
        n,_,js=x.partition('=')
        st.append(dict(label='go '+k+n,eval="(async()=>{SK.STILL=0;%s;await __sk.view(%s,%s,%s,'%s');__sk.time(100);__sk.poke(1,1);for(let i=0;i<6;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}const b=__sk.bench(8),u=__sk.stats();return 'CAS %s '+b.msPerFrame+' ms, troj '+(u.triangles/1e6).toFixed(2)+' M, domy '+((SK.models.tris||0)/1e6).toFixed(2)+' M '+JSON.stringify(__sk.errors).slice(0,300)})()"%(js,p,t,q[6],q[7] if len(q)>7 else '15.23',k+n),shot=k+'-'+n))
P.run(page,out,st,os.environ.get('DOTAZ','')); print('\n'.join(l.strip()[:160] for l in open(out+'/log.txt') if 'CAS ' in l and 'EXC' not in l)); print(open(out+'/log.txt').read()[-400:] if 'rror' in open(out+'/log.txt').read().replace('too many errors','') else 'ok')
