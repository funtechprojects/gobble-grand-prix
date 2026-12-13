// ============================================================
// GOBBLE GRAND PRIX — game flow, racing, AI, HUD, dialog
// ============================================================
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];
  const ordinal = n => ['', 'st', 'nd', 'rd', 'th'][n] || 'th';
  const fmtTime = t => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LAPS = 3;
  const TBY = Object.fromEntries(TURKEYS.map(t => [t.id, t]));

  // ---------- renderer ----------
  const canvas = $('#c');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    $('#loading').innerHTML = '<p>This game needs WebGL, which this browser could not start.</p>';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.setClearColor(0x1d1230, 1);
  renderer.autoClear = false;

  // ---------- input ----------
  const keys = {};
  const BIND = [
    { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], item: ['Space', 'KeyE', 'KeyQ', 'ShiftLeft'] },
    { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], item: ['Enter', 'NumpadEnter', 'ShiftRight', 'Slash', 'ControlRight', 'Numpad0'] }
  ];
  const held = list => list.some(k => keys[k]);
  const itemPressed = [false, false];
  // on-screen touch buttons (one set per player)
  const touch = [0, 1].map(() => ({ up: false, down: false, stickOn: false, sx: 0, sy: 0 }));
  const resetTouch = () => touch.forEach(t => { t.up = t.down = t.stickOn = false; t.sx = t.sy = 0; });
  // joystick -> analog steering (small dead zone, gentle curve) and push-up-to-run / pull-down-to-brake
  const stickSteer = t => { if (!t.stickOn) return 0; const a = Math.abs(t.sx); return a < 0.1 ? 0 : Math.sign(t.sx) * Math.pow((a - 0.1) / 0.9, 1.25); };
  const stickRun = t => t.stickOn && t.sy < -0.6;
  const stickBrake = t => t.stickOn && t.sy > 0.75 && Math.abs(t.sx) < 0.5;
  let touchPref = null;
  try { touchPref = localStorage.getItem('gobble-touch'); } catch (e) { }
  const coarse = (window.matchMedia && (matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches))) || false;
  let touchUI = touchPref ? touchPref === 'on' : coarse;
  window.addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    SFX.init();
    const first = !keys[e.code];
    keys[e.code] = true;
    if (first) {
      BIND.forEach((b, i) => { if (b.item.includes(e.code)) itemPressed[i] = true; });
      if (S.mode === 1 && BIND[1].item.includes(e.code) && e.code !== 'Enter') itemPressed[0] = true;
      onKey(e.code);
    }
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && !touchUI && touchPref !== 'off') setTouchUI(true);
  }, { capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.screen === 'race' && R && (R.phase === 'race' || R.phase === 'countdown')) setPaused(true); });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (S.screen === 'race' && R && (R.phase === 'race' || R.phase === 'countdown')) setPaused(true); });
  document.addEventListener('pointerdown', () => SFX.init(), { capture: true });

  // ---------- app state ----------
  const S = { screen: 'loading', mode: 1, picks: [null, null], pickStage: 0, focus: 0, trackFocus: 0, trackId: null, paused: false, lastExchange: {} };
  let R = null;            // current race
  const worlds = {};       // built track worlds, cached
  const models = {};       // one cel-shaded model per turkey, reused
  const portraits = {};    // turkey id -> data URL

  // ============================================================
  // MENU SCENE (title, mode, character and track select)
  // ============================================================
  const menu = (() => {
    const scene = new THREE.Scene();
    scene.add(GFX.makeSky('#ff8f5a', '#ffe6b8'));
    scene.fog = new THREE.Fog(0xffdcb0, 70, 300);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb08a60, 0.56));
    const d = new THREE.DirectionalLight(0xfff0d0, 0.5); d.position.set(40, 80, 60); scene.add(d);
    const gt = GFX.tex('grass').clone(); gt.needsUpdate = true; gt.repeat.set(40, 40);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800).rotateX(-Math.PI / 2), GFX.toon(0xffffff, { map: gt }));
    scene.add(ground);
    GFX.part(scene, GFX.CYL, 0xd99a55, [0, 0.4, 0], [16, 0.8, 16], null, 0.15);
    GFX.part(scene, GFX.CYL, 0xc23a2c, [0, 0.45, 0], [16.6, 0.5, 16.6]);
    GFX.part(scene, GFX.CYL, 0xe8b06a, [0, 0.85, 0], [13.5, 0.1, 13.5]);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; GFX.part(scene, GFX.CYL_LO, i % 2 ? 0xffcc3d : 0xfff4e6, [Math.cos(a) * 14.8, 0.95, Math.sin(a) * 14.8], [0.7, 0.2, 0.7]); }
    const r = GFX.rng(42);
    const tm = [], fm = [], fc = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2 + r() * 0.1, dd = 40 + r() * 60, x = Math.cos(a) * dd, z = Math.sin(a) * dd - 10, s = 1 + r() * 0.8;
      if (z > 20) continue;
      tm.push(GFX.M4(x, 3 * s, z, 0.9 * s, 6 * s, 0.9 * s));
      fm.push(GFX.M4(x, 8 * s, z, 4.6 * s, 4.3 * s, 4.6 * s)); fc.push(['#e8742a', '#d9452b', '#f2b134', '#c9561f'][i % 4]);
    }
    GFX.instanced(scene, GFX.CYL_LO, GFX.toon(0x6b4226), tm, null, 0.07);
    GFX.instanced(scene, GFX.SPH_LO, GFX.toon(0xffffff), fm, fc, 0.045);
    const pk = [];
    for (let i = 0; i < 26; i++) { const a = r() * 6.28, dd = 19 + r() * 16; const s = 0.7 + r() * 1.1; pk.push(GFX.M4(Math.cos(a) * dd, 0.78 * s, Math.sin(a) * dd - 6, s, s, s, r() * 3)); }
    GFX.instanced(scene, GFX.PUMPKIN_GEO, GFX.toon(0xf07d1a), pk, null, 0.06);
    for (let i = 0; i < 8; i++) { const c = GFX.makeCloud(r, 0xfff4ea, 0.6); c.position.set(-200 + i * 60, 70 + r() * 40, -180 - r() * 60); scene.add(c); }
    const leaves = new GFX.Particles(260, false); scene.add(leaves.points);
    const cam = new THREE.PerspectiveCamera(42, 1, 0.5, 2000);
    cam.position.set(0, 5.5, 20);
    return { scene, cam, leaves, camPos: new THREE.Vector3(0, 5.5, 20), camLook: new THREE.Vector3(0, 3, 0), look: new THREE.Vector3(0, 3, 0), t: 0 };
  })();
  const MENU_X = [-6.6, -2.2, 2.2, 6.6];

  function placeMenuTurkeys() {
    TURKEYS.forEach((t, i) => {
      const m = models[t.id];
      menu.scene.add(m.root);
      m.root.position.set(MENU_X[i], 0.9, 0); m.root.rotation.set(0, 0, 0); m.root.visible = true;
      m.root.scale.setScalar(1);
      m.mx = MENU_X[i]; m.mz = 0; m.hop = 0; m.hopV = 0; m.spinY = 0;
      if (m.shield) m.shield.visible = false;
      if (m.stars) m.stars.visible = false;
    });
  }

  function updateMenu(dt) {
    menu.t += dt;
    const T = menu.t;
    if (Math.random() < dt * 9) menu.leaves.emit(rand(-30, 30), rand(14, 22), rand(-20, 10), rand(-1, 1), 0, rand(-0.5, 0.5), pick(['#e8742a', '#d9452b', '#f2b134', '#c9561f']), rand(0.35, 0.6), 8, -0.6, 0.3);
    menu.leaves.update(dt);
    const sc = S.screen;
    TURKEYS.forEach((t, i) => {
      const m = models[t.id];
      if (m.root.parent !== menu.scene) return;
      const narrow = menu.cam.aspect < 1 ? 0.55 : 1;
      let tx = MENU_X[i] * narrow, tz = 0, ry = Math.sin(T * 0.7 + i) * 0.25, spd = 0, happy = false, flap = false;
      if (sc === 'char') {
        const f = S.focus, p1 = S.picks[0], p2 = S.picks[1];
        const isF = i === f;
        tz = isF ? 4.2 : -1.5; tx = isF ? 0 : (MENU_X[i] * 1.25 * narrow);
        ry = isF ? Math.sin(T * 0.9) * 0.9 : (Math.sin(T + i) * 0.3);
        happy = isF; flap = isF && Math.sin(T * 3) > 0.6;
        if ((t.id === p1 || t.id === p2) && !isF) { happy = true; }
      } else if (sc === 'title' || sc === 'mode') {
        spd = 0; happy = Math.sin(T * 1.3 + i * 1.7) > 0.7;
        if (Math.random() < dt * 0.35 && m.hop === 0) m.hopV = 6;
      } else if (sc === 'track') {
        tz = -1; ry = Math.PI * 0.5 + Math.sin(T + i) * 0.1; spd = 12;
      }
      m.mx += (tx - m.mx) * Math.min(1, dt * 5); m.mz += (tz - m.mz) * Math.min(1, dt * 5);
      m.hopV -= 22 * dt; m.hop = Math.max(0, m.hop + m.hopV * dt); if (m.hop === 0) m.hopV = Math.max(0, m.hopV);
      m.root.position.set(m.mx, 0.9 + m.hop, m.mz);
      m.root.rotation.y = ry;
      GFX.animateTurkey(m, dt, spd, 0, { happy, flap });
    });
    // camera per screen
    if (sc === 'char') { if (menu.cam.aspect < 1) { menu.camPos.set(0, 6.5, 24); menu.camLook.set(0, -1.5, 1.5); } else { menu.camPos.set(0, 5.2, 16.5); menu.camLook.set(0, 1.2, 1.5); } }
    else if (sc === 'track') { menu.camPos.set(Math.sin(T * 0.2) * 4, 9, 22); menu.camLook.set(0, 2, 0); }
    else if (sc === 'mode') { menu.camPos.set(-6, 6, 18); menu.camLook.set(1, 2.6, 0); }
    else if (menu.cam.aspect < 1) { menu.camPos.set(Math.sin(T * 0.25), 9.5, 34); menu.camLook.set(0, 7.5, 0); }
    else { menu.camPos.set(Math.sin(T * 0.25) * 2.5, 8, 21); menu.camLook.set(0, 6, 0); }
    const k = Math.min(1, dt * 3);
    menu.cam.position.lerp(menu.camPos, k); menu.look.lerp(menu.camLook, k);
    menu.cam.lookAt(menu.look);
  }

  // ============================================================
  // PORTRAITS (rendered from the 3D models)
  // ============================================================
  function renderPortraits() {
    const size = 512;
    const rt = new THREE.WebGLRenderTarget(size, size);
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xffffff, 0xb09080, 0.65));
    const dl = new THREE.DirectionalLight(0xffffff, 0.6); dl.position.set(3, 5, 6); sc.add(dl);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    cam.position.set(1.6, 3.4, 7.0); cam.lookAt(0, 2.75, 0.4);
    const buf = new Uint8Array(size * size * 4);
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const g = c.getContext('2d');
    const out = document.createElement('canvas'); out.width = 256; out.height = 256;
    const og = out.getContext('2d');
    for (const t of TURKEYS) {
      const m = models[t.id];
      sc.add(m.root); m.root.position.set(0, 0, 0); m.root.rotation.set(0, 0.25, 0);
      m.phase = 0; GFX.animateTurkey(m, 0.016, 0, 0, { happy: true });
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
      const img = g.createImageData(size, size);
      for (let y = 0; y < size; y++) img.data.set(buf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      g.putImageData(img, 0, 0);
      og.clearRect(0, 0, 256, 256); og.drawImage(c, 0, 0, 256, 256);
      portraits[t.id] = out.toDataURL('image/png');
      sc.remove(m.root);
    }
    renderer.setRenderTarget(null); renderer.setClearColor(0x1d1230, 1);
    rt.dispose();
  }

  // ============================================================
  // UI SCREENS
  // ============================================================
  function show(id) {
    S.screen = id;
    $$('.screen').forEach(el => el.classList.toggle('on', el.id === 'scr-' + id));
    document.body.dataset.screen = id;
  }
  function statBars(st) {
    return [['Speed', st.speed], ['Accel', st.accel], ['Handling', st.handling]].map(([n, v]) =>
      `<div class="stat"><span>${n}</span><div class="bar">${Array.from({ length: 10 }, (_, i) => `<i class="${i < v ? 'f' : ''}"></i>`).join('')}</div></div>`).join('');
  }
  function buildCharCards() {
    $('#charGrid').innerHTML = TURKEYS.map((t, i) => `
      <button class="card char" data-i="${i}" style="--c:${t.ui}">
        <div class="portrait"><img alt="" src="${portraits[t.id]}"><span class="jp">${t.jp}</span><span class="badge"></span></div>
        <div class="cbody">
          <h3>${esc(t.name)}</h3><div class="ctitle">${esc(t.title)}</div>
          <div class="stats">${statBars(t.stats)}</div>
          <p class="quote">“${esc(t.catchphrase)}”</p>
          <p class="pers">${esc(t.personality)}</p>
        </div>
      </button>`).join('');
    $$('#charGrid .char').forEach(b => {
      b.addEventListener('mouseenter', () => { if (S.focus !== +b.dataset.i) { S.focus = +b.dataset.i; SFX.blip(); refreshChar(); } });
      b.addEventListener('click', () => { S.focus = +b.dataset.i; confirmChar(); });
    });
  }
  function refreshChar() {
    const p = S.pickStage;
    const taken = S.picks.slice(0, p);
    $$('#charGrid .char').forEach((b, i) => {
      const id = TURKEYS[i].id;
      b.classList.toggle('focus', i === S.focus);
      b.classList.toggle('taken', taken.includes(id));
      const who = S.picks.indexOf(id);
      const badge = b.querySelector('.badge');
      badge.textContent = who >= 0 && who < p ? 'P' + (who + 1) : '';
      badge.className = 'badge' + (who >= 0 && who < p ? ' p' + (who + 1) : '');
    });
    $('#charWho').textContent = 'Player ' + (p + 1);
    $('#charWho').className = 'who p' + (p + 1);
    $('#charHint').textContent = touchUI ? (S.mode === 2 ? 'Player ' + (p + 1) + ', tap a turkey to pick' : 'Tap a turkey to pick')
      : (p === 0 ? 'A / D to browse · Space or Enter to pick' : '← / → to browse · Enter to pick');
    const f = TURKEYS[S.focus];
    $('#charFocusName').textContent = f.name;
    $('#charFocusName').style.color = f.ui;
  }
  function moveCharFocus(d) {
    const taken = S.picks.slice(0, S.pickStage);
    let f = S.focus;
    for (let k = 0; k < 4; k++) { f = (f + d + 4) % 4; if (!taken.includes(TURKEYS[f].id)) break; }
    S.focus = f; SFX.blip(); refreshChar();
  }
  function confirmChar() {
    const id = TURKEYS[S.focus].id;
    if (S.picks.slice(0, S.pickStage).includes(id)) { SFX.back(); return; }
    S.picks[S.pickStage] = id;
    SFX.gobble(0.9 + S.focus * 0.12, 0.3);
    models[id].hopV = 7;
    S.pickStage++;
    if (S.pickStage >= S.mode) { setTimeout(() => openTrack(), 380); refreshChar(); return; }
    moveCharFocus(1);
  }
  function openChar() {
    S.picks = [null, null]; S.pickStage = 0; S.focus = 0;
    buildCharCards(); refreshChar(); show('char');
  }

  function miniMap(def, w, h, pad = 10, line = 7) {
    const td = GFX.trackData(def);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const b = td.bounds, sx = (w - pad * 2) / (b.maxx - b.minx), sz = (h - pad * 2) / (b.maxz - b.minz), s = Math.min(sx, sz);
    const ox = w / 2 - b.cx * s, oz = h / 2 - b.cz * s;
    const path = () => { g.beginPath(); for (let i = 0; i <= td.N; i += 6) { const j = i % td.N; const x = td.px[j] * s + ox, y = td.pz[j] * s + oz; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); };
    g.lineJoin = 'round'; g.lineCap = 'round';
    path(); g.strokeStyle = '#2b1838'; g.lineWidth = line + 5; g.stroke();
    path(); g.strokeStyle = '#fff6e6'; g.lineWidth = line; g.stroke();
    const [x0, y0] = [td.px[0] * s + ox, td.pz[0] * s + oz];
    g.fillStyle = '#2b1838'; g.beginPath(); g.arc(x0, y0, line * 0.8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffcc3d'; g.beginPath(); g.arc(x0, y0, line * 0.5, 0, Math.PI * 2); g.fill();
    return { canvas: c, map: (x, z) => [x * s + ox, z * s + oz] };
  }
  function buildTrackCards() {
    $('#trackGrid').innerHTML = TRACKS.map((t, i) => `
      <button class="card track" data-i="${i}" style="--c:${t.ui}">
        <div class="thumb th-${t.id}"><canvas></canvas><span class="jp">${t.jp}</span></div>
        <div class="cbody"><h3>${esc(t.name)}</h3><p>${esc(t.blurb)}</p>
        <div class="hz"><b>Hazard</b> ${esc(t.hazard)}. ${esc(t.hazardDesc)}</div></div>
      </button>`).join('');
    $$('#trackGrid .track').forEach((b, i) => {
      const cv = b.querySelector('canvas'); const mm = miniMap(TRACKS[i], 300, 190, 16, 9);
      cv.width = 300; cv.height = 190; cv.getContext('2d').drawImage(mm.canvas, 0, 0);
      b.addEventListener('mouseenter', () => { if (S.trackFocus !== i) { S.trackFocus = i; SFX.blip(); refreshTrack(); } });
      b.addEventListener('click', () => { S.trackFocus = i; confirmTrack(); });
    });
  }
  function refreshTrack() { $$('#trackGrid .track').forEach((b, i) => b.classList.toggle('focus', i === S.trackFocus)); }
  function openTrack() { refreshTrack(); show('track'); }
  function confirmTrack() {
    SFX.select();
    S.trackId = TRACKS[S.trackFocus].id;
    startRace(true);
  }

  // keyboard routing for menus
  function onKey(code) {
    const sc = S.screen;
    if (code === 'KeyM') { toggleMute(); return; }
    if (sc === 'title') { if (['Enter', 'Space', 'NumpadEnter'].includes(code)) { SFX.select(); show('mode'); } return; }
    if (sc === 'mode') {
      if (['KeyA', 'ArrowLeft', 'KeyW', 'ArrowUp'].includes(code)) setModeFocus(1);
      if (['KeyD', 'ArrowRight', 'KeyS', 'ArrowDown'].includes(code)) setModeFocus(2);
      if (['Enter', 'Space', 'NumpadEnter'].includes(code)) chooseMode(S.modeFocus || 1);
      if (code === 'Escape' || code === 'Backspace') { SFX.back(); show('title'); }
      return;
    }
    if (sc === 'char') {
      const p = S.pickStage;
      if ((p === 0 && code === 'KeyA') || (p === 1 && code === 'ArrowLeft') || (S.mode === 1 && code === 'ArrowLeft')) moveCharFocus(-1);
      if ((p === 0 && code === 'KeyD') || (p === 1 && code === 'ArrowRight') || (S.mode === 1 && code === 'ArrowRight')) moveCharFocus(1);
      if ((p === 0 && ['Space', 'Enter', 'KeyE', 'NumpadEnter'].includes(code)) || (p === 1 && ['Enter', 'NumpadEnter', 'ShiftRight'].includes(code))) confirmChar();
      if (code === 'Escape' || code === 'Backspace') charBack();
      return;
    }
    if (sc === 'track') {
      if (['KeyA', 'ArrowLeft'].includes(code)) { S.trackFocus = (S.trackFocus + 3) % 4; SFX.blip(); refreshTrack(); }
      if (['KeyD', 'ArrowRight'].includes(code)) { S.trackFocus = (S.trackFocus + 1) % 4; SFX.blip(); refreshTrack(); }
      if (['KeyW', 'ArrowUp'].includes(code)) { S.trackFocus = (S.trackFocus + 2) % 4; SFX.blip(); refreshTrack(); }
      if (['KeyS', 'ArrowDown'].includes(code)) { S.trackFocus = (S.trackFocus + 2) % 4; SFX.blip(); refreshTrack(); }
      if (['Enter', 'Space', 'NumpadEnter'].includes(code)) confirmTrack();
      if (code === 'Escape' || code === 'Backspace') { SFX.back(); openChar(); }
      return;
    }
    if (sc === 'race' && R) {
      if (code === 'Escape' || code === 'KeyP') { if (R.phase !== 'done') setPaused(!S.paused); return; }
      if (S.paused) return;
      if (R.phase === 'dialog' && ['Enter', 'Space', 'NumpadEnter'].includes(code)) advanceDialog();
      return;
    }
    if (sc === 'results') {
      if (performance.now() - (S.resultsAt || 0) < 1500) return;
      if (['Enter', 'NumpadEnter'].includes(code)) raceAgain();
      if (code === 'Escape') toTitle();
    }
  }
  function setModeFocus(m) { S.modeFocus = m; $$('#scr-mode .mode').forEach(b => b.classList.toggle('focus', +b.dataset.m === m)); SFX.blip(); }
  function chooseMode(m) { S.mode = m; SFX.select(); openChar(); }
  function charBack() {
    SFX.back();
    if (S.pickStage > 0) { S.pickStage--; S.picks[S.pickStage] = null; refreshChar(); }
    else show('mode');
  }

  // ============================================================
  // TRACK WORLD (built once per track)
  // ============================================================
  function getWorld(id) {
    if (worlds[id]) return worlds[id];
    const def = TRACKS.find(t => t.id === id);
    const b = GFX.buildTrack(def);
    const w = Object.assign({ def, hazards: [], boxes: [], slicks: [] }, b);
    const td = w.td, sc = w.scene;
    w.dyn = new THREE.Group(); sc.add(w.dyn);
    w.parts = new GFX.Particles(1200, false); sc.add(w.parts.points);
    w.spark = new GFX.Particles(500, true); sc.add(w.spark.points);
    def.hazards.forEach((h, hi) => w.hazards.push(makeHazard(w, h, hi)));
    def.items.forEach(t => {
      const i = td.idxAtT(t);
      for (const off of [-6, -2, 2, 6]) {
        const [x, z] = td.posAt(i, off);
        const mesh = GFX.makeItemBox(); mesh.position.set(x, 1.8, z); sc.add(mesh);
        w.boxes.push({ x, z, i, off, mesh, active: true, respawn: 0 });
      }
    });
    w.slickMat = null;
    if (id === 'pumpkin') {
      w.playerLights = [0, 1].map(() => { const L = new THREE.PointLight(0xffc070, 0.75, 34, 1.8); L.visible = false; sc.add(L); return L; });
    }
    worlds[id] = w;
    return w;
  }

  function makeHazard(w, h, hi) {
    const td = w.td, sc = w.scene;
    const base = { type: h.type, kind: h.type, hi };
    if (h.type === 'hay') {
      const i = td.idxAtT(h.t), [x, z] = td.posAt(i, h.off);
      const mesh = GFX.makeHay(); mesh.position.set(x, 0, z); mesh.rotation.y = hi; sc.add(mesh);
      return Object.assign(base, { shape: 'solid', effect: 'stop', x, z, r: 2.2, idx: i, off: h.off, avoid: true, mesh });
    }
    if (h.type === 'mud' || h.type === 'gravy') {
      const i = td.idxAtT(h.t), [x, z] = td.posAt(i, h.off);
      const mesh = GFX.makePuddle(h.type, h.r * 1.15); mesh.position.x = x; mesh.position.z = z; mesh.rotation.y = hi * 1.3; sc.add(mesh);
      return Object.assign(base, { shape: 'zone', effect: h.type === 'mud' ? 'bog' : 'slip', x, z, r: h.r, idx: i, off: h.off, avoid: true, mesh, active: true });
    }
    if (h.type === 'cranberry' || h.type === 'pumpkin') {
      const i = td.idxAtT(h.t);
      const mesh = h.type === 'cranberry' ? GFX.makeCranberry() : GFX.makePumpkinRoller(); sc.add(mesh);
      const rr = h.type === 'cranberry' ? 1.6 : 2.2;
      return Object.assign(base, { shape: 'roller', effect: 'spin', idx: i, r: rr, phase: h.phase, amp: td.hw + (h.type === 'pumpkin' ? 7 : 2.5), side: hi % 2 ? 1 : -1, x: 0, z: 0, off: 0, avoid: true, mesh, active: true, rollA: 0 });
    }
    if (h.type === 'balloon') {
      const mesh = GFX.makeBalloonHazard(h.model); sc.add(mesh);
      return Object.assign(base, { shape: 'zone', effect: 'bonk', i0: td.idxAtT(h.t0), i1: td.idxAtT(h.t1), p: Math.random(), dir: 1, speed: h.speed, r: 6.2, x: 0, z: 0, idx: 0, off: 0, avoid: true, mesh, active: true, ph: hi });
    }
    if (h.type === 'confetti') {
      const i = td.idxAtT(h.t), [x, z] = td.posAt(i, h.side * (td.hw + 3.2)), [cx, cz] = td.posAt(i, 0);
      const mesh = GFX.makeCannon(); mesh.position.set(x, 0, z); mesh.rotation.y = td.heading(i); sc.add(mesh);
      mesh.userData.barrel.rotation.z = h.side * 0.75;
      return Object.assign(base, { shape: 'zone', effect: 'blind', idx: i, side: h.side, x: cx, z: cz, cx: x, cz: z, r: td.hw + 1.5, phase: h.phase, active: false, avoid: false, mesh, fired: false });
    }
  }

  function updateHazards(w, dt, T) {
    const td = w.td;
    for (const h of w.hazards) {
      if (h.shape === 'roller') {
        let off, vis = true;
        if (h.type === 'cranberry') {
          off = Math.sin(T * 1.15 + h.phase) * h.amp;
          h.vOff = Math.cos(T * 1.15 + h.phase) * h.amp * 1.15;
        } else {
          const P = 5.2, s = (((T + h.phase * 1.7) % P) + P) % P / P;
          vis = s < 0.78;
          off = h.side * (-h.amp + 2 * h.amp * Math.min(1, s / 0.78));
          h.vOff = h.side * 2 * h.amp / (0.78 * P);
        }
        const i = h.idx, x = td.px[i] + td.lx[i] * off, z = td.pz[i] + td.lz[i] * off;
        h.x = x; h.z = z; h.off = off; h.active = vis;
        h.mesh.visible = vis;
        h.mesh.position.set(x, h.r, z);
        h.mesh.rotation.y = td.heading(i);
        h.rollA -= h.vOff * dt / h.r;
        h.mesh.userData.roll.rotation.z = h.rollA;
      } else if (h.type === 'balloon') {
        h.p += h.dir * h.speed * dt; if (h.p > 1) { h.p = 1; h.dir = -1; } if (h.p < 0) { h.p = 0; h.dir = 1; }
        let span = (h.i1 - h.i0 + td.N) % td.N;
        const i = td.wrap(Math.round(h.i0 + span * h.p));
        const off = Math.sin(T * 0.55 + h.ph * 2) * (td.hw - 3);
        h.idx = i; h.off = off;
        h.x = td.px[i] + td.lx[i] * off; h.z = td.pz[i] + td.lz[i] * off;
        h.mesh.position.set(h.x, 0, h.z);
        const bl = h.mesh.userData.balloon; bl.position.y = 22 + Math.sin(T * 1.3 + h.ph) * 1.6; bl.rotation.y = td.heading(i) + Math.sin(T * 0.4) * 0.3;
        const sh = h.mesh.userData.shadow; sh.material.opacity = 0.85 + Math.sin(T * 4) * 0.15;
      } else if (h.type === 'confetti') {
        const P = 6.5, s = (((T + h.phase) % P) + P) % P;
        const warn = s > 4.6 && s < 5.4, firing = s >= 5.4 && s < 7.0 || s < 0.0;
        const f = s >= 5.4;
        h.active = f;
        h.mesh.userData.barrel.position.y = 1.7 + (warn ? Math.sin(T * 60) * 0.08 : 0);
        h.mesh.userData.barrel.scale.setScalar(warn ? 1 + (s - 4.6) * 0.2 : 1);
        if (f && !h.fired) {
          h.fired = true;
          if (R && R.near(h.cx, h.cz, 90)) SFX.confetti();
          const cols = ['#e4412f', '#ffcc3d', '#3a8dde', '#5fbf5a', '#a77bd6', '#ff8fbf', '#ffffff'];
          for (let k = 0; k < 140; k++) {
            const o = rand(-td.hw, td.hw), [x, z] = td.posAt(h.idx + Math.round(rand(-5, 5)), o);
            w.parts.emit(h.cx, 3.5, h.cz, (x - h.cx) * rand(0.6, 1.2), rand(5, 13), (z - h.cz) * rand(0.6, 1.2), pick(cols), rand(0.35, 0.6), rand(1.6, 2.6), -6, 1.2);
          }
        }
        if (!f) h.fired = false;
      }
    }
    for (const b of w.boxes) {
      if (!b.active) { b.respawn -= dt; if (b.respawn <= 0) { b.active = true; b.mesh.visible = true; b.mesh.scale.setScalar(0.01); } }
      if (b.mesh.visible) {
        const s = Math.min(1, b.mesh.scale.x + dt * 3); b.mesh.scale.setScalar(s);
        b.mesh.position.y = 1.9 + Math.sin(T * 2.5 + b.i + b.off) * 0.3;
        b.mesh.userData.box.rotation.set(T * 0.8, T * 1.3 + b.off, 0);
      }
    }
    for (let k = w.slicks.length - 1; k >= 0; k--) {
      const s = w.slicks[k]; s.life -= dt; s.ownerT -= dt;
      if (s.life < 1) s.mesh.material.opacity = Math.max(0, s.life);
      if (s.life <= 0) { w.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); w.slicks.splice(k, 1); }
    }
  }

  // ============================================================
  // RACE SETUP
  // ============================================================
  function statsOf(t) {
    const s = t.stats;
    return { top: 34 + s.speed * 1.9, accel: 12 + s.accel * 3.4, turn: 1.55 + s.handling * 0.12, grip: 3.5 + s.handling * 0.9, h01: s.handling / 10 };
  }

  function startRace(withDialog) {
    $('#loading').classList.add('on');
    $('#loading p').textContent = 'Loading ' + TRACKS.find(t => t.id === S.trackId).name + '…';
    setTimeout(() => {
      try { setupRace(withDialog); } catch (err) { console.error(err); }
      $('#loading').classList.remove('on');
    }, 40);
  }

  function teardownRace() {
    resetTouch();
    if (!R) return;
    const w = R.w;
    for (const r of R.racers) { if (r.tag) r.m.root.remove(r.tag); }
    for (const s of w.slicks) { w.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); }
    w.slicks.length = 0;
    w.parts.clear(); w.spark.clear();
    if (R.podium) { w.scene.remove(R.podium); R.podium = null; }
    $('#vpLayer').innerHTML = '';
    $('#dialogUI').classList.remove('on');
    R = null;
  }

  function setupRace(withDialog) {
    teardownRace();
    const w = getWorld(S.trackId);
    const td = w.td;
    // racers: humans first, then AI from remaining turkeys
    const humanIds = S.picks.slice(0, S.mode);
    const aiIds = TURKEYS.map(t => t.id).filter(id => !humanIds.includes(id));
    const order = humanIds.concat(aiIds);
    const gridSlots = [3, 2, 1, 0]; // humans start further back for a little drama
    const racers = order.map((id, k) => {
      const def = TBY[id], m = models[id];
      w.scene.add(m.root); m.root.visible = true; m.root.scale.setScalar(1);
      if (!m.shield) { m.shield = GFX.makeShield(); m.root.add(m.shield); m.stars = GFX.makeStars(); m.stars.position.y = 4.5; m.root.add(m.stars); }
      m.shield.visible = false; m.stars.visible = false;
      const slot = gridSlots[k];
      const back = 6 + slot * 6.5, i = td.wrap(-Math.round(back / td.sp));
      const off = (slot % 2 ? -1 : 1) * 4;
      const [x, z] = td.posAt(i, off);
      const hdg = td.heading(i);
      const rc = {
        id, def, m, k, human: k < S.mode ? k : -1, st: statsOf(def),
        x, z, heading: hdg, speed: 0, vx: 0, vz: 0, idx: i, lap: 0, t: 0, passedHalf: true, progress: 0, finished: false, finishTime: 0, place: k + 1,
        item: null, itemRoll: 0, pending: null, boostT: 0, shield: false, spinT: 0, stunT: 0, mudT: 0, slipT: 0, dazeT: 0, confT: 0, invulnT: 0, mudImmT: 0,
        sayCd: rand(1, 3), wrongT: 0, capMul: 1, spinVis: 0, startPress: -1, gotPerfect: false, inZone: new Set(),
        ai: { lane: off, laneT: rand(1, 3), seen: new Map(), hold: 0, skill: k < S.mode ? 0.9 : rand(0.72, 0.9), base: rand(0.955, 0.985) }
      };
      const along = td.along(i, x, z); rc.t = (((i + along / td.sp) / td.N) % 1 + 1) % 1; rc.progress = rc.t - 1;
      if (rc.human >= 0 && S.mode === 2) {
        const tag = GFX.textSprite('P' + (rc.human + 1), rc.human ? '#5ec8ff' : '#ffcc3d', 2.2, 1.1); tag.position.y = 5.6; m.root.add(tag); rc.tag = tag;
      }
      m.root.position.set(x, 0, z); m.root.rotation.set(0, hdg, 0);
      return rc;
    });
    for (const h of w.hazards) { if (h.type === 'confetti') h.fired = false; }
    for (const b of w.boxes) { b.active = true; b.mesh.visible = true; b.mesh.scale.setScalar(1); }
    if (w.playerLights) w.playerLights.forEach((L, i) => L.visible = i < S.mode);

    R = {
      w, td, racers, phase: withDialog ? 'dialog' : 'countdown', time: 0, raceTime: 0, cd: 0, T: 0,
      bubbles: [], queue: [], recent: {}, pairCd: new Map(), order: racers.slice(), prevRank: new Map(), endT: 0, podium: null,
      near(x, z, d) { return racers.some(r => r.human >= 0 && (r.x - x) ** 2 + (r.z - z) ** 2 < d * d); }
    };
    R.order.sort((a, b) => b.progress - a.progress);
    R.order.forEach((r, i) => { r.place = i + 1; R.prevRank.set(r, i); });
    // viewports
    const humans = racers.filter(r => r.human >= 0);
    R.vps = humans.map((r, i) => makeViewport(r, i, humans.length));
    layoutViewports();
    R.vps.forEach(vp => snapChase(vp));
    $('#pauseBtn').classList.add('on');
    show('race');
    S.paused = false; $('#scr-pause').classList.remove('on');
    if (withDialog) beginDialog(); else beginCountdown();
  }

  // ============================================================
  // VIEWPORTS + HUD
  // ============================================================
  const ICONS = {
    boost: '<svg viewBox="0 0 64 64"><rect x="7" y="16" width="50" height="38" rx="7" fill="#f2b84a" stroke="#2b1838" stroke-width="4"/><rect x="11" y="20" width="42" height="9" rx="4" fill="#ffd77a"/><circle cx="21" cy="38" r="3" fill="#c98a2a"/><circle cx="37" cy="44" r="3" fill="#c98a2a"/><circle cx="45" cy="34" r="2.5" fill="#c98a2a"/><rect x="25" y="8" width="15" height="11" rx="2" fill="#fff3a8" stroke="#2b1838" stroke-width="3"/></svg>',
    shield: '<svg viewBox="0 0 64 64"><path d="M52 7 C26 11 11 30 13 56 L20 54 C22 35 33 20 52 7Z" fill="#ffcc3d" stroke="#2b1838" stroke-width="4" stroke-linejoin="round"/><path d="M52 7 C53 30 41 47 20 54" fill="#fff0b0" stroke="#2b1838" stroke-width="4" stroke-linejoin="round"/><path d="M52 7 C41 26 30 41 16 55" fill="none" stroke="#2b1838" stroke-width="3"/></svg>',
    slick: '<svg viewBox="0 0 64 64"><path d="M6 28 H50 C52 43 42 52 28 52 C15 52 7 43 6 28Z" fill="#fff" stroke="#2b1838" stroke-width="4" stroke-linejoin="round"/><path d="M49 29 L60 22" stroke="#2b1838" stroke-width="5" stroke-linecap="round"/><ellipse cx="28" cy="29" rx="20" ry="4.5" fill="#8a5526"/><path d="M15 50 C13 58 21 61 21 54" fill="#8a5526" stroke="#2b1838" stroke-width="3"/></svg>'
  };
  function bindTouch(el, pi) {
    const st = touch[pi];
    const cap = (node, id) => { try { node.setPointerCapture(id); } catch (e) { } };
    // floating joystick: touch anywhere in the zone, the base centres under the thumb
    const zone = el.querySelector('.stick-zone'), base = zone.querySelector('.stick'), knob = zone.querySelector('.knob');
    let sid = null, cx = 0, cy = 0;
    const R = () => base.offsetWidth * 0.42;
    const setKnob = (dx, dy) => {
      const rad = R(), d = Math.hypot(dx, dy), k = d > rad ? rad / d : 1;
      dx *= k; dy *= k;
      knob.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;
      st.sx = dx / rad; st.sy = dy / rad;
      base.classList.toggle('l', st.sx < -0.25); base.classList.toggle('r', st.sx > 0.25);
      base.classList.toggle('u', stickRun(st));
    };
    zone.addEventListener('pointerdown', e => {
      if (sid !== null) return;
      e.preventDefault(); SFX.init(); cap(zone, e.pointerId); sid = e.pointerId;
      const zr = zone.getBoundingClientRect(), half = base.offsetWidth / 2;
      const lx = clamp(e.clientX - zr.left, half, zr.width - half), ly = clamp(e.clientY - zr.top, half, zr.height - half);
      base.style.left = (lx - half) + 'px'; base.style.top = (ly - half) + 'px'; base.style.bottom = 'auto';
      cx = zr.left + lx; cy = zr.top + ly;
      base.classList.add('on'); st.stickOn = true;
      setKnob(e.clientX - cx, e.clientY - cy);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === sid) setKnob(e.clientX - cx, e.clientY - cy); });
    const stickEnd = e => {
      if (e.pointerId !== sid) return;
      sid = null; st.stickOn = false; st.sx = st.sy = 0;
      knob.style.transform = ''; base.style.left = base.style.top = base.style.bottom = '';
      base.classList.remove('on', 'l', 'r', 'u');
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => zone.addEventListener(ev, stickEnd));
    const hold = (node, key) => {
      const ids = new Set();
      node.addEventListener('pointerdown', e => { e.preventDefault(); SFX.init(); cap(node, e.pointerId); ids.add(e.pointerId); st[key] = true; node.classList.add('down'); });
      const off = e => { ids.delete(e.pointerId); if (!ids.size) { st[key] = false; node.classList.remove('down'); } };
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => node.addEventListener(ev, off));
    };
    hold(el.querySelector('.tb.run'), 'up');
    hold(el.querySelector('.tb.brake'), 'down');
    const it = el.querySelector('.tb.item');
    it.addEventListener('pointerdown', e => { e.preventDefault(); SFX.init(); itemPressed[pi] = true; it.classList.add('down'); setTimeout(() => it.classList.remove('down'), 160); });
    el.querySelector('.tctl').addEventListener('contextmenu', e => e.preventDefault());
    zone.addEventListener('contextmenu', e => e.preventDefault());
  }
  function setTouchUI(on, save) {
    touchUI = on;
    document.body.classList.toggle('touch', on);
    if (save) { touchPref = on ? 'on' : 'off'; try { localStorage.setItem('gobble-touch', touchPref); } catch (e) { } }
    $$('.touchLabel').forEach(e => e.textContent = 'On-screen buttons: ' + (on ? 'on' : 'off'));
    if (!on) resetTouch();
    if (S.screen === 'char') refreshChar();
  }
  function makeViewport(r, i, n) {
    const el = document.createElement('div');
    el.className = 'vp p' + (i + 1) + (n > 1 ? ' split' : '');
    el.innerHTML = `
      <div class="hud-pos"><b>4</b><i>th</i></div>
      <div class="hud-mid"><div class="hud-lap">LAP <b>1</b><span>/${LAPS}</span></div><div class="hud-time">0:00.00</div></div>
      <div class="hud-item"><div class="slot"></div><small>${i === 0 ? (S.mode === 1 ? 'Space' : 'Space') : 'Enter'}</small><em></em></div>
      <ol class="hud-stand"></ol>
      <canvas class="hud-map"></canvas>
      <div class="hud-tag">P${i + 1} · ${esc(r.def.name)}</div>
      <div class="fx-speed"></div><div class="fx-confetti">${Array.from({ length: 36 }, (_, k) => `<i style="left:${(k * 37) % 100}%;animation-delay:${-(k * 0.13) % 1.2}s;background:${['#e4412f', '#ffcc3d', '#3a8dde', '#5fbf5a', '#a77bd6', '#ff8fbf'][k % 6]}"></i>`).join('')}</div>
      <div class="hud-banner"><span></span></div><div class="hud-wrong">WRONG WAY!</div>
      <div class="bubbles"></div>
      <div class="tctl">
        <div class="stick-zone" aria-label="Joystick: steer, push up to run"><div class="stick"><svg class="ring" viewBox="0 0 100 100"><path d="M17 42 L9 50 L17 58" /><path d="M83 42 L91 50 L83 58" /><path d="M42 15 L50 8 L58 15" /></svg><div class="knob"></div></div></div>
        <div class="tbtns">
          <button class="tb item empty" aria-label="Use power-up"><span class="ic"></span></button>
          <button class="tb brake" aria-label="Brake"><span>Brake</span></button>
          <button class="tb run" aria-label="Run"><span>RUN</span></button>
        </div>
      </div>`;
    $('#vpLayer').appendChild(el);
    bindTouch(el, i);
    const cam = new THREE.PerspectiveCamera(64, 1, 0.5, 2600);
    const vp = {
      racer: r, i, el, cam, fov: 64, shake: 0, ch: r.heading, bubbleEls: new Map(), lastStand: '',
      pos: el.querySelector('.hud-pos b'), suf: el.querySelector('.hud-pos i'), lap: el.querySelector('.hud-lap b'), time: el.querySelector('.hud-time'),
      slot: el.querySelector('.hud-item .slot'), itemName: el.querySelector('.hud-item em'), stand: el.querySelector('.hud-stand'), map: el.querySelector('.hud-map'),
      speedFx: el.querySelector('.fx-speed'), conf: el.querySelector('.fx-confetti'), banner: el.querySelector('.hud-banner'), wrong: el.querySelector('.hud-wrong'), bub: el.querySelector('.bubbles'),
      lastItem: 'x', tItem: el.querySelector('.tb.item')
    };
    return vp;
  }
  function layoutViewports() {
    if (!R) return;
    const W = innerWidth, H = innerHeight, n = R.vps.length;
    const side = W / H > 1.15;
    R.vps.forEach((vp, i) => {
      let x = 0, y = 0, w = W, h = H;
      if (n === 2) { if (side) { w = W / 2; x = i * w; } else { h = H / 2; y = i * h; } }
      vp.rect = { x, y, w, h };
      Object.assign(vp.el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      vp.el.classList.toggle('stacked', n === 2 && !side);
      vp.cam.aspect = w / h; vp.cam.updateProjectionMatrix();
      const ms = Math.round(clamp(Math.min(w, h) * 0.24, 96, 170));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      vp.map.width = ms * dpr; vp.map.height = ms * dpr; vp.map.style.width = ms + 'px'; vp.map.style.height = ms + 'px';
      vp.mm = miniMap(R.w.def, ms * dpr, ms * dpr, 8 * dpr, 4.5 * dpr);
    });
  }
  window.addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    layoutViewports();
  });

  function snapChase(vp) {
    const r = vp.racer; vp.ch = r.heading;
    const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
    vp.cam.position.set(r.x - fx * 11, 5.6, r.z - fz * 11);
    vp.cam.lookAt(r.x + fx * 9, 2.6, r.z + fz * 9);
  }
  function updateChase(vp, dt) {
    const r = vp.racer;
    vp.ch += angDiff(r.heading, vp.ch) * Math.min(1, dt * 4.2);
    const fx = Math.sin(vp.ch), fz = Math.cos(vp.ch);
    const boost = r.boostT > 0;
    const dist = 11 + (boost ? 1.4 : 0) + Math.max(0, r.speed) * 0.02;
    const tx = r.x - fx * dist, tz = r.z - fz * dist, ty = 5.6 + Math.max(0, r.speed) * 0.01;
    const k = 1 - Math.exp(-dt * 7);
    vp.cam.position.x += (tx - vp.cam.position.x) * k; vp.cam.position.z += (tz - vp.cam.position.z) * k; vp.cam.position.y += (ty - vp.cam.position.y) * k;
    vp.shake = Math.max(0, vp.shake - dt * 2.5);
    const sx = (Math.random() - 0.5) * vp.shake, sy = (Math.random() - 0.5) * vp.shake;
    vp.cam.lookAt(r.x + fx * 9 + sx, 2.6 + sy, r.z + fz * 9);
    const fovT = (vp.cam.aspect < 1 ? 78 : 64) + (boost ? 13 : 0) + clamp(r.speed / r.st.top, 0, 1.3) * 5;
    vp.fov += (fovT - vp.fov) * Math.min(1, dt * 4);
    vp.cam.fov = vp.fov; vp.cam.updateProjectionMatrix();
  }

  function updateHUD(vp) {
    const r = vp.racer;
    vp.pos.textContent = r.place; vp.suf.textContent = ordinal(r.place);
    vp.el.dataset.place = r.place;
    vp.lap.textContent = clamp(r.lap, 1, LAPS);
    vp.time.textContent = fmtTime(r.finished ? r.finishTime : R.raceTime);
    const itemKey = r.itemRoll > 0 ? 'roll' : (r.item || '');
    if (r.itemRoll > 0) {
      const ks = Object.keys(ICONS); const ic = ks[Math.floor(R.T * 14) % 3];
      vp.slot.innerHTML = ICONS[ic]; vp.slot.className = 'slot rolling';
      vp.tItem.querySelector('.ic').innerHTML = ICONS[ic]; vp.tItem.classList.add('empty');
      vp.itemName.textContent = '';
      vp.lastItem = 'roll';
    } else if (itemKey !== vp.lastItem) {
      vp.lastItem = itemKey;
      vp.slot.innerHTML = r.item ? ICONS[r.item] : '';
      vp.slot.className = 'slot' + (r.item ? ' has' : '');
      vp.itemName.textContent = r.item ? ITEMS[r.item].name : '';
      vp.tItem.querySelector('.ic').innerHTML = r.item ? ICONS[r.item] : '';
      vp.tItem.classList.toggle('empty', !r.item);
    }
    const st = R.order.map(x => x.id + x.place).join();
    if (st !== vp.lastStand) {
      vp.lastStand = st;
      vp.stand.innerHTML = R.order.map((x, i) => `<li class="${x === r ? 'me' : ''}" style="--c:${x.def.ui}"><b>${i + 1}</b><img alt="" src="${portraits[x.id]}"><span>${esc(x.def.name)}</span>${x.human >= 0 ? `<em class="p${x.human + 1}">P${x.human + 1}</em>` : ''}</li>`).join('');
    }
    const fast = r.boostT > 0;
    vp.speedFx.style.opacity = fast ? 1 : clamp((r.speed / r.st.top - 1.02) * 4, 0, 0.45);
    vp.speedFx.style.transform = `rotate(${(Math.random() * 6).toFixed(2)}deg) scale(${1 + Math.random() * 0.04})`;
    vp.conf.classList.toggle('on', r.confT > 0);
    vp.wrong.classList.toggle('on', r.wrongT > 0.9 && !r.finished);
    // minimap
    const g = vp.map.getContext('2d'), mm = vp.mm;
    g.clearRect(0, 0, vp.map.width, vp.map.height); g.drawImage(mm.canvas, 0, 0);
    const dpr = vp.map.width / parseFloat(vp.map.style.width);
    for (const x of R.racers.slice().sort((a, b) => (a === r) - (b === r))) {
      const [px, py] = mm.map(x.x, x.z);
      g.beginPath(); g.arc(px, py, (x === r ? 6 : 4.5) * dpr, 0, Math.PI * 2);
      g.fillStyle = x.def.ui; g.fill(); g.lineWidth = 2 * dpr; g.strokeStyle = '#2b1838'; g.stroke();
    }
  }
  function banner(vp, text, cls = '') {
    const b = vp.banner; b.querySelector('span').textContent = text;
    b.className = 'hud-banner'; void b.offsetWidth; b.className = 'hud-banner go ' + cls;
  }

  // ============================================================
  // DIALOG + SPEECH BUBBLES
  // ============================================================
  function pickLine(cid, ev, opt = {}) {
    const L = LINES[cid], loc = L[S.trackId] || {}, any = L.any;
    let locPool = [], anyPool = [];
    if (ev === 'hazard') {
      locPool = (loc.hazard || []).map(s => { const k = s.indexOf('|'); return [s.slice(0, k), s.slice(k + 1)]; })
        .filter(([k]) => k === '*' || k === opt.kind).map(p => p[1]);
      anyPool = any.hazard;
    } else if (ev === 'finish') { locPool = loc.finish || []; anyPool = opt.win ? any.win : any.lose; }
    else { locPool = loc[ev] || []; anyPool = any[ev] || []; }
    const recent = R.recent[cid] || (R.recent[cid] = []);
    const fresh = a => a.filter(x => !recent.includes(x));
    let pool = (Math.random() < 0.6 && fresh(locPool).length) ? fresh(locPool) : fresh(anyPool);
    if (!pool.length) pool = fresh(locPool.concat(anyPool));
    if (!pool.length) pool = locPool.concat(anyPool);
    if (!pool.length) return null;
    const line = pick(pool);
    recent.push(line); if (recent.length > 6) recent.shift();
    return line;
  }
  function say(r, ev, opt = {}) {
    if (!R || R.phase === 'dialog') return;
    if (!opt.force && r.sayCd > 0) return;
    const live = R.bubbles.filter(b => b.t < b.dur).length;
    const humanish = r.human >= 0 || opt.withHuman;
    if (!opt.force && live >= (humanish ? 3 : 2)) return;
    const text = pickLine(r.id, ev, opt);
    if (!text) return;
    R.bubbles = R.bubbles.filter(b => b.r !== r);
    R.bubbles.push({ r, text, t: 0, dur: 2.2 + text.length * 0.035, big: false, typed: text.length });
    r.sayCd = rand(3.2, 5.2);
  }
  function queueSay(r, ev, delay, opt) { R.queue.push({ r, ev, at: R.T + delay, opt }); }

  function renderBubbles(dt) {
    for (const b of R.bubbles) b.t += dt;
    R.bubbles = R.bubbles.filter(b => b.t < b.dur + 0.3);
    const live = new Set(R.bubbles);
    const vps = R.phase === 'dialog' ? [R.dlgVp] : R.vps;
    const v = new THREE.Vector3();
    for (const vp of vps) {
      for (const [b, el] of vp.bubbleEls) if (!live.has(b)) { el.remove(); vp.bubbleEls.delete(b); }
      const placed = [];
      for (const b of R.bubbles) {
        let el = vp.bubbleEls.get(b);
        if (!el) {
          el = document.createElement('div');
          el.className = 'bubble' + (b.big ? ' big' : '');
          el.style.setProperty('--c', b.r.def.ui);
          el.innerHTML = `<div class="bn"><img alt="" src="${portraits[b.r.id]}">${esc(b.r.def.name)}</div><div class="bt"></div>`;
          vp.bub.appendChild(el); vp.bubbleEls.set(b, el);
        }
        el.querySelector('.bt').textContent = b.text.slice(0, Math.floor(b.typed));
        el.classList.toggle('out', b.t > b.dur);
        // project head position
        const r = b.r;
        v.set(r.m.root.position.x, R.phase === 'dialog' ? 5.2 : 6.3, r.m.root.position.z);
        v.applyMatrix4(vp.cam.matrixWorldInverse);
        const behind = v.z > -0.5;
        v.applyMatrix4(vp.cam.projectionMatrix);
        const W = vp.rect.w, H = vp.rect.h;
        let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
        if (behind) { x = W - x; y = H * 0.82; }
        const bw = el.offsetWidth || 220, bh = el.offsetHeight || 70;
        const off = behind || x < bw * 0.5 || x > W - bw * 0.5 || y < bh + 10 || y > H - 20;
        x = clamp(x, bw * 0.5 + 8, W - bw * 0.5 - 8); y = clamp(y, bh + 70, H - 16);
        // in split screen, skip off-screen chatter that isn't this player's own
        const hide = off && R.vps.length > 1 && vp.racer !== r;
        el.style.display = hide ? 'none' : '';
        if (hide) continue;
        // nudge overlapping bubbles apart
        let left = x - bw / 2, top = y - bh;
        for (let pass = 0; pass < 3; pass++) for (const p of placed) {
          if (left < p.l + p.w && left + bw > p.l && top < p.t + p.h && top + bh > p.t) top = p.t - bh - 10;
        }
        if (top < 60) top = Math.max(60, top);
        placed.push({ l: left, t: top, w: bw, h: bh });
        el.classList.toggle('edge', off);
        el.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
      }
    }
  }

  function beginDialog() {
    const ex = PRE_RACE[S.trackId];
    let k = Math.floor(Math.random() * ex.length);
    if (S.lastExchange[S.trackId] === k) k = (k + 1) % ex.length;
    S.lastExchange[S.trackId] = k;
    R.dlg = { lines: ex[k], i: -1, t: 0 };
    const el = document.createElement('div'); el.className = 'vp dlg';
    el.innerHTML = '<div class="bubbles"></div>';
    $('#vpLayer').appendChild(el);
    R.dlgVp = { el, bub: el.querySelector('.bubbles'), bubbleEls: new Map(), cam: new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 2600), rect: { x: 0, y: 0, w: innerWidth, h: innerHeight } };
    Object.assign(el.style, { left: 0, top: 0, width: '100%', height: '100%' });
    const c0 = R.racers[0];
    R.dlgVp.cam.position.set(c0.x + 20, 9, c0.z); R.dlgVp.look = new THREE.Vector3(c0.x, 2.5, c0.z);
    $('#dialogUI').classList.add('on');
    $('#dlgTrack').textContent = R.w.def.name;
    $('#dlgJp').textContent = R.w.def.jp;
    advanceDialog();
  }
  function advanceDialog() {
    if (!R || R.phase !== 'dialog') return;
    const d = R.dlg;
    const cur = R.bubbles[R.bubbles.length - 1];
    if (cur && cur.typed < cur.text.length) { cur.typed = cur.text.length; return; }
    d.i++;
    if (d.i >= d.lines.length) { endDialog(); return; }
    const [sid, text] = d.lines[d.i];
    const r = R.racers.find(x => x.id === sid);
    R.bubbles = [{ r, text, t: 0, dur: 999, big: true, typed: 0 }];
    d.t = 0; d.speaker = r;
    SFX.gobble(0.8 + TURKEYS.findIndex(t => t.id === sid) * 0.15, 0.12);
    $('#dlgCount').textContent = (d.i + 1) + ' / ' + d.lines.length;
  }
  function endDialog() {
    R.bubbles = [];
    if (R.dlgVp) { R.dlgVp.el.remove(); R.dlgVp = null; }
    $('#dialogUI').classList.remove('on');
    beginCountdown();
  }
  function updateDialog(dt) {
    const d = R.dlg, vp = R.dlgVp;
    d.t += dt;
    const b = R.bubbles[0];
    if (b) b.typed = Math.min(b.text.length, b.typed + dt * 42);
    const r = d.speaker || R.racers[0];
    const fx = Math.sin(r.heading), fz = Math.cos(r.heading), lx = Math.cos(r.heading), lz = -Math.sin(r.heading);
    const side = (d.i % 2 ? 1 : -1);
    const target = new THREE.Vector3(r.x + fx * 10.5 + lx * side * 5, 4.4, r.z + fz * 10.5 + lz * side * 5);
    const look = new THREE.Vector3(r.x + lx * side * -1.5, 3.1, r.z + lz * side * -1.5);
    const k = 1 - Math.exp(-dt * 3.5);
    vp.cam.position.lerp(target, k); vp.look.lerp(look, k); vp.cam.lookAt(vp.look);
    vp.cam.aspect = innerWidth / innerHeight; vp.cam.updateProjectionMatrix(); vp.rect.w = innerWidth; vp.rect.h = innerHeight;
    for (const x of R.racers) {
      const talking = x === r;
      x.m.root.position.set(x.x, 0, x.z);
      x.m.root.rotation.y = x.heading + (talking ? Math.sin(d.t * 2) * 0.15 : 0);
      GFX.animateTurkey(x.m, dt, 0, 0, { happy: talking, flap: talking && b && b.typed < b.text.length && Math.sin(d.t * 10) > 0, headTurn: talking ? 0 : (x.x - r.x) * 0.02 });
    }
  }

  // ============================================================
  // COUNTDOWN
  // ============================================================
  function beginCountdown() {
    R.phase = 'countdown'; R.cd = 0; R.cdStep = -1;
    R.vps.forEach(vp => snapChase(vp));
    $('#countdown').classList.add('on');
  }
  function updateCountdown(dt) {
    R.cd += dt;
    const step = Math.floor(R.cd);
    if (step !== R.cdStep && step <= 3) {
      R.cdStep = step;
      const el = $('#countdown span');
      el.textContent = step < 3 ? String(3 - step) : 'GOBBLE!';
      el.parentElement.className = 'on ' + (step < 3 ? 'n' : 'go');
      void el.offsetWidth; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
      if (step < 3) SFX.beep(); else { SFX.go(); startRacing(); }
    }
    for (const r of R.racers) {
      if (r.human >= 0) {
        const up = held(BIND[r.human].up) || (S.mode === 1 && held(BIND[1].up)) || touch[r.human].up || stickRun(touch[r.human]);
        if (up && r.startPress < 0) r.startPress = R.cd;
        if (!up) r.startPress = -1;
      }
      r.m.root.position.set(r.x, 0, r.z); r.m.root.rotation.y = r.heading;
      GFX.animateTurkey(r.m, dt, r.startPress >= 0 ? 8 : 0, 0, { happy: false });
    }
    R.vps.forEach(vp => { updateChase(vp, dt); updateHUD(vp); });
  }
  function startRacing() {
    R.phase = 'race'; R.raceTime = 0;
    setTimeout(() => { if (R && R.cdStep >= 3) $('#countdown').classList.remove('on'); }, 900);
    for (const r of R.racers) {
      let perfect = false;
      if (r.human >= 0) perfect = r.startPress >= 2.1 && r.startPress <= 3.0;
      else perfect = Math.random() < 0.35;
      if (perfect) {
        r.boostT = 1.1; r.speed = r.st.top * 0.6; r.gotPerfect = true;
        if (r.human >= 0) { const vp = R.vps.find(v => v.racer === r); banner(vp, 'PERFECT START!', 'gold'); SFX.whoosh(); }
      }
    }
  }

  // ============================================================
  // RACE SIMULATION
  // ============================================================
  function humanControl(r) {
    const b = BIND[r.human];
    const alt = S.mode === 1 ? BIND[1] : null;
    const tc = touch[r.human];
    const h = l => held(b[l]) || (alt && held(alt[l]));
    const thr = (h('up') || tc.up || stickRun(tc) ? 1 : 0) - (h('down') || tc.down || stickBrake(tc) ? 1 : 0);
    const steer = clamp((h('right') ? 1 : 0) - (h('left') ? 1 : 0) + stickSteer(tc), -1, 1);
    const item = itemPressed[r.human]; itemPressed[r.human] = false;
    return { thr, steer, item };
  }

  function aiControl(r, dt, cruise = false) {
    const td = R.td, a = r.ai, st = r.st;
    const look = 9 + Math.abs(r.speed) * 0.42;
    a.laneT -= dt;
    if (a.laneT <= 0) { a.lane = rand(-1, 1) * (td.hw - 3); a.laneT = rand(1.5, 4); }
    let lane = a.lane;
    // go for item boxes when empty-handed
    if (!r.item && r.itemRoll <= 0) {
      let best = null, bd = 1e9;
      for (const bx of R.w.boxes) {
        if (!bx.active) continue;
        const di = td.wrap(bx.i - r.idx) * td.sp;
        if (di > 6 && di < 55 && di < bd) { bd = di; best = bx; }
      }
      if (best) lane = best.off;
    }
    // dodge hazards ahead
    const lim = td.hw - 1.2;
    const avoid = (hidx, hoff, hr, key) => {
      const di = td.wrap(hidx - r.idx) * td.sp;
      if (di < 3 || di > 48) { a.seen.delete(key); return; }
      if (!a.seen.has(key)) a.seen.set(key, Math.random() < a.skill);
      if (!a.seen.get(key)) return;
      const need = hr + 2.6;
      if (Math.abs(lane - hoff) < need) {
        let nl = hoff + (lane >= hoff ? need : -need);
        if (Math.abs(nl) > lim) nl = hoff + (lane >= hoff ? -need : need);
        lane = clamp(nl, -lim, lim);
      }
    };
    for (const h of R.w.hazards) {
      if (!h.avoid || h.active === false) continue;
      if (h.shape === 'roller') {
        const di = td.wrap(h.idx - r.idx) * td.sp;
        if (di > 3 && di < 30) {
          const eta = di / Math.max(8, r.speed);
          const fut = h.off + (h.vOff || 0) * eta;
          avoid(h.idx, fut, h.r + 0.6, h);
        }
      } else avoid(h.idx, h.off, h.r, h);
    }
    for (const s of R.w.slicks) if (s.owner !== r) avoid(s.idx, s.off, s.r, s);
    const li = td.wrap(r.idx + Math.round(look / td.sp));
    const tx = td.px[li] + td.lx[li] * lane, tz = td.pz[li] + td.lz[li] * lane;
    const desired = Math.atan2(tx - r.x, tz - r.z);
    const diff = angDiff(desired, r.heading);
    const steer = clamp(-diff * 2.6, -1, 1);
    let minR = 999;
    const span = Math.round((look * 1.6 + 10) / td.sp);
    for (let k = 0; k < span; k += 4) minR = Math.min(minR, td.R[td.wrap(r.idx + k)]);
    const turnAt = st.turn * (1 - 0.3 * (1 - st.h01));
    const vmax = turnAt * minR * 1.1;
    let thr = 1;
    if (r.speed > vmax) thr = r.speed > vmax * 1.12 ? -0.5 : 0;
    if (cruise) thr = r.speed > st.top * 0.6 ? 0 : 1;
    // items
    let item = false;
    if (r.item) {
      a.hold += dt;
      if (r.item === 'shield' && a.hold > 0.6) item = true;
      if (r.item === 'boost' && a.hold > 0.8 && minR > 55 && Math.abs(diff) < 0.2) item = true;
      if (r.item === 'slick') {
        const behind = R.racers.some(o => o !== r && !o.finished && (r.progress - o.progress) * td.L > 2 && (r.progress - o.progress) * td.L < 20);
        if ((behind && a.hold > 0.5) || a.hold > 8) item = true;
      }
      if (item) a.hold = 0;
    }
    return { thr, steer, item };
  }

  function rollItem(r) {
    const p = r.place, x = Math.random();
    if (p === 1) return x < 0.45 ? 'slick' : x < 0.85 ? 'shield' : 'boost';
    if (p === 2) return x < 0.34 ? 'slick' : x < 0.67 ? 'shield' : 'boost';
    return x < 0.55 ? 'boost' : x < 0.8 ? 'shield' : 'slick';
  }
  function useItem(r) {
    const w = R.w, fx = Math.sin(r.heading), fz = Math.cos(r.heading);
    const it = r.item; r.item = null;
    const loud = r.human >= 0 || R.near(r.x, r.z, 40);
    if (it === 'boost') {
      r.boostT = 2.3; r.speed = Math.max(r.speed, r.st.top * 1.08);
      if (loud) SFX.whoosh();
      w.spark.burst(r.x, 2, r.z, 20, ['#ffd23f', '#ff8a1f', '#fff3a8'], 6, 0.9, 0.6, 3, 0);
    } else if (it === 'shield') {
      r.shield = true; r.m.shield.visible = true; if (loud) SFX.shield();
      w.spark.burst(r.x, 2, r.z, 24, ['#ffcc3d', '#fff0b0'], 5, 0.8, 0.7, 4, 0);
    } else if (it === 'slick') {
      const x = r.x - fx * 4.5, z = r.z - fz * 4.5;
      const mesh = GFX.makePuddle('gravy', 3.4); mesh.material = mesh.material.clone(); mesh.material.transparent = true;
      mesh.position.x = x; mesh.position.z = z; mesh.rotation.y = Math.random() * 6; w.scene.add(mesh);
      const idx = R.td.nearest(x, z, r.idx, 20);
      w.slicks.push({ x, z, r: 3, life: 15, owner: r, ownerT: 1.2, mesh, idx, off: R.td.lateral(idx, x, z), kind: 'slick', effect: 'slip' });
      if (loud) SFX.drop();
      w.parts.burst(x, 0.5, z, 14, ['#8a5526', '#a86c35'], 4, 0.6, 0.6, 4);
    }
    if (r.human < 0 && Math.random() < 0.25) say(r, 'powerup');
  }

  function hitHazard(r, h) {
    if (r.invulnT > 0) return;
    const w = R.w, loud = r.human >= 0 || R.near(r.x, r.z, 45);
    const vp = R.vps.find(v => v.racer === r);
    if (r.shield) {
      r.shield = false; r.m.shield.visible = false; r.invulnT = 1.2;
      if (h.effect === 'bog') r.mudImmT = 1.6;
      if (loud) SFX.block();
      w.spark.burst(r.x, 2.2, r.z, 30, ['#ffcc3d', '#fff0b0', '#ffffff'], 9, 1, 0.6, 5, 0);
      say(r, 'blocked', { force: r.human >= 0 });
      return 'blocked';
    }
    const kind = h.kind === 'slick' ? (S.trackId === 'kitchen' ? 'gravy' : 'slick') : h.kind;
    switch (h.effect) {
      case 'stop': r.speed *= 0.25; r.stunT = 0.5; r.invulnT = 1.0; if (loud) SFX.hit(); w.parts.burst(r.x, 1.5, r.z, 26, ['#e8c35a', '#f2d27a', '#c99a35'], 7, 0.5, 0.9, 5); break;
      case 'bog': r.mudT = 1.0; r.speed *= 0.7; r.invulnT = 1.5; if (loud) SFX.splat(); w.parts.burst(r.x, 0.8, r.z, 22, ['#6b4424', '#82552f'], 6, 0.6, 0.8, 6); break;
      case 'slip': r.slipT = 1.0; r.spinT = 0.9; r.speed *= 0.55; r.invulnT = 1.6; if (loud) SFX.slip(); w.parts.burst(r.x, 0.6, r.z, 18, ['#8a5526', '#a86c35'], 5, 0.5, 0.7, 4); break;
      case 'spin': r.spinT = 1.05; r.speed *= 0.4; r.invulnT = 1.6; if (loud) SFX.hit(); w.parts.burst(r.x, 2, r.z, 20, [r.def.ui, '#ffffff', '#fff0c8'], 7, 0.5, 0.8, 6); break;
      case 'bonk': r.dazeT = 1.5; r.spinT = 0.35; r.speed *= 0.5; r.invulnT = 1.8; if (loud) SFX.bonk(); r.m.stars.visible = true; break;
      case 'blind': r.confT = 1.9; r.speed *= 0.85; r.invulnT = 1.3; break;
    }
    if (vp) vp.shake = h.effect === 'blind' ? 0.2 : 0.9;
    say(r, 'hazard', { kind, force: r.human >= 0 && Math.random() < 0.7 });
  }

  function stepRacer(r, dt, ctrl) {
    const td = R.td, st = r.st;
    for (const k of ['boostT', 'spinT', 'stunT', 'mudT', 'slipT', 'dazeT', 'confT', 'invulnT', 'sayCd', 'mudImmT', 'itemRoll']) if (r[k] > 0) r[k] = Math.max(0, r[k] - dt);
    if (r.itemRoll === 0 && r.pending) { r.item = r.pending; r.pending = null; r.ai.hold = 0; }
    if (r.dazeT <= 0 && r.m.stars.visible) r.m.stars.visible = false;
    let thr = ctrl.thr, steer = ctrl.steer;
    if (r.spinT > 0) { steer = 0; thr = Math.min(thr, 0); }
    if (r.stunT > 0) thr = Math.min(thr, 0);
    if (ctrl.item && r.item && r.spinT <= 0) useItem(r);
    // rubber band for AI
    if (r.human < 0 && !r.finished) {
      const humans = R.racers.filter(x => x.human >= 0);
      const best = Math.max(...humans.map(x => x.progress));
      const gap = (r.progress - best) * td.L;
      r.capMul = r.ai.base * (gap > 40 ? 0.93 : gap < -60 ? 1.07 : 1 + clamp(-gap / 60, -1, 1) * 0.04);
    } else r.capMul = r.finished && r.human >= 0 ? 0.65 : 1;
    const lat = td.lateral(r.idx, r.x, r.z);
    const offroad = Math.abs(lat) > td.hw + 1.1;
    let cap = st.top * r.capMul;
    if (r.boostT > 0) cap *= 1.42;
    if (offroad) cap *= r.boostT > 0 ? 0.82 : 0.58;
    if (r.mudT > 0) cap *= 0.45;
    if (r.dazeT > 0) cap *= 0.55;
    if (r.confT > 0) cap *= 0.85;
    if (r.spinT > 0) cap *= 0.5;
    if (thr > 0) {
      if (r.speed < cap) r.speed += st.accel * r.capMul * thr * (1 - 0.55 * Math.max(0, r.speed) / cap) * dt * (r.boostT > 0 ? 2.2 : 1);
    } else if (thr < 0) {
      if (r.speed > 0) r.speed -= 55 * dt * -thr; else r.speed -= st.accel * 0.5 * dt * -thr;
    } else r.speed -= Math.sign(r.speed) * Math.min(Math.abs(r.speed), 9 * dt);
    if (r.speed > cap) r.speed += (cap - r.speed) * Math.min(1, dt * 2.5);
    if (r.boostT > 0 && r.speed < cap * 0.92 && thr >= 0) r.speed += 50 * dt;
    r.speed = Math.max(-14, r.speed);
    const sp01 = Math.min(1, Math.abs(r.speed) / 10);
    const hiK = 1 - 0.3 * Math.min(1, Math.abs(r.speed) / st.top) * (1 - st.h01);
    r.heading -= steer * st.turn * hiK * sp01 * (r.speed < 0 ? -1 : 1) * dt;
    const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
    let grip = st.grip; if (r.slipT > 0) grip = 0.9;
    const k = 1 - Math.exp(-grip * dt);
    r.vx += (fx * r.speed - r.vx) * k; r.vz += (fz * r.speed - r.vz) * k;
    r.x += r.vx * dt; r.z += r.vz * dt;
    // walls
    r.idx = td.nearest(r.x, r.z, r.idx, 40);
    const lat2 = td.lateral(r.idx, r.x, r.z), limW = td.hw + td.offW - 1.3;
    if (Math.abs(lat2) > limW) {
      const s = Math.sign(lat2), push = Math.abs(lat2) - limW;
      r.x -= td.lx[r.idx] * push * s; r.z -= td.lz[r.idx] * push * s;
      const vn = (r.vx * td.lx[r.idx] + r.vz * td.lz[r.idx]) * s;
      if (vn > 0) {
        r.vx -= td.lx[r.idx] * s * vn * 1.5; r.vz -= td.lz[r.idx] * s * vn * 1.5;
        if (vn > 9) { r.speed *= 0.82; if (r.human >= 0) { SFX.wall(); const vp = R.vps.find(v => v.racer === r); if (vp) vp.shake = 0.35; } }
      }
      r.speed *= 1 - 0.5 * dt;
    }
    // progress + laps
    const along = td.along(r.idx, r.x, r.z);
    let t = (r.idx + along / td.sp) / td.N; t = ((t % 1) + 1) % 1;
    if (r.t > 0.8 && t < 0.2) { if (r.passedHalf) { r.lap++; r.passedHalf = false; onLap(r); } }
    else if (r.t < 0.2 && t > 0.8) { r.lap--; r.passedHalf = true; }
    if (t > 0.4 && t < 0.6) r.passedHalf = true;
    r.t = t; r.progress = r.lap + t - 1;
    const vt = r.vx * td.tx[r.idx] + r.vz * td.tz[r.idx];
    r.wrongT = vt < -4 ? r.wrongT + dt : Math.max(0, r.wrongT - dt * 2);
    // dust / boost crumbs
    if (offroad && Math.abs(r.speed) > 10 && Math.random() < dt * 20) R.w.parts.emit(r.x, 0.4, r.z, rand(-2, 2), rand(1, 3), rand(-2, 2), S.trackId === 'kitchen' ? '#e2bd88' : S.trackId === 'parade' ? '#c9c0b2' : '#8fae4a', rand(0.4, 0.7), 0.6, -4);
    if (r.boostT > 0 && Math.random() < dt * 40) R.w.spark.emit(r.x - fx * 1.5, rand(1, 2.5), r.z - fz * 1.5, -fx * 6 + rand(-2, 2), rand(0, 2), -fz * 6 + rand(-2, 2), pick(['#ffd23f', '#ff8a1f', '#fff3a8']), rand(0.4, 0.8), 0.45, 0);
  }

  function onLap(r) {
    const vp = R.vps.find(v => v.racer === r);
    if (r.lap > LAPS && !r.finished) {
      r.finished = true; r.finishTime = R.raceTime;
      const place = R.racers.filter(x => x.finished).length;
      r.place = place;
      if (vp) { banner(vp, 'FINISH! ' + place + ordinal(place), place === 1 ? 'gold' : ''); SFX.fanfare(); }
      say(r, 'finish', { win: place === 1, force: r.human >= 0 || place === 1 });
      return;
    }
    if (r.lap === LAPS) {
      if (vp) { banner(vp, 'FINAL LAP!', 'final'); SFX.finalLap(); }
      if (r.human >= 0 || Math.random() < 0.5) queueSay(r, 'finalLap', 0.6, { force: r.human >= 0 });
    } else if (r.lap > 1 && vp) { banner(vp, 'LAP ' + r.lap, ''); SFX.lap(); }
  }

  function collide() {
    const rs = R.racers, w = R.w, td = R.td;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz, min = 2.9;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, p = (min - d) / 2;
        a.x -= nx * p; a.z -= nz * p; b.x += nx * p; b.z += nz * p;
        const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rv < 0) { const im = -rv * 0.8; a.vx -= nx * im * 0.5; a.vz -= nz * im * 0.5; b.vx += nx * im * 0.5; b.vz += nz * im * 0.5; }
      }
    }
    for (const r of rs) {
      for (const h of w.hazards) {
        if (h.active === false) continue;
        const dx = r.x - h.x, dz = r.z - h.z, d2 = dx * dx + dz * dz;
        if (h.shape === 'solid' || h.shape === 'roller') {
          const min = h.r + 1.3;
          if (d2 < min * min) {
            const d = Math.sqrt(d2) || 0.01, nx = dx / d, nz = dz / d;
            r.x = h.x + nx * min; r.z = h.z + nz * min;
            const vn = r.vx * nx + r.vz * nz; if (vn < 0) { r.vx -= nx * vn * 1.6; r.vz -= nz * vn * 1.6; }
            hitHazard(r, h);
          }
        } else {
          const inside = d2 < h.r * h.r;
          if (inside) {
            if (h.effect === 'bog' && r.mudImmT <= 0 && r.mudT > 0) r.mudT = Math.max(r.mudT, 0.3);
            if (!r.inZone.has(h)) { r.inZone.add(h); if (!(h.effect === 'bog' && r.mudImmT > 0)) hitHazard(r, h); }
          } else r.inZone.delete(h);
        }
      }
      for (const s of w.slicks) {
        if (s.owner === r && s.ownerT > 0) continue;
        const d2 = (r.x - s.x) ** 2 + (r.z - s.z) ** 2;
        if (d2 < s.r * s.r) { if (!r.inZone.has(s)) { r.inZone.add(s); hitHazard(r, s); if (s.owner !== r && s.owner.human >= 0 && Math.random() < 0.6) queueSay(s.owner, 'overtake', 0.4); } }
        else r.inZone.delete(s);
      }
      for (const b of w.boxes) {
        if (!b.active) continue;
        if ((r.x - b.x) ** 2 + (r.z - b.z) ** 2 < 2.9 * 2.9) {
          b.active = false; b.mesh.visible = false; b.respawn = 4;
          w.spark.burst(b.x, 1.9, b.z, 18, ['#ffd23f', '#ff8a1f', '#ff4d6d', '#ffffff'], 7, 0.8, 0.6, 4, 0);
          if (!r.item && r.itemRoll <= 0) {
            r.pending = rollItem(r); r.itemRoll = r.human >= 0 ? 1.0 : 0.3;
            if (r.human >= 0) SFX.pickup();
            if (Math.random() < (r.human >= 0 ? 0.55 : 0.3)) say(r, 'powerup');
          }
        }
      }
    }
  }

  function rankAndEvents() {
    const prev = R.prevRank;
    R.order = R.racers.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1; if (b.finished) return 1;
      return b.progress - a.progress;
    });
    R.order.forEach((r, i) => { if (!r.finished) r.place = i + 1; });
    if (R.raceTime > 2.5) {
      for (const a of R.order) for (const b of R.order) {
        if (a === b || a.finished || b.finished) continue;
        const ra = R.order.indexOf(a), rb = R.order.indexOf(b);
        if (ra < rb && prev.get(a) > prev.get(b)) {
          const gap = Math.abs(a.progress - b.progress) * R.td.L;
          const key = a.id + b.id;
          if (gap < 25 && !(R.pairCd.get(key) > R.T)) {
            R.pairCd.set(key, R.T + 7); R.pairCd.set(b.id + a.id, R.T + 7);
            const involve = a.human >= 0 || b.human >= 0;
            if (involve || Math.random() < 0.45) {
              say(a, 'overtake', { withHuman: involve });
              queueSay(b, 'overtaken', 1.0, { withHuman: involve });
            }
          }
        }
      }
    }
    R.order.forEach((r, i) => prev.set(r, i));
  }

  function updateRace(dt) {
    R.T += dt;
    const w = R.w;
    updateHazards(w, dt, R.T);
    if (w.anim) for (const f of w.anim) f(dt, R.T);
    if (R.phase === 'dialog') { updateDialog(dt); }
    else if (R.phase === 'countdown') { updateCountdown(dt); }
    else if (R.phase === 'race' || R.phase === 'done') {
      R.raceTime += dt;
      const sub = Math.max(1, Math.ceil(dt * 60 - 0.01)), h = dt / sub;
      for (let s = 0; s < sub; s++) {
        for (const r of R.racers) {
          const ctrl = r.human >= 0 && !r.finished && !(window.GOBBLE_TEST && window.GOBBLE_TEST.autopilot) ? humanControl(r) : aiControl(r, h, r.finished);
          stepRacer(r, h, ctrl);
        }
        collide();
      }
      rankAndEvents();
      for (let k = R.queue.length - 1; k >= 0; k--) { const q = R.queue[k]; if (q.at <= R.T) { R.queue.splice(k, 1); say(q.r, q.ev, q.opt || {}); } }
      const humans = R.racers.filter(r => r.human >= 0);
      if (R.phase === 'race' && humans.every(r => r.finished)) { R.phase = 'done'; R.endT = 3.6; }
      if (R.phase === 'done') { R.endT -= dt; if (R.endT <= 0) { showResults(); return; } }
      // visuals
      for (const r of R.racers) {
        const m = r.m;
        m.root.position.set(r.x, 0, r.z);
        if (r.spinT > 0) r.spinVis += dt * 14; else r.spinVis *= Math.max(0, 1 - dt * 10);
        m.root.rotation.y = r.heading + r.spinVis;
        m.root.visible = !(r.invulnT > 0 && r.invulnT < 1.2 && Math.floor(r.invulnT * 12) % 2 === 0 && !r.shield);
        if (m.shield.visible) { m.shield.userData.mat.uniforms.t.value = R.T; m.shield.userData.ring.rotation.y += dt * 3; }
        if (m.stars.visible) m.stars.rotation.y += dt * 6;
        const steerVis = r.human >= 0 && !r.finished ? humanSteerVis(r) : 0;
        GFX.animateTurkey(m, dt, r.speed, steerVis, { boost: r.boostT > 0, happy: r.boostT > 0 || (r.finished && r.place === 1), scared: r.spinT > 0 || r.dazeT > 0, lookUp: r.dazeT > 0 });
      }
      if (w.playerLights) R.vps.forEach((vp, i) => { const r = vp.racer; w.playerLights[i].position.set(r.x + Math.sin(r.heading) * 3, 6, r.z + Math.cos(r.heading) * 3); });
      R.vps.forEach(vp => { updateChase(vp, dt); updateHUD(vp); });
    }
    // ambient particles around each player
    for (const vp of (R.phase === 'dialog' ? [] : R.vps)) ambient(vp.racer, dt);
    w.parts.update(dt); w.spark.update(dt);
  }
  function humanSteerVis(r) {
    const b = BIND[r.human], alt = S.mode === 1 ? BIND[1] : null, tc = touch[r.human];
    const h = l => held(b[l]) || (alt && held(alt[l]));
    return clamp((h('right') ? 1 : 0) - (h('left') ? 1 : 0) + stickSteer(tc), -1, 1);
  }
  function ambient(r, dt) {
    const w = R.w, id = S.trackId, fx = Math.sin(r.heading), fz = Math.cos(r.heading);
    const n = dt * (id === 'pumpkin' ? 14 : 8);
    if (Math.random() > n) return;
    const x = r.x + fx * rand(10, 60) + rand(-35, 35), z = r.z + fz * rand(10, 60) + rand(-35, 35);
    if (id === 'farm') w.parts.emit(x, rand(10, 20), z, rand(-1, 1), 0, rand(-1, 1), pick(['#e8742a', '#d9452b', '#f2b134']), rand(0.5, 0.8), 6, -0.7, 0.4);
    else if (id === 'parade') w.parts.emit(x, rand(12, 22), z, rand(-1, 1), 0, rand(-1, 1), pick(['#e4412f', '#ffcc3d', '#3a8dde', '#5fbf5a', '#ff8fbf']), rand(0.3, 0.5), 6, -1.2, 0.6);
    else if (id === 'pumpkin') w.spark.emit(x, rand(1, 6), z, rand(-0.8, 0.8), rand(-0.3, 0.3), rand(-0.8, 0.8), pick(['#d8ff6a', '#ffe36a']), rand(0.25, 0.45), rand(2, 4), 0, 0.2);
    else w.parts.emit(x, rand(4, 14), z, rand(-0.3, 0.3), 0, rand(-0.3, 0.3), '#fff6e6', rand(0.2, 0.35), 5, -0.4, 0.5);
  }

  // ============================================================
  // RESULTS
  // ============================================================
  function showResults() {
    R.phase = 'results';
    const td = R.td;
    // estimate times for unfinished racers
    for (const r of R.racers) if (!r.finished) {
      const remain = (LAPS - r.progress) * td.L;
      r.finishTime = R.raceTime + remain / (r.st.top * 0.86); r.estimated = true;
    }
    const final = R.racers.slice().sort((a, b) => a.finishTime - b.finishTime);
    final.forEach((r, i) => r.place = i + 1);
    // podium just past the start line
    const i0 = td.wrap(Math.round(16 / td.sp)), h0 = td.heading(i0);
    const pod = new THREE.Group(); pod.position.set(td.px[i0], 0, td.pz[i0]); pod.rotation.y = h0 + Math.PI; R.w.scene.add(pod); R.podium = pod;
    const spots = [[0, 3.2, 0x2b1838, 0xffcc3d], [-4.4, 2.1, 0x2b1838, 0xd8dce6], [4.4, 1.2, 0x2b1838, 0xe0965a]];
    spots.forEach(([x, h, c, top], k) => {
      GFX.part(pod, GFX.BOX, top, [x, h / 2, 0], [4.2, h, 4.2], null, 0.12);
      const n = GFX.textSprite(String(k + 1), '#fff6e6', 2.2, 1.1); n.position.set(x, h * 0.5, 2.25); n.material.depthTest = true; pod.add(n);
    });
    final.forEach((r, k) => {
      const m = r.m; pod.add(m.root);
      if (k < 3) m.root.position.set(spots[k][0], spots[k][1], 0); else m.root.position.set(-7.4, 0, -2.6);
      m.root.rotation.set(0, k < 3 ? 0 : 0.3, 0); m.root.visible = true; m.shield.visible = false; m.stars.visible = false;
      m.podiumY = m.root.position.y; m.hopV = 0; m.hop = 0;
      if (r.tag) r.tag.visible = true;
    });
    R.final = final;
    R.podCam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 2600);
    R.podT = 0;
    // confetti on the winner
    // UI
    const winner = final[0];
    $('#resList').innerHTML = final.map((r, k) => `
      <li class="${r.human >= 0 ? 'me p' + (r.human + 1) : ''}" style="--c:${r.def.ui}">
        <b class="pl">${k + 1}<i>${ordinal(k + 1)}</i></b><img alt="" src="${portraits[r.id]}">
        <span class="nm">${esc(r.def.name)}<small>${r.human >= 0 ? 'Player ' + (r.human + 1) : 'CPU'}</small></span>
        <span class="tm">${r.estimated ? '~' : ''}${fmtTime(r.finishTime)}</span>
      </li>`).join('');
    const quote = pickLine(winner.id, 'finish', { win: true });
    $('#resQuote').innerHTML = `<img alt="" src="${portraits[winner.id]}"><div><b style="color:${winner.def.ui}">${esc(winner.def.name)}</b><p>“${esc(quote || winner.def.catchphrase)}”</p></div>`;
    const humans = final.filter(r => r.human >= 0);
    let head;
    if (S.mode === 1) head = humans[0].place === 1 ? 'You win!' : 'You finished ' + humans[0].place + ordinal(humans[0].place);
    else { const best = humans.sort((a, b) => a.place - b.place)[0]; head = 'Player ' + (best.human + 1) + ' wins the duel!'; }
    $('#resHead').textContent = head;
    $('#resTrack').textContent = R.w.def.name;
    $('#vpLayer').innerHTML = '';
    R.vps.forEach(vp => vp.bubbleEls.clear());
    R.bubbles = [];
    $('#countdown').classList.remove('on');
    $('#pauseBtn').classList.remove('on');
    show('results');
    S.resultsAt = performance.now();
    SFX.fanfare();
  }
  function updateResults(dt) {
    R.podT += dt; R.T += dt;
    const pod = R.podium, cam = R.podCam;
    const a = Math.sin(R.podT * 0.25) * 0.12;
    const wide = innerWidth > 900;
    const shift = wide ? 4.9 * Math.min(1, (innerWidth / innerHeight) / 1.78) : -1.15, back = wide ? 23 : 27;
    const local = new THREE.Vector3(Math.sin(a) * back + shift, 6.2, Math.cos(a) * back);
    pod.localToWorld(local); cam.position.copy(local);
    const look = new THREE.Vector3(shift, innerWidth > 900 ? 3.2 : 1.2, 0); pod.localToWorld(look); cam.lookAt(look);
    cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
    R.final.forEach((r, k) => {
      const m = r.m;
      if (k === 0 && m.hop === 0 && Math.random() < dt * 1.4) m.hopV = 7;
      m.hopV -= 22 * dt; m.hop = Math.max(0, m.hop + m.hopV * dt); if (m.hop === 0) m.hopV = Math.max(0, m.hopV);
      m.root.position.y = m.podiumY + m.hop;
      GFX.animateTurkey(m, dt, 0, 0, { happy: k === 0, flap: k === 0 && m.hop > 0, scared: k === 3 });
    });
    if (Math.random() < dt * 30) {
      const p = new THREE.Vector3(rand(-6, 6), 14, rand(-3, 3)); pod.localToWorld(p);
      R.w.parts.emit(p.x, p.y, p.z, rand(-2, 2), rand(-1, 1), rand(-2, 2), pick(['#e4412f', '#ffcc3d', '#3a8dde', '#5fbf5a', '#a77bd6', '#ff8fbf']), rand(0.3, 0.5), 5, -2, 0.8);
    }
    if (R.w.anim) for (const f of R.w.anim) f(dt, R.T);
    updateHazards(R.w, dt, R.T);
    R.w.parts.update(dt); R.w.spark.update(dt);
  }
  function raceAgain() { SFX.select(); startRace(true); }
  function toTitle() {
    SFX.back(); teardownRace(); S.paused = false; $('#scr-pause').classList.remove('on'); $('#pauseBtn').classList.remove('on');
    placeMenuTurkeys(); show('title');
  }

  // ============================================================
  // PAUSE / MUTE
  // ============================================================
  function setPaused(p) {
    if (!R) return;
    S.paused = p;
    $('#scr-pause').classList.toggle('on', p);
    if (p) SFX.click();
  }
  function toggleMute() {
    SFX.setMuted(!SFX.muted);
    document.body.classList.toggle('muted', SFX.muted);
    $$('.muteLabel').forEach(e => e.textContent = SFX.muted ? 'Sound: off' : 'Sound: on');
    $('#muteBtn').setAttribute('aria-pressed', SFX.muted ? 'true' : 'false');
    $('#muteBtn').title = SFX.muted ? 'Unmute (M)' : 'Mute (M)';
    if (!SFX.muted) SFX.click();
  }

  // ============================================================
  // MAIN LOOP
  // ============================================================
  let last = performance.now();
  const vpLayer = $('#vpLayer');
  const pointScale = h => h * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(32)));
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (window.GOBBLE_TEST && window.GOBBLE_TEST.timeScale) dt *= window.GOBBLE_TEST.timeScale;
    const W = innerWidth, H = innerHeight;
    renderer.setScissorTest(false);
    renderer.clear();
    const sc = S.screen;
    if (sc === 'race' && R) {
      if (!S.paused) updateRace(dt);
      if (!R) return;
      if (vpLayer.dataset.phase !== R.phase) vpLayer.dataset.phase = R.phase;
      renderer.setScissorTest(true);
      const vps = R.phase === 'dialog' ? [R.dlgVp] : R.vps;
      for (const vp of vps) {
        if (!vp) continue;
        const { x, y, w, h } = vp.rect;
        renderer.setViewport(x, H - y - h, w, h); renderer.setScissor(x, H - y - h, w, h);
        R.w.parts.mat.uniforms.scale.value = pointScale(h); R.w.spark.mat.uniforms.scale.value = pointScale(h);
        renderer.render(R.w.scene, vp.cam);
      }
      if (!S.paused) renderBubbles(dt);
    } else if (sc === 'results' && R && R.podium) {
      updateResults(dt);
      renderer.setViewport(0, 0, W, H);
      R.w.parts.mat.uniforms.scale.value = pointScale(H);
      renderer.render(R.w.scene, R.podCam);
    } else if (sc !== 'loading') {
      updateMenu(dt);
      menu.cam.aspect = W / H; menu.cam.updateProjectionMatrix();
      renderer.setViewport(0, 0, W, H);
      menu.leaves.mat.uniforms.scale.value = pointScale(H);
      renderer.render(menu.scene, menu.cam);
    }
  }

  // ============================================================
  // WIRING
  // ============================================================
  function wire() {
    $('#btnStart').addEventListener('click', () => { SFX.select(); show('mode'); });
    $$('#scr-mode .mode').forEach(b => {
      b.addEventListener('click', () => chooseMode(+b.dataset.m));
      b.addEventListener('mouseenter', () => { if (S.modeFocus !== +b.dataset.m) setModeFocus(+b.dataset.m); });
    });
    $('#modeBack').addEventListener('click', () => { SFX.back(); show('title'); });
    $('#charBack').addEventListener('click', charBack);
    $('#trackBack').addEventListener('click', () => { SFX.back(); openChar(); });
    $('#dlgNext').addEventListener('click', advanceDialog);
    $('#dlgSkip').addEventListener('click', () => { if (R && R.phase === 'dialog') { SFX.click(); endDialog(); } });
    $('#dialogUI').addEventListener('click', e => { if (e.target.closest('button')) return; if (R && R.phase === 'dialog') advanceDialog(); });
    $('#pResume').addEventListener('click', () => setPaused(false));
    $('#pRestart').addEventListener('click', () => { setPaused(false); startRace(false); });
    $('#pQuit').addEventListener('click', toTitle);
    $('#pMute').addEventListener('click', toggleMute);
    $$('.touchToggle').forEach(b => b.addEventListener('click', () => { SFX.click(); setTouchUI(!touchUI, true); }));
    $('#pauseBtn').addEventListener('click', () => { if (R && R.phase !== 'done') setPaused(!S.paused); });
    $('#muteBtn').addEventListener('click', toggleMute);
    $('#rAgain').addEventListener('click', raceAgain);
    $('#rNew').addEventListener('click', () => { SFX.select(); teardownRace(); placeMenuTurkeys(); openChar(); });
    $('#rMenu').addEventListener('click', toTitle);
    setTouchUI(touchUI, false);
    document.body.classList.toggle('muted', SFX.muted);
    $$('.muteLabel').forEach(e => e.textContent = SFX.muted ? 'Sound: off' : 'Sound: on');
  }

  async function boot() {
    try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]); } catch (e) { }
    TURKEYS.forEach(t => { models[t.id] = GFX.buildTurkey(t); });
    renderPortraits();
    buildTrackCards();
    placeMenuTurkeys();
    wire();
    S.modeFocus = 1; setModeFocus(1);
    $('#loading').classList.remove('on');
    show('title');
    requestAnimationFrame(frame);
    // build the first track in the background so the first race starts quickly
    setTimeout(() => { try { getWorld('farm'); } catch (e) { console.error(e); } }, 300);
  }

  // test hooks (used by automated checks; harmless for players)
  window.GOBBLE = { get S() { return S; }, get R() { return R; }, touch, setTouchUI, renderer, worlds, models, show, startRace, advanceDialog, endDialog, chooseMode, confirmChar, confirmTrack, openChar, raceAgain, toTitle, setPaused };
  boot();
})();
