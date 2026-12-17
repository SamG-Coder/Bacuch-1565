"""Asks the game something at a place.   python3 tools/look/sonda.py PAGE PLACE 'js expression' ['js' ...]"""
import sys, os
from pohlady import *
T = os.environ['T']; F = run(sys.argv[1], T + '/sonda', [dict(label='go', eval=go(sys.argv[2]))] + [dict(label=f'T:{i}', eval=f"(async()=>JSON.stringify(await({e})))()") for i, e in enumerate(sys.argv[3:])] + [dict(label='s', eval=settle(n=4), shot='obraz')])
for k, v in F.items(): print(k, v)
