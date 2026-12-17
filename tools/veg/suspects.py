"""python3 tools/veg/suspects.py DIR : how much of the light in the shade each suspect adds (the rest left as it is)"""
import sys, numpy as np
D = np.load(sys.argv[1] + '/terms.npz'); cams = sorted({k.split(':')[0] for k in D.files}); Y = lambda a: a @ np.array([.2126, .7152, .0722], np.float32)
WHAT = {'x11': 'gleam of the sky on leaves', 'x12': 'second ambient, from the far side of the leaf', 'x13': 'soft see-through shadow instead of the map', 'x14': 'sun on leaves times 1.95', 'x15': 'glow of blades, a floor of 0.12 in shade', 'x16': 'feet of grass never darker than 0.44', 'x17': 'light through the leaf', 'x18': 'quick, coarse look at the creases', 'x19': 'grass asks the shadow map from a step towards the sun'}
A = {}
for c in cams:
    f = lambda n: D[c + ':' + n]; w = f('what'); tree = (abs(w[..., 0] - .5) < .012) & (w[..., 2] < .9); gr = ((f('g2')[..., 3] & 15) == 4) & (f('g0')[..., 3] > 0) & (w[..., 0] > .9); sh = Y(f('mask')) < .08
    for k, m in (('broad leaf', tree & (w[..., 1] > .9) & sh), ('needle', tree & (w[..., 1] < .6) & sh), ('grass', gr & sh)):
        for n in ['full', 's_full', *WHAT]: A.setdefault(k, {}).setdefault(n, []).append(Y(f(n))[m])
for k, d in A.items():
    m = {n: float(np.mean(np.minimum(np.concatenate(v), .5))) for n, v in d.items()}; print('%-11s mean in shade now %.4f, as a wall %.4f, too much %.4f' % (k, m['full'], m['s_full'], m['full'] - m['s_full']))
    for n in WHAT: print('     %-50s %+.4f  (%3.0f%% of the light)' % (WHAT[n], m['full'] - m[n], 100 * (m['full'] - m[n]) / m['full']))
