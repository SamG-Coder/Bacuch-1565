import sys,json
s=sys.stdin.read().strip()
try:
    q=json.loads(json.loads(s)) if s.startswith('"') else json.loads(s)
except Exception as e: print(s[:1500]); sys.exit()
print(json.dumps(q)[:2500])
