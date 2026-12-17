"""Writes the two measuring plans that tools/shot.mjs runs (LOD-PLAN.md, step 0):
   parity.json  every kind of tree alone, at each distance where one level gives way to the next, drawn at both levels
   pops.json    a 20 s walk and a 20 s flight, drawn picture by picture; what jumps is found by pops.py
   usage: plans.py OUTDIR """
import json, sys
out = sys.argv[1]
boot = dict(viewport=[1512, 900, 2], url='?hud=0', label='boot', eval="(async()=>{for(let i=0;i<400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break;await new Promise(r=>setTimeout(r,250))}return JSON.stringify(__sk.errors)})()")
parity = """(async()=>{const A=SK.treeAudit,E=__sk.engine,c=document.querySelector('canvas'),out=[];for(const m of E.customs)if(m.name!=='trees')m.visible=false;
const by={};for(let r=0;r<A.rows.length/12;r++){const k=Math.floor(A.rows[r*12+11]),t=A.kinds[k],h=t.height*A.rows[r*12+3],s=(t.height>4?'':'bush ')+t.species;const o=r*8;if(Math.hypot(A.info[o],A.info[o+2])>420)continue;if(!by[s]||h>by[s].h&&h<26)by[s]={r,h,k}}
const cv=document.createElement('canvas'),g=cv.getContext('2d');
for(const s in by){const {r,h}=by[s],o=r*8,I=A.info,x=I[o],y=I[o+1],z=I[o+2],br=I[o+3],e0=I[o+4],e1=I[o+5],g_=A.kinds[by[s].k].group,f=E.size[1]*.5*1.732,eP=SK.clamp(2*br*f/(g_?250:330),e1*.9,e1*4.6),at=[e0,e1,Math.min(e1*2.1,eP*.8),eP];
 SK.treeOnly=r;for(let j=0;j<4;j++){const D=at[j]+I[o+6],P=[x+D*.83,y-h/2+1.7,z+D*.56],pic=[];for(const lv of [-1,j,j+1]){SK.treeOnly=lv<0?-5:r;SK.treeLevel=Math.max(0,lv);await __sk.view(P,[x,y,z],60,'day');for(let i=0;i<10;i++)__sk.turn(.02);const q=Math.min(1500,Math.ceil(2.3*br*f/Math.hypot(D,1)));cv.width=cv.height=q;g.drawImage(c,(c.width-q)/2|0,(c.height-q)/2|0,q,q,0,0,q,q);pic.push(cv.toDataURL('image/png'))}
 out.push({s,h:+h.toFixed(1),j,D:+at[j].toFixed(0),pic})}}
SK.treeOnly=SK.treeLevel=undefined;window.PAR=out;return JSON.stringify(out.map(o=>[o.s,o.h,o.j,o.D]))})()"""
json.dump(dict(steps=[boot, dict(label='par', eval=parity)] + [dict(label='p%d' % i, eval="JSON.stringify((window.PAR||[]).slice(%d,%d))" % (i * 4, i * 4 + 4)) for i in range(14)]), open(out + '/parity.json', 'w'))
pops = """(async()=>{const c=document.querySelector('canvas'),A=SK.treeAudit,W=168,H=100,cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d',{willReadFrequently:true});const out={W,H,f:[]};const way=%s;
await __sk.view(...way(0),60,'day');for(let i=0;i<12;i++)__sk.turn(.03);let was=A.level.slice();window.BIG=[];
for(let i=0;i<%d;i++){const [p,t]=way(i/%d);__sk.look?__sk.look(p,t):0;%s;__sk.turn(.05);g.drawImage(c,0,0,W,H);const d=g.getImageData(0,0,W,H).data;let s='';for(let q=0;q<W*H;q++)s+=String.fromCharCode(Math.min(255,d[q*4]*.3+d[q*4+1]*.59+d[q*4+2]*.11|0));let n=0;for(let r=0;r<was.length;r++)if(A.level[r]!==was[r]){n++;was[r]=A.level[r]}out.f.push([n,btoa(s)]);if(i%%4===0)await new Promise(r=>setTimeout(r,20))}
return JSON.stringify(out)})()"""
json.dump(dict(boot=boot, pops=pops), open(out + '/pops.tpl', 'w'))
