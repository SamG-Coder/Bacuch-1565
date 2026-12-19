// CPU profile + allocation sampling + GC trace while the game walks for 10 seconds.
// Usage: node tools/perf/trace.mjs <url> <out.json> [seconds=10] [view=okraj] [query]
// Profiling only: expects dev-perf.html (or dev.html) served on a local server.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [url, outFile, secArg, viewArg] = process.argv.slice(2);
if (!url || !outFile) { console.error('usage: node tools/perf/trace.mjs <url> <out.json> [seconds] [view]'); process.exit(2); }
const seconds = Number(secArg || 10), view = viewArg || 'okraj';
const BIN = `${homedir()}/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const profile = join(tmpdir(), 'perf-trace-' + process.pid);
const chrome = spawn(BIN, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'], { stdio: ['ignore', 'ignore', 'pipe'] });
const kill = () => { try { chrome.kill('SIGKILL'); } catch {} try { rmSync(profile, { recursive: true, force: true }); } catch {} };
process.on('exit', kill);
for (const q of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(q, () => { kill(); process.exit(1); });
const wsUrl = await new Promise((res, rej) => {
  let buf = ''; chrome.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) res(m[1]); });
  setTimeout(() => rej(new Error('chrome did not start\n' + buf)), 20000);
});
const ws = new WebSocket(wsUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const waiting = new Map(); const events = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { const [res, rej] = waiting.get(d.id); waiting.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); } else if (d.method) events.push(d); };
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; waiting.set(i, [res, rej]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
const evaluate = async (expression) => { const r = await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
await S('Runtime.enable'); await S('Page.enable'); await S('Profiler.enable');
{
  const z = JSON.parse((await import('node:fs')).readFileSync(new URL('../look/zlate.json', import.meta.url), 'utf8'))[view];
  await S('Page.navigate', { url });
  await sleep(500);
  // wait until ready (build takes ~60 s on a cold profile)
  for (let i = 0; i < 600; i++) { const r = await evaluate('!!(window.__sk && (window.__sk.ready || (window.__sk.errors && window.__sk.errors.length)))').catch(() => false); if (r) break; await sleep(250); }
  const errs = await evaluate('JSON.stringify(window.__sk && window.__sk.errors || "no __sk")');
  if (!String(errs).includes('[]')) console.error('boot errors:', errs);
  // settle at the chosen view, then walk with a scripted camera path
  await evaluate(`(async()=>{await __sk.view(${JSON.stringify(z.pos)},${JSON.stringify(z.to)},${z.fov},'${z.hour || 'day'}');for(let i=0;i<10;i++)__sk.advance(3);return 1})()`);
  const drive = `(()=>{__sk.resume();const orig=__sk.engine.show;__sk.engine.show=function(...a){window.__frames++;return orig.apply(this,a);};const c=__sk.camera,st={p:Array.from(c.pos),yaw:c.yaw,hi:c.pos[1]-SK.land.height(c.pos[0],c.pos[2])},t0=performance.now(),N=${seconds};window.__frames=0;window.__frameMs=[];
    window.__drive=setInterval(()=>{const e=(performance.now()-t0)/1000;if(e>N){clearInterval(window.__drive);return;}
      c.pos[0]=st.p[0]+Math.sin(e*0.45)*2.2;c.pos[2]=st.p[2]-e*0.7;c.yaw=st.yaw+Math.sin(e*0.9)*0.45;c.pos[1]=SK.land.height(c.pos[0],c.pos[2])+st.hi;},16);
    window.__t0=t0; return 1})()`;
  await evaluate(drive);
  await S('Profiler.setSamplingInterval', { interval: 1000 });
  await S('Profiler.start');
  await S('HeapProfiler.enable');
  await S('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  const traceCats = 'devtools.timeline,v8,disabled-by-default-v8.gc,blink.user_timing';
  await S('Tracing.start', { categories: traceCats, transferMode: 'ReportEvents' });
  // let the walk run
  await sleep((seconds + 1) * 1000);
  const { profile: prof } = await S('Profiler.stop');
  const { profile: alloc } = await S('HeapProfiler.stopSampling');
  const perf = await evaluate(`({frames:window.__frames||0, mem:performance.memory?{used:performance.memory.usedJSHeapSize,total:performance.memory.totalJSHeapSize}:null, card:SK.card?SK.card():null, errs:__sk.errors})`);
  const forest = await evaluate(`(()=>{const p=__sk.camera.pos,out=[];for(let q=0;q<5;q++){const t=performance.now();for(let i=0;i<24;i++){const a=i*0.785,R=[1,7,12][i%3];SK.land.forest(p[0]+Math.cos(a)*R,p[2]+Math.sin(a)*R).k;}out.push(performance.now()-t);}return {ms:out};})()`);
  await S('Tracing.end');
  await sleep(1500);
  const traceEvents = events.filter((e) => e.method === 'Tracing.dataCollected').flatMap((e) => e.params.value || []);
  writeFileSync(outFile, JSON.stringify({ view, seconds, prof, alloc, perf, forest, traceEvents }, null, 0));
  console.log(JSON.stringify({ view, seconds, perf, forest, profileNodes: prof.nodes.length, samples: prof.samples.length, allocSamples: alloc.samples ? alloc.samples.length : 0, traceEvents: traceEvents.length }));
}
ws.close(); kill(); process.exit(0);
