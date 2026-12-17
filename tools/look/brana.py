"""The gate after every merge: is the new page as good and as fast as the last good one?   Only the coordinator runs it, while nobody else uses the card.
   T=out python3 tools/look/brana.py NAME NEW.html BASE_NAME BASE.html [cams=moj,husty,dedina] [speed=0] [shots=0]
Speed: both pages right after one another, then in the other order (a warm machine is slower, so one order alone lies). Picture: the golden views against the numbers of BASE_NAME (report/zlate).
Writes a line to docs/benchmark.jsonl and prints what grew worse."""
import sys, os, json, subprocess, threading, functools, http.server, time
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(H + '/../..'); name, new, base, old = sys.argv[1:5]; o = dict(a.split('=', 1) for a in sys.argv[5:]); T = os.environ['T']; cams = o.get('cams', 'moj,husty,dedina'); line = dict(name=name, base=base, when=time.strftime('%Y-%m-%d %H:%M')); bad = []
if o.get('speed') != '0':
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=R + '/..')); threading.Thread(target=srv.serve_forever, daemon=True).start()
    v = json.load(open(H + '/zlate.json')); fx = T + '/brana-miesta.json'; json.dump({c: [v[c]['pos'], v[c]['to'], v[c]['fov']] for c in cams.split(',')}, open(fx, 'w')); S = {}
    for pages in (f'{old},{new}', f'{new},{old}'):
        subprocess.run([sys.executable, H + '/rychlost.py', pages, 'fixed=' + fx, 'cams=' + cams], env=dict(os.environ, PORT=str(srv.server_address[1])), stdout=subprocess.DEVNULL)
        for k, w in json.load(open(T + '/rychlost/vysledok.json')).items():
            p, c = k.split('|'); m, f = w; f = json.loads(f) if isinstance(f, str) else f
            if m: S.setdefault((c, p), []).append((m.get('best', m['ms']), m['tri'], f))      # the quick pictures, not the middle ones: those swing by five percent from run to run whatever the page
    line['ms'] = {}
    for c in cams.split(','):
        a, b = S.get((c, old)), S.get((c, new))
        if not a or not b: bad.append(f'{c}: speed was not measured'); continue
        x, y = (sum(q[0] for q in z) / len(z) for z in (a, b)); line['ms'][c] = [round(x, 1), round(y, 1)]; print(f'{c:10} {x:6.1f} -> {y:6.1f} ms  ({(y / x - 1) * 100:+.0f} %)   triangles {a[0][1] / 1e6:.1f} -> {b[0][1] / 1e6:.1f} M')
        if y > x * 1.04: bad.append(f'{c}: slower by {y - x:.0f} ms')
        st = lambda z: {k: sum(q[2]['ms'].get(k, 0) for q in z) / len(z) for k in z[0][2]['ms']} if z[0][2] else {}
        A, B = st(a), st(b); print('           grew most costly: ' + ', '.join(f'{k} {B[k] - A.get(k, 0):+.1f}' for k in sorted(B, key=lambda k: A.get(k, 0) - B[k])[:5]))
if o.get('shots') != '0':
    subprocess.run([sys.executable, H + '/zlate.py', name, new]); A, B = (json.load(open(f'{R}/report/zlate/{n}/cisla.json')) for n in (base, name)); line['cisla'] = {c: {k: round(v, 2) for k, v in B[c].items() if isinstance(v, (int, float))} for c in B}
    GOAL = dict(pomer=(4.5, 8), plochy=(28, 40), detail=(.8, 1.0), tmave=(8, 12), cierne=(0, 3), koruny=(110, 140), a=(-4.5, -3), b=(9, 11), zelslnko=(28, 33), zeltien=(125, 135), hneda=(0, 8)); far = lambda v, g: max(g[0] - v, v - g[1], 0)      # how far from the goal: worse is farther
    for c in ('moj', 'husty', 'proti', 'cistinka'):
        for k, g in GOAL.items():
            if c in A and c in B and far(B[c][k], g) > far(A[c][k], g) + .05 * (g[1] - g[0]) + .02 * abs(g[1]): bad.append(f'{c}: {k} {A[c][k]:.2f} -> {B[c][k]:.2f} (target {g[0]}-{g[1]})')
    for c in B:
        if c in A and B[c]['ostrost'] < A[c]['ostrost'] * .97: bad.append(f'{c}: less sharp {A[c]["ostrost"]:.0f} -> {B[c]["ostrost"]:.0f}')
import leto
if o.get('shots') != '0':
    for c in ('moj', 'husty', 'okraj', 'proti', 'cistinka'):
        p, q = (f'{R}/report/zlate/{n}/{c}.jpg' for n in (name, base))
        if not os.path.exists(p) or not os.path.exists(q): continue
        m, w = leto.crowns(p), leto.crowns(q); line.setdefault('koruny', {})[c] = {k: round(v, 2) for k, v in m.items()}
        if m['pale'] > 2: bad.append(f"{c}: crowns are pale, {m['pale']:.1f} % in the worst third (at most 2, before {w['pale']:.1f})")
        if m['lit'] < w['lit'] - .3 and m['lit'] < 6: bad.append(f"{c}: fewer lit leaves {w['lit']:.1f} -> {m['lit']:.1f} % (target 6-9)")
        if m['chroma'] < w['chroma'] - .5 and m['chroma'] < 23: bad.append(f"{c}: the green of the crowns lost colour {w['chroma']:.1f} -> {m['chroma']:.1f} (target 23-26)")
line['horsie'] = bad; open(R + '/docs/benchmark.jsonl', 'a').write(json.dumps(line, ensure_ascii=False) + '\n'); print('\n' + ('PASSED' if not bad else 'WORSE:\n  ' + '\n  '.join(bad)))
