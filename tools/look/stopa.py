"""Where does colour get lost? Hue and saturation (HSV of the mean colour) of chosen places at every step from paint to picture.
   T=out python3 tools/look/stopa.py PAGE [name="JS"]        one run per JS; places below, in parts of the picture's width and height"""
import sys, os, json, colorsys, http.server, threading, functools
import numpy as np
from PIL import Image
import pohlady as P
from pohlady import *
os.environ['CLOUDS'] = '1'; os.environ['DPR'] = '1'; P.W, P.H = 1512, 850
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=HERE + '/../../..')); P.PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
VIEWS = json.load(open(HERE + '/zlate.json')); out = os.environ['T'] + '/stopa'
PLACES = {'dedina': [('strecha doskova', .70, .20, .88, .34), ('strecha spodok', .68, .30, .80, .355), ('zrub vlavo', .002, .40, .055, .58), ('stit vpravo', .633, .28, .648, .34), ('zrub vpravo', .625, .375, .665, .42), ('plot prutie', .65, .51, .77, .59), ('stlp brany', .782, .47, .798, .61), ('cesta slnko', .47, .46, .53, .52), ('cesta tien', .40, .80, .58, .95), ('kamen', .212, .925, .25, .985)],
          'moj': [('slnko na zemi', .30, .56, .50, .62), ('slnko vpravo', .70, .58, .95, .70), ('tien vpredu', .55, .85, .80, .98), ('kmen vpravo', .868, .25, .90, .52), ('kmen vlavo', .115, .15, .15, .45), ('koruna', .55, .05, .70, .25)]}
STEPS = [('farba (albedo)', 13, 0), ('svetlo na sedej', 21, .18), ('povrch', 20, 0), ('+ vzduch, ziara', 23, 0), ('+ miestny ton', 24, 0), ('+ biela, pred filmom', 21, 0), ('hotovy obraz', 0, 0)]
tries = [a.split('=', 1) for a in sys.argv[2:]] or [('', '')]; st = []
at = lambda v: "(async()=>{SK.STILL=0;SK.CHECK=SK.SHOW=SK.SWAP=0;SK.GREY=0;SK.LIGHT.live&&SK.LIGHT.reset();await __sk.view(%s,%s,%s,'%s');__sk.time(4);for(let i=0;i<3;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return __sk.errors.length})()" % (json.dumps(v['pos']), json.dumps(v['to']), v['fov'], v.get('hour', 'day'))
for c in PLACES:
    for n, js in tries:
        st.append(dict(label='go', eval=at(VIEWS[c])))
        for k, (_, show, grey) in enumerate(STEPS): st.append(dict(label='s', eval=settle(js + ';SK.SHOW=%d;SK.GREY=%s' % (show, grey), 6), shot=f'{c}-{n}-{k}'))
run(sys.argv[1], out, st, '&desk=1'); res = {}
for c in PLACES:
    for n, _ in tries:
        print(f'\n{c} {n}\n' + ' ' * 17 + ''.join(f'{s[0]:>21}' for s in STEPS))
        im = [np.asarray(Image.open(f'{out}/{c}-{n}-{k}.png').convert('RGB')).astype(float) for k in range(len(STEPS))]
        for nm, x0, y0, x1, y1 in PLACES[c]:
            row = []
            for a in im:
                H, W, _ = a.shape; m = a[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)].reshape(-1, 3).mean(0) / 255; h, s, v = colorsys.rgb_to_hsv(*m); row.append((round(h * 360), round(s * 100), round(v * 100)))
            res[f'{c}/{n}/{nm}'] = row; print(f'{nm:17}' + ''.join(f'{h:>11}°{s:>4}%{v:>4}' for h, s, v in row))
json.dump(dict(kroky=[s[0] for s in STEPS], miesta=res), open(out + '/stopa.json', 'w'), ensure_ascii=False)
