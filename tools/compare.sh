#!/bin/zsh
# compare.sh <ref no> <round label>: renders the saved view and lays it beside the owner's screenshot.
# The screenshots stay outside the project (REFS); the sheets go to OUT, never into the repository.
cd "${0:A:h}/.."; T=${T:-${TMPDIR:-/tmp}/bacuch}; n=$1; l=$2
python3 - $n $l $T <<'P'
import json,sys
n,l,T=sys.argv[1:]; r=json.load(open('tools/refs.json'))[n]
boot="(async()=>{for(let i=0;i<300;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break; await new Promise(r=>setTimeout(r,500))} return __sk.errors})()"
json.dump({"steps":[{"viewport":[1280,720,1.5],"url":"?pause=1&hud=0&tex=1024","label":"boot","eval":boot},{"eval":"(async()=>{await __sk.view(%s,'%s'); const s=__sk.stats(), b=__sk.bench(40); await __sk.view(%s); return {ms:b.msPerFrame,draws:s.draws,tris:s.triangles,shadow:s.shadowTriangles,render:s.render}})()"%(r['view'],r['hour'],r['view']),"wait":300,"label":"cmp%s-%s"%(n,l),"shot":"cmp%s-%s"%(n,l)}]},open(T+'/cmp.json','w'))
P
node tools/shot.mjs http://localhost:5188/bohemia/ $T/cmp.json $T/shots 2>&1 | grep -v "^shot\|NOT READY" | cut -c1-700
python3 - $n $l $T <<'P'
import sys; from PIL import Image
n,l,T=sys.argv[1:]; a=Image.open(f'{T}/ref/r{n}.png').convert('RGB').resize((1280,720)); b=Image.open(f'{T}/shots/cmp{n}-{l}.png').convert('RGB').resize((1280,720),Image.LANCZOS)
s=Image.new('RGB',(2564,720),(255,255,255)); s.paste(a,(0,0)); s.paste(b,(1284,0)); s.save(f'{T}/cmp{n}-{l}.jpg',quality=90)
P
