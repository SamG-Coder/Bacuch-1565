const gl=document.querySelector("canvas").getContext("webgl2"),E=__sk.engine,P=Object.getPrototypeOf(gl),per={};let now="";const un=[];
for(const c of E.customs)for(const f of ["draw","steps","drawShadow"])if(c[f]){const g=c[f],n=c.name+(f==="drawShadow"?" TIEN":"");un.push([c,f,g]);c[f]=f==="steps"?function*(...a){const it=g.apply(this,a);for(;;){now=n;const r=it.next();now="";if(r.done)return r.value;yield r.value}}:function(...a){const was=now;now=n;const q=g.apply(this,a);now=was;return q}}
const add=(n,i)=>{const e=per[now||"ine"]||(per[now||"ine"]=[0,0,0]);e[0]++;e[1]+=i;e[2]+=n*i};const old={};
const W=(k,f)=>{old[k]=P[k];P[k]=function(...a){f(a);return old[k].apply(this,a)}};
W("drawElementsInstanced",a=>add(a[1]/3,a[4]));W("drawElements",a=>add(a[1]/3,1));W("drawArraysInstanced",a=>add(a[0]===4?a[2]/3:a[2]-2,a[3]));W("drawArrays",a=>add(a[0]===4?a[2]/3:a[2]-2,1));
const N=8;for(let i=0;i<N;i++){const c=__sk.camera;c.pos[0]+=.05;c.pos[2]+=.06;c.yaw+=.004;__sk.advance(1)}
for(const k in old)P[k]=old[k];for(const [c,f,g] of un)c[f]=g;
return {sum:Object.values(per).reduce((s,x)=>s+x[2],0)/N/1e6,per:Object.entries(per).map(([k,x])=>[k,+(x[0]/N).toFixed(0),+(x[1]/N).toFixed(0),+(x[2]/N/1e3).toFixed(0)]).sort((a,b)=>b[3]-a[3])}
