"""flora.bin: a JSON head, then the pictures (webp) and the models. pack.py <bakeDir> <flora.bin>"""
import sys, json, io, struct
from PIL import Image, ImageFilter
src, dst = sys.argv[1:3]
meta = json.load(open(src + '/meta.json')); blobs = []; at = 0
def put(b):
    global at
    b += b'\0' * (-len(b) % 4); r = [at, len(b)]; blobs.append(b); at += len(b); return r
def webp(im, q): s = io.BytesIO(); im.save(s, 'WEBP', quality=q, alpha_quality=95, exact=True, method=4); return put(s.getvalue())
def raw(f, n): return Image.frombytes('RGBA', (n, n), open(f'{src}/{f}.raw', 'rb').read())
def bleed(im, alpha):
    """the colour of the leaves runs on under the empty parts, so no dark rim shows"""
    base = Image.new('RGB', im.size); base.paste(im.convert('RGB'), mask=alpha); acc = base.copy(); cov = alpha
    for rad in (1, 2, 4, 8, 16, 32):
        b = base.filter(ImageFilter.BoxBlur(rad)); a = alpha.filter(ImageFilter.BoxBlur(rad))
        px = [tuple(min(255, int(c * 255 / k)) if k else 0 for c in p) for p, k in zip(b.getdata(), a.getdata())]
        f = Image.new('RGB', im.size); f.putdata(px); hole = Image.composite(cov.point(lambda v: 255 if v < 8 else 0), Image.new('L', im.size, 0), a.point(lambda v: 255 if v >= 8 else 0)); acc.paste(f, mask=hole); cov = Image.composite(a, cov, hole)
    return acc
for l in meta['layers']:
    im = raw(l.pop('file'), l['size']).resize((512, 512), Image.BOX); a = im.getchannel('A'); im = bleed(im, a); im.putalpha(a); l['c'] = webp(im, 88)
for p in meta['plants']:
    f = p.pop('file')
    if p['card'] < 0:   # a shrub of cards has no pictures of its own: its far model is fewer, larger cards
        p['levels'] = [{'v': put(open(f'{src}/{f}_{k}v.raw', 'rb').read()), 'i': put(open(f'{src}/{f}_{k}i.raw', 'rb').read())} for k in (0, 1)]; continue
    im = raw(f + '_card', 512); a = im.getchannel('A'); c = bleed(im, a); c.putalpha(a); p['c'] = webp(c, 88)
    p['n'] = webp(raw(f + '_nrm', 512).resize((256, 256), Image.BOX).convert('RGB').convert('RGBA'), 80)
    p['levels'] = [{'v': put(open(f'{src}/{f}_{k}v.raw', 'rb').read()), 'i': put(open(f'{src}/{f}_{k}i.raw', 'rb').read())} for k in (0, 1)]
head = json.dumps(meta).encode(); head += b' ' * (-len(head) % 4)
open(dst, 'wb').write(struct.pack('<I', len(head)) + head + b''.join(blobs)); print(round(at / 1e6, 1), 'MB')
