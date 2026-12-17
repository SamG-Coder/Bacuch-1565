"""hyb.py PAGE OUT name=x,y,z,tx,ty,tz,fov,hour ... : the last picture of a third of a second of turning (30 deg/s) and of walking, full size"""
import sys,os,threading,functools,http.server
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,ROOT+'/tools/look'); os.environ['CLOUDS']='1'; os.environ.setdefault('DPR','2')
import pohlady as P
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT+'/..')); P.PORT=srv.server_address[1]; threading.Thread(target=srv.serve_forever,daemon=True).start()
P.W,P.H=1512,786; page,out=sys.argv[1:3]; st=[]
def num(a,i): return 'SK.land.height(%s,%s)+%s'%(a[0],a[2],a[1][1:]) if a[i][0]=='g' else a[i]
for w in sys.argv[3:]:
    k,_,v=w.partition('='); q=v.split(','); p='['+','.join(num(q[:3],i) for i in range(3))+']'; t='['+','.join(num(q[3:6],i) for i in range(3))+']'
    for n,s,r in (('t',0,30),('w',2.5,0)):
        st.append(dict(label='go '+k+n,eval="(async()=>{SK.STILL=0;await __sk.view(%s,%s,%s,'%s');__sk.time(100);__sk.poke(1,1);for(let i=0;i<4;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}const c=__sk.camera,v=c.view,f=[-v[2],-v[10]],l=Math.hypot(f[0],f[1])||1,S=%s,R=%s;c.yaw-=R*Math.PI/180*12/30;c.pos[0]-=f[0]/l*S*12/30;c.pos[2]-=f[1]/l*S*12/30;for(let i=0;i<12;i++){c.pos[0]+=f[0]/l*S/30;c.pos[2]+=f[1]/l*S/30;c.yaw+=R*Math.PI/180/30;__sk.turn(1/30);__sk.engine.finish()}return JSON.stringify([__sk.engine.size,__sk.errors.length])})()"%(p,t,q[6],q[7] if len(q)>7 else '15.23',s,r),shot=k+'-'+n))
P.run(page,out,st,os.environ.get('DOTAZ','')); print(open(out+'/log.txt').read()[-300:])
