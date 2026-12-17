"""izby.py PAGE OUTDIR [house,house] [room,room]   goes over the rooms (izby.js), writes OUTDIR/chyby.json and, with OBR=1, a picture of every fault and a sheet of them. Ends with 1 when there are faults: run it at every merge (tools/checks/vsetko.sh)"""
import sys, os, json, threading, functools, http.server, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(HERE + '/../..')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT + '/..')); threading.Thread(target=srv.serve_forever, daemon=True).start()
page, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); names = json.dumps(sys.argv[3].split(',')) if len(sys.argv) > 3 and sys.argv[3] != '-' else 'null'; kinds = json.dumps(sys.argv[4].split(',')) if len(sys.argv) > 4 else 'null'
def go(steps, log):
    json.dump(dict(steps=steps, minutes=20), open(out + '/p.json', 'w')); subprocess.run(['node', ROOT + '/tools/shot.mjs', f'http://localhost:{srv.server_address[1]}/bohemia/' + page, out + '/p.json', out], stdout=open(out + '/' + log, 'w'), stderr=subprocess.STDOUT); return open(out + '/' + log).read().splitlines()
READY = "(async()=>{for(let i=0;i<480;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}__sk.hold&&__sk.hold(true);(0,eval)(await (await fetch('tools/checks/izby.js')).text());return __sk.errors})()"
boot = dict(viewport=[900, 600, 1], url='?pause=1&hud=0', label='B', eval=READY)
L = go([boot, dict(label='F', eval=f"(()=>{{const L=IZBY.all({names},{kinds});return L.map(f=>Object.assign(f,{{eye:IZBY.eye(f)}}))}})()")], 'log.txt'); F = None
for l in L:
    if l.startswith('F '): F = json.loads(l[2:])
    elif 'rror' in l or l.startswith('F'): print(l[:800])
if F is None: sys.exit('no result, see ' + out + '/log.txt')
json.dump(F, open(out + '/chyby.json', 'w'), ensure_ascii=False, indent=0)
for i, f in enumerate(F): print(f"{i:3} {f['house']:6}{f['room']:8}{f['what']:10}{str(f['much']):>9}  {f['who'][:80]}  @ {f['at']}")
if os.environ.get('OBR') and F:
    S = [boot] + [dict(label='S', eval="(async()=>{SK.ROOM.eye=5;await __sk.view(%s,%s,50,'day');for(let i=0;i<5;i++){__sk.advance(9);await new Promise(r=>setTimeout(r,20))}return 0})()" % (json.dumps(f['eye'][0]), json.dumps(f['eye'][1])), shot=f'ch{i:03}') for i, f in enumerate(F[:int(os.environ['OBR'])])]; go(S, 'log2.txt')
    from PIL import Image, ImageDraw, ImageFont
    font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 15); n = min(len(F), int(os.environ['OBR'])); im = Image.new('RGB', (5 * 400, -(-n // 5) * 290), '#14120f'); d = ImageDraw.Draw(im)
    for i in range(n):
        p = f'{out}/ch{i:03}.png'
        if os.path.exists(p): x, y = i % 5 * 400, i // 5 * 290; im.paste(Image.open(p).convert('RGB').resize((396, 264)), (x, y)); d.ellipse((x + 178, y + 112, x + 218, y + 152), outline='#ff4030', width=2); d.text((x + 4, y + 267), f"{i} {F[i]['house']} {F[i]['room']} {F[i]['what']} {F[i]['much']} {F[i]['who']}"[:58], font=font, fill='#eee')
    im.save(out + '/chyby.jpg', quality=85)
sys.exit(1 if F else 0)
