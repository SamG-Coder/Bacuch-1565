// Produce a plan for tools/shot.mjs. Usage in tools/perf/README.md.
import { readFileSync } from 'node:fs';

const views = JSON.parse(readFileSync(new URL('../look/zlate.json', import.meta.url)));
const perf = process.argv.slice(2).join(',');
const steps = [{ viewport: [3024, 1800, 1], url: '?pause=1&hud=0&rest=0&profil=ultra' + (perf ? '&perf=' + encodeURIComponent(perf) : '') }];

// These functions are serialised into the plan and run in the game.
async function resize() {
  // A held game ignores a viewport resize. Let the resting loop resize once.
  SK.rest('resize');
  __sk.resume();
  for (let i = 0; i < 50 && __sk.stats().render[0] !== innerWidth; i++) await new Promise((resolve) => setTimeout(resolve, 25));
  __sk.hold(true);
  SK.rest('resize', false);
  return [__sk.stats().render, SK.PROFILE.name, SK.CARD];
}

async function view({ pos, to, fov }, w, h) {
  const [x, y] = __sk.stats().render;
  if (x !== w || y !== h || SK.PROFILE.name !== 'Ultra') throw Error('Unexpected render size or profile');
  SK.AA = 'nic';
  SK.STILL = 1;
  __sk.time(4);
  await __sk.view(pos, to, fov, 'day');
  // A jump starts two follow-up gathers in the moving light volume. The number
  // of frames spent in stand() varies with CPU time, even with the clock held.
  for (let i = 0; i < 6; i++) {
    __sk.advance(10);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  __sk.engine.finish();
  if (__sk.engine.gl.isContextLost()) throw Error('Lost WebGL context');
  return [__sk.stats().render, __sk.errors];
}

async function timing() {
  SK.AA = 'cas';
  SK.STILL = 0;
  __sk.advance(6);
  const b = Array.from({ length: 3 }, () => __sk.bench(4).msPerFrame);
  const { ms, pictures, sum, size } = await __sk.prof(3);
  if (__sk.engine.gl.isContextLost()) throw Error('Lost WebGL context');
  if (!pictures || !Object.keys(ms).length) throw Error('Empty lighting profile');
  return { b, ms, pictures, sum, size };
}

for (const [w, h] of [[3024, 1800], [1920, 1080]]) {
  steps.push({ viewport: [w, h, 1], wait: 150, eval: `(${resize})()` });
  for (const name of ['okraj', 'dedina', 'moj']) {
    const id = name + w;
    steps.push({ label: 'check' + id, eval: `(${view})(${JSON.stringify(views[name])},${w},${h})` });
    steps.push({ wait: 100, shot: id });
    steps.push({ label: 'timing' + id, eval: `(${timing})()` });
  }
}
console.log(JSON.stringify({ minutes: 30, steps }));
