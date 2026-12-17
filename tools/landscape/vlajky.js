const E=__sk.engine,N=16,o=[];const b=()=>{__sk.advance(6);E.finish();const a=[];for(let k=0;k<5;k++){const t=performance.now();for(let i=0;i<N;i++)__sk.advance(1);E.finish();a.push((performance.now()-t)/N)}a.sort((x,y)=>x-y);return a[1]};
const z=b();o.push(["vsetko",+z.toFixed(1)]);
for(const n of Object.keys(__sk.flags())){try{SK.flag(n,false);const v=b();o.push([n,+(z-v).toFixed(1)])}catch(e){o.push([n,"chyba"])}SK.flag(n,true)}
const P=E.light;E.light=function(p,u,s,bx,m){return P.call(E,p,u,true,bx,m)};try{o.push(["bez svetla",+(z-b()).toFixed(1)])}catch(e){o.push(["svetlo","chyba"])}E.light=P;
const S=E.sunOwn;E.sunOwn=()=>false;try{o.push(["bez vlastneho slnka",+(z-b()).toFixed(1)])}catch(e){o.push(["slnko","chyba"])}E.sunOwn=S;
o.push(["vsetko",+b().toFixed(1)]);return o
