import sys, json, io, struct
import numpy as np
from PIL import Image
src, dst = sys.argv[1:3]
meta = json.load(open(src + '/meta.json')); blobs = []; at = 0
def put(b):
    global at
    b += b'\0' * (-len(b) % 4); r = [at, len(b)]; blobs.append(b); at += len(b); return r
tex = []
def keep(a):
    '''smaller pictures of a twig lose leaves at their cut edge: how much each size must be
    strengthened to keep as much leaf as the full one has'''
    want = (a > .45).mean(); cut = []
    for m in range(8):
        if m: a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
        lo, hi = .3, 6.
        for _ in range(24):
            k = (lo + hi) / 2
            if (np.repeat(np.repeat(a, 2, 0), 2, 1) * k > .45).mean() > want: hi = k
            else: lo = k
        cut.append(round(min(3., hi), 3))
    return cut
alpha = lambda f: np.asarray(Image.open(f))[..., 3].astype(np.float32) / 255
for s in meta['species']:
    if True:
        e = {}
        for c in 'cs':
            im = Image.open(f'{sys.argv[3]}/{s}_spray_{c}.png')
            q = io.BytesIO(); im.save(q, 'WEBP', quality=90, alpha_quality=100, exact=True, method=4); e[c] = put(q.getvalue())
        e['cut'] = keep(alpha(f'{sys.argv[3]}/{s}_spray_c.png')); e['far'] = keep(alpha(f'{sys.argv[3]}/{s}_bough_c.png')); print(s, e['cut'][:5], e['far'][:6])
        tex.append(e)
# the boughs: two kinds of tree share one picture, one above the other (bough layer = kinds + i // 2)
for i in range(0, len(meta['species']), 2):
    e = {}
    for c in 'cs':
        im = Image.new('RGBA', (1024, 1024))
        for k, s in enumerate(meta['species'][i:i + 2]): im.paste(Image.open(f'{sys.argv[3]}/{s}_bough_{c}.png'), (0, k * 512))
        q = io.BytesIO(); im.save(q, 'WEBP', quality=90, alpha_quality=100, exact=True, method=4); e[c] = put(q.getvalue())
    tex.append(e)
meta['textures'] = tex
for t in meta['trees']:
    for l in t['levels']:
        l['v'] = put(open(f"{src}/{l['file']}_v.raw", 'rb').read()); l['i'] = put(open(f"{src}/{l.pop('file')}_i.raw", 'rb').read())
head = json.dumps(meta).encode(); head += b' ' * (-len(head) % 4)
open(dst, 'wb').write(struct.pack('<I', len(head)) + head + b''.join(blobs)); print(len(head), at / 1e6, 'MB')
