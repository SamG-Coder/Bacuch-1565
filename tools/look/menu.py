"""menu.py PAGE OUT [QUERY] [WxH] : opens the menu with Esc as the player does, walks through it by keys and takes pictures; says what works"""
import sys,os,json,threading,functools,http.server,subprocess
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT+'/..')); threading.Thread(target=srv.serve_forever,daemon=True).start()
page,out=sys.argv[1:3]; q=sys.argv[3] if len(sys.argv)>3 else ''; W,H=[int(v) for v in (sys.argv[4] if len(sys.argv)>4 else '1512x786').split('x')]; os.makedirs(out,exist_ok=True)
BOOT="(async()=>{for(let i=0;i<600;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}await document.fonts.ready;window.KEYS=(...c)=>{for(const k of c)window.dispatchEvent(new KeyboardEvent('keydown',{code:k,key:k,bubbles:true,cancelable:true}))};window.ON=()=>{const l=document.querySelector('#menu .on.line,#menu .door.on');return l?l.innerText.replace(/\\s+/g,' '):null};return [__sk.ready,SK.CARD,SK.PROFILE.key,__sk.errors]})()"
st=[dict(viewport=[W,H,2],url='?x=1'+q,label='boot',eval=BOOT),
 dict(label='shot',eval="(__sk.camera.setShot(SK.SHOTS.findIndex(s=>s.id==='above')),1)"),
 dict(wait=2500,label='esc',eval="(KEYS('Escape'),[SK.menu.open,SK.paused,ON(),document.fonts.check('20px \"Grenze Gotisch\"'),document.fonts.check('20px Texturina')])"), dict(wait=700,label='m1',eval='1',shot='menu'),
 dict(label='set',eval="(KEYS('ArrowDown','ArrowDown','Enter'),[ON(),SK.paused])"), dict(wait=1500,label='m2',eval='1',shot='obraz'),
 dict(label='zmeny',eval="(()=>{const o=[];KEYS('ArrowDown');o.push(ON());const a=__sk.engine.size.slice();KEYS('ArrowRight');o.push(ON(),a,__sk.engine.size.slice());KEYS('ArrowLeft');o.push(__sk.engine.size.slice());KEYS('ArrowDown','ArrowRight','ArrowRight','ArrowRight');o.push(ON(),__sk.camera.wide);KEYS('ArrowDown','ArrowRight','ArrowRight');o.push(ON(),SK.BRIGHT);return [o,localStorage.getItem('bacuch-nastavenia')]})()"),
 dict(label='kresba',eval="(()=>{KEYS('ArrowUp','ArrowUp','ArrowUp','ArrowRight');return [ON(),!document.querySelector('#menu .again').hidden]})()"), dict(wait=800,label='m3',eval='1',shot='zmena'),
 dict(label='svet',eval="(KEYS('KeyE'),ON())"), dict(wait=800,label='m4',eval='1',shot='svet'), dict(label='ovl',eval="(KEYS('KeyE'),ON())"), dict(wait=800,label='m5',eval='1',shot='ovladanie'),
 dict(label='von',eval="(()=>{KEYS('Escape');const a=[SK.menu.open,SK.paused];KEYS('Escape');return [a,SK.menu.open,SK.paused,document.querySelector('#menu').hidden]})()"),
 dict(wait=800,label='err',eval="JSON.stringify(__sk.errors).slice(0,500)")]
json.dump(dict(steps=st),open(out+'/p.json','w'))
r=subprocess.run(['node',ROOT+'/tools/shot.mjs',f'http://localhost:{srv.server_address[1]}/bohemia/'+page,out+'/p.json',out],capture_output=True,text=True); print((r.stdout+r.stderr)[-5000:])
