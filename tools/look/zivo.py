"""zivo.py PAGE OUT [QUERY]: the game as the owner plays it: live loop, real mouse, HUD; frame gaps logged"""
import sys,os,json,threading,functools,http.server,subprocess
ROOT=os.environ.get('KOREN',os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT+'/..')); threading.Thread(target=srv.serve_forever,daemon=True).start()
page,out=sys.argv[1:3]; q=sys.argv[3] if len(sys.argv)>3 else ''; os.makedirs(out,exist_ok=True)
BOOT="(async()=>{for(let i=0;i<600;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}window.G=[];let l=performance.now();const f=(n)=>{requestAnimationFrame(f);const p=performance.now();G.push([Math.round(p),Math.round(p-l)]);l=p};requestAnimationFrame(f);window.TELL=(n)=>{const g=G.splice(0);const m=g.map(x=>x[1]).sort((a,b)=>b-a);const when=g.filter(x=>x[1]>240).map(x=>(x[0]-(window.T0||0))+'ms:'+x[1]).join(' ');window.T0=Math.round(performance.now());return n+' ['+when+'] snimok '+g.length+' najdlhsie '+m.slice(0,8)+' median '+m[m.length>>1]+' mode '+__sk.camera.mode+' lock '+!!document.pointerLockElement+' pos '+__sk.camera.pos.map(v=>v.toFixed(1))+' slow '+JSON.stringify((SK.SLOW||[]).splice(0).sort((a,b)=>b[2]-a[2]).slice(0,6))};SK.TRACE=1;return __sk.errors.length})()"
M=lambda t,x,y,**k:dict(type=t,x=x,y=y,pointerType='mouse',**k)
drag=[M('mouseMoved',700+i*12,400,button='left',buttons=1) for i in range(30)]
st=[dict(viewport=[1512,786,2],url='?x=1'+q,label='boot',eval=BOOT),
 dict(label='shot',eval="(__sk.camera.setShot(SK.SHOTS.findIndex(s=>s.id==='above')),1)"),
 dict(wait=9000,label='stoji',eval="TELL('stoji')",shot='stoji'),
 dict(mouse=[M('mouseMoved',700,400),M('mousePressed',700,400,button='left',buttons=1,clickCount=1)],wait=3000,label='klik',eval="TELL('klik')",shot='klik'),
 dict(mouse=drag,wait=2500,label='tah',eval="TELL('tah')",shot='tah'),
 dict(mouse=[M('mouseReleased',1000,400,button='left',clickCount=1)],wait=4000,label='po',eval="TELL('po')",shot='po'),
 dict(mouse=[M('mousePressed',900,400,button='left',buttons=1,clickCount=1)],wait=3000,label='klik2',eval="TELL('klik2')"),
 dict(wait=100,label='err',eval="JSON.stringify(__sk.stats())+JSON.stringify(__sk.errors).slice(0,500)")]
if os.environ.get('BEZFOTIEK'): [a.pop('shot',None) for a in st]
json.dump(dict(steps=st),open(out+'/p.json','w'))
r=subprocess.run(['node',ROOT+'/tools/shot.mjs',f'http://localhost:{srv.server_address[1]}/bohemia/'+page,out+'/p.json',out],capture_output=True,text=True); print((r.stdout+r.stderr)[-6000:])
