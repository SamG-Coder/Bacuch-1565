"""Whole sets too: sady=cellLeast:.1+cellGain:1.7,cellLeast:.38+cellGain:1
Try a number of the light desk without building.   python3 tools/look/skus.py PAGE fleck=0.5,0.7,0.9 [cams=smrecina,les]     (names: src/core/05e-light-desk.js)
One game, one place; for each value the picture and what it does to the faults: how much is sunk in black, the black of the background, sun to shade on the ground, grain."""
import sys, os, cv2
from pohlady import *
T = os.environ['T']; page = sys.argv[1]; opt = dict(a.split('=', 1) for a in sys.argv[2:] if '=' in a); cams = opt.pop('cams', 'smrecina,les').split(','); out = T + '/skus'; steps = []
for c in cams:
    steps.append(dict(label='go', eval=go(c))); steps += [take(f'M:{c}', 'kind')]
    for n, vs in opt.items():
        for v in vs.split(','): steps.append(dict(label='set', eval=settle("SK.LIGHT.reset();" + (f"SK.LIGHT.set('{n}',{v})" if n != 'sady' else ';'.join("SK.LIGHT.set('%s',%s)" % tuple(z.split(':')) for z in v.split('+') if z))), shot=f'{c}-{n}-{vs.split(chr(44)).index(v)}'))
    steps.append(dict(label='x', eval='(SK.LIGHT.reset(),1)'))
F = run(page, out, steps, '&desk=1'); lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
print(f"{'':34}utopene 0-10 m   cierna 25-100 m   slnko/tien na zemi   zrno blizko")
for c in cams:
    k = F[c + ':kind']; K, d, s = np.round(k[..., 0]), k[..., 1] * 1000, k[..., 2]
    for n, vs in opt.items():
        for v in vs.split(','):
            Y = lum(lin(cv2.resize(cv2.imread(f'{out}/{c}-{n}-{vs.split(chr(44)).index(v)}.png')[:, :, ::-1], (W, H)).astype(np.float32) / 255)); e = np.log2(Y + .002); m = cv2.blur(e, (9, 9)); g = np.sqrt(np.maximum(cv2.blur(e * e, (9, 9)) - m * m, 0)); near, far = (d > 0) & (d < 10), (d > 25) & (d < 100); a, b = (K == 3) & (s > .6) & (d < 25), (K == 3) & (s < .12) & (d < 25)
            print(f'{c:10} {n} {v[:40]:10}'.ljust(34) + f'{(Y[near] < .003).mean() * 100:8.1f} %' + (f'{np.percentile(Y[far], 5):18.4f}' if far.sum() > 3000 else ' ' * 17 + '-') + (f'{np.median(Y[a]) / np.median(Y[b]):17.1f}x' if a.sum() > 200 and b.sum() > 500 else ' ' * 17 + '-') + f'{np.median(g[near]):15.2f}')

# DRUHY=1: how bright each kind of thing is at one place, 6 to 35 steps off: the dark end, the middle, the bright end. Leaves of one wood belong together
if os.environ.get('DRUHY'):
    print(f"{'brightness 6-35 m (p10 / mid / p90)':34}" + ''.join(f'{n:24}' for n in ('leaves of big trees', 'young beeches and herbs', 'trunks', 'ground and leaves')))
    for c in cams:
        k = F[c + ':kind']; K, d = np.round(k[..., 0]), k[..., 1] * 1000
        for n, vs in opt.items():
            for i, v in enumerate(vs.split(',')):
                Y = lum(lin(cv2.resize(cv2.imread(f'{out}/{c}-{n}-{i}.png')[:, :, ::-1], (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255)); r = ''
                for ks in ((20, 23), (11,), (21, 12), (3, 5)):
                    m = np.isin(K, ks) & (d > 6) & (d < 35); r += f'{"%.4f %.4f %.3f" % tuple(np.percentile(Y[m], [10, 50, 90])) if m.sum() > 1500 else "-":24}'
                print(f'{c:10} {v[:40]}'.ljust(34)[:60] + ' ' + r)
