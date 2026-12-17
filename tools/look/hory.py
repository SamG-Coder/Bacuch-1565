"""The mountains round Bacúch, looked at from open places: T=out python3 tools/look/hory.py PAGE [js:name=CODE as many as wanted] [HOUR-independent, set HOUR=day] [name=x,z,up,azimuth(0 north, 90 east),pitch,fov ...]
   hola = Kráľova hoľa from the south-western meadow; juh = Vepor hills; sever = the ridge of the Low Tatras; *_v the same from sixty metres up, where no tree stands before them"""
import sys, os, json, http.server, threading, functools, math
import pohlady as P
from pohlady import *
os.environ['CLOUDS'] = os.environ.get('CLOUDS', '1'); os.environ.setdefault('DPR', '1'); P.W, P.H = 1512, 850
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=HERE + '/../../..')); P.PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
V = dict(hola=(-200, 350, 1.7, 83, 2, 60), hola_v=(-200, 350, 60, 83, 2, 60), hola_tele=(-200, 350, 60, 83, 3, 22), juh_v=(0, 0, 60, 170, 2, 62), sever_v=(0, 0, 60, 335, 6, 62), zapad_v=(0, 0, 60, 250, 3, 62), seve2_v=(0, 0, 60, 20, 6, 62))
own = [a.split('=', 1) for a in sys.argv[2:]]; tries = [(k[3:], v) for k, v in own if k.startswith('js:')] or [('', dict(own).get('js', ''))]; own = [o for o in own if o[0][:2] != 'js']; pick = [k for k in V if not own or k in dict(own).get('cams', ','.join(V)).split(',')]; V.update({k: tuple(map(float, v.split(','))) for k, v in own if k != 'cams'}); pick += [k for k, _ in own if k != 'cams']
st = []
for k in pick:
    x, z, up, az, pit, fov = V[k]; a, b = math.radians(az), math.radians(pit)
    st += [dict(label='go', eval="(async()=>{SK.STILL=0;const y=SK.land.height(%f,%f)+%f;await __sk.view([%f,y,%f],[%f,y+%f,%f],%f,'%s');__sk.time(4);for(let i=0;i<4;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return __sk.errors.length})()" % (x, z, up, x, z, x + 10 * math.sin(a), 10 * math.tan(b), z - 10 * math.cos(a), fov, hour)), *[dict(label='s', eval=settle('SK.SWAP=0;SK.LIGHT.live&&SK.LIGHT.reset();' + c, 6), shot=k + n) for n, c in tries]]
L = run(sys.argv[1], os.environ['T'], st, '&desk=1')
print(str(L)[-600:])
