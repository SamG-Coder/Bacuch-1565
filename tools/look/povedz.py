"""Ask the game anything: python3 tools/look/povedz.py PAGE cams=les,dedina "javascript expression" ...   prints the answers for each place"""
import sys, os, json
import pohlady as P
from pohlady import *
T = os.environ['T']; page = sys.argv[1]; cams = ['les']; J = []
for a in sys.argv[2:]:
    if a.startswith('cams='): cams = a[5:].split(',')
    else: J.append(a)
P.W, P.H = 1512, 900; os.environ['DPR'] = '2'; st = []
for c in cams: st += [dict(label='go', eval=go(c))] + [dict(label=f'T:{c}:{i}', eval=j) for i, j in enumerate(J)]
F = run(page, T + '/povedz', st)
for c in cams:
    for i, j in enumerate(J): print(f'== {c}:', json.dumps(F.get(f'{c}:{i}'), indent=None)[:6000])
