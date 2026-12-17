"""cpu.py PAGE QUERY VIEW [JS] : ms per frame, how much of it is the processor, standing / walking"""
import os,sys,json,subprocess,threading,functools,http.server
K=os.environ['K']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=os.getcwd()+'/..')); threading.Thread(target=srv.serve_forever,daemon=True).start()
v=sys.argv[3].split(',')
def num(a,i): return 'SK.land.height(%s,%s)+%s'%(a[0],a[2],a[1][1:]) if a[i][0]=='g' else a[i]
p='['+','.join(num(v[:3],i) for i in range(3))+']'; t='['+','.join(num(v[3:6],i) for i in range(3))+']'
js="""(async()=>{%s;await __sk.view(%s,%s,%s,'15.23');__sk.advance(30);const E=__sk.engine,c=__sk.camera;const b=(walk)=>{const R=[];for(let k=0;k<3;k++){let cpu=0;E.finish();const t0=performance.now();for(let i=0;i<24;i++){if(walk){c.pos[0]+=.05;c.pos[2]+=.06;c.yaw+=.004}const a=performance.now();__sk.advance(1);cpu+=performance.now()-a}E.finish();R.push([(performance.now()-t0)/24,cpu/24])}R.sort((x,y)=>x[0]-y[0]);return R[1].map(x=>+x.toFixed(1))};const o={stoj:b(0),chod:b(1),vel:E.size,platno:[document.querySelector('canvas').width,document.querySelector('canvas').height],troj:+(__sk.stats().triangles/1e6).toFixed(2),tien:+((__sk.stats().shadowTriangles||0)/1e6).toFixed(2),kresieb:__sk.stats().drawCalls};return JSON.stringify(o)})()"""%(sys.argv[4] if len(sys.argv)>4 else '0',p,t,v[6])
json.dump(dict(steps=[dict(viewport=[int(x) for x in os.environ.get('OKNO','1512,786,2').split(',')],url='?pause=1&hud=0&'+sys.argv[2],label='D',eval=js)],minutes=10),open(K+'/d.json','w'))
r=subprocess.run(['node','tools/shot.mjs',f'http://localhost:{srv.server_address[1]}/bohemia/'+sys.argv[1],K+'/d.json',K],capture_output=True,text=True).stdout
print(sys.argv[2],[l[2:] for l in r.splitlines() if l.startswith('D ')])
