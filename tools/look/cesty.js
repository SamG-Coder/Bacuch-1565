(()=>{const L=SK.LAYOUT,s={},out=[];for(const p of L.plots){const f=SK.plotPoint(p,0,p.d/2+1.2),b=SK.land.roadDist(f[0],f[1]);
 // walk from the door to the road through worn ground
 const C=0.5,st=[f],seen=new Map([[Math.round(f[0]/C)+','+Math.round(f[1]/C),0]]);let hit=null,n=0;const H=[[Math.round(f[0]/C),Math.round(f[1]/C),0]];
 const worn=(x,z)=>{const y=L.yards.some(q=>Math.hypot(q[0]-x,q[1]-z)<(q[2])*0.95);return y};
 while(H.length&&n++<60000){const [i,j,d]=H.shift(),x=i*C,z=j*C,r=SK.land.roadDist(x,z);if(r.d<r.width/2+0.4){hit=[r.id,+(d*C).toFixed(1)];break}for(const [a,c] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const k=(i+a)+','+(j+c);if(seen.has(k))continue;const X=x+a*C,Z=z+c*C;if(Math.hypot(X-f[0],Z-f[1])>2.2&&!worn(X,Z))continue;seen.set(k,1);H.push([i+a,j+c,d+1])}}
 out.push([p.id,Math.round(p.x),Math.round(p.z),'door',f.map(v=>+v.toFixed(1)).join(),'road '+b.id+' '+(b.d-b.width/2).toFixed(1),hit?'OK '+hit:'NO'].join(' '))}return out.join('\n')})()
