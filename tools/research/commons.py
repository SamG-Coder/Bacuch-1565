#!/usr/bin/env python3
"""Pictures for the study of rooms, from Wikimedia Commons: for looking at only, never for the game.
   commons.py THEME KIND "query" [n]   -> research/interiery/THEME/*.jpg + research/interiery/zdroje.json (url, author, licence, what, how far to trust it)"""
import sys, os, re, json, html, time, urllib.parse, urllib.request, urllib.error
theme, kind, q = sys.argv[1:4]; n = int(sys.argv[4]) if len(sys.argv) > 4 else 6
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'research', 'interiery'); D = os.path.join(R, theme); os.makedirs(D, exist_ok=True)
J = os.path.join(R, 'zdroje.json'); db = json.load(open(J)) if os.path.exists(J) else {}
H = {'User-Agent': 'InteriorStudy/1.0 (research script)'}
def get(u):
    for k in range(5):
        time.sleep(2.5)
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=40).read()
        except urllib.error.HTTPError as e:
            if e.code != 429: raise
            time.sleep(int(e.headers.get('Retry-After') or 0) or 15 * (k + 1))
    raise RuntimeError('429')
a = {'action': 'query', 'format': 'json', 'generator': 'search', 'gsrnamespace': 6, 'gsrsearch': q + ' filetype:bitmap', 'gsrlimit': n, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata', 'iiurlwidth': 960}
if q.startswith('cat:'): a = {**{k: v for k, v in a.items() if not k.startswith('gsr')}, 'generator': 'categorymembers', 'gcmtitle': 'Category:' + q[4:], 'gcmtype': 'file', 'gcmlimit': n}
r = json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(a)))
cl = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', s or ''))).strip()
for p in sorted(r.get('query', {}).get('pages', {}).values(), key=lambda p: p.get('index', 0)):
    i = p['imageinfo'][0]; m = i.get('extmetadata', {}); g = lambda k: cl(m.get(k, {}).get('value'))
    name = re.sub(r'[^A-Za-z0-9]+', '-', p['title'][5:].rsplit('.', 1)[0])[:60].strip('-') + '.jpg'; f = os.path.join(D, name)
    if not os.path.exists(f):
        try: open(f, 'wb').write(get(i.get('thumburl') or i['url']))
        except Exception as e: print('!', name, e); continue
    db[theme + '/' + name] = {'nazov': p['title'][5:], 'url': i['descriptionurl'], 'autor': g('Artist')[:120], 'licencia': g('LicenseShortName'), 'datum': g('DateTimeOriginal')[:60], 'co': g('ImageDescription')[:300], 'druh': kind}
    print(theme + '/' + name, '|', g('LicenseShortName'), '|', g('DateTimeOriginal')[:30], '|', g('ImageDescription')[:110])
json.dump(db, open(J, 'w'), ensure_ascii=False, indent=1)
