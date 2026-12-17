"""python3 tools/veg/shoot.py PAGE NAME [cams=slope,...] [terms] [set='js'] : the fixed cameras of VEGETATION-LIGHT.md. For each the finished picture, the same with
whatever grows lit as a wall is (swap1: with the shade worked into it, swap2: without); with 'terms' also the raw light, each part alone, read before air and film.
Results go to $T/veg/NAME"""
import os, sys, json, subprocess, base64, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); T = os.environ['T']; page, name = sys.argv[1:3]; opt = dict(a.split('=', 1) for a in sys.argv[3:] if '=' in a); out = f'{T}/veg/{name}'; os.makedirs(out, exist_ok=True)
C = [c for c in json.load(open(HERE + '/cams.json')) if 'cams' not in opt or c['id'] in opt['cams'].split(',')]
TERMS = [('full', 0, 0), ('direct', 1, 0), ('ambient', 2, 0), ('ao', 3, 0), ('shadow', 4, 0), ('seen', 8, 0), ('nook', 9, 0), ('through', 16, 0), ('albedo', 13, 0), ('what', 17, 0), ('s_full', 0, 1), ('s_direct', 1, 1), ('s_ambient', 2, 1), ('s_ao', 3, 1), ('s_shadow', 4, 1), ('s2_full', 0, 2), ('mask', 4, 3)]
if 'suspects' in sys.argv: TERMS = [('full', 0, 0), ('what', 17, 0), ('mask', 4, 3), ('s_full', 0, 1)] + [('x%d' % k, 0, k) for k in range(11, 20)]; sys.argv += ['terms', 'noswap']
BOOT = "(async()=>{for(let i=0;i<400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}%s;window.PK=(w)=>{const W=504,H=300,f=__sk.engine.peek(w,W,H);if(typeof f==='string')return f;let u;if(w<0){u=new Uint16Array(W*H*3);for(let i=0;i<W*H;i++)for(let k=0;k<3;k++)u[i*3+k]=Math.max(0,Math.min(65535,Math.round((Math.log2(Math.max(f[i*4+k],0)+1e-5)+17)*1800)))}else u=f;const b=new Uint8Array(u.buffer);let s='';for(let i=0;i<b.length;i+=8190)s+=btoa(String.fromCharCode(...b.subarray(i,i+8190)));return s};return JSON.stringify(__sk.errors)})()" % opt.get('set', '')
GO = "(async()=>{SK.STILL=0;SK.SHOW=0;SK.SWAP=0;const H=SK.land.height,R=(id,d)=>SK.lineAt(SK.LAYOUT.roads.find(w=>w.id===id),d),V=(...a)=>__sk.view(...a);%s;for(let i=0;i<4;i++){__sk.advance(12);await new Promise(r=>setTimeout(r,50))}return 1})()"
steps = [dict(viewport=[1512, 900, 2], url='?pause=1&hud=0', label='boot', eval=BOOT)]
for c in C:
    steps.append(dict(label='go-' + c['id'], eval=GO % c['eval'], shot=c['id']))
    if 'noswap' not in sys.argv: steps += [dict(label='x', eval="(async()=>{SK.SWAP=%d;for(let i=0;i<3;i++){__sk.advance(10);await new Promise(r=>setTimeout(r,40))}return 1})()" % k, shot=f"{c['id']}-swap{k}") for k in (1, 2)]
    if 'terms' in sys.argv: steps += [dict(label='still', eval='(SK.STILL=1002,SK.SHOW=0,SK.SWAP=0,__sk.advance(3),1)')]
    if 'terms' in sys.argv: steps += [dict(label=f"T:{c['id']}:{n}", eval="(__sk.resume,SK.SHOW=%d,SK.SWAP=%d,__sk.advance(2),PK(-1))" % (s, w)) for n, s, w in TERMS] + [dict(label=f"T:{c['id']}:g{k}", eval="(SK.SHOW=0,SK.SWAP=0,__sk.advance(1),PK(%d))" % k) for k in range(3)]
json.dump(dict(steps=steps), open(out + '/p.json', 'w')); subprocess.run(['node', HERE + '/../shot.mjs', 'http://localhost:5188/bohemia/' + page, out + '/p.json', out], stdout=open(out + '/log.txt', 'w'), stderr=subprocess.STDOUT)      # to a file: a pipe is cut short when node leaves
D = {}
for l in open(out + '/log.txt'):
    if l.startswith('T:'):
        k, v = l.split(' ', 1); _, c, n = k.split(':'); v = v.strip().strip('"\\')
        if v.startswith('error') or len(v) < 999: print(k, v[:100]); continue
        # every piece of 8190 bytes is whole base64 by itself
        b = base64.b64decode(v.replace('\\', '') + '=='); D[c + ':' + n] = (np.frombuffer(b, np.uint8).reshape(300, 504, 4) if n[0] == 'g' else (2 ** (np.frombuffer(b, np.uint16).astype(np.float32) / 1800 - 17) - 1e-5).clip(0).reshape(300, 504, 3))[::-1]
    elif 'rror' in l or l.startswith('boot'): print(l[:500])
if D: np.savez_compressed(out + '/terms.npz', **D); print(len(D), 'fields')
