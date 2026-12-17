"""python3 tools/veg/haze.py PAGE NAME [cams=..] : step 0 of DISTANCE-PLAN.md. The finished picture with each thing that can pale the distance taken away in turn, the eye held still,
measured by how far the points are (linear light of the picture). --only: measure what is already there"""
import os, sys, json, subprocess, base64, cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); T = os.environ['T']; page, name = sys.argv[1:3]; opt = dict(a.split('=', 1) for a in sys.argv[3:] if '=' in a); out = f'{T}/veg/{name}'; os.makedirs(out, exist_ok=True)
C = [c for c in json.load(open(HERE + '/cams.json')) if c['id'] in opt.get('cams', 'river,river2,valley').split(',')]
V = [('as it is', '', ''), ('near air off (0-260 m boxes)', "SK.flag('air',false)", "SK.flag('air',true)"), ('far air off (beyond 260 m)', 'SK.SWAP=31', 'SK.SWAP=0'), ('both off', "SK.flag('air',false);SK.SWAP=31", "SK.flag('air',true);SK.SWAP=0"), ('bloom off', "SK.flag('bloom',false)", "SK.flag('bloom',true)"), ('sun glare off', "SK.flag('flare',false)", "SK.flag('flare',true)"),
     ('valley mist off', 'S0=S.valley;S.valley=[0,S0[1],S0[2]]', 'S.valley=S0'), ('air lift 1.7 to 1', 'S0=S.airLift;S.airLift=1', 'S.airLift=S0'), ('dust for 30 km of sight', 'S0=[S.air,S.valley];S.air=[0.00012,...S0[0].slice(1)];S.valley=[0,S0[1][1],S0[1][2]]', '[S.air,S.valley]=S0'), ('the same and lift 1', 'S0=[S.air,S.valley,S.airLift];S.air=[0.00012,...S0[0].slice(1)];S.valley=[0,S0[1][1],S0[1][2]];S.airLift=1', '[S.air,S.valley,S.airLift]=S0')]
if 'v' in opt: V = [V[int(i)] for i in opt['v'].split(',')]
BOOT = "(async()=>{for(let i=0;i<400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}window.S0=0;const E=__sk.engine,st=E.steps;E.steps=function(f){window.S=f.sky;return st.apply(this,arguments)};window.PK=()=>{const W=504,H=300,f=__sk.engine.peek(-1,W,H),u=new Uint16Array(W*H);const a=SK.SHOW===17;for(let i=0;i<W*H;i++){const r=f[i*4],g=f[i*4+1],q=f[i*4+2],is=(v,t)=>Math.abs(v-t)<.012;u[i]=a?(is(r,.5)&&(is(g,.5)||is(g,1))&&(is(q,0)||is(q,1))?1:(is(r,0)||is(r,1))&&is(g,.25)&&(is(q,0)||is(q,1))?2:0):Math.min(65535,r*5000)}const b=new Uint8Array(u.buffer);let s='';for(let i=0;i<b.length;i+=8190)s+=btoa(String.fromCharCode(...b.subarray(i,i+8190)));return s};return JSON.stringify(__sk.errors)})()"
GO = "(async()=>{const H=SK.land.height,R=(id,d)=>SK.lineAt(SK.LAYOUT.roads.find(w=>w.id===id),d),V=(...a)=>__sk.view(...a);%s;for(let i=0;i<4;i++){__sk.advance(12);await new Promise(r=>setTimeout(r,50))}return 1})()"
steps = [dict(viewport=[1512, 900, 2], url='?pause=1&hud=0', label='boot', eval=BOOT)]
for c in C:
    steps.append(dict(label='go', eval=GO % c['eval']))
    for i, (n, on, off) in enumerate(V): steps.append(dict(label='v', eval="(async()=>{%s;for(let i=0;i<3;i++){__sk.advance(8);await new Promise(r=>setTimeout(r,30))}return 1})()" % on, shot=f"{c['id']}-{i}")); steps.append(dict(label='u', eval="(()=>{%s;return 1})()" % off))
    steps.append(dict(label='D:' + c['id'], eval="(SK.SWAP=32,SK.SHOW=0,__sk.advance(1),PK())")); steps.append(dict(label='W:' + c['id'], eval="(()=>{SK.SWAP=0;SK.SHOW=17;__sk.advance(1);const r=PK();SK.SHOW=0;return r})()"))
if '--only' not in sys.argv:
    json.dump(dict(steps=steps), open(out + '/p.json', 'w')); subprocess.run(['node', HERE + '/../shot.mjs', 'http://localhost:5188/bohemia/' + page, out + '/p.json', out], stdout=open(out + '/log.txt', 'w'), stderr=subprocess.STDOUT)
F = {}
for l in open(out + '/log.txt'):
    if l[:2] in ('D:', 'W:'): k, v = l.split(' ', 1); F[k] = np.frombuffer(base64.b64decode(v.strip().strip('"\\').replace('\\', '') + '=='), np.uint16).reshape(300, 504)[::-1].astype(np.float32) / 5000
    elif 'rror' in l or l.startswith('boot'): print(l[:300])
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
for c in C:
    D = F['D:' + c['id']] * 1000; w = np.round(F['W:' + c['id']] * 5000); tree = w == 1; some = w > 0; Z = [('wood 100-260 m', tree & (D > 100) & (D < 260)), ('wood 260-600 m', tree & (D >= 260) & (D < 600)), ('wood over 600 m', tree & (D >= 600)), ('ground 100-600 m', some & ~tree & (D > 100) & (D < 600)), ('near, under 60 m', some & (D < 60))]; Z = [(n, cv2.erode(m.astype(np.uint8), np.ones((3, 3))).astype(bool)) for n, m in Z]
    sky = ~cv2.dilate(some.astype(np.uint8), np.ones((5, 5))).astype(bool)
    print(f"\n{c['id']}: median / darkest tenth / brightest tenth, saturation\n{'':30}" + ''.join(f'{n:>30}' for n, m in Z if m.sum() > 400) + f"{'sky p99':>10}")
    for i, (n, _, _) in enumerate(V):
        a = cv2.resize(cv2.imread(f"{out}/{c['id']}-{i}.png"), (504, 300), interpolation=cv2.INTER_AREA)[:, :, ::-1].astype(np.float32) / 255; Y = lin(a) @ np.array([.2126, .7152, .0722]); S = cv2.cvtColor(a, cv2.COLOR_RGB2HSV)[..., 1]
        print(f'{n:30}' + ''.join(f'{np.median(Y[m]):12.3f} {np.percentile(Y[m], 10):5.3f} {np.percentile(Y[m], 90):5.3f} {np.median(S[m]):5.2f}' for _, m in Z if m.sum() > 400) + (f'{np.percentile(a.max(2)[sky], 99):10.2f}' if sky.sum() > 400 else ''))
