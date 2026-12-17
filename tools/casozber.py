"""python3 tools/casozber.py PAGE [steps an hour=2] : a day from three places (village, wood, tavern) into docs/timelapse/: hourly pictures, a sheet of each and a short film"""
import sys, os, json, threading, functools, http.server, subprocess, glob
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = R + '/docs/timelapse'; TMP = os.environ.get('K', '/tmp') + '/cas'; os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=R + '/..')); threading.Thread(target=srv.serve_forever, daemon=True).start()
ONLY = os.environ.get('LEN_SPOJ'); page, per = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 2; G = json.load(open(R + '/tools/look/zlate.json'))
see = lambda k: '[%s],[%s],%s' % (','.join(map(str, G[k]['pos'])), ','.join(map(str, G[k]['to'])), G[k]['fov'])
INN = "const h=SK.indoor.homes.find(h=>(h.S.w.home||{}).trade==='inn'),P=p=>SK.m4.transformPoint(h.t.m,p),r=h.S.rooms[0];return [P([r.x0+0.5,r.y0+1.62,r.z1-0.45]),P([r.x1-0.6,r.y0+0.85,r.z0+0.9]),72]"
VIEWS = dict(village='[' + see('dedina') + ']', woods='[' + see('moj') + ']', tavern='(()=>{' + INN + '})()')
steps = [dict(viewport=[1440, 810, 1], url='?pause=1&hud=0&svetlo=dynamicke', label='boot', eval="(async()=>{for(let i=0;i<480;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}return JSON.stringify(__sk.errors)})()")]
for name, v in VIEWS.items():
    for i in range(24 * per):
        t = (4 + i / per) % 24; steps.append(dict(label=f'{name} {t:.2f}', eval=f"(async()=>{{const v={v};if({i}==0)await __sk.view(...v);await __sk.clock({t});__sk.advance(2);__sk.poke(1,1);__sk.advance({22 if i == 0 else 14});return __sk.errors.length}})()", shot=f'{name}-{i:03d}'))
json.dump(dict(steps=steps, minutes=40), open(TMP + '/p.json', 'w')); ONLY or subprocess.run(['node', R + '/tools/shot.mjs', f'http://localhost:{srv.server_address[1]}/bohemia/' + page, TMP + '/p.json', TMP], stdout=open(TMP + '/log.txt', 'w'), stderr=subprocess.STDOUT)
from PIL import Image, ImageDraw
FF = sorted(glob.glob(os.path.expanduser('~/Library/Caches/ms-playwright/ffmpeg-*/ffmpeg-mac')))      # no ffmpeg of its own on this machine: the one that came with the test browser writes WebM
for name in VIEWS:
    S = Image.new('RGB', (6 * 480, 4 * 270))
    for i in range(24):
        f = f'{TMP}/{name}-{i * per:03d}.png'
        if not os.path.exists(f): continue
        im = Image.open(f).convert('RGB'); hour = (4 + i) % 24; im.save(f'{OUT}/{name}-{hour:02d}.jpg', quality=86); q = im.resize((480, 270), Image.LANCZOS); ImageDraw.Draw(q).text((8, 6), f'{hour}:00', fill=(255, 235, 170)); S.paste(q, (i % 6 * 480, i // 6 * 270))
    S.save(f'{OUT}/{name}.jpg', quality=88)
    if FF:      # between two pictures four blended ones: 30 a second, the whole day in eight seconds
        F = [Image.open(f'{TMP}/{name}-{i:03d}.png').convert('RGB').resize((1280, 720), Image.LANCZOS) for i in range(24 * per) if os.path.exists(f'{TMP}/{name}-{i:03d}.png')]
        with open(f'{TMP}/{name}.mjpeg', 'wb') as o:
            for a, b in zip(F, F[1:]):
                for t in range(5): Image.blend(a, b, t / 5).save(o, 'JPEG', quality=94)
        subprocess.run([FF[-1], '-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '30', '-i', f'{TMP}/{name}.mjpeg', '-c:v', 'libvpx', '-b:v', '6M', '-crf', '8', f'{OUT}/{name}.webm'])
print('hotovo')
