"""Records the ways we measure on.   T=out python3 tools/routes/nahraj.py PAGE          -> tools/routes/cesty/*.json
Once recorded they stay as they are: only a change of the land makes a new recording necessary, and then all old numbers are void."""
import sys, os, json, subprocess, threading, functools, http.server
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(H + '/../..'); T = os.environ['T'] + '/nahraj'; os.makedirs(T, exist_ok=True); os.makedirs(H + '/cesty', exist_ok=True)
WAYS = [
    # a walk in the wood: along the river path into the trees, round to the valley way and back to the village
    dict(name='les', seed=11, plan=[['put', -25, -300, -25, -312], ['follow', 'river', 34, 215, 0], ['look', [[70, 3, 8], [-150, 5, 20], [80, 3, 0]]], ['follow', 'valley', 150, 20, 0]]),
    # a run through the village: the high road, down the lane, back and up to the castle
    dict(name='dedina', seed=5, plan=[['put', 3, -268, -16, -268.6], ['follow', 'high', -1, -2, 1], ['follow', 'lane', 4, 125, 1], ['look', [[180, 1.6, 0]]], ['follow', 'lane', 125, 4, 1], ['follow', 'castle', 4, 150, 1]]),
    # standing over the valley and looking round, slowly, with rests
    dict(name='vyhliadka', seed=3, plan=[['put', -207, -398, -105, -270], ['look', [[40, 9, -6], [0, 4, -6], [-120, 18, -2], [0, 5, 4], [70, 10, -10], [0, 3, -10], [-150, 22, 0], [0, 4, 8], [200, 26, -5], [0, 4, -5], [-60, 9, -14], [20, 6, 0]]]]),
    # the worst for anything that depends on where one looks: sudden turns in the wood, in the village and at the edge between
    dict(name='otacanie', seed=9, plan=[['put', -143, -440, -131, -501], ['flick', [[90, .5], [90, .3], [180, .4], [-180, .3], [-90, .6], [45, .2], [45, .2], [-160, .5], [180, 1], [180, .3], [180, .3], [-90, .6], [-90, .3], [130, .8]]], ['follow', 'valley', 160, 130, 1], ['flick', [[180, .4], [-120, .4], [60, .2], [170, .6], [-170, .4]]],
        ['put', -118, -268, -150, -340], ['flick', [[90, .5], [90, .3], [180, .4], [-180, .3], [-90, .6], [45, .2], [45, .2], [-160, .5], [180, 1], [180, .3], [-90, .6], [130, .8]]], ['follow', 'lane', 30, 70, 1], ['flick', [[180, .4], [-120, .4], [60, .2], [170, .6]]],
        ['put', -290, -215, -300, -160], ['flick', [[120, .5], [-120, .3], [180, .4], [-180, .3], [90, .5], [-90, .4], [150, .3], [-150, .6]]], ['follow', 'brook', 30, 70, 1], ['flick', [[180, .4], [-180, .4], [90, .3], [-90, .8]]]]),
]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=R + '/..')); threading.Thread(target=srv.serve_forever, daemon=True).start(); page = sys.argv[1]; want = sys.argv[2].split(',') if len(sys.argv) > 2 else [w['name'] for w in WAYS]
BOOT = "(async()=>{for(let i=0;i<480;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}return SK.LAYOUT.roads.map(r=>r.id+' '+r.len[r.len.length-1].toFixed(0)).join(', ')})()"
fix = "((W)=>{for(const p of W.plan)if(p[0]==='follow'&&p[1]==='high'&&p[2]<0){const r=SK.LAYOUT.roads.find(q=>q.id==='high'),L=r.len[r.len.length-1],near=(x,z)=>{let b=0,d=1e9;for(let a=0;a<L;a+=.5){const q=SK.lineAt(r,a),e=Math.hypot(q.x-x,q.z-z);if(e<d){d=e;b=a}}return b};p[2]=near(3,-268);p[3]=near(-122,-283)}return W})"
st = [dict(viewport=[640, 400, 1], url='?pause=1&hud=0', label='boot', eval=BOOT), dict(label='h', eval=open(H + '/hrac.js').read() + ';1')] + [dict(label='W:' + w['name'], eval=f'JSON.stringify(HRAC({fix}({json.dumps(w)})))') for w in WAYS if w['name'] in want]
json.dump(dict(steps=st), open(T + '/p.json', 'w')); out = subprocess.run(['node', R + '/tools/shot.mjs', f'http://localhost:{srv.server_address[1]}/bohemia/{page}', T + '/p.json', T], capture_output=True, text=True).stdout
for l in out.split('\n'):
    if not l.startswith('W:'): print(l[:500]) if l.strip() else None; continue
    k, _, v = l.partition(' '); d = json.loads(v)
    if isinstance(d, dict): print(k, d); continue
    d = json.loads(d); json.dump(d, open(f"{H}/cesty/{d['name']}.json", 'w'), separators=(',', ':')); p = d['path']; far = sum(((a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2) ** .5 for a, b in zip(p, p[1:])); print(f"{d['name']:10} {d['seconds']:6.1f} s  {far:6.0f} m  {os.path.getsize(H + '/cesty/' + d['name'] + '.json') / 1024:.0f} kB  {d['notes']}")
