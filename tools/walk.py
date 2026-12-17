"""walk.py <prefix> <page> [names]: what a player sees, at a MacBook's real size and in real time: one picture
standing, two on the move one frame apart. Run:  python3 tools/walk.py a index.html high,wood"""
import sys,json,subprocess,os
T=os.environ['T']; p,page=sys.argv[1:3]; want=sys.argv[3].split(',') if len(sys.argv)>3 else None
R=dict(high=('high',-150,1),valley=('valley',18,1),field=('fieldway',60,1),river=('river',60,1),lane=('lane',30,1),castle=('castle',12,1))
K=lambda t:{"type":t,"code":"KeyW","key":"w","windowsVirtualKeyCode":87}
S=[{"viewport":[1512,900,2],"url":"?hud=0","label":"boot","eval":"(async()=>{for(let i=0;i<400;i++){if(window.__sk&&(__sk.ready||(__sk.errors&&__sk.errors.length)))break; await new Promise(r=>setTimeout(r,500))} return __sk.errors.map(e=>String(e).slice(0,600))})()"}]
for n,(r,a,d) in R.items():
    if want and n not in want: continue
    S+=[{"label":n,"wait":2500,"eval":"(async()=>{const H=SK.land.height,w=SK.LAYOUT.roads.find(q=>q.id==='%s'),n_=w.len[w.len.length-1],a0=%d<0?n_+(%d):%d,q=SK.lineAt(w,a0),e=SK.lineAt(w,a0+(%d));await __sk.view([q.x,H(q.x,q.z)+1.7,q.z],[e.x,H(e.x,e.z)-0.6,e.z],51,'day');__sk.resume();return [q.x|0,q.z|0]})()"%(r,a,a,a,9*d),"shot":p+"_"+n+"0"},
        {"key":[K("keyDown")],"wait":1500,"label":n+" ms","eval":"JSON.stringify([__sk.stats().frameMs,__sk.stats().triangles,__sk.stats().render,__sk.errors.length])","shot":p+"_"+n+"1"},{"eval":"1","shot":p+"_"+n+"2"},{"key":[K("keyUp")],"eval":"1"}]
j=T+'/walk_%s.json'%p; json.dump({"steps":S},open(j,'w'))
print(subprocess.run(['node','tools/shot.mjs','http://localhost:5188/bohemia/'+page,j,T+'/shots'],capture_output=True,text=True).stdout[-3000:])
