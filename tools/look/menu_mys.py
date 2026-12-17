"""menu_mys.py PAGE OUT : the menu with a true mouse: hold, let go, choose, and the change of drawing that loads the game anew"""
import sys,os,json,threading,functools,http.server,subprocess
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT+'/..')); threading.Thread(target=srv.serve_forever,daemon=True).start()
page,out=sys.argv[1:3]; os.makedirs(out,exist_ok=True); U=f'http://localhost:{srv.server_address[1]}/bohemia/'+page
BOOT="(async()=>{for(let i=0;i<600;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}return [__sk.ready,SK.PROFILE.key,SK.PROFILE.name,__sk.camera.pos.map(v=>+v.toFixed(1)),__sk.camera.mode,__sk.errors]})()"
S="[SK.menu.open,SK.paused,!!document.pointerLockElement,__sk.camera.mode,__sk.camera.pos.map(v=>+v.toFixed(1))]"
C=lambda x,y:[dict(type='mouseMoved',x=x,y=y,pointerType='mouse'),dict(type='mousePressed',x=x,y=y,pointerType='mouse',button='left',buttons=1,clickCount=1),dict(type='mouseReleased',x=x,y=y,pointerType='mouse',button='left',clickCount=1)]
st=[dict(viewport=[1512,786,2],url='?x=1',label='boot',eval=BOOT), dict(label='shot',eval="(__sk.camera.setShot(SK.SHOTS.findIndex(s=>s.id==='above')),1)"),
 dict(wait=1500,label='a',eval='1'), dict(mouse=C(500,400),wait=1500,label='drzi mys',eval=S), dict(label='pusti',eval='(document.exitPointerLock(),1)'), dict(wait=600,label='menu samo',eval=S),
 dict(mouse=C(1000,272),wait=1500,label='klik Pokracovat',eval=S), dict(label='pusti2',eval='(document.exitPointerLock(),1)'), dict(wait=600,label='menu znova',eval=S),
 dict(mouse=C(1010,428),wait=900,label='klik Nastavenia',eval="[document.querySelector('#menu h2').textContent,"+S+"]"), dict(mouse=C(1329,200),wait=600,label='klik sipka',eval="[document.querySelector('#menu .line .word').textContent,getComputedStyle(document.querySelector('#menu .again')).visibility]"),
 dict(mouse=C(1150,566),wait=3000,label='nacitat znova',eval='1'), dict(wait=3000,label='po nacitani',eval=BOOT), dict(wait=1500,label='ulozene',eval="localStorage.getItem('bacuch-nastavenia')")]
json.dump(dict(steps=st),open(out+'/p.json','w'))
r=subprocess.run(['node',ROOT+'/tools/shot.mjs',U,out+'/p.json',out],capture_output=True,text=True); print('\n'.join(l for l in (r.stdout+r.stderr).split('\n') if 'stall' not in l)[-4000:])
