/* Finding one's way: the compass above, the hour below, the map, and the places that get their name once someone has
   stood there. The map lies in ink alone until it is walked; where one has been it takes on its colours (97-map). */
(() => {
  'use strict';
  const SK = window.SK, PI = Math.PI, TAU = 2 * PI, FONT = SK.FONT, INK = '#3a2616', CREAM = '#f3e7cb', GOLD = '#e3b862', RED = '#9c2f1f';
  const el = (tag, o, ...kids) => { const e = document.createElement(tag); for (const k in o || {}) if (k === 'class') e.className = o[k]; else if (k === 'text') e.textContent = o[k]; else if (k in e && k !== 'role') e[k] = o[k]; else e.setAttribute(k, o[k]); e.append(...kids); return e; };
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* private window */ } } };
  const fit = (c, w, h) => { const d = Math.min(2, window.devicePixelRatio || 1); c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.width = w + 'px'; c.style.height = h + 'px'; const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return g; };
  const badge = (name, size, colour) => { const c = document.createElement('canvas'), g = fit(c, size, size); SK.sign(g, name, size / 2, size / 2, size * 0.94, colour); c.setAttribute('aria-hidden', 'true'); return c; };
  const steps = (d) => (d < 1000 ? `${Math.max(5, Math.round(d / 5) * 5)} m` : `${(d / 1000).toFixed(1)} km`);

  const places = (L) => {
    const type = (t) => L.plots.find((p) => p.type === t), P = [];
    const add = (id, name, p, r, text, secret) => { if (p) P.push({ id, name, x: p.x !== undefined ? p.x : p[0], z: p.z !== undefined ? p.z : p[1], r, text, secret, sign: SK.signOf(id) }); };
    add('cross', 'The green', L.green, 26, 'Four ways meet here under the linden. So does everyone else, on Sundays.');
    add('church', 'Church of St Nicholas', L.churchyard, 38, 'Larch logs, split spruce, and not one iron nail above the sill.');
    add('castle', 'The castle', L.crag, 46, 'One tower, one hall, and a wall that follows the rock. It was never meant to be pretty.');
    add('mill', 'The mill', type('mill'), 20, 'The wheel turns from Easter until the first hard frost.');
    add('bridge', 'The stone bridge', L.bridge, 18, 'The flood took the wooden one. The village paid for stone.');
    add('well', 'The old well', L.well, 8, 'Sweet water, even in August.');
    add('wayside', 'The wayside cross', L.cross, 9, 'Put up after the bad winter. Nobody remembers by whom.');
    add('shrine', 'The shrine', L.shrine, 9, 'Carters stop here before the pass.');
    add('linden', 'The great linden', L.linden, 13, 'Older than the church. The village court still sits under it.');
    add('kiln', 'The charcoal burners', L.kiln, 16, 'The heap must smoulder for nine days, and someone has to stay awake.');
    (L.SECRETS || []).forEach((p, i) => add('ruin' + i, i ? 'The shepherd’s burned hut' : 'The burned farm', p, 11, i ? 'Cold for years. The grass has almost closed over it.' : 'Somebody left in a hurry. Nobody came back to rebuild.', true));
    const HINTS = { cross: 'Where four ways meet', church: 'Follow the bell', castle: 'Up on the rock', mill: 'Listen for the wheel', bridge: 'Where the High road crosses', well: 'Near the linden', wayside: 'Down by the ford', shrine: 'Out on the Field way', linden: 'The oldest tree', kiln: 'Smoke in the western wood' };
    for (const p of P) p.hint = HINTS[p.id] || 'Off the road'; return P;
  };

  /* both drawings of the map are made by a helper beside the game, so that no picture of the valley waits for them */
  const drawn = (land, L, scale) => {
    const plan = SK.createMap(land, L, scale), out = { plan, ink: null, paint: null }, here = async () => { for (const k of ['ink', 'paint']) { const g = plan.draw(k === 'paint'); let r, t = performance.now(); do { r = g.next(); if (performance.now() - t > 24) { await new Promise((ok) => setTimeout(ok, 0)); t = performance.now(); } } while (!r.done); out[k] = r.value; } };
    out.ready = new Promise((ok, no) => {
      const src = [...document.scripts].map((s) => s.textContent).filter((t) => /===== src\/core\/(0(0|1z|2|2c)|97)-/.test(t.slice(0, 80))); if (src.length < 5 || typeof OffscreenCanvas === 'undefined') { no(new Error('no helper')); return; }
      const job = `self.window = self; self.SK = {};\n${src.join('\n;\n')}\n;for (const paint of [false, true]) { const g = SK.createMap(SK.land, SK.LAYOUT, ${scale}).draw(paint); let r; do r = g.next(); while (!r.done); const b = r.value.transferToImageBitmap(); self.postMessage([paint, b], [b]); }`, url = URL.createObjectURL(new Blob([job], { type: 'text/javascript' })), w = new Worker(url);
      w.onmessage = (e) => { out[e.data[0] ? 'paint' : 'ink'] = e.data[1]; if (out.paint && out.ink) { w.terminate(); URL.revokeObjectURL(url); ok(); } }; w.onerror = (e) => { w.terminate(); no(new Error(e.message)); };
    }).catch(here).then(() => out);
    return out;
  };

  SK.createJourney = (ctx, camera) => {
    const L = ctx.layout, land = ctx.land, P = places(L), stage = document.getElementById('stage'), body = document.body, known = new Set(store.get('bacuch-places', [])), CELL = 8, walked = new Set(store.get('bacuch-walked', [])); let mark = store.get('bacuch-mark', null), art = null, open = false, stale = true;
    const keep = () => store.set('bacuch-places', [...known]);

    /* ---------- above: the compass ---------- */
    const CW = 620, CH = 62, cc = el('canvas', {}), aim = el('p', { class: 'aim' }), compass = el('div', { id: 'compass', 'aria-hidden': 'true' }, cc, aim); const cg = fit(cc, CW, CH); let aimed = '';
    const NAMES = [['N', 0], ['NE', 1], ['E', 2], ['SE', 3], ['S', 4], ['SW', 5], ['W', 6], ['NW', 7]];
    const shade = (g, b) => { g.shadowColor = b ? 'rgba(12,7,2,.95)' : 'transparent'; g.shadowBlur = b * 2; };
    const turn = (yaw) => {
      const g = cg, span = 2.3, mid = CW / 2, Y = 33; g.clearRect(0, 0, CW, CH); g.textAlign = 'center'; g.lineJoin = 'round';
      const put = (a, fn, force) => { let d = a + yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) > span / 2 - 0.06) { if (!force) return; d = Math.sign(d) * (span / 2 - 0.06); } g.globalAlpha = force ? 1 : Math.pow(Math.cos((d / span) * PI), 0.62); fn(mid + (d / span) * CW, d); g.globalAlpha = 1; };
      const hair = g.createLinearGradient(0, 0, CW, 0); for (const [t, a] of [[0, 0], [0.16, 0.85], [0.84, 0.85], [1, 0]]) hair.addColorStop(t, `rgba(243,231,203,${a})`); const dark = g.createLinearGradient(0, 0, CW, 0); for (const [t, a] of [[0, 0], [0.18, 0.5], [0.82, 0.5], [1, 0]]) dark.addColorStop(t, `rgba(18,12,6,${a})`);
      g.fillStyle = dark; g.fillRect(0, Y - 1.2, CW, 3.6); g.fillStyle = hair; g.fillRect(0, Y, CW, 1.1);
      for (let i = 0; i < 72; i++) if (i % 9) put((i / 72) * TAU, (x) => { const l = i % 3 ? 4 : 6.5; g.fillStyle = 'rgba(18,12,6,.5)'; g.fillRect(x - 1.3, Y - l - 0.7, 2.6, l + 1); g.fillStyle = CREAM; g.fillRect(x - 0.55, Y - l, 1.1, l); });
      for (const [n, i] of NAMES) put((i * PI) / 4, (x) => { const main = !(i % 2); g.font = `600 ${main ? 21 : 13}px ${FONT}`; g.fillStyle = n === 'N' ? GOLD : CREAM; shade(g, 3); g.fillText(n, x, main ? 24 : 23); g.fillText(n, x, main ? 24 : 23); shade(g, 0); });
      let near = null; const seen = []; for (const p of P) { const dx = p.x - camera.pos[0], dz = p.z - camera.pos[2], d = Math.hypot(dx, dz), on = known.has(p.id); if (d > 340 || d < 7 || (p.secret && !on)) continue; seen.push({ p, d, a: Math.atan2(dx, -dz), on }); }
      seen.sort((a, b) => b.d - a.d); for (const s of seen) put(s.a, (x, d) => { g.globalAlpha *= SK.clamp(1.15 - s.d / 420, 0.35, 1); const z = SK.mix(17, 12, SK.clamp(s.d / 300, 0, 1)); if (s.on) { shade(g, 3); SK.sign(g, s.p.sign, x, Y + 14, z, GOLD); SK.sign(g, s.p.sign, x, Y + 14, z, GOLD); shade(g, 0); } else { g.beginPath(); g.moveTo(x, Y + 9.5); g.lineTo(x + 4.4, Y + 14); g.lineTo(x, Y + 18.5); g.lineTo(x - 4.4, Y + 14); g.closePath(); shade(g, 3); g.strokeStyle = CREAM; g.lineWidth = 1.4; g.stroke(); g.stroke(); shade(g, 0); } if (Math.abs(d) < 0.075 && s.on && (!near || s.d < near.d)) near = s; });
      let text = near ? `${near.p.name}, ${steps(near.d)}` : ''; if (mark) { const dx = mark[0] - camera.pos[0], dz = mark[1] - camera.pos[2], d = Math.hypot(dx, dz); put(Math.atan2(dx, -dz), (x, a) => { g.beginPath(); g.arc(x, Y + 14, 8, 0, TAU); g.fillStyle = RED; g.strokeStyle = 'rgba(18,12,6,.7)'; g.lineWidth = 2.6; g.stroke(); g.fill(); SK.rosette(g, x, Y + 14, 6.6, { colour: '#f7dfc4', ring: false }); if (Math.abs(a) < 0.1) text = `${(P.find((p) => p.x === mark[0] && p.z === mark[1] && known.has(p.id)) || { name: 'Your mark' }).name}, ${steps(d)}`; }, true); }
      /* the pointer: a small lozenge of the wall paintings */
      g.beginPath(); for (const [x, y, a] of [[mid, 4.6, 4.2], [mid - 7.6, 4.6, 1.9], [mid + 7.6, 4.6, 1.9]]) { g.moveTo(x - a, y); g.lineTo(x, y - a); g.lineTo(x + a, y); g.lineTo(x, y + a); g.closePath(); } g.strokeStyle = 'rgba(18,12,6,.6)'; g.lineWidth = 2.4; g.stroke(); g.fillStyle = GOLD; g.fill();
      if (text !== aimed) { aimed = text; if (text) aim.textContent = text; aim.classList.toggle('on', !!text); }
    };

    /* ---------- a place found ---------- */
    const roseC = el('canvas', {}), rg = fit(roseC, 54, 54), foundT = el('p', { class: 't' }), foundS = el('p', { class: 's' }), found = el('div', { id: 'found', role: 'status' }, roseC, foundT, el('i', { class: 'rule' }), foundS); SK.rosette(rg, 27, 27, 25, { colour: GOLD, line: 1.2 }); let hide = 0;
    const tell = (p) => { foundT.textContent = p.name; foundS.textContent = p.text; found.classList.add('on'); clearTimeout(hide); hide = setTimeout(() => found.classList.remove('on'), 6800); };

    /* ---------- below: where one is, and the hour on its dial ---------- */
    const DW = 400, DH = 74, dial = document.getElementById('dial'), dg = fit(dial, DW, DH), AT = { morning: 0.2, day: 0.6, evening: 0.9 }; let sunAt = -1, sunTo = AT.day, plate = '', lit = 0;
    const paintDial = () => {
      const g = dg, x = DW / 2, y = 57, R = 43; g.clearRect(0, 0, DW, DH); g.lineCap = 'round';
      for (const s of [-1, 1]) { g.save(); g.translate(x + s * (R + 12), y - 5); if (s < 0) g.scale(-1, 1); const c = document.createElement('canvas'); c.width = 260; c.height = 22; const b = c.getContext('2d'); b.scale(2, 2); SK.band(b, 130, 11, CREAM); b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'destination-in'; const f = b.createLinearGradient(0, 0, 260, 0); f.addColorStop(0, 'rgba(0,0,0,.92)'); f.addColorStop(1, 'rgba(0,0,0,0)'); b.fillStyle = f; b.fillRect(0, 0, 260, 22); g.shadowColor = 'rgba(18,12,6,.8)'; g.shadowBlur = 5; g.drawImage(c, 0, -5.5, 130, 11); g.restore(); }
      const face = g.createRadialGradient(x, y, 4, x, y, R); face.addColorStop(0, 'rgba(52,32,16,.82)'); face.addColorStop(1, 'rgba(24,15,8,.66)'); g.beginPath(); g.arc(x, y, R, PI, 0); g.lineTo(x + R, y + 6); g.lineTo(x - R, y + 6); g.closePath(); g.fillStyle = face; g.fill();
      g.strokeStyle = 'rgba(227,184,98,.95)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, R, PI, 0); g.stroke(); g.lineWidth = 0.8; g.beginPath(); g.arc(x, y, R - 4, PI, 0); g.stroke(); g.beginPath(); g.moveTo(x - R - 5, y); g.lineTo(x + R + 5, y); g.stroke();
      for (let i = 0; i <= 12; i++) { const a = PI + (i / 12) * PI, l = i % 3 ? 3 : 6; g.lineWidth = i % 3 ? 0.8 : 1.4; g.beginPath(); g.moveTo(x + Math.cos(a) * (R - 5), y + Math.sin(a) * (R - 5)); g.lineTo(x + Math.cos(a) * (R - 5 - l), y + Math.sin(a) * (R - 5 - l)); g.stroke(); }
      const a = PI + sunAt * PI, r = R - 20, sx = x + Math.cos(a) * r, sy = y + Math.sin(a) * r, gl = g.createRadialGradient(sx, sy, 1, sx, sy, 17); gl.addColorStop(0, 'rgba(255,206,110,.55)'); gl.addColorStop(1, 'rgba(255,190,90,0)'); g.save(); g.beginPath(); g.arc(x, y, R - 4, PI, 0); g.clip(); g.fillStyle = gl; g.fillRect(x - R, y - R, R * 2, R); SK.sign(g, 'sun', sx, sy, 19, '#ffd37e'); g.restore();
      SK.rosette(g, x, y, 8, { colour: CREAM, ring: false }); g.save(); g.beginPath(); g.restore();
    };
    const hourOf = () => ctx.hourName ? ctx.hourName() : 'day';
    const where = () => {
      const x = camera.pos[0], z = camera.pos[2]; let best = null; for (const p of P) { if (!known.has(p.id)) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < p.r && (!best || d / p.r < best[0])) best = [d / p.r, p.name]; } if (best) return [best[1], 'Bacúch'];
      const r = land.roadDist(x, z), rv = land.riverDist(x, z), road = r.line; const f = land.fieldAt(x, z), wood = land.forest(x, z).k;
      if (r.d < (r.width || 3) / 2 + 1.4) return [(road && road.name) || 'On the way', 'Bacúch']; if (rv.d < rv.half + 5) return ['By the water', 'Bacúch']; if (wood > 0.45) return ['In the woods', 'Bacúch']; if (f && f.k > 0.3) return ['The fields', 'Bacúch']; if (land.yardAt(x, z) > 0.4) return ['Among the farms', 'Bacúch']; return ['The meadows', 'Bacúch'];
    };
    const plateEl = document.getElementById('caption'), nameEl = document.getElementById('shotName'), say = (t) => { if (t === plate) return; plate = t; plateEl.classList.remove('on'); setTimeout(() => { nameEl.textContent = t; plateEl.classList.add('on'); lit = performance.now(); }, 260); };
    { const c = document.getElementById('plateRose'), g = fit(c, 40, 40); SK.rosette(g, 20, 20, 18.6, { colour: GOLD, line: 1 }); }

    /* ---------- the map ---------- */
    const mc = el('canvas', { tabIndex: 0, role: 'img', 'aria-label': 'Map of the valley. Every place is also in the list beside it.' }), list = el('ul', {}), tally = el('p', { class: 'tally' }), note = el('div', { class: 'note', 'aria-live': 'polite' }), wait = el('p', { class: 'wait', text: 'Unrolling the map' }), shut = el('button', { type: 'button', class: 'shut', title: 'Close the map (M)', 'aria-label': 'Close the map', text: '×' });
    const bandC = el('canvas', { 'aria-hidden': 'true' }); { const g = fit(bandC, 268, 16); SK.band(g, 268, 16, 'rgba(236,217,171,.8)'); }
    const ledger = el('aside', { class: 'ledger' }, el('h2', { text: 'Places' }), tally, bandC, list, note), key = (k, t) => el('span', {}, el('kbd', { text: k }), document.createTextNode(t));
    const map = el('section', { id: 'map', 'aria-label': 'Map of the valley' }, mc, wait, ledger, shut, el('p', { class: 'hints' }, key('Drag', 'move'), key('Wheel', 'nearer or farther'), key('Click', 'set your mark'), key('C', 'where I stand'), key('M', 'close')));
    stage.append(compass, found, map);
    let sheet = null, mg = null, vw = 0, vh = 0, view = { x: 0, y: 0, k: 1 }, want = null, hover = null, chosen = null, drag = null, tick = 0;
    const load = () => { if (!art) art = drawn(land, L, 1.3); return art.ready; };
    /* the walked land takes its colour: soft spots where one has been, frayed as a wash of paint frays on paper */
    const compose = () => {
      const { plan, ink, paint } = art, [W, H] = [ink.width, ink.height], q = 7, w = Math.ceil(W / q), h = Math.ceil(H / q), m = document.createElement('canvas'); m.width = w; m.height = h; const g = m.getContext('2d', { willReadFrequently: true }), spot = (x, z, r) => { const p = plan.at(x, z), u = p[0] / q, v = p[1] / q, R = (r * plan.metre) / q, s = g.createRadialGradient(0, 0, 0, 0, 0, R); s.addColorStop(0, 'rgba(0,0,0,.9)'); s.addColorStop(0.55, 'rgba(0,0,0,.5)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.setTransform(1, 0, 0, 0.82, u, v); g.fillStyle = s; g.fillRect(-R, -R, R * 2, R * 2); };
      for (const c of walked) spot(((c >> 8) - 100) * CELL, ((c & 255) - 110) * CELL, 34); for (const p of P) if (known.has(p.id)) spot(p.x, p.z, Math.max(34, p.r * 1.5)); g.setTransform(1, 0, 0, 1, 0, 0);
      const im = g.getImageData(0, 0, w, h), D = im.data, rim = document.createElement('canvas'); rim.width = w; rim.height = h; const rgx = rim.getContext('2d'), ri = rgx.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (j * w + i) * 4, a = D[o + 3] / 255; if (!a) continue; const v = a + (SK.noise2(i / 13, j / 13, 51) - 0.5) * 0.34 + (SK.noise2(i / 4, j / 4, 52) - 0.5) * 0.14, k = SK.smooth(0.3, 0.46, v); D[o + 3] = k * 255; const e = SK.smooth(0.28, 0.38, v) * (1 - SK.smooth(0.4, 0.56, v)); ri.data[o] = 84; ri.data[o + 1] = 62; ri.data[o + 2] = 24; ri.data[o + 3] = e * 78; } g.putImageData(im, 0, 0); rgx.putImageData(ri, 0, 0);
      if (!sheet) { sheet = document.createElement('canvas'); sheet.width = W; sheet.height = H; } const s = sheet.getContext('2d'), t = document.createElement('canvas'); t.width = W; t.height = H; const u = t.getContext('2d'), [ix, iy, iw, ih] = plan.inside; u.drawImage(m, 0, 0, w * q, h * q); u.globalCompositeOperation = 'source-in'; u.drawImage(paint, 0, 0); s.clearRect(0, 0, W, H); s.drawImage(ink, 0, 0); s.save(); s.beginPath(); s.rect(ix, iy, iw, ih); s.clip(); s.drawImage(t, 0, 0); s.globalCompositeOperation = 'multiply'; s.drawImage(rim, 0, 0, w * q, h * q); s.restore(); t.width = t.height = 1; stale = false;
    };
    /* the map is the whole screen: the sheet covers it edge to edge, and nothing stands beside it */
    const room = () => 0, IN = () => { const [ix, iy, iw, ih] = art.plan.inside, t = 10; return [ix + t, iy + t, iw - 2 * t, ih - 2 * t]; }, least = () => Math.max(vw / IN()[2], vh / IN()[3]);      /* only the inside of the sheet: the border and the paper's torn edge stay off the screen */
    const hold = (v) => { const [ix, iy, iw, ih] = IN(), lo = least(); v.k = SK.clamp(v.k, lo, Math.max(lo * 1.01, 1.15)); const a = vw - room(), cx = a / 2, cy = vh / 2, hx = a / 2 / v.k, hy = vh / 2 / v.k; v.x = SK.clamp(v.x, ix + hx, Math.max(ix + hx, ix + iw - hx)); v.y = SK.clamp(v.y, iy + hy, Math.max(iy + hy, iy + ih - hy)); v.cx = cx; v.cy = cy; return v; };
    const to = (x, z) => { const p = art.plan.at(x, z); return [view.cx + (p[0] - view.x) * view.k, view.cy + (p[1] - view.y) * view.k]; }, from = (sx, sy) => art.plan.back(view.x + (sx - view.cx) / view.k, view.y + (sy - view.cy) / view.k);
    const render = (now) => {
      const g = mg, [W, H] = art.plan.size; g.clearRect(0, 0, vw, vh); const x0 = view.cx - view.x * view.k, y0 = view.cy - view.y * view.k; g.save(); g.shadowColor = 'rgba(0,0,0,.62)'; g.shadowBlur = 46; g.shadowOffsetY = 14; g.fillStyle = '#b99c6a'; g.fillRect(x0 + 16, y0 + 16, W * view.k - 32, H * view.k - 32); g.restore(); g.imageSmoothingQuality = 'high'; g.drawImage(sheet, x0, y0, W * view.k, H * view.k);
      const aimedAt = mark && P.find((p) => p.x === mark[0] && p.z === mark[1]), boxes = [], R = SK.clamp(13 + (view.k / least() - 1) * 4, 13, 18), order = P.slice().sort((a, b) => (b === chosen) - (a === chosen) || (b === hover) - (a === hover) || known.has(b.id) - known.has(a.id) || b.r - a.r), tags = [];
      for (const p of order) { const on = known.has(p.id); if (!on && p.secret) continue; const [x, z] = to(p.x, p.z), y = z - R - 9 - (p.id === 'castle' ? 52 * view.k : p.id === 'church' ? 40 * view.k : 0); tags.push({ p, on, x, y, ox: x, oy: y, foot: y + R + 8 }); }
      for (let n = 0; n < 24; n++) for (let i = 0; i < tags.length; i++) for (let j = i + 1; j < tags.length; j++) { const a = tags[i], b = tags[j], dx = b.x - a.x || 0.4, dy = b.y - a.y || 0.3, d = Math.hypot(dx, dy), need = R * 2 + 5; if (d < need) { const k = (need - d) / d / 2; a.x -= dx * k; b.x += dx * k; a.y -= dy * k * 0.6; b.y += dy * k * 0.6; } }
      for (const t of tags) t.p.at_ = [t.x, t.y, R + 4];
      for (const t of tags.slice().reverse()) { const { p, on, x, y } = t, hot = p === hover || p === chosen, r = on ? R : R * 0.72; const px = t.ox, py = Math.max(t.foot, y + r + 4), aa = Math.atan2(py - y, px - x), nx = -Math.sin(aa) * 4.5, ny = Math.cos(aa) * 4.5, bx = x + Math.cos(aa) * (r - 2), by = y + Math.sin(aa) * (r - 2); g.beginPath(); g.moveTo(bx - nx, by - ny); g.lineTo(px, py); g.lineTo(bx + nx, by + ny); g.closePath(); g.fillStyle = INK; g.fill(); g.save(); g.shadowColor = 'rgba(40,22,8,.5)'; g.shadowBlur = 7; g.shadowOffsetY = 2; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = p === aimedAt ? RED : hot ? '#fff3d3' : on ? '#f2e2b8' : 'rgba(236,221,184,.92)'; g.fill(); g.restore(); g.lineWidth = on ? 2 : 1.3; g.strokeStyle = p === aimedAt ? '#5c160d' : hot ? RED : INK; g.stroke(); const sg = p === aimedAt ? '#fbe6c4' : hot ? RED : INK; if (on) { g.strokeStyle = sg; g.lineWidth = 0.8; g.beginPath(); g.arc(x, y, r - 3, 0, TAU); g.stroke(); SK.sign(g, p.sign, x, y, r * 1.16, sg); } else { g.fillStyle = sg; g.textAlign = 'center'; g.font = `600 ${Math.round(r * 1.35)}px ${FONT}`; g.fillText('?', x, y + r * 0.46); } boxes.push([x - r, y - r, x + r, y + r]); }
      g.textAlign = 'center'; g.lineJoin = 'round'; for (const { p, on, x, y } of tags) { const hot = p === hover || p === chosen || p === aimedAt; if (!hot) continue;      /* a name only for the place the hand is on, or the one marked */ const big = /^(cross|church|castle|mill)$/.test(p.id), name = (on ? p.name : p.hint) + (p === aimedAt ? `, ${steps(Math.hypot(p.x - camera.pos[0], p.z - camera.pos[2]))}` : ''), size = (big ? 18 : 15.5) + (hot ? 1 : 0); g.font = `italic ${big ? 600 : 500} ${size}px ${FONT}`; const w = g.measureText(name).width, box = (u, v) => [u - w / 2 - 4, v - size, u + w / 2 + 4, v + 5]; let at_ = null; for (const [u, v] of [[x, y - R - 8], [x - R - 8 - w / 2, y + 5], [x + R + 8 + w / 2, y + 5], [x, y + R + 26]]) { const b = box(u, v); if (!boxes.some((o) => o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1])) { at_ = [u, v]; break; } } if (!at_) { if (!hot) continue; at_ = [x, y - R - 8]; } const ty = at_[1], lx = at_[0]; boxes.push(box(lx, ty)); g.lineWidth = 5; g.strokeStyle = 'rgba(243,228,188,.93)'; g.strokeText(name, lx, ty); g.fillStyle = hot ? '#7d2116' : INK; g.fillText(name, lx, ty); }
      if (mark && !aimedAt) { const [x, y] = to(mark[0], mark[1]); g.save(); g.translate(x, y - 24); g.shadowColor = 'rgba(40,10,4,.55)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = '#7d2116'; g.beginPath(); g.moveTo(-6, 9); g.lineTo(0, 24); g.lineTo(6, 9); g.closePath(); g.fill(); g.fillStyle = RED; g.beginPath(); for (let i = 0; i <= 22; i++) { const a = (i / 22) * TAU, r = 14 + Math.sin(i * 2.7) * 1.1; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.restore(); SK.rosette(g, x, y - 24, 10.4, { colour: '#eec3a4', line: 0.9 }); const t = steps(Math.hypot(mark[0] - camera.pos[0], mark[1] - camera.pos[2])); g.font = `600 14px ${FONT}`; g.lineWidth = 4.5; g.strokeStyle = 'rgba(243,228,188,.93)'; g.strokeText(t, x, y + 16); g.fillStyle = '#7d2116'; g.fillText(t, x, y + 16); }
      { const cx = camera.pos[0], cz = camera.pos[2], [x, y] = to(cx, cz), f = to(cx - Math.sin(camera.yaw) * 4, cz - Math.cos(camera.yaw) * 4), a = Math.atan2(f[1] - y, f[0] - x), p = (now / 1900) % 1; g.beginPath(); g.ellipse(x, y, 12 + p * 22, (12 + p * 22) * 0.82, 0, 0, TAU); g.strokeStyle = `rgba(156,47,31,${0.7 * (1 - p)})`; g.lineWidth = 2; g.stroke(); const c = g.createRadialGradient(x, y, 6, x, y, 58); c.addColorStop(0, 'rgba(156,47,31,.34)'); c.addColorStop(1, 'rgba(156,47,31,0)'); g.fillStyle = c; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 58, a - 0.5, a + 0.5); g.closePath(); g.fill(); g.save(); g.translate(x, y); g.rotate(a + PI / 2); g.shadowColor = 'rgba(40,10,4,.6)'; g.shadowBlur = 6; g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5.5); g.lineTo(-10, 11); g.closePath(); g.lineWidth = 4; g.strokeStyle = '#fbeecb'; g.stroke(); g.shadowBlur = 0; g.fillStyle = '#b02a1a'; g.fill(); g.restore(); }
    };
    const size = () => { vw = window.innerWidth; vh = window.innerHeight; mg = fit(mc, vw, vh); };
    const loop = (now) => { if (!open) return; requestAnimationFrame(loop); if (!sheet) return; if (vw !== window.innerWidth || vh !== window.innerHeight) { size(); hold(view); } if (want) { const k = 0.2; for (const n of ['x', 'y', 'k']) view[n] += (want[n] - view[n]) * k; if (Math.abs(want.x - view.x) * view.k < 0.4 && Math.abs(want.y - view.y) * view.k < 0.4 && Math.abs(want.k / view.k - 1) < 0.002) want = null; hold(view); } render(now); };
    const go = (x, z, k) => { const p = art.plan.at(x, z); want = hold({ x: p[0], y: p[1], k: k || Math.max(view.k, least() * 1.7) }); };
    const choose = (p, move) => { chosen = p; for (const b of list.querySelectorAll('button')) b.setAttribute('aria-pressed', String(!!p && b.dataset.id === p.id)); note.replaceChildren(); if (!p) return; const on = known.has(p.id); note.append(el('h3', { text: on ? p.name : p.hint }), el('p', { text: on ? p.text : 'Go and see for yourself. The compass shows the way.' })); const d = Math.hypot(p.x - camera.pos[0], p.z - camera.pos[2]); const is = () => mark && mark[0] === p.x && mark[1] === p.z, b = el('button', { type: 'button', onclick: () => { setMark(is() ? null : [p.x, p.z]); label(); } }), label = () => { b.textContent = is() ? 'Take the mark away' : `Mark it, ${steps(d)} away`; }; label(); note.append(b); if (move) go(p.x, p.z); };
    const setMark = (m) => { mark = m; store.set('bacuch-mark', mark); };
    const fill = () => { list.replaceChildren(...P.filter((p) => known.has(p.id) || !p.secret).map((p) => { const on = known.has(p.id), b = el('button', { type: 'button', onclick: () => choose(p, true) }, badge(on ? p.sign : 'unknown', 20, on ? GOLD : 'rgba(243,231,203,.28)'), el('span', { text: on ? p.name : p.hint })); b.dataset.id = p.id; b.classList.toggle('not', !on); b.setAttribute('aria-pressed', 'false'); return el('li', {}, b); })); tally.textContent = `${known.size} of ${P.length} found`; };
    const toggle = async (t) => {
      const next = t === undefined ? !open : t; if (next === open) return; open = next; body.classList.toggle('mapping', open); map.classList.toggle('on', open); SK.rest('map', open);      /* the sheet covers the whole screen: from the first moment the valley under it is not drawn, also while the sheet is still being painted */ if (!open) { mc.blur(); return; }
      SK.freeMouse(); fill(); choose(null); size(); tick = performance.now(); wait.hidden = !!sheet; await load(); if (!open) return; if (stale) compose(); wait.hidden = true; const p = art.plan.at(camera.pos[0], camera.pos[2]); view = hold({ x: p[0], y: p[1], k: least() }); want = null; mc.focus({ preventScroll: true }); requestAnimationFrame(loop);
    };
    const near = (x, y) => { let b = null; for (const p of P) { if (!p.at_ || (p.secret && !known.has(p.id))) continue; const d = Math.hypot(p.at_[0] - x, p.at_[1] - y); if (d < p.at_[2] + 4 && (!b || d < b[0])) b = [d, p]; } return b && b[1]; };
    mc.addEventListener('pointerdown', (e) => { if (!sheet) return; drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, far: 0 }; mc.setPointerCapture(e.pointerId); want = null; });
    mc.addEventListener('pointermove', (e) => { if (!sheet) return; if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far = Math.max(drag.far, Math.hypot(dx, dy)); if (drag.far > 4) { view.x = drag.vx - dx / view.k; view.y = drag.vy - dy / view.k; hold(view); mc.style.cursor = 'grabbing'; } return; } hover = near(e.clientX, e.clientY); mc.style.cursor = hover ? 'pointer' : 'grab'; });
    const drop = (e) => { const d = drag; drag = null; mc.style.cursor = 'grab'; if (!d || d.far > 4 || e.type !== 'pointerup') return; const p = near(e.clientX, e.clientY); if (p) { setMark(mark && mark[0] === p.x && mark[1] === p.z ? null : [p.x, p.z]); return; }      /* a place clicked is marked, clicked again unmarked */ if (mark) { const m = to(mark[0], mark[1]); if (Math.hypot(m[0] - e.clientX, m[1] - 24 - e.clientY) < 20) { setMark(null); return; } } const [W, H] = art.plan.size, m0 = art.plan.margin, sx = view.x + (e.clientX - view.cx) / view.k, sy = view.y + (e.clientY - view.cy) / view.k; if (sx < m0 || sy < m0 || sx > W - m0 || sy > H - m0) { choose(null); return; } setMark(from(e.clientX, e.clientY)); };
    mc.addEventListener('pointerup', drop); mc.addEventListener('pointercancel', drop);
    const zoom = (f, x, y) => { const v = want || view, k0 = view.k, n = hold({ x: view.x, y: view.y, k: v.k * f }), px = view.x + (x - view.cx) / k0, py = view.y + (y - view.cy) / k0; want = hold({ k: n.k, x: px - (x - view.cx) / n.k, y: py - (y - view.cy) / n.k }); };
    mc.addEventListener('wheel', (e) => { e.preventDefault(); if (sheet) zoom(Math.exp(-SK.clamp(e.deltaY, -90, 90) * 0.0034), e.clientX, e.clientY); }, { passive: false });
    shut.addEventListener('click', () => toggle(false));
    window.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey) return; if (e.code === 'KeyM') toggle(); else if (!open) return; else if (e.code === 'Escape') toggle(false); else if (/^(Key[WASD]|Arrow|Digit)/.test(e.code)) toggle(false); else if (sheet && e.code === 'KeyC') go(camera.pos[0], camera.pos[2]); else if (sheet && (e.key === '+' || e.key === '=')) zoom(1.3, view.cx, view.cy); else if (sheet && e.key === '-') zoom(1 / 1.3, view.cx, view.cy); });
    document.getElementById('mapButton').addEventListener('click', (e) => { e.currentTarget.blur(); toggle(); });
    if (!ctx.params || ctx.params.get('pause') !== '1') setTimeout(load, 5000);

    let beat = 0, lastYaw = 9, lastPos = [1e9, 0]; paintDial();
    return {
      places: P, toggle, known, walked, load,
      update(dt) {
        beat += dt; if (Math.abs(camera.yaw - lastYaw) > 0.0015 || beat > 0.25) { lastYaw = camera.yaw; turn(camera.yaw); }
        sunTo = AT[hourOf()] === undefined ? 0.6 : AT[hourOf()]; if (sunAt < 0) { sunAt = sunTo; paintDial(); } else if (Math.abs(sunTo - sunAt) > 0.002) { sunAt += (sunTo - sunAt) * Math.min(1, dt * 3); paintDial(); }
        if (beat < 0.25) return; beat = 0; const now = performance.now(), foot = camera.mode === 'walk'; body.classList.toggle('calm', foot && now - lit > 7000); if (!foot) { plate = ''; lit = now; plateEl.classList.add('on'); return; }
        const x = camera.pos[0], z = camera.pos[2], c = (SK.clamp(Math.round(x / CELL) + 100, 0, 255) << 8) | SK.clamp(Math.round(z / CELL) + 110, 0, 255); if (!walked.has(c)) { walked.add(c); stale = true; store.set('bacuch-walked', [...walked]); }
        if (Math.hypot(x - lastPos[0], z - lastPos[1]) > 2.5) { lastPos = [x, z]; say(where()[0]); }
        if (mark && Math.hypot(mark[0] - x, mark[1] - z) < 5) setMark(null);
        for (const p of P) if (!known.has(p.id) && Math.hypot(p.x - x, p.z - z) < p.r) { known.add(p.id); stale = true; tell(p); keep(); break; }
      },
    };
  };
})();
