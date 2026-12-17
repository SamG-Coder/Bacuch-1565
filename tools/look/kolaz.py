"""Before and after side by side, with numbers under them.   python3 tools/look/kolaz.py BEFORE AFTER [cams=moj,dedina] [out=report/kolaz.jpg]   (names of report/zlate/*)"""
import sys, os, json
from PIL import Image, ImageDraw, ImageFont
R = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../../report'); a, b = sys.argv[1:3]; o = dict(x.split('=', 1) for x in sys.argv[3:]); cams = o.get('cams', 'moj,dedina').split(','); W, H, P = 1512, 850, 64
F = lambda s: ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', s); D = {n: json.load(open(f'{R}/zlate/{n}/cisla.json')) for n in (a, b)}; S = Image.new('RGB', (W * 2 + 12, (H + P + 12) * len(cams)), '#15160f'); d = ImageDraw.Draw(S); z = lambda v, n: f'{v:.{n}f}'.replace('.', ',')
from forest_metrics import metrics
for j, c in enumerate(cams):
    for i, (n, t) in enumerate(((a, 'PRED'), (b, 'PO'))):
        p = f'{R}/zlate/{n}/{c}.jpg'; S.paste(Image.open(p).convert('RGB').resize((W, H), Image.LANCZOS), (i * (W + 12), j * (H + P + 12))); m = metrics(p)
        d.text((i * (W + 12) + 18, j * (H + P + 12) + H + 16), f"{t}   a* {z(m['lab_mean_a'], 1)}   b* {z(m['lab_mean_b'], 1)}   green in sun {z(m['green_lit_chroma'], 0)}   green in shade {z(m['green_shade_hue'], 0)}°   brown {z(m['brown_share_pct'], 1)} %   sun/shade {z(m['ground_sun_shade_ratio'], 1)}", font=F(25), fill='#e9e6da')
out = o.get('out', R + '/kolaz.jpg'); S.save(out, quality=90); print(out, S.size)
