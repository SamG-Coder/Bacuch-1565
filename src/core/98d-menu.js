/* THE MENU (Esc). A leaf of a prayer book lies over the valley. Its painted border is a true one, from about 1524 (Cleveland Museum of Art 2006.15, CC0; made ready by tools/book/list.py: the prayers were taken off, the parchment left bare);
   the red, the blue and the gold of the initials and of the marked line are taken from the same leaf. The valley stands still behind it.
   Only what truly works is offered; there is no line for sound, because the valley has none yet. What is chosen is kept in this browser (localStorage, bacuch-nastavenia) and laid on again at the next start (apply) */
(() => {
  'use strict';
  const SK = window.SK, KEY = 'bacuch-nastavenia', el = (t, cls, text) => { const e = document.createElement(t); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const clockName = (v) => `${Math.floor(v)}:${String(Math.floor(v % 1 * 60)).padStart(2, '0')}`;
  SK.createMenu = (ctx, camera, params, host) => {
    const kept = SK.KEPT || {}, quiet = params.get('pause') === '1', keep = (k, v) => { kept[k] = v; try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch (e) { /* a browser that keeps nothing */ } };
    const C = SK.clock, P = SK.PROFILE, percent = (v) => Math.round(v * 100) + ' %', auto = P.steps;
    /* ---------- what can be set: a row has a name, a word on it, and either choices or a measure ---------- */
    const fine = (v) => { if (v === 'samo') { P.steps = auto; if (auto && !auto.includes(P.px)) P.px = auto[Math.min(2, auto.length - 1)]; } else { P.steps = null; P.part = Number(v); } if (v === 'samo') P.part = 0; host.resize(); };
    const sheets = [
      { name: 'Picture', rows: [
        { key: 'profil', name: 'Quality', say: 'Ultra is for strong graphics cards, Medium for ordinary ones and Mobile for phones.', list: Object.entries(SK.PROFILES).map(([k, v]) => [k, v.name]), get: () => kept.next || P.key, set: (v) => { kept.next = v; }, late: true },
        { key: 'jemnost', name: 'Resolution', say: auto ? 'How many pixels are drawn. Automatic: the game adds or takes away pixels to keep up with the computer.' : 'How many screen pixels are drawn in each direction. Fewer is faster and softer.', list: [...(auto ? [['samo', 'Automatic']] : []), ['0.5', '50 %'], ['0.6', '60 %'], ['0.7', '70 %'], ['0.85', '85 %'], ['1', '100 %']], def: auto ? 'samo' : '1', set: fine },
        { key: 'zorne', name: 'Field of view', say: 'How wide you see when walking, measured on the height of the picture.', min: 40, max: 75, step: 1, def: 51, show: (v) => v + '°', set: (v) => { camera.wide = v; if (camera.mode === 'walk' || camera.mode === 'free') camera.fov = v; } },
        { key: 'jas', name: 'Brightness', say: 'Lightness of the whole picture. In a cellar lit by one candle you should just make out the edges of the door.', min: 0.7, max: 1.4, step: 0.05, def: 1, show: percent, set: (v) => { SK.BRIGHT = v; } },
        { key: 'ostrost', name: 'Sharpening', say: 'How sharply leaves, straw and wood are drawn.', min: 0, max: 1, step: 0.1, def: 1, show: percent, set: (v) => { SK.KEENNESS = v; } },
        { key: 'pocitadlo', name: 'Frame counter', say: 'Shows frames per second in the upper left corner, and what the graphics card is drawing.', list: [['ano', 'On'], ['nie', 'Off']], def: P.phone || params.get('pocitadlo') === '1' ? 'ano' : 'nie', set: (v) => { if (SK.showCount) SK.showCount(v === 'ano'); } } ] },
      { name: 'Controls', rows: [
        { key: 'mys', name: 'Mouse sensitivity', say: 'How fast you turn.', min: 0.2, max: 3, step: 0.1, def: 1, show: percent, set: (v) => { camera.gain = v; } },
        { key: 'obrat', name: 'Invert up and down', say: 'Pushing the mouse away looks down.', list: [['ano', 'On'], ['nie', 'Off']], def: 'nie', set: (v) => { camera.upside = v === 'ano'; } },
        ...[['Walk', 'W A S D'], ['Run', 'Shift'], ['Jump', 'Space'], ['Map', 'M'], ['Hide text', 'H'], ['Menu', 'Esc']].map(([name, keys]) => ({ name, keys })) ] },
    ];
    if (SK.daylight) sheets.splice(1, 0, { name: 'World', rows: [
      { name: 'Time of day', say: 'Move the sun. It takes effect at once, then the day goes on.', min: 0, max: 23.75, step: 0.25, get: () => C.time, show: clockName, wrap: true, set: (() => { let busy = false, want = null; return async (v) => { want = v; if (busy) return; busy = true; while (want !== null) { const w = want; want = null; await C.set(w); } busy = false; }; })() },
      { key: 'den', name: 'Length of a day', say: 'How many real minutes a day and a night last in Bacúch.', list: [['0', 'Time stands still'], ['24', '24 minutes'], ['48', '48 minutes'], ['96', '96 minutes']], get: () => String(C.day), set: (v) => { C.day = +v; } },
      { name: 'Weather', say: 'Let it change by itself, or choose.', list: [['auto', 'Changes by itself'], ['jasno', 'Clear'], ['oblacno', 'Cloudy'], ['dazd', 'Rain'], ['po_dazdi', 'After rain'], ['hmla', 'Fog']], get: () => SK.weather.mode, set: (v) => { SK.weather.set(v); } } ] });
    const valueOf = (r) => { const v = r.get ? r.get() : kept[r.key] === undefined ? r.def : kept[r.key]; return r.list && !r.list.some((o) => o[0] === String(v)) ? r.list[0][0] : r.list ? String(v) : v; };
    /* what was chosen before */
    if (!quiet) for (const s of sheets) for (const r of s.rows) if (r.key && r.key !== 'profil' && kept[r.key] !== undefined && !(r.key === 'jemnost' && (params.has('scale') || params.has('p_px')))) try { r.set(valueOf(r)); } catch (e) { console.warn('menu ' + r.key + ': ' + e.message); }

    /* ---------- the sheet ---------- */
    const root = el('div'), leafEl = el('div', 'leaf'), page = el('div', 'page'); root.id = 'menu'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Menu'); leafEl.append(page); root.append(leafEl); setTimeout(() => { for (const n of ['list-dvere', 'list-nastavenia', 'pas', 'pas-kvet', 'modra', 'zlato']) new Image().src = `book/${n}.webp`; }, quiet ? 0 : 4000);      /* ready before it is asked for */
    /* a word as the painter began it: its first letter in gold on a field of blue */
    const begun = (word) => { const s = el('span', 'begun'), i = el('span', 'initial'); i.append(el('b', '', word[0])); i.setAttribute('aria-hidden', 'true'); s.append(i, el('span', 'rest', word.slice(1))); return s; }; document.getElementById('stage').append(root);
    let open = false, where = 'doors', sheet = 0, at = 0, lines = [], note = null;
    const doors = [['Continue', () => toggle(false, true)], ['Map', () => { toggle(false); host.map(); }], ['Settings', () => go('set')], ['View the valley', () => { toggle(false); camera.setShot(SK.SHOTS.length - 1); }]];
    const pick = (i, focus) => { at = (i + lines.length) % lines.length; lines.forEach((l, k) => { l.node.classList.toggle('on', k === at); }); const l = lines[at]; if (focus !== false && l) { l.node.focus({ preventScroll: true }); l.node.scrollIntoView({ block: 'nearest' }); } if (note) note.textContent = l && l.row ? l.row.say || '' : ''; };
    const change = (l, d) => { const r = l.row; if (!r || r.keys) return; let v = valueOf(r); if (r.list) { const i = r.list.findIndex((o) => o[0] === v), n = r.list.length; v = r.list[(i + d + n) % n][0]; } else { const span = r.max - r.min, raw = +v + d * r.step; v = r.wrap ? r.min + ((Math.round((raw - r.min) / r.step) * r.step + span + r.step) % (span + r.step)) : SK.clamp(+(Math.round(raw / r.step) * r.step).toFixed(3), r.min, r.max); } put(l, v); };
    const put = (l, v) => { const r = l.row; l.now = v; if (r.key && !r.late) keep(r.key, v); r.set(v); l.draw(v); };
    const line = (r) => {
      const n = el('div', 'line'); n.tabIndex = -1; n.append(el('span', 'name', r.name)); const l = { node: n, row: r };
      if (r.keys) { n.classList.add('fixed'); n.append(el('span', 'value keys', r.keys)); l.draw = () => {}; return l; }
      const side = el('span', 'value'), less = el('button', 'step less'), more = el('button', 'step'), word = el('span', 'word'); for (const [b, d, t] of [[less, -1, 'less'], [more, 1, 'more']]) { b.type = 'button'; b.tabIndex = -1; b.setAttribute('aria-label', `${r.name}: ${t}`); b.addEventListener('click', () => { pick(lines.indexOf(l)); change(l, d); }); }
      if (r.list) { side.append(less, word, more); l.draw = (v) => { word.textContent = (r.list.find((o) => o[0] === String(v)) || r.list[0])[1]; if (r.late) ready(); }; }
      else { const bar = el('input', 'bar'); bar.type = 'range'; bar.min = r.min; bar.max = r.max; bar.step = r.step; bar.tabIndex = -1; bar.setAttribute('aria-label', r.name); bar.addEventListener('input', () => { pick(lines.indexOf(l), false); put(l, +bar.value); }); side.append(bar, word); l.draw = (v) => { bar.value = v; bar.style.setProperty('--full', ((v - r.min) / (r.max - r.min) * 100).toFixed(1) + '%'); word.textContent = r.show(+v); }; }
      n.append(side); return l;
    };
    let again = null; const ready = () => { if (again) again.hidden = sheet !== 0 || !(kept.next && kept.next !== P.key); };
    const restart = () => { const v = kept.next; if (!v) return; delete kept.next; keep('profil', v); try { sessionStorage.setItem('bacuch-miesto', JSON.stringify({ pos: camera.pos, yaw: camera.yaw, pitch: camera.pitch, mode: camera.mode, time: C ? C.time : null })); } catch (e) { /* then it begins at the green */ } const u = new URL(location.href); u.searchParams.delete('profil'); location.href = u; };
    const draw = () => {
      page.replaceChildren(); lines = []; note = null; again = null; root.classList.toggle('set', where === 'set');
      if (where === 'doors') {
        const head = el('header'); head.append(el('h2', '', 'Bacúch'), el('p', '', 'in the year 1565')); page.append(head); const nav = el('nav', 'doors');
        for (const [name, f] of doors) { const b = el('button', 'door'); b.type = 'button'; b.setAttribute('aria-label', name); b.append(begun(name)); b.addEventListener('click', f); b.addEventListener('pointerenter', () => pick(lines.findIndex((l) => l.node === b))); nav.append(b); lines.push({ node: b, act: f }); }
        page.append(nav, hints([['↑ ↓', 'choose'], ['Enter', 'confirm'], ['Esc', 'back to the game']])); pick(at); return;
      }
      const head = el('header'); head.append(el('h2', '', 'Settings')); page.append(head);
      const tabs = el('nav', 'tabs'); sheets.forEach((s, i) => { const b = el('button', i === sheet ? 'on' : ''); b.textContent = s.name; b.type = 'button'; b.tabIndex = -1; if (i === sheet) b.setAttribute('aria-current', 'page'); b.addEventListener('click', () => leaf(i)); tabs.append(b); }); page.append(tabs);
      const list = el('div', 'lines'); for (const r of sheets[sheet].rows) { const l = line(r); if (r.keys && !list.querySelector('.fixed')) list.append(el('h3', '', 'Keys')); l.node.addEventListener('pointerenter', () => pick(lines.indexOf(l), false)); list.append(l.node); lines.push(l); } page.append(list);
      const foot = el('div', 'foot'); note = el('p', 'say'); again = el('button', 'again', 'Reload'); again.type = 'button'; again.hidden = true; again.addEventListener('click', restart); foot.append(note, again); page.append(foot, hints([['Q E', 'pages'], ['← →', 'change'], ['Esc', 'back']])); for (const l of lines) if (l.row && !l.row.keys) l.draw(valueOf(l.row)); ready(); pick(at);
    };
    const hints = (list) => { const p = el('p', 'keys_'); for (const [k, t] of list) { const s = el('span'); s.append(el('b', '', k), ' ' + t); p.append(s); } const x = el('button', 'back', where === 'set' ? 'Back' : 'To the game'); x.type = 'button'; x.addEventListener('click', back); p.append(x); return p; };
    const leaf = (i) => { sheet = (i + sheets.length) % sheets.length; at = 0; draw(); }, go = (w) => { where = w; at = w === 'doors' ? 2 : 0; SK.rest('menu', w === 'doors'); draw(); }, back = () => { if (where === 'set') go('doors'); else toggle(false, true); };
    /* standing before the doors nothing is drawn; among the settings the valley is, so that each can be judged at once */
    const toggle = (on, mouse) => { if (on === undefined) on = !open; if (on === open) return; open = on; root.hidden = !on; document.body.classList.toggle('menuing', on); if (on) { where = 'doors'; at = 0; SK.rest('menu', true); SK.freeMouse(); draw(); } else { SK.rest('menu', false); delete kept.next; document.getElementById('view').focus({ preventScroll: true }); if (mouse) camera.takeMouse(); } };
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey) return; const mapped = document.body.classList.contains('mapping');
      if (!open) { if (e.code === 'Escape' && !mapped && !e.repeat) { e.stopImmediatePropagation(); toggle(true); } return; }
      e.stopImmediatePropagation(); const l = lines[at], k = e.code; if (k === 'Tab') { e.preventDefault(); pick(at + (e.shiftKey ? -1 : 1)); return; }
      if (k === 'Escape' || k === 'Backspace') { if (!e.repeat) back(); } else if (k === 'ArrowUp' || k === 'KeyW') pick(at - 1); else if (k === 'ArrowDown' || k === 'KeyS') pick(at + 1);
      else if (k === 'ArrowLeft' || k === 'KeyA') { if (l.row) change(l, -1); } else if (k === 'ArrowRight' || k === 'KeyD') { if (l.row) change(l, 1); } else if (where === 'set' && k === 'KeyQ') leaf(sheet - 1); else if (where === 'set' && k === 'KeyE') leaf(sheet + 1);
      else if (k === 'Enter' || k === 'Space') { if (l.act) l.act(); else if (l.row && l.row.late && !again.hidden) restart(); else if (l.row) change(l, 1); } else return; e.preventDefault();
    }, true);
    /* Esc while the mouse is held is eaten by the browser: all the page hears is that the mouse was let go */
    camera.onLetGo = () => { if (!open && !document.body.classList.contains('mapping')) toggle(true); };
    /* after a change of the drawing one stands where one stood */
    if (!quiet) try { const m = JSON.parse(sessionStorage.getItem('bacuch-miesto') || 'null'); sessionStorage.removeItem('bacuch-miesto'); if (m) { camera.look(m.pos, [m.pos[0] - Math.sin(m.yaw), m.pos[1], m.pos[2] - Math.cos(m.yaw)], camera.wide || 51); camera.yaw = m.yaw; camera.pitch = m.pitch; if (m.mode === 'walk') camera.mode = 'walk'; if (m.time !== null && C) C.set(m.time); } } catch (e) { /* then it begins as always */ }
    return (SK.menu = { toggle, go, leaf, get open() { return open; } });
  };
})();
