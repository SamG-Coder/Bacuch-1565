"""python3 tools/veg/terms.py DIR : what lights a wall, a leaf and a blade, each part alone (raw light, before air, lens and film).
In the shade: where the shadow map, asked as a wall asks it, says there is no sun. In the sun: where it says there is nothing in the way"""
import sys, numpy as np
D = np.load(sys.argv[1] + '/terms.npz'); cams = sorted({k.split(':')[0] for k in D.files}); Y = lambda a: a @ np.array([.2126, .7152, .0722], np.float32)
def unfold(g):
    p = g[..., :2].astype(np.float32) / 255 * 2 - 1; n = np.dstack([p, 1 - np.abs(p[..., 0]) - np.abs(p[..., 1])]); t = np.maximum(-n[..., 2], 0); n[..., 0] += np.where(n[..., 0] >= 0, -t, t); n[..., 1] += np.where(n[..., 1] >= 0, -t, t); return n / np.linalg.norm(n, axis=2, keepdims=True)
acc = {}
for c in cams:
    f = lambda n: D[c + ':' + n]; w = f('what'); kind = f('g2')[..., 3] & 15; some = f('g0')[..., 3] > 0; N = unfold(f('g1')); tree = (abs(w[..., 0] - .5) < .012) & ((abs(w[..., 1] - .5) < .012) | (w[..., 1] > .985) & (w[..., 1] < 1.015)) & ((w[..., 2] < .01) | (w[..., 2] > .985) & (w[..., 2] < 1.015)); thin = w[..., 0] > .9; solid = (w[..., 0] < .1) & (abs(w[..., 1] - .25) < .05); far = w[..., 2] > .9
    cls = {'wall': solid & some & (kind == 0) & (abs(N[..., 1]) < .35), 'soil, road': solid & some & (kind == 3), 'broad leaf, mesh or near': tree & (w[..., 1] > .9) & ~far, 'needle': tree & (w[..., 1] < .6) & ~far, 'crown over 300 m': tree & far, 'grass': some & (kind == 4) & ~tree, 'herb, fern': some & (kind >= 10) & ~tree & thin}
    sh = Y(f('mask')); cols = {n: Y(f(n)) for n in ('full', 'direct', 'ambient', 'ao', 'shadow', 'seen', 'through', 'albedo', 's_full', 's_ambient', 's_ao', 's2_full')}
    for k, m in cls.items():
        for light, q in (('shade', sh < .08), ('sun', sh > .75)):
            z = m & q
            if z.sum() > 40: acc.setdefault((k, light), []).append((c, {n: v[z] for n, v in cols.items()}))
print('%-26s %-5s %7s | %7s %7s %7s %7s | %6s %6s %6s | %8s %8s | %s' % ('', '', 'points', 'full', 'direct', 'ambient', 'glow', 'shadow', 'ao', 'sky', 'as wall', 'times', 'ambient / albedo'))
for light in ('shade', 'sun'):
    for (k, l), L in acc.items():
        if l != light: continue
        J = {n: np.concatenate([d[n] for _, d in L]) for n in L[0][1]}; m = lambda n: float(np.median(J[n]))
        print('%-26s %-5s %7d | %7.4f %7.4f %7.4f %7.4f | %6.2f %6.2f %6.2f | %8.4f %7.1fx | %.2f' % (k, l, len(J['full']), m('full'), m('direct'), m('ambient'), m('through'), m('shadow'), m('ao'), m('seen'), m('s_full'), m('full') / max(m('s_full'), 1e-5), m('ambient') / max(m('albedo'), 1e-4)))
print('\nwhole crowns and fields, every point, median light now / as a wall')
for c in cams:
    f = lambda n: Y(D[c + ':' + n]); w = D[c + ':what']; tree = (abs(w[..., 0] - .5) < .012) & ((abs(w[..., 1] - .5) < .012) | (w[..., 1] > .985) & (w[..., 1] < 1.015)) & ((w[..., 2] < .01) | (w[..., 2] > .985) & (w[..., 2] < 1.015)); gr = ((D[c + ':g2'][..., 3] & 15) == 4) & (D[c + ':g0'][..., 3] > 0) & ~tree
    print('%-9s' % c, *['%s %.4f / %.4f = %.1fx ' % (n, np.median(f('full')[m]), np.median(f('s_full')[m]), np.median(f('full')[m]) / max(np.median(f('s_full')[m]), 1e-5)) for n, m in (('trees near', tree & (w[..., 2] < .9)), ('trees far', tree & (w[..., 2] > .9)), ('grass', gr)) if m.sum() > 300])
