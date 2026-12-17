"""pravda.py PAGE OUT "name=x,y,z,tx,ty,tz,fov,hour" ... [-- "mode=JS" ...]
The truth and the ways to it. For every view the camera walks (2.5 m/s) or turns (30 deg/s) for a third of a second with each way of smoothing edges, and the last four pictures are kept. Then everything stops and at each of
those four places 32 bare pictures, each a part of a point aside and with its own dice, are laid over one another: the truth. A way is judged by how far it is from the truth and by how that error changes from picture to
picture (what the eye sees as flicker). Read by hodnot.py"""
import sys, os, threading, functools, http.server
ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../..'); sys.path.insert(0, ROOT + '/tools/look'); os.environ['CLOUDS'] = '1'; os.environ.setdefault('DPR', '2')
import pohlady as P
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT + '/..')); P.PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
P.W, P.H = 1512, 786; page, out = sys.argv[1:3]; rest = sys.argv[3:]; cut = rest.index('--') if '--' in rest else len(rest); views = rest[:cut]; modes = rest[cut + 1:] or ["cas=SK.AA='cas'", "tvar=SK.AA='tvar'"]
GAITS = [g for g in (('stoj', 0, 0), ('chod', 2.5, 0), ('otoc', 0, 30)) if g[0] in os.environ.get('POHYB', 'stoj,chod,otoc').split(',')]; LAST = int(os.environ.get('SNIMOK', 3)); st = []
num = lambda a, i: 'SK.land.height(%s,%s)+%s' % (a[0], a[2], a[1][1:]) if a[i][0] == 'g' else a[i]
st.append(dict(label='pravda', eval="""(()=>{const gl=__sk.engine.gl||document.querySelector('canvas').getContext('webgl2'),cv=gl.canvas,W=cv.width,H=cv.height;const o=document.createElement('canvas');o.width=W;o.height=H;o.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;z-index:99999;display:none';document.body.appendChild(o);const x=o.getContext('2d');
 window.LAB={o,keep:{},grab(){__sk.engine.finish();const u=new Uint8Array(W*H*4);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,u);return u},put(a,n){const d=x.createImageData(W,H),q=d.data;for(let y=0;y<H;y++)for(let i=0,s=(H-1-y)*W*4,t=y*W*4;i<W*4;i++)q[t+i]=(i&3)===3?255:Math.round(a[s+i]/n);x.putImageData(d,0,0);o.style.display='block'},
 truth(T,n){SK.AA='nic';SK.NOLOOM=1;const s=new Uint32Array(W*H*4);for(let k=0;k<n+2;k++){__sk.time(T-1/60);__sk.advance(1);if(k>1){const u=LAB.grab();for(let i=0;i<u.length;i++)s[i]+=u[i]}}SK.NOLOOM=0;LAB.put(s,n)}};return [W,H]})()"""))
for w in views:
    k, _, v = w.partition('='); q = v.split(','); p = '[' + ','.join(num(q[:3], i) for i in range(3)) + ']'; t = '[' + ','.join(num(q[3:6], i) for i in range(3)) + ']'
    for g, S, R in GAITS:
        for m in modes:
            mn, _, js = m.partition('=')
            st.append(dict(label='go %s-%s-%s' % (k, g, mn), eval="(async()=>{LAB.o.style.display='none';SK.STILL=0;SK.AA=undefined;SK.SHARP=undefined;%s;await __sk.view(%s,%s,%s,'%s');__sk.time(100);__sk.poke(1,1);__sk.advance(24);const c=__sk.camera,v=c.view,f=[-v[2],-v[10]],l=Math.hypot(f[0],f[1])||1,S=%s,R=%s;LAB.f=f;LAB.l=l;LAB.keep={};LAB.at=[];const n=14;c.yaw-=R*Math.PI/180*n/30;c.pos[0]-=f[0]/l*S*n/30;c.pos[2]-=f[1]/l*S*n/30;for(let i=0;i<n;i++){c.pos[0]+=f[0]/l*S/30;c.pos[2]+=f[1]/l*S/30;c.yaw+=R*Math.PI/180/30;__sk.turn(1/30);if(i>=n-%d){LAB.keep[i-n+%d]=LAB.grab();LAB.at.push([Array.from(c.pos),c.yaw,c.pitch,__sk.time()])}}return JSON.stringify([LAB.at.length,__sk.errors.length])})()" % (js, p, t, q[6], q[7] if len(q) > 7 else '15.23', S, R, LAST, LAST)))
            for i in range(LAST): st.append(dict(label='put', eval="(LAB.put(LAB.keep[%d],1),1)" % i, shot='%s-%s-%s-%d' % (k, g, mn, i)))
        for i in range(LAST): st.append(dict(label='truth', eval="(()=>{const c=__sk.camera,a=LAB.at[%d];LAB.o.style.display='none';c.pos[0]=a[0][0];c.pos[1]=a[0][1];c.pos[2]=a[0][2];c.yaw=a[1];c.pitch=a[2];c.update&&c.update(0);LAB.truth(a[3],32);return __sk.errors.length})()" % i, shot='%s-%s-pravda-%d' % (k, g, i)))
P.run(page, out, st, os.environ.get('DOTAZ', '')); print(open(out + '/log.txt').read()[-400:])
