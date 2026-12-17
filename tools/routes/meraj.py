"""Clocks a build on the recorded ways.   T=out python3 tools/routes/meraj.py NAME PAGE [ways=les,dedina,vyhliadka,otacanie] [device=mac|mac1080|notebook|telefon] [hz=8] [live=20] [load=1] [count=1] [from=0] [to=1e9]
device  mac: the owner's screen (3024x1800); mac1080: 1920x1080, where 60 pictures a second are the goal; notebook, telefon: PRETENDED. Screen, touch, processor (slowed by DevTools) and line are pretended truly enough; the card cannot be slowed,
        so its share is worked out from what points and triangles cost here (odhad.py) and is an ESTIMATE, always to be called one.
load=1  a cold start: bytes over the line, first picture, until one can play, memory. count=1 one more pass with the counting coat (pocitadlo.js): draws, changes of state, uniforms, uploads, memory of the card.
Results: docs/grafika/trasy.jsonl (one line a run) and $T/trasy/NAME-DEVICE.json"""
import sys, os, json, subprocess, threading, functools, http.server, time
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(H + '/../..'); name, page = sys.argv[1:3]; o = dict(a.split('=', 1) for a in sys.argv[3:]); T = os.environ['T'] + '/trasy'; os.makedirs(T, exist_ok=True)
DEV = dict(mac=dict(view=[1512, 900, 2]), mac1080=dict(view=[1920, 1080, 1]), notebook=dict(view=[1920, 1080, 1], cpu=4, net=(50, 25)), telefon=dict(view=[844, 390, 3], cpu=6, net=(10, 60), mobile=True)); dev = o.get('device', 'mac'); D = DEV[dev]; hz = float(o.get('hz', 8)); ways = o.get('ways', 'les,dedina,vyhliadka,otacanie').split(',')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=R + '/..')); threading.Thread(target=srv.serve_forever, daemon=True).start(); url = f'http://localhost:{srv.server_address[1]}/bohemia/{page}'
W = {w: json.load(open(f'{H}/cesty/{w}.json')) for w in ways}; view = [dict(viewport=D['view'], mobile=bool(D.get('mobile')), label='v', eval='1')]
cdp = ([['Emulation.setCPUThrottlingRate', dict(rate=D['cpu'])]] if 'cpu' in D else []); net = [['Network.setCacheDisabled', dict(cacheDisabled=True)]] + ([['Network.emulateNetworkConditions', dict(offline=False, latency=D['net'][1], downloadThroughput=D['net'][0] * 125000, uploadThroughput=D['net'][0] * 30000)]] if 'net' in D else [])
FIRST = "(()=>{const t0=performance.now(),P=window.__start={};const look=()=>{const l=document.getElementById('loader');if(!P.paint){const e=performance.getEntriesByName('first-contentful-paint')[0];if(e)P.paint=Math.round(e.startTime)}if(l&&l.classList.contains('done')){P.play=Math.round(performance.now());return}setTimeout(look,50)};addEventListener('DOMContentLoaded',look)})()"
BOOT = "(async()=>{for(let i=0;i<2400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}await new Promise(r=>setTimeout(r,300));return JSON.stringify(Object.assign({errors:__sk.errors.map(String).slice(0,3),timings:__sk.timings,heapMB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null},window.__start))})()"
PLAY = open(H + '/hraj.js').read() + ';1'; res = dict(name=name, device=dev, when=time.strftime('%Y-%m-%d %H:%M'), page=page, hz=hz); span = f"{o.get('from', 0)},{o.get('to', '1e9')}"
def go(steps, tag, **kw):
    f = f'{T}/{name}-{dev}-{tag}.plan.json'; json.dump(dict(steps=steps, minutes=36, **kw), open(f, 'w')); out = subprocess.run(['node', R + '/tools/shot.mjs', url, f, T], capture_output=True, text=True).stdout; open(f'{T}/{name}-{dev}-{tag}.log', 'w').write(out); F = {}
    for l in out.split('\n'):
        k, _, v = l.partition(' ')
        if k.startswith('R:'):
            try: v = json.loads(v); F[k[2:]] = json.loads(v) if isinstance(v, str) else v
            except Exception: print(l[:300])
        elif 'EXCEPTION' in l or 'watchdog' in l or 'NOT READY' in l: print(l[:300])
    return F
start = dict(view[0], cdp=cdp + net, url='?pause=1&hud=0&rim=0', label='R:start', eval=BOOT)
st = [start, dict(bytes='R:line', label='p', eval=PLAY)]
for w in ways: st += [dict(label='p', eval=f'window.W_={json.dumps(W[w], separators=(",", ":"))};1'), dict(label='R:' + w, eval=f'HRAJ.steady(W_,{hz},{span})')] + ([dict(label='R:live-' + w, eval=f"HRAJ.live(W_,{float(o.get('from', 0)) + 10},{float(o.get('from', 0)) + 10 + float(o['live'])})")] if 'live' in o else [])
st += [dict(cdp=[['HeapProfiler.collectGarbage', {}]], label='R:heap', eval='performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):0')]
F = go(st, 'cas', init=[FIRST]); res.update(start=F.get('start'), line=F.get('line'), heap=F.get('heap'), ways={w: F.get(w) for w in ways}, live={w: F.get('live-' + w) for w in ways if 'live-' + w in F})
if o.get('count') == '1':
    G = go([start, dict(label='p', eval=PLAY)] + [s for w in ways for s in (dict(label='p', eval=f'window.W_={json.dumps(W[w], separators=(",", ":"))};1'), dict(label='R:' + w, eval=f'HRAJ.steady(W_,1,{span})'))], 'pocty', init=[open(H + '/pocitadlo.js').read()]); res['counts'] = {w: {k: G[w].get(k) for k in ('gl', 'vram', 'vramPeak')} for w in ways if w in G}
json.dump(res, open(f'{T}/{name}-{dev}.json', 'w'), indent=1, ensure_ascii=False); line = json.loads(json.dumps(res)); [w and w.pop('slowest', None) for w in line['ways'].values()]; (line.get('start') or {}).pop('timings', None); open(R + '/docs/grafika/trasy.jsonl', 'a').write(json.dumps(line, ensure_ascii=False) + '\n')
s = res.get('start') or {}; l = res.get('line') or {}; print(f"{name} / {dev}: downloaded {l.get('bytes', 0) / 1e6:.1f} MB in {l.get('s')} s, playable {(s.get('play') or 0) / 1000:.1f} s, JS memory {res.get('heap')} MB")
for w in ways:
    r = res['ways'][w]
    if r: c = (res.get('counts') or {}).get(w) or {}; g = c.get('gl') or {}; print(f"  {w:10} {r['ms']:6.1f} ms = {1000 / r['ms']:5.1f} fps   1 % {r['worst1']:6.1f}   0,1 % {r['worst01']:6.1f}   cpu {r['cpu']:5.2f}   draws {r['draws']}   tris {r['tri']} M   {r['size']}" + (f"   states {g.get('states')}  uniforms {g.get('uniforms')}  uploaded {g.get('uploadKB', 0) / 1024:.1f} MB/frame  VRAM {c.get('vram')} MB" if g else ''))
    else: print(f'  {w:10} not measured')
