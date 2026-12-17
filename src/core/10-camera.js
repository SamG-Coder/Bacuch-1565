/* The camera: first person, as in a game. The mouse is the camera: moving it over the picture
   looks round, with the dot in the middle as the only cursor. A click or a step takes hold of
   it so it can turn all the way round; Esc hands back an ordinary pointer until the next click.
   W A S D walks. Nothing moves by itself. A few fixed views can be picked with the number
   keys; in the whole-valley one, dragging turns round the island.
   Also the simple colliders that scene modules register so you cannot walk through walls. */
(() => {
  'use strict';
  const SK = window.SK;
  const V = SK.v3;
  const EYE = 1.68;
  const LOOK = 0.0022;                 /* radians turned for each pixel the mouse moves */
  const WALK = 2.6, RUN = 5.2;         /* metres a second */
  const FOV = 51;                      /* up and down, in degrees, on foot */

  const grid = new Map(), SQ = 8, none = { boxes: [], circles: [] };
  const spread = (kind, o, x, z, r) => { for (let j = Math.floor((z - r) / SQ); j <= Math.floor((z + r) / SQ); j++) for (let i = Math.floor((x - r) / SQ); i <= Math.floor((x + r) / SQ); i++) { const k = i * 4096 + j; let c = grid.get(k); if (!c) grid.set(k, (c = { boxes: [], circles: [] })); c[kind].push(o); } };
  SK.colliders = {
    addCircle(x, z, r) { spread('circles', { x, z, r }, x, z, r + 0.6); },
    /* yaw as for plots: turns the box about y. top: how high one must jump to clear it; left out, it cannot be cleared */
    addBox(x, z, w, d, yaw, top, lo, hi) { spread('boxes', { top: top || 1e9, lo: lo === undefined ? -1e9 : lo, hi: hi === undefined ? 1e9 : hi, x, z, hw: w / 2, hd: d / 2, cs: Math.cos(yaw || 0), sn: Math.sin(yaw || 0) }, x, z, Math.hypot(w, d) / 2 + 0.6); },
    /* push a walker (a circle seen from above) out of everything. Boxes are met at their
       nearest point, so corners and door jambs are slid round; twice over, so that being
       pushed out of one never leaves it inside another */
    resolve(p, radius, over, feet) {      /* feet: how high he stands, for walls that go only from one floor to the next */
      const { boxes, circles } = grid.get(Math.floor(p[0] / SQ) * 4096 + Math.floor(p[2] / SQ)) || none;
      for (let pass = 0; pass < 2; pass++) {
        for (const c of circles) {
          const dx = p[0] - c.x, dz = p[2] - c.z, d = Math.hypot(dx, dz), need = c.r + radius;
          if (d < need && d > 1e-4) { p[0] = c.x + (dx / d) * need; p[2] = c.z + (dz / d) * need; }
        }
        for (const b of boxes) {
          if (over > b.top || feet !== undefined && (feet > b.hi - 0.05 || feet + 1.5 < b.lo)) continue;
          const dx = p[0] - b.x, dz = p[2] - b.z;
          const lx = dx * b.cs - dz * b.sn, lz = dx * b.sn + dz * b.cs;
          if (Math.abs(lx) >= b.hw + radius || Math.abs(lz) >= b.hd + radius) continue;
          const qx = SK.clamp(lx, -b.hw, b.hw), qz = SK.clamp(lz, -b.hd, b.hd);
          const gap = Math.hypot(lx - qx, lz - qz);
          if (gap >= radius) continue;
          let nx = lx, nz = lz;
          if (gap > 1e-5) { nx = qx + ((lx - qx) / gap) * radius; nz = qz + ((lz - qz) / gap) * radius; }
          else if (b.hw - Math.abs(lx) < b.hd - Math.abs(lz)) nx = Math.sign(lx || 1) * (b.hw + radius);
          else nz = Math.sign(lz || 1) * (b.hd + radius);
          p[0] = b.x + nx * b.cs + nz * b.sn; p[2] = b.z - nx * b.sn + nz * b.cs;
        }
      }
    },
  };

  /* built floors over the ground: porches, steps, rooms. add(fn(x, z, ground)) returns null
     or { y: floor height, head: the highest the eye may be there }. Heights must run
     smoothly from place to place; the walker eases between them */
  const floorsList = [];
  SK.floors = {
    add(fn) { floorsList.push(fn); },
    at(x, z, ground, feet) {
      let y = null, head = Infinity, up = false;
      for (const fn of floorsList) {
        const q = fn(x, z, ground, feet);
        if (!q) continue;
        if (y === null || q.y > y) { y = q.y; up = !!q.up; }
        if (q.head < head) head = q.head;
      }
      return { y: y === null ? ground : y, head, up };
    },
  };

  /* composed views: [x, metres above the ground, z] */
  SK.SHOTS = [
    { id: 'home', name: 'The green', pos: [-118, 1.7, -268], target: [-150, 12, -340], fov: 60 },
    { id: 'lane', name: 'The high road', pos: [-34, 1.7, -270.5], target: [-120, 5, -286], fov: 58 },
    { id: 'castle', name: 'Below the castle', pos: [-141, 1.7, -372], target: [-206, 16, -412], fov: 55 },
    { id: 'above', name: 'From the castle', pos: [-207, 2.6, -398], target: [-105, 0, -270], fov: 62 },
    { id: 'church', name: 'St Nicholas', pos: [-140, 1.7, -247], target: [-170, 5, -252], fov: 60 },
    { id: 'bridge', name: 'The bridge and the mill', pos: [18, 1.7, -258], target: [-12, 3, -282], fov: 58 },
    { id: 'fields', name: 'The open field', pos: [-284, 1.7, -241], target: [-190, 6, -300], fov: 55 },
    { id: 'ford', name: 'The ford', pos: [-143, 1.7, -128], target: [-130, 6, -200], fov: 55 },
    { id: 'valley', name: 'The whole valley', pos: [-10, 70, -120], target: [-140, 0, -300], fov: 52 },
  ];

  SK.createCamera = (canvas) => {
    const cam = {
      pos: [0, 10, 40], yaw: 0, pitch: 0, fov: 55, mode: 'shot', shot: 0, age: 0,
      view: SK.m4.create(), proj: SK.m4.create(), viewProj: SK.m4.create(), dir: [0, 0, -1], renderPos: [0, 10, 40],
      onShot: null,
    };
    const aim = (from, to) => { const d = V.sub(to, from); cam.yaw = Math.atan2(-d[0], -d[2]); cam.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); };
    /* absolute positions */
    cam.look = (pos, target, fov) => { cam.mode = 'free'; cam.pos = pos.slice(); aim(pos, target); cam.fov = fov || 55; cam.age = 0; };
    cam.setShot = (i) => {
      const n = SK.SHOTS.length, index = ((i % n) + n) % n, s = SK.SHOTS[index];
      cam.shot = index;
      const up = (x, z) => (s.absolute ? 0 : SK.land.height(x, z));
      const pos = [s.pos[0], up(s.pos[0], s.pos[2]) + s.pos[1], s.pos[2]];
      const target = [s.target[0], up(s.target[0], s.target[2]) + s.target[1], s.target[2]];
      cam.orbit = s.orbit ? { target, r: Math.hypot(pos[0] - target[0], pos[2] - target[2]), h: pos[1] - target[1], a: Math.atan2(pos[2] - target[2], pos[0] - target[0]) } : null;
      cam.look(pos, target, s.fov);
      cam.mode = 'shot';
      if (cam.onShot) cam.onShot(s);
    };
    const keys = new Set();
    const vel = [0, 0]; let lift = 0, fall = 0, over = 0, stand = -1e9;      /* the floor under the feet */
    let drag = null;
    const locked = () => document.pointerLockElement === canvas;
    /* on foot from wherever one is; from a view out in the air, one is first set down on
       the path before the door */
    const onFoot = () => {
      if (cam.mode === 'walk') return;
      const p = cam.pos;
      const standing = SK.land.edge(p[0], p[2]) > 20 && p[1] - SK.land.height(p[0], p[2]) < 3.5;
      if (!standing) {
        const home = SK.SHOTS.find((s) => s.id === 'home');
        cam.setShot(SK.SHOTS.indexOf(home));
      }
      cam.orbit = null; vel[0] = vel[1] = 0; cam.mode = 'walk';
      if (cam.onShot) cam.onShot({ name: 'On foot' });
    };
    /* true once the visitor has asked for their pointer back */
    let handedBack = false, lettingGo = false;
    const outside = () => !!(cam.orbit && cam.mode === 'shot');
    const takeMouse = () => {
      handedBack = false;
      if (!canvas.requestPointerLock || locked()) return;
      /* a browser may refuse (just after Esc, or inside a frame): dragging still looks round */
      try { const asked = canvas.requestPointerLock(); if (asked && asked.catch) asked.catch(() => {}); } catch (_) { /* as above */ }
    };
    cam.takeMouse = takeMouse; SK.freeMouse = () => { if (locked()) { lettingGo = true; document.exitPointerLock(); } };
    const turn = (dx, dy) => {
      const g = LOOK * (cam.gain || 1); cam.yaw -= dx * g;
      cam.pitch = SK.clamp(cam.pitch - dy * g * (cam.upside ? -1 : 1), -1.45, 1.45);
      if (cam.mode === 'shot') { cam.mode = 'free'; cam.orbit = null; }
    };
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey) return;
      keys.add(e.code);
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        onFoot();
        takeMouse();
        e.preventDefault();
      }
      if (e.code === 'Space') { if (cam.mode === 'walk' && lift <= 0 && !e.repeat) { fall = 5.3; lift = 0.001; } e.preventDefault(); }
      const digit = e.code.match(/^Digit([1-9])$/);
      if (digit && Number(digit[1]) <= SK.SHOTS.length) {
        cam.setShot(Number(digit[1]) - 1);
        if (cam.orbit) SK.freeMouse();
      }
    });
    window.addEventListener('keyup', (e) => keys.delete(e.code));
    window.addEventListener('blur', () => keys.clear());
    document.addEventListener('pointerlockchange', () => {
      drag = null;
      if (locked()) onFoot();
      else { keys.clear(); handedBack = !lettingGo; if (!lettingGo && cam.onLetGo) cam.onLetGo(); }
      lettingGo = false;
    });
    document.addEventListener('mousemove', (e) => {
      /* some browsers now and then report one huge jump while the mouse is held */
      if (locked()) turn(SK.clamp(e.movementX, -250, 250), SK.clamp(e.movementY, -250, 250));
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (locked()) return;
      const mouse = e.pointerType === 'mouse' && e.button === 0;
      drag = { x: e.clientX, y: e.clientY, far: 0, mouse };
      canvas.setPointerCapture(e.pointerId);
      /* on foot any press takes the mouse at once: a finger on a trackpad often slides a
         little as it clicks */
      if (mouse && !outside()) takeMouse();
    });
    canvas.addEventListener('pointerup', () => {
      /* from the view round the island, only a click that did not drag does */
      if (drag && drag.mouse && outside() && drag.far < 10) takeMouse();
      drag = null;
    });
    canvas.addEventListener('pointercancel', () => { drag = null; });
    /* where the pointer last was over the picture, for looking round before it is held */
    let seen = null;
    canvas.addEventListener('pointerleave', () => { seen = null; });
    canvas.addEventListener('pointermove', (e) => {
      if (locked()) return;
      if (!drag) {
        if (e.pointerType === 'mouse' && !handedBack && !outside() && seen) {
          turn(SK.clamp(e.clientX - seen[0], -80, 80), SK.clamp(e.clientY - seen[1], -80, 80));
        }
        seen = [e.clientX, e.clientY];
        return;
      }
      seen = [e.clientX, e.clientY];
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.abs(dx) + Math.abs(dy);
      if (drag.far < 6) return;
      if (cam.orbit && cam.mode === 'shot') {
        /* the whole-island view turns round the island */
        cam.orbit.a += dx * 0.0045; cam.orbit.h = SK.clamp(cam.orbit.h + dy * 0.06, -12, 34);
        return;
      }
      turn(dx * 1.35, dy * 1.35);
    });
    canvas.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
    let stick = null; cam.thumb = (x, y) => { if (x === null) stick = null; else { onFoot(); stick = [x, y]; } }; cam.look_ = turn;      /* a thumb on glass */
    let bob = 0, dotted = '';
    /* one cursor at a time: the dot in the middle while the mouse is the camera, an ordinary
       pointer once it has been handed back, a hand in the view round the island */
    const dot = () => {
      const state = outside() ? 'orbiting' : handedBack && !locked() ? '' : 'aiming';
      if (state === dotted) return;
      dotted = state;
      document.body.classList.toggle('aiming', state === 'aiming');
      document.body.classList.toggle('orbiting', state === 'orbiting');
    };
    cam.update = (dt) => {
      cam.age += dt;
      dot();
      if (cam.orbit && cam.mode === 'shot') {
        const o = cam.orbit;
        cam.pos = [o.target[0] + Math.cos(o.a) * o.r, o.target[1] + o.h, o.target[2] + Math.sin(o.a) * o.r];
        aim(cam.pos, o.target);
        return;
      }
      if (cam.mode !== 'walk') return;
      cam.orbit = null;
      cam.fov += ((cam.wide || FOV) - cam.fov) * Math.min(1, dt * 5);
      const f = [-Math.sin(cam.yaw), -Math.cos(cam.yaw)], r = [Math.cos(cam.yaw), -Math.sin(cam.yaw)];
      let mx = 0, mz = 0;
      const on = (a, b) => keys.has(a) || keys.has(b);
      if (on('KeyW', 'ArrowUp')) { mx += f[0]; mz += f[1]; }
      if (on('KeyS', 'ArrowDown')) { mx -= f[0]; mz -= f[1]; }
      if (on('KeyD', 'ArrowRight')) { mx += r[0]; mz += r[1]; }
      if (on('KeyA', 'ArrowLeft')) { mx -= r[0]; mz -= r[1]; }
      if (Math.abs(stand + EYE - cam.pos[1]) > 2.6 && !lift) stand = cam.pos[1] - EYE;
      if (stick) { mx += f[0] * stick[1] + r[0] * stick[0]; mz += f[1] * stick[1] + r[1] * stick[0]; }
      const len = Math.hypot(mx, mz);
      const speed = stick ? WALK * Math.min(1, 0.25 + len) * (len > 0.97 ? 1.5 : 1) : keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN : WALK;
      /* a step takes a moment to get going and to stop */
      const ease = 1 - Math.exp(-dt * (len > 0 ? 10 : 13));
      vel[0] += ((len > 0 ? (mx / len) * speed : 0) - vel[0]) * ease;
      vel[1] += ((len > 0 ? (mz / len) * speed : 0) - vel[1]) * ease;
      over = lift > 0 ? Math.max(over, lift) : 0;      /* the height of this jump so far: what it has cleared stays cleared until the feet are down */
      const pace = Math.hypot(vel[0], vel[1]);
      const p = cam.pos;
      if (pace > 0.03) {
        /* in short steps, so that not even a run on a slow frame can cross a thin wall */
        const n = Math.max(1, Math.ceil((pace * dt) / 0.1));
        for (let i = 0; i < n; i++) {
          /* a step up of more than half a metre is a wall: one slides along it */
          const x = p[0], z = p[2], now = SK.floors.at(x, z, SK.land.height(x, z), stand), feet = Math.min(p[1] - EYE + 0.1, now.y), low = now.head - now.y < 1.3, ok = (a, b) => { const q = SK.floors.at(a, b, SK.land.height(a, b), stand); return q.y < feet + 0.55 && (low || q.head - q.y > 1.3) && !(now.up && q.y < now.y - 0.7); };      /* nor does one walk off the edge of an upper floor, or in under the slope of a roof where a child would have to crawl */
          p[0] += (vel[0] * dt) / n; p[2] += (vel[1] * dt) / n;
          if (!ok(p[0], p[2])) { if (ok(p[0], z)) p[2] = z; else if (ok(x, p[2])) p[0] = x; else { p[0] = x; p[2] = z; } }
          SK.colliders.resolve(p, 0.3, over, stand); stand = SK.floors.at(p[0], p[2], SK.land.height(p[0], p[2]), stand).y;
        }
        bob += dt * pace * 2.3;
      } else { vel[0] = vel[1] = 0; SK.colliders.resolve(p, 0.3, over, stand); }
      /* never off the edge */
      for (let i = 0; i < 40 && SK.land.edge(p[0], p[2]) < 20; i++) { const C = SK.LAYOUT.centre; p[0] = C.x + (p[0] - C.x) * 0.985; p[2] = C.z + (p[2] - C.z) * 0.985; }
      if (Math.abs(stand + EYE - p[1]) > 2.6 && !lift) stand = p[1] - EYE;      /* set down somewhere else */ const floor = SK.floors.at(p[0], p[2], SK.land.height(p[0], p[2]), stand); stand = floor.y;
      const want = Math.min(floor.head, floor.y + EYE + Math.abs(Math.sin(bob)) * 0.028 * Math.min(1, pace / WALK));
      /* a jump is added on top of the ground, which may rise or drop away under it */
      if (lift > 0) { const before = lift; fall -= 11.5 * dt; lift = Math.max(0, lift + fall * dt); p[1] -= before; p[1] += (want - p[1]) * Math.min(1, dt * 12); p[1] = Math.min(floor.head, p[1] + lift); }
      else p[1] += (want - p[1]) * Math.min(1, dt * 12);
    };
    cam.matrices = (aspect) => {
      const p = cam.renderPos;
      p[0] = cam.pos[0]; p[1] = cam.pos[1]; p[2] = cam.pos[2];
      const yaw = cam.yaw, pitch = cam.pitch;
      const dir = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
      cam.dir = dir;
      SK.m4.lookAt(cam.view, p, V.add(p, dir), [0, 1, 0]);
      /* keep the same width of view on tall windows */
      const tan = Math.tan((cam.fov * Math.PI) / 360) * Math.max(1, 1.6 / aspect);
      SK.m4.perspective(cam.proj, 2 * Math.atan(tan), aspect, 0.12, 4200);
      SK.m4.multiply(cam.viewProj, cam.proj, cam.view);
    };
    /* where the four shadow maps lie: round the walker, hardly ahead of them. Laid out in front they had to be painted anew whenever the head
       turned: the screen stood still for it, and the edge of the old one swept over the grass */
    cam.spots = () => {
      const p = cam.renderPos, flat = Math.hypot(cam.dir[0], cam.dir[2]), a = flat > 1e-3 ? [cam.dir[0] / flat, cam.dir[2] / flat] : [0, -1];
      const spot = (d, up) => { const x = p[0] + a[0] * d, z = p[2] + a[1] * d; return [x, SK.land.height(x, z) + up, z]; };
      const above = p[1] - SK.land.height(p[0], p[2]);
      return [above > 14 ? null : spot(0, 0.8), spot(0, 2), spot(0, 3), spot(0, 5)];
    };
    return cam;
  };
})();
