// ============================================================
// GFX — cel-shaded models, textures, tracks and scenery
// ============================================================
const GFX = (() => {
  const V3 = THREE.Vector3;
  const INK = 0x2b1838;

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const col = c => new THREE.Color(c);
  function shade(c, k) { const x = col(c); x.multiplyScalar(k); return x; }

  // ---------- toon + ink outline materials ----------
  const GRAD = (() => {
    const d = new Uint8Array([105, 105, 105, 255, 185, 185, 185, 255, 255, 255, 255, 255]);
    const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    return t;
  })();
  const toonCache = new Map();
  function toon(color, opts) {
    if (!opts) {
      const k = typeof color === 'number' ? color : col(color).getHex();
      if (!toonCache.has(k)) toonCache.set(k, new THREE.MeshToonMaterial({ color: k, gradientMap: GRAD }));
      return toonCache.get(k);
    }
    return new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: GRAD }, opts));
  }
  const basicCache = new Map();
  function basic(color, opts) {
    if (!opts) {
      if (!basicCache.has(color)) basicCache.set(color, new THREE.MeshBasicMaterial({ color }));
      return basicCache.get(color);
    }
    return new THREE.MeshBasicMaterial(Object.assign({ color }, opts));
  }

  const OUT_VS = `
    uniform float thickness;
    attribute vec3 onormal;
    #include <common>
    #include <fog_pars_vertex>
    void main(){
      vec3 p = position + normalize(onormal) * thickness;
      vec4 mvPosition = vec4(p, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
      #endif
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`;
  const OUT_FS = `
    uniform vec3 color;
    #include <common>
    #include <fog_pars_fragment>
    void main(){
      gl_FragColor = vec4(color, 1.0);
      #include <fog_fragment>
    }`;
  const outCache = new Map();
  function outlineMat(th, color = INK) {
    const key = th.toFixed(3) + '_' + color;
    if (outCache.has(key)) return outCache.get(key);
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { thickness: { value: th }, color: { value: col(color) } }]),
      vertexShader: OUT_VS, fragmentShader: OUT_FS, side: THREE.BackSide, fog: true
    });
    outCache.set(key, m);
    return m;
  }
  function ensureONormal(geo) {
    if (geo.attributes.onormal) return;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal, cnt = p.count;
    const map = new Map(), keys = new Array(cnt);
    for (let i = 0; i < cnt; i++) {
      const k = Math.round(p.getX(i) * 1e4) + '_' + Math.round(p.getY(i) * 1e4) + '_' + Math.round(p.getZ(i) * 1e4);
      keys[i] = k;
      let a = map.get(k); if (!a) { a = [0, 0, 0]; map.set(k, a); }
      a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i);
    }
    const arr = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) {
      const a = map.get(keys[i]); const l = Math.hypot(a[0], a[1], a[2]) || 1;
      arr[i * 3] = a[0] / l; arr[i * 3 + 1] = a[1] / l; arr[i * 3 + 2] = a[2] / l;
    }
    geo.setAttribute('onormal', new THREE.BufferAttribute(arr, 3));
  }
  function addOutline(mesh, th = 0.05, color = INK) {
    ensureONormal(mesh.geometry);
    const s = mesh.scale, avg = (Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.z)) / 3 || 1;
    const o = new THREE.Mesh(mesh.geometry, outlineMat(th / avg, color));
    o.raycast = () => { };
    mesh.add(o);
    return o;
  }

  // ---------- shared geometry ----------
  const SPH = new THREE.SphereGeometry(1, 26, 18);
  const SPH_LO = new THREE.SphereGeometry(1, 12, 9);
  const CYL = new THREE.CylinderGeometry(1, 1, 1, 22);
  const CYL_LO = new THREE.CylinderGeometry(1, 1, 1, 10);
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const CONE = new THREE.ConeGeometry(1, 1, 16);
  const BEAK = new THREE.ConeGeometry(0.2, 0.5, 10).rotateX(Math.PI / 2);
  const TOE = new THREE.ConeGeometry(0.07, 0.42, 6).rotateX(Math.PI / 2).translate(0, 0, 0.2);
  const FEATHER = new THREE.PlaneGeometry(0.95, 2.75).translate(0, 1.37, 0);
  const FEATHER2 = new THREE.PlaneGeometry(0.72, 1.95).translate(0, 0.97, 0);
  const CIRC = new THREE.CircleGeometry(1, 28);
  const DISC = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  const PRISM = new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2);
  const mkPumpkin = (ws, hs) => {
    const g = new THREE.SphereGeometry(1, ws, hs), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x), k = 1 + 0.07 * Math.cos(a * 8);
      p.setXYZ(i, x * k, y * 0.78, z * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const PUMPKIN_GEO = mkPumpkin(32, 18), PUMPKIN_LO = mkPumpkin(16, 9);

  function part(parent, geo, color, p, s, r, th = 0, mat = null) {
    const m = new THREE.Mesh(geo, mat || toon(color));
    if (p) m.position.set(p[0], p[1], p[2]);
    if (s) { if (typeof s === 'number') m.scale.setScalar(s); else m.scale.set(s[0], s[1], s[2]); }
    if (r) m.rotation.set(r[0], r[1], r[2]);
    if (th) addOutline(m, th);
    parent.add(m);
    return m;
  }
  function M4(x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
    const m = new THREE.Matrix4();
    m.compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));
    return m;
  }
  function instanced(parent, geo, mat, mats, colors, th = 0) {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, mats.length));
    im.count = mats.length;
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    if (colors) colors.forEach((c, i) => im.setColorAt(i, col(c)));
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    parent.add(im);
    if (th) {
      ensureONormal(geo);
      const o = new THREE.InstancedMesh(geo, outlineMat(th), Math.max(1, mats.length));
      o.count = mats.length; o.instanceMatrix = im.instanceMatrix; o.frustumCulled = false;
      parent.add(o);
      im.userData.outline = o;
    }
    return im;
  }

  // ---------- canvas textures ----------
  function canvasTex(w, h, draw, repeat = false) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    return t;
  }
  function speckle(g, w, h, n, colors, rmin, rmax, r) {
    for (let i = 0; i < n; i++) {
      g.fillStyle = colors[(r() * colors.length) | 0];
      g.beginPath(); g.arc(r() * w, r() * h, rmin + r() * (rmax - rmin), 0, Math.PI * 2); g.fill();
    }
  }
  const texCache = {};
  function tex(name) {
    if (texCache[name]) return texCache[name];
    const r = rng(name.length * 977 + 13);
    let t;
    switch (name) {
      case 'road_farm': t = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#c08d55'; g.fillRect(0, 0, w, h);
        speckle(g, w, h, 500, ['#a87644', '#d6a46a', '#b3804b', '#cf9a5e'], 1, 4, r);
        g.strokeStyle = 'rgba(120,75,40,0.35)'; g.lineWidth = 3;
        for (let k = 0; k < 6; k++) { // turkey footprints
          const x = 40 + r() * 176, y = r() * 256, a = r() * 0.6 - 0.3;
          g.save(); g.translate(x, y); g.rotate(a);
          for (const d of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(d) * 14, -Math.cos(d) * 14); g.stroke(); }
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 7); g.stroke(); g.restore();
        }
        const gr = g.createLinearGradient(0, 0, w, 0);
        gr.addColorStop(0, 'rgba(90,55,25,0.35)'); gr.addColorStop(0.15, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(90,55,25,0.35)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }, true); break;
      case 'road_kitchen': t = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#fff8ef'; g.fillRect(0, 0, w, h);
        const n = 8, s = w / n;
        g.fillStyle = 'rgba(214,52,52,0.55)';
        for (let i = 0; i < n; i += 2) { g.fillRect(i * s, 0, s, h); g.fillRect(0, i * s, w, s); }
        g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1;
        for (let i = 0; i < w; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); }
      }, true); break;
      case 'road_parade': t = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#5c6070'; g.fillRect(0, 0, w, h);
        speckle(g, w, h, 900, ['#535766', '#676b7b', '#4e5260'], 0.5, 1.8, r);
        g.fillStyle = '#f6f2e8'; g.fillRect(10, 0, 6, h); g.fillRect(w - 16, 0, 6, h);
        g.fillStyle = '#ffc93c'; g.fillRect(w / 2 - 6, 0, 4, h * 0.55); g.fillRect(w / 2 + 2, 0, 4, h * 0.55);
      }, true); break;
      case 'road_pumpkin': t = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#7a5434'; g.fillRect(0, 0, w, h);
        speckle(g, w, h, 400, ['#6a472b', '#8a6240', '#5e3e24'], 1, 3.5, r);
        for (let i = 0; i < 18; i++) { // fallen leaves
          g.save(); g.translate(r() * w, r() * h); g.rotate(r() * 6.28);
          g.fillStyle = ['#e8742a', '#c9461f', '#f2b134', '#a3341c'][i % 4];
          g.beginPath(); g.ellipse(0, 0, 7, 4, 0, 0, Math.PI * 2); g.fill(); g.restore();
        }
        const gr = g.createLinearGradient(0, 0, w, 0);
        gr.addColorStop(0, 'rgba(40,25,15,0.45)'); gr.addColorStop(0.2, 'rgba(0,0,0,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(40,25,15,0.45)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }, true); break;
      case 'grass': t = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#9cc24c'; g.fillRect(0, 0, w, h);
        speckle(g, w, h, 300, ['#8fb544', '#abcf5a', '#b8c95a', '#93b03f'], 3, 10, r);
        g.strokeStyle = '#7da23a'; g.lineWidth = 2;
        for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y - 8); g.moveTo(x, y); g.lineTo(x + 3, y - 9); g.stroke(); }
      }, true); break;
      case 'counter': t = canvasTex(512, 512, (g, w, h) => {
        g.fillStyle = '#e8c795'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e2bd88' : '#edd0a2'; g.fillRect(0, i * 64, w, 64); g.fillStyle = 'rgba(120,80,40,0.25)'; g.fillRect(0, i * 64, w, 2); }
        g.strokeStyle = 'rgba(150,100,55,0.25)'; g.lineWidth = 1.5;
        for (let i = 0; i < 60; i++) { const y = r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + r() * 10 - 5, w * 0.6, y + r() * 10 - 5, w, y); g.stroke(); }
      }, true); break;
      case 'sidewalk': t = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#d5cdc0'; g.fillRect(0, 0, w, h);
        speckle(g, w, h, 300, ['#cbc2b4', '#ddd6ca'], 0.5, 2, r);
        g.strokeStyle = '#b4ab9d'; g.lineWidth = 3;
        for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
      }, true); break;
      case 'duskgrass': t = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#34452e'; g.fillRect(0, 0, w, h);
        speckle(g, w, h, 260, ['#2c3b27', '#3d5034', '#2f3f2a', '#46573a'], 3, 11, r);
      }, true); break;
      case 'fence': t = canvasTex(256, 128, (g, w, h) => {
        g.lineWidth = 5; g.strokeStyle = '#2b1838';
        const rail = y => { g.fillStyle = '#b06a34'; g.fillRect(0, y, w, 22); g.strokeRect(-4, y, w + 8, 22); g.fillStyle = '#c98249'; g.fillRect(0, y + 3, w, 5); };
        rail(26); rail(74);
        g.fillStyle = '#9a5a2b'; g.fillRect(12, 4, 30, 124); g.strokeRect(12, 4, 30, 124);
        g.fillStyle = '#b8743c'; g.fillRect(17, 8, 7, 116);
      }); break;
      case 'breadsticks': t = canvasTex(256, 128, (g, w, h) => {
        for (let i = 0; i < 5; i++) {
          const x = 14 + i * 50;
          g.fillStyle = '#e0a552'; g.strokeStyle = '#2b1838'; g.lineWidth = 4;
          g.beginPath(); g.roundRect ? g.roundRect(x, 6, 26, 120, 12) : g.rect(x, 6, 26, 120); g.fill(); g.stroke();
          g.fillStyle = '#f3cf86'; g.fillRect(x + 6, 14, 5, 100);
          g.fillStyle = '#fff6d8'; for (let k = 0; k < 6; k++) g.fillRect(x + 8 + (k % 2) * 8, 20 + k * 17, 3, 3);
        }
        g.fillStyle = '#d6343f'; g.fillRect(0, 54, w, 12); g.strokeStyle = '#2b1838'; g.lineWidth = 3; g.strokeRect(-3, 54, w + 6, 12);
      }); break;
      case 'barricade': t = canvasTex(256, 128, (g, w, h) => {
        g.strokeStyle = '#2b1838'; g.lineWidth = 4;
        g.fillStyle = '#2f6fd6'; g.fillRect(0, 8, w, 18); g.strokeRect(-4, 8, w + 8, 18);
        g.fillStyle = '#2f6fd6'; g.fillRect(0, 104, w, 12); g.strokeRect(-4, 104, w + 8, 12);
        g.fillStyle = '#e9eef7';
        for (let i = 0; i < 10; i++) { g.fillRect(8 + i * 25, 26, 8, 78); g.strokeRect(8 + i * 25, 26, 8, 78); }
        g.fillStyle = '#ffffff'; g.font = 'bold 13px sans-serif'; g.fillText('PARADE ROUTE', 70, 22);
      }); break;
      case 'picket': t = canvasTex(256, 128, (g, w, h) => {
        g.strokeStyle = '#140c1c'; g.lineWidth = 4;
        g.fillStyle = '#5a4030'; g.fillRect(0, 70, w, 14); g.strokeRect(-4, 70, w + 8, 14);
        for (let i = 0; i < 6; i++) {
          const x = 8 + i * 42; g.fillStyle = '#6b4c38';
          g.beginPath(); g.moveTo(x, 128); g.lineTo(x, 24); g.lineTo(x + 12, 8); g.lineTo(x + 24, 24); g.lineTo(x + 24, 128); g.closePath(); g.fill(); g.stroke();
        }
      }); break;
      case 'checker': t = canvasTex(256, 64, (g, w, h) => {
        const s = 16;
        for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? '#1d1626' : '#ffffff'; g.fillRect(x * s, y * s, s, s); }
      }); break;
      case 'itembox': t = canvasTex(128, 128, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, '#ffd23f'); gr.addColorStop(0.5, '#ff8a1f'); gr.addColorStop(1, '#ff4d6d');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#2b1838'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
        g.font = 'bold 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 10; g.strokeText('?', 64, 70); g.fillStyle = '#fff'; g.fillText('?', 64, 70);
      }); break;
      case 'glow': t = canvasTex(128, 128, (g, w, h) => {
        const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }); break;
      case 'mud': t = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#6b4424'; g.strokeStyle = '#2b1838'; g.lineWidth = 6;
        g.beginPath();
        for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2, rr = 108 + Math.sin(a * 5) * 10 + Math.cos(a * 3) * 6; const x = 128 + Math.cos(a) * rr, y = 128 + Math.sin(a) * rr; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#82552f'; g.beginPath(); g.ellipse(110, 110, 60, 40, -0.4, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,240,210,0.5)';
        for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(80 + r() * 100, 80 + r() * 100, 4 + r() * 6, 0, Math.PI * 2); g.fill(); }
      }); break;
      case 'gravy': t = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#8a5526'; g.strokeStyle = '#2b1838'; g.lineWidth = 6;
        g.beginPath();
        for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI * 2, rr = 100 + Math.sin(a * 4 + 1) * 16 + Math.cos(a * 7) * 6; const x = 128 + Math.cos(a) * rr, y = 128 + Math.sin(a) * rr; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#a86c35'; g.beginPath(); g.ellipse(120, 118, 66, 44, 0.3, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(96, 92, 26, 9, -0.5, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(150, 150, 10, 4, -0.5, 0, Math.PI * 2); g.fill();
      }); break;
      case 'tiles': t = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#f7f1e6'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          g.fillStyle = (x + y) % 2 ? '#e9f1f4' : '#fbf6ee'; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
          g.strokeStyle = '#7fb0c4'; g.lineWidth = 3; g.beginPath(); g.arc(x * 64 + 32, y * 64 + 32, 14, 0, Math.PI * 2); g.stroke();
        }
      }, true); break;
      case 'windows': t = canvasTex(128, 256, (g, w, h) => {
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
          g.fillStyle = (r() < 0.25) ? '#ffe7a3' : '#7f9fc4';
          g.fillRect(10 + x * 29, 12 + y * 30, 18, 20);
          g.fillStyle = 'rgba(43,24,56,0.6)'; g.fillRect(10 + x * 29, 30 + y * 30, 18, 3);
        }
      }); t.wrapS = t.wrapT = THREE.RepeatWrapping; break;
      case 'window_view': t = canvasTex(512, 384, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#7cc6ff'); gr.addColorStop(1, '#ffe2b8');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#a9c45a'; g.fillRect(0, h * 0.7, w, h * 0.3);
        for (let i = 0; i < 9; i++) {
          const x = r() * w, y = h * 0.7, s = 40 + r() * 50;
          g.fillStyle = '#6b4226'; g.fillRect(x - 5, y - s * 0.6, 10, s * 0.6);
          g.fillStyle = ['#e8742a', '#d9452b', '#f2b134'][i % 3]; g.beginPath(); g.arc(x, y - s * 0.8, s * 0.5, 0, Math.PI * 2); g.fill();
        }
      }); break;
      case 'jackface': t = canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = '#ffd34d'; g.strokeStyle = '#ffd34d';
        g.beginPath(); g.moveTo(28, 52); g.lineTo(48, 28); g.lineTo(56, 56); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(100, 52); g.lineTo(80, 28); g.lineTo(72, 56); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(22, 74);
        const pts = [[34, 88], [44, 80], [54, 94], [64, 82], [74, 94], [84, 80], [94, 88], [106, 74], [96, 104], [64, 114], [32, 104]];
        pts.forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.fill();
      }); break;
      case 'banner': t = canvasTex(1024, 128, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#e4412f'); gr.addColorStop(0.5, '#ff8a1f'); gr.addColorStop(1, '#e4412f');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffcc3d'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
        let fs = 68; g.font = '900 ' + fs + 'px "Mochiy Pop One", "M PLUS Rounded 1c", sans-serif';
        while (g.measureText('GOBBLE GRAND PRIX').width > w - 60 && fs > 30) { fs -= 2; g.font = '900 ' + fs + 'px "Mochiy Pop One", "M PLUS Rounded 1c", sans-serif'; }
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 12; g.strokeStyle = '#2b1838'; g.strokeText('GOBBLE GRAND PRIX', w / 2, 66);
        g.fillStyle = '#fff6e6'; g.fillText('GOBBLE GRAND PRIX', w / 2, 66);
      }); break;
      case 'notfood': t = canvasTex(256, 128, (g, w, h) => {
        g.fillStyle = '#f4dfb4'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#2b1838'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
        let fs = 54; g.font = '900 ' + fs + 'px "Mochiy Pop One", sans-serif';
        while (g.measureText('NOT FOOD!').width > w - 34 && fs > 20) { fs -= 2; g.font = '900 ' + fs + 'px "Mochiy Pop One", sans-serif'; }
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#d6343f'; g.fillText('NOT FOOD!', w / 2, h / 2 + 4);
      }); break;
      case 'cloud_shadow': t = canvasTex(128, 128, (g, w, h) => {
        const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64);
        gr.addColorStop(0, 'rgba(30,10,60,0.55)'); gr.addColorStop(0.75, 'rgba(30,10,60,0.4)'); gr.addColorStop(1, 'rgba(30,10,60,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }); break;
      case 'straw': t = canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = '#e8c35a'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#c99a35'; g.lineWidth = 2;
        for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 16 - 8, y + 3); g.stroke(); }
        g.fillStyle = '#7a4a22'; g.fillRect(0, 34, w, 6); g.fillRect(0, 88, w, 6);
      }, true); break;
    }
    texCache[name] = t;
    return t;
  }
  function featherTex(cols) {
    return canvasTex(128, 320, (g, w, h) => {
      const path = () => { g.beginPath(); g.moveTo(64, 312); g.bezierCurveTo(4, 250, 2, 92, 64, 8); g.bezierCurveTo(126, 92, 124, 250, 64, 312); g.closePath(); };
      g.save(); path(); g.clip();
      g.fillStyle = cols[0]; g.fillRect(0, 0, w, h);
      g.fillStyle = cols[1]; g.fillRect(0, 0, w, 196);
      g.fillStyle = 'rgba(43,24,56,0.85)'; g.fillRect(0, 96, w, 12);
      g.fillStyle = cols[2]; g.fillRect(0, 0, w, 96);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(44, 60, 10, 34, -0.2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(43,24,56,0.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 310); g.lineTo(64, 40); g.stroke();
      g.restore();
      path(); g.lineWidth = 9; g.strokeStyle = '#2b1838'; g.stroke();
    });
  }
  function irisTex(hex) {
    const c = col(hex);
    const dark = c.clone().multiplyScalar(0.35).getStyle(), mid = c.getStyle(), lite = c.clone().lerp(new THREE.Color(1, 1, 1), 0.45).getStyle();
    return canvasTex(32, 64, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, dark); gr.addColorStop(0.42, dark); gr.addColorStop(0.5, mid); gr.addColorStop(0.62, mid); gr.addColorStop(0.7, lite); gr.addColorStop(1, lite);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }

  // ============================================================
  // TURKEY MODEL
  // ============================================================
  function buildTurkey(def) {
    const C = def.colors, th = 0.055;
    const root = new THREE.Group();
    const bod = new THREE.Group(); root.add(bod);
    const extras = {};

    part(bod, SPH, C.body, [0, 1.75, 0], [1.2, 1.1, 1.3], null, th);
    part(bod, SPH, C.chest, [0, 1.72, 0.62], [0.92, 0.92, 0.78], null, th);
    // chest feather scallops
    for (let i = 0; i < 3; i++) part(bod, SPH_LO, shade(C.chest, 0.88), [(i - 1) * 0.42, 1.38, 1.36], [0.24, 0.16, 0.12]);

    const wings = [];
    for (const sx of [1, -1]) {
      const wg = new THREE.Group(); wg.position.set(0.95 * sx, 2.25, 0); bod.add(wg);
      part(wg, SPH, C.wing, [0.24 * sx, -0.4, -0.05], [0.3, 0.72, 0.95], [0, 0, 0.22 * sx], th);
      part(wg, SPH_LO, shade(C.wing, 0.78), [0.3 * sx, -0.78, -0.32], [0.22, 0.4, 0.6], [0.35, 0, 0.22 * sx]);
      wings.push(wg);
    }

    const tail = new THREE.Group(); tail.position.set(0, 2.05, -1.0); tail.rotation.x = -0.32; bod.add(tail);
    const fmat = new THREE.MeshToonMaterial({ map: featherTex(C.tail), gradientMap: GRAD, alphaTest: 0.5, side: THREE.DoubleSide });
    const fmat2 = new THREE.MeshToonMaterial({ map: featherTex([C.tail[0], C.tail[0], C.tail[1]]), gradientMap: GRAD, alphaTest: 0.5, side: THREE.DoubleSide });
    const FN = 9;
    for (let i = 0; i < FN; i++) {
      const a = -1.4 + 2.8 * i / (FN - 1);
      const f = new THREE.Mesh(FEATHER, fmat); f.rotation.set(0, i % 2 ? 0.14 : -0.14, a);
      f.position.z = -0.025 * Math.abs(i - (FN - 1) / 2); tail.add(f);
    }
    for (let i = 0; i < 7; i++) {
      const a = -1.2 + 2.4 * i / 6;
      const f = new THREE.Mesh(FEATHER2, fmat2); f.rotation.set(0, 0, a); f.position.z = -0.22 - 0.01 * i; tail.add(f);
    }

    // head
    const head = new THREE.Group(); head.position.set(0, 3.0, 0.85); bod.add(head);
    part(head, SPH, C.head, [0, 0, 0], [0.8, 0.76, 0.76], null, th);
    part(head, BEAK, 0xffb22e, [0, -0.08, 0.78], null, null, 0.035);
    part(head, SPH, C.snood, [0.09, -0.1, 0.86], [0.085, 0.27, 0.085], [0, 0, 0.3], 0.03);
    part(head, SPH, C.snood, [0, -0.52, 0.52], [0.17, 0.24, 0.13], null, 0.03);
    const blushMat = basic(0xff7fa0, { transparent: true, opacity: 0.55, depthWrite: false });
    for (const sx of [1, -1]) {
      const d = new V3(sx * 0.66, -0.16, 0.74).normalize();
      const b = new THREE.Mesh(CIRC, blushMat); b.scale.set(0.17, 0.11, 1);
      b.position.set(d.x * 0.805, d.y * 0.765, d.z * 0.765);
      b.quaternion.setFromUnitVectors(new V3(0, 0, 1), d); head.add(b);
    }

    // eyes
    const eyes = [];
    const iris = irisTex(C.iris);
    const irisMat = basic(0xffffff, { map: iris });
    const Z = new V3(0, 0, 1);
    for (const sx of [1, -1]) {
      const d = new V3(sx * 0.42, 0.16, 0.89).normalize();
      const eg = new THREE.Group();
      eg.position.set(d.x * 0.79, d.y * 0.75, d.z * 0.75);
      eg.quaternion.setFromUnitVectors(Z, d);
      head.add(eg);
      const e = { g: eg, sx };
      if (def.id === 'granny') {
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 6, 16, Math.PI), basic(INK));
        arc.position.z = 0.03; arc.scale.set(1, 0.8, 1); eg.add(arc);
        const lash = part(eg, BOX, 0, [sx * 0.2, 0.04, 0.03], [0.12, 0.035, 0.03], [0, 0, sx * -0.6], 0, basic(INK));
        e.lash = lash;
      } else {
        part(eg, SPH, 0, [0, 0, 0], [0.25, 0.31, 0.09], null, 0.022, basic(0xffffff));
        const k = def.id === 'tom' ? 0.9 : 1, pk = def.id === 'tom' ? 0.6 : 1;
        e.iris = part(eg, SPH, 0, [0, def.id === 'sir' ? -0.04 : -0.01, 0.035], [0.19 * k, 0.25 * k, 0.07], null, 0, irisMat);
        e.pupil = part(eg, SPH, 0, [0, def.id === 'sir' ? -0.05 : -0.02, 0.07], [0.085 * pk, 0.12 * pk, 0.05], null, 0, basic(0x1a1028));
        e.hl = part(eg, SPH_LO, 0, [-0.07, 0.1, 0.11], [0.065, 0.065, 0.03], null, 0, basic(0xffffff));
        part(eg, SPH_LO, 0, [0.07, -0.09, 0.11], [0.03, 0.03, 0.02], null, 0, basic(0xffffff));
        const lid = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.04, 6, 18, Math.PI * 0.86), basic(INK));
        lid.rotation.z = Math.PI * 0.07; lid.scale.set(1, 1.2, 1); lid.position.z = 0.03; eg.add(lid);
        if (def.id === 'sir') { // half-lidded, aloof
          const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), toon(C.head));
          cap.scale.set(0.27, 0.33, 0.14); cap.position.z = 0.0; addOutline(cap, 0.02); eg.add(cap);
        }
        if (def.id === 'dash') part(eg, SPH_LO, 0, [0.03, 0.15, 0.115], [0.025, 0.025, 0.02], null, 0, basic(0xffffff));
      }
      eyes.push(e);
      // eyebrows
      const browRot = { sir: sx * 0.12, dash: sx * 0.42, granny: -sx * 0.1, tom: -sx * 0.45 }[def.id];
      const browY = def.id === 'sir' ? (sx > 0 ? 0.52 : 0.46) : 0.47;
      part(head, BOX, 0, [sx * 0.34, browY, 0.6], [0.3, 0.065, 0.07], [0.15, -sx * 0.35, browRot], 0, basic(def.id === 'granny' ? 0xd8cfe0 : INK));
    }

    // legs (on root, so feet stay planted while the body bobs)
    const legs = [];
    for (const sx of [1, -1]) {
      const lg = new THREE.Group(); lg.position.set(0.45 * sx, 1.0, 0.1); root.add(lg);
      part(lg, CYL_LO, 0xf3a23a, [0, -0.5, 0], [0.09, 1.0, 0.09], null, 0.035);
      for (const a of [-0.6, 0, 0.6]) { const t = part(lg, TOE, 0xf3a23a, [0, -0.97, 0], null, [0, a, 0]); }
      part(lg, TOE, 0xf3a23a, [0, -0.97, 0], null, [0, Math.PI, 0]);
      legs.push(lg);
    }

    // blob shadow
    const sh = new THREE.Mesh(DISC, basic(0x000000, { transparent: true, opacity: 0.25, depthWrite: false }));
    sh.scale.setScalar(1.75); sh.position.y = 0.06; sh.renderOrder = 1; root.add(sh);

    // ---- accessories ----
    if (def.id === 'sir') {
      const hat = new THREE.Group(); hat.position.set(0.05, 0.68, -0.08); hat.rotation.set(-0.12, 0, -0.14); head.add(hat);
      part(hat, CYL, 0x26213a, [0, 0, 0], [0.64, 0.06, 0.64], null, 0.04);
      part(hat, CYL, 0x26213a, [0, 0.45, 0], [0.42, 0.85, 0.42], null, 0.04);
      part(hat, CYL, 0xc0283a, [0, 0.12, 0], [0.43, 0.15, 0.43]);
      part(hat, BOX, 0xf5c542, [0, 0.12, 0.42], [0.16, 0.12, 0.04]);
      // monocle on his right eye (-x)
      const eR = eyes[1].g;
      const mono = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.04, 8, 28), toon(0xf5c542));
      mono.position.z = 0.15; addOutline(mono, 0.015); eR.add(mono);
      const glass = new THREE.Mesh(CIRC, basic(0xbfe6ff, { transparent: true, opacity: 0.28, depthWrite: false }));
      glass.scale.setScalar(0.28); glass.position.z = 0.16; eR.add(glass);
      // medal
      for (const sx of [1, -1]) part(bod, BOX, 0xc0283a, [0.17 * sx, 2.25, 1.33], [0.14, 0.55, 0.04], [0.35, 0, -0.45 * sx]);
      const medal = part(bod, CYL, 0xf5c542, [0, 1.95, 1.46], [0.27, 0.07, 0.27], [Math.PI / 2 - 0.3, 0, 0], 0.03);
      part(bod, CYL_LO, 0xffe08a, [0, 1.96, 1.5], [0.16, 0.03, 0.16], [Math.PI / 2 - 0.3, 0, 0]);
    }
    if (def.id === 'dash') {
      for (let i = 0; i < 4; i++) {
        part(head, CONE, 0xffb020, [(i - 1.5) * 0.17, 0.66 + (i % 2) * 0.05, -0.05 - i * 0.05], [0.13, 0.62, 0.13], [-1.05, 0, (i - 1.5) * 0.22], 0.03);
      }
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.065, 8, 32), toon(0x2b2b3a));
      strap.rotation.set(Math.PI / 2 - 0.3, 0, 0); strap.position.y = 0.36; head.add(strap);
      for (const sx of [1, -1]) {
        const lens = part(head, CYL, 0, [sx * 0.24, 0.56, 0.6], [0.18, 0.1, 0.18], [0.75, 0, 0], 0.03, basic(0x6fe6ff));
        part(head, new THREE.TorusGeometry(0.19, 0.045, 6, 18), 0xff8a1f, [sx * 0.24, 0.585, 0.635], null, [0.75 - Math.PI / 2, 0, 0]);
      }
      const scarf = part(bod, new THREE.TorusGeometry(0.72, 0.17, 8, 24), 0xff2d55, [0, 2.5, 0.68], null, [Math.PI / 2 + 0.25, 0, 0], 0.04);
      const tails = [];
      for (const sx of [1, -1]) {
        const tg = new THREE.Group(); tg.position.set(0.2 * sx, 2.55, 0.05); bod.add(tg);
        part(tg, BOX, 0xff2d55, [0, 0, -0.75], [0.32, 0.07, 1.5], null, 0.03);
        tails.push(tg);
      }
      extras.scarfTails = tails;
    }
    if (def.id === 'granny') {
      part(head, SPH, 0xf5f0f8, [0, 0.66, -0.3], [0.38, 0.34, 0.38], null, 0.04);
      for (const sx of [1, -1]) {
        part(head, CYL_LO, 0xd8a24a, [0, 0.72, -0.32], [0.03, 1.05, 0.03], [0.3, 0, sx * 0.85]);
        part(head, SPH_LO, 0xff6fa5, [sx * 0.4, 1.0, -0.22], 0.07);
      }
      const gl = basic(0xffffff, { transparent: true, opacity: 0.18, depthWrite: false });
      for (const e of eyes) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 28), toon(0xb8862b));
        ring.position.z = 0.12; addOutline(ring, 0.012); e.g.add(ring);
        const lens = new THREE.Mesh(CIRC, gl); lens.scale.setScalar(0.26); lens.position.z = 0.13; e.g.add(lens);
      }
      part(head, BOX, 0xb8862b, [0, 0.22, 0.84], [0.22, 0.04, 0.04]);
      part(bod, new THREE.TorusGeometry(0.78, 0.24, 8, 24), 0x5f9e5a, [0, 2.45, 0.62], null, [Math.PI / 2 + 0.25, 0, 0], 0.045);
      part(bod, CONE, 0x5f9e5a, [0, 2.05, -0.55], [0.9, 1.0, 0.25], [Math.PI + 0.45, 0, 0], 0.04);
      for (let i = 0; i < 9; i++) {
        const a = -0.9 + 1.8 * i / 8;
        part(bod, SPH_LO, 0xfdf8f0, [Math.sin(a) * 0.55, 2.05 - Math.cos(a) * 0.25 + 0.1, 1.4 + Math.cos(a) * 0.04], 0.075);
      }
    }
    if (def.id === 'tom') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.79, 0.1, 8, 32), toon(0x3fae5a));
      band.rotation.set(Math.PI / 2 - 0.22, 0, 0); band.position.y = 0.3; addOutline(band, 0.03); head.add(band);
      for (const sx of [1, -1]) part(head, BOX, 0x3fae5a, [sx * 0.12, 0.32, -0.95], [0.12, 0.06, 0.45], [0.5, sx * 0.4, 0], 0.025);
      part(head, CYL_LO, 0x4e8f3a, [0, 0.86, 0], [0.03, 0.3, 0.03]);
      for (const sx of [1, -1]) part(head, SPH_LO, 0x6cc04a, [sx * 0.14, 1.0, 0], [0.18, 0.05, 0.1], [0, 0, sx * 0.5], 0.025);
      const drop = new THREE.Group(); drop.position.set(0.78, 0.42, 0.3); head.add(drop);
      const dm = basic(0x9fe0ff);
      part(drop, SPH, 0, [0, 0, 0], 0.13, null, 0.02, dm);
      part(drop, CONE, 0, [0, 0.16, 0], [0.12, 0.22, 0.12], null, 0.02, dm);
      part(drop, SPH_LO, 0, [-0.04, 0.03, 0.09], 0.035, null, 0, basic(0xffffff));
      extras.sweat = drop;
      const sign = new THREE.Group(); sign.position.set(0.55, 2.4, -0.95); sign.rotation.set(-0.35, 0, -0.18); bod.add(sign);
      part(sign, CYL_LO, 0x9a6a3a, [0, 0.9, 0], [0.05, 1.9, 0.05], null, 0.02);
      const sm = basic(0xffffff, { map: tex('notfood') });
      const sp1 = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), sm); sp1.position.set(0, 1.85, -0.03); sp1.rotation.y = Math.PI; sign.add(sp1);
      const sp2 = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), sm); sp2.position.set(0, 1.85, 0.03); sign.add(sp2);
      extras.sign = sign;
    }

    return { root, bod, head, tail, wings, legs, eyes, extras, def, phase: Math.random() * 6, lean: 0, spin: 0, tailK: 1 };
  }

  function animateTurkey(m, dt, speed, steer, f = {}) {
    const run = Math.min(1, Math.abs(speed) / 14);
    m.phase += dt * (3 + Math.abs(speed) * 0.33);
    const s = Math.sin(m.phase), c = Math.cos(m.phase);
    m.legs[0].rotation.x = s * 0.95 * run; m.legs[1].rotation.x = -s * 0.95 * run;
    const breathe = Math.sin(m.phase * 0.5) * 0.03 * (1 - run);
    m.bod.position.y = Math.abs(c) * 0.2 * run + breathe + (f.hop || 0);
    m.lean += (-steer * 0.2 * run - m.lean) * Math.min(1, dt * 8);
    m.bod.rotation.z = m.lean;
    m.bod.rotation.x = 0.14 * run + (f.lookUp ? -0.2 : 0);
    m.head.position.z = 0.85 + Math.sin(m.phase * 2) * 0.07 * run;
    m.head.rotation.y = f.headTurn || 0;
    const flap = f.boost ? Math.abs(Math.sin(m.phase * 2.5)) * 1.1 : (f.flap ? Math.abs(Math.sin(m.phase * 2)) * 0.9 : Math.abs(s) * 0.12 * run);
    m.wings[0].rotation.z = 0.05 + flap; m.wings[1].rotation.z = -0.05 - flap;
    const tk = f.happy ? 1.18 : (f.scared ? 0.82 : 1);
    m.tailK += (tk - m.tailK) * Math.min(1, dt * 6);
    m.tail.scale.set(m.tailK, m.tailK, 1);
    m.tail.rotation.x = -0.32 - 0.12 * run;
    if (m.extras.scarfTails) m.extras.scarfTails.forEach((t, i) => { t.rotation.x = -0.15 - run * 0.35 + Math.sin(m.phase * 3 + i) * 0.18 * (0.3 + run); t.rotation.y = (i ? -1 : 1) * (0.25 + Math.sin(m.phase * 2.3 + i) * 0.1); });
    if (m.extras.sweat) { m.extras.sweat.position.y = 0.42 + Math.sin(m.phase * 1.5) * 0.06; m.extras.sweat.visible = true; }
    if (m.extras.sign) m.extras.sign.rotation.z = -0.18 + Math.sin(m.phase) * 0.12 * run;
    if (m.def.id === 'tom') for (const e of m.eyes) if (e.pupil) { e.pupil.position.x = (Math.random() - 0.5) * 0.012; }
    if (m.def.id === 'granny' && f.surprised !== undefined) { }
  }

  // ============================================================
  // SKY / CLOUDS / PARTICLES / SPRITES
  // ============================================================
  function makeSky(top, bottom, radius = 1400) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { top: { value: col(top) }, bottom: { value: col(bottom) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.12,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, pow(h,0.8)),1.0); }',
      side: THREE.BackSide, depthWrite: false, fog: false
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat);
    m.renderOrder = -10; m.frustumCulled = false;
    return m;
  }
  function makeCloud(r, color = 0xffffff, th = 0.9) {
    const g = new THREE.Group();
    const n = 4 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const s = 10 + r() * 12;
      part(g, SPH_LO, color, [(i - n / 2) * 12 + r() * 6, r() * 6, r() * 8], [s, s * 0.7, s * 0.8], null, th);
    }
    return g;
  }
  function glowSprite(color, size, opacity = 0.9) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('glow'), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    s.scale.set(size, size, 1);
    return s;
  }
  function textSprite(text, color, w = 2.4, h = 1.2) {
    const t = canvasTex(256, 128, (g, cw, ch) => {
      g.font = '900 78px "Mochiy Pop One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 16; g.strokeStyle = '#2b1838'; g.strokeText(text, cw / 2, ch / 2 + 4);
      g.fillStyle = color; g.fillText(text, cw / 2, ch / 2 + 4);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    s.scale.set(w, h, 1); s.renderOrder = 20;
    return s;
  }

  class Particles {
    constructor(max = 700, additive = false) {
      this.max = max; this.n = 0;
      this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
      this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max);
      this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
      g.setDrawRange(0, 0);
      this.mat = new THREE.ShaderMaterial({
        uniforms: { scale: { value: 500 } },
        vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
          void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; float e = smoothstep(0.5, ${additive ? '0.0' : '0.38'}, r); gl_FragColor = vec4(vC, vA * e); }`,
        transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
      });
      this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
      this.geo = g;
    }
    emit(x, y, z, vx, vy, vz, color, size, life, grav = -9, drag = 1.5) {
      if (this.n >= this.max) return;
      const i = this.n++;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
      const c = col(color); this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
      this.size[i] = size; this.life[i] = life; this.maxLife[i] = life; this.alpha[i] = 1; this.grav[i] = grav; this.drag[i] = drag;
    }
    burst(x, y, z, n, colors, speed, size, life, up = 4, grav = -9) {
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.6);
        this.emit(x, y, z, Math.cos(a) * s, up * (0.5 + Math.random()), Math.sin(a) * s, colors[(Math.random() * colors.length) | 0], size * (0.6 + Math.random() * 0.6), life * (0.6 + Math.random() * 0.6), grav);
      }
    }
    update(dt) {
      let j = 0;
      for (let i = 0; i < this.n; i++) {
        this.life[i] -= dt;
        if (this.life[i] <= 0) continue;
        if (j !== i) {
          for (let k = 0; k < 3; k++) { this.pos[j * 3 + k] = this.pos[i * 3 + k]; this.vel[j * 3 + k] = this.vel[i * 3 + k]; this.col[j * 3 + k] = this.col[i * 3 + k]; }
          this.size[j] = this.size[i]; this.life[j] = this.life[i]; this.maxLife[j] = this.maxLife[i]; this.grav[j] = this.grav[i]; this.drag[j] = this.drag[i];
        }
        const dk = Math.exp(-this.drag[j] * dt);
        this.vel[j * 3] *= dk; this.vel[j * 3 + 2] *= dk; this.vel[j * 3 + 1] = this.vel[j * 3 + 1] * dk + this.grav[j] * dt;
        this.pos[j * 3] += this.vel[j * 3] * dt; this.pos[j * 3 + 1] += this.vel[j * 3 + 1] * dt; this.pos[j * 3 + 2] += this.vel[j * 3 + 2] * dt;
        if (this.pos[j * 3 + 1] < 0.1) { this.pos[j * 3 + 1] = 0.1; this.vel[j * 3 + 1] *= -0.3; }
        const lr = this.life[j] / this.maxLife[j];
        this.alpha[j] = Math.min(1, lr * 3);
        j++;
      }
      this.n = j;
      this.geo.setDrawRange(0, this.n);
      for (const k of ['position', 'color', 'size', 'alpha']) this.geo.attributes[k].needsUpdate = true;
    }
    clear() { this.n = 0; this.geo.setDrawRange(0, 0); }
  }

  // ============================================================
  // TRACK DATA (centerline sampling + queries)
  // ============================================================
  function trackData(def) {
    const N = 1200;
    const pts = def.points.map(p => new V3(p[0] * def.scale, 0, p[1] * def.scale));
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    const L = curve.getLength();
    const S = curve.getSpacedPoints(N);
    const td = {
      def, N, L, sp: L / N, hw: def.hw, offW: 5,
      px: new Float32Array(N), pz: new Float32Array(N), tx: new Float32Array(N), tz: new Float32Array(N),
      lx: new Float32Array(N), lz: new Float32Array(N), R: new Float32Array(N)
    };
    for (let i = 0; i < N; i++) { td.px[i] = S[i].x; td.pz[i] = S[i].z; }
    for (let i = 0; i < N; i++) {
      const a = (i + 1) % N, b = (i - 1 + N) % N;
      let x = td.px[a] - td.px[b], z = td.pz[a] - td.pz[b]; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
      td.tx[i] = x; td.tz[i] = z; td.lx[i] = z; td.lz[i] = -x;
    }
    for (let i = 0; i < N; i++) {
      const a = (i - 6 + N) % N, c = (i + 6) % N;
      const t1 = Math.atan2(td.tz[a], td.tx[a]), t2 = Math.atan2(td.tz[c], td.tx[c]);
      let da = Math.abs(t2 - t1); if (da > Math.PI) da = 2 * Math.PI - da;
      td.R[i] = Math.min(999, (12 * td.sp) / Math.max(da, 1e-4));
    }
    td.wrap = i => ((i % N) + N) % N;
    td.idxAtT = t => td.wrap(Math.round(t * N));
    td.posAt = (i, off = 0) => { i = td.wrap(i); return [td.px[i] + td.lx[i] * off, td.pz[i] + td.lz[i] * off]; };
    td.heading = i => { i = td.wrap(i); return Math.atan2(td.tx[i], td.tz[i]); };
    td.nearest = (x, z, guess, win = 40) => {
      let best = -1, bd = 1e18;
      if (guess == null || guess < 0) {
        for (let i = 0; i < N; i += 4) { const d = (x - td.px[i]) ** 2 + (z - td.pz[i]) ** 2; if (d < bd) { bd = d; best = i; } }
        guess = best; win = 6;
      }
      for (let k = -win; k <= win; k++) {
        const i = td.wrap(guess + k);
        const d = (x - td.px[i]) ** 2 + (z - td.pz[i]) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    };
    td.lateral = (i, x, z) => (x - td.px[i]) * td.lx[i] + (z - td.pz[i]) * td.lz[i];
    td.along = (i, x, z) => (x - td.px[i]) * td.tx[i] + (z - td.pz[i]) * td.tz[i];
    td.distTo = (x, z) => { let bd = 1e18; for (let i = 0; i < N; i += 3) { const d = (x - td.px[i]) ** 2 + (z - td.pz[i]) ** 2; if (d < bd) bd = d; } return Math.sqrt(bd); };
    td.isFree = (x, z, clear) => td.distTo(x, z) > td.hw + td.offW + clear;
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    for (let i = 0; i < N; i++) { minx = Math.min(minx, td.px[i]); maxx = Math.max(maxx, td.px[i]); minz = Math.min(minz, td.pz[i]); maxz = Math.max(maxz, td.pz[i]); }
    td.bounds = { minx, maxx, minz, maxz, cx: (minx + maxx) / 2, cz: (minz + maxz) / 2 };
    return td;
  }

  function ribbon(td, offA, offB, y, vLen, mat, extend = 0) {
    const N = td.N, cnt = N + 1;
    const pos = new Float32Array(cnt * 2 * 3), uv = new Float32Array(cnt * 2 * 2), nor = new Float32Array(cnt * 2 * 3);
    for (let i = 0; i <= N; i++) {
      const j = i % N;
      pos.set([td.px[j] + td.lx[j] * offA, y, td.pz[j] + td.lz[j] * offA, td.px[j] + td.lx[j] * offB, y, td.pz[j] + td.lz[j] * offB], i * 6);
      const v = i * td.sp / vLen; uv.set([0, v, 1, v], i * 4);
      nor.set([0, 1, 0, 0, 1, 0], i * 6);
    }
    const idx = [];
    for (let i = 0; i < N; i++) { const a = 2 * i, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false;
    return m;
  }
  function wallRibbon(td, off, h, uLen, mat) {
    const N = td.N, cnt = N + 1;
    const pos = new Float32Array(cnt * 2 * 3), uv = new Float32Array(cnt * 2 * 2), nor = new Float32Array(cnt * 2 * 3);
    const sg = -Math.sign(off);
    for (let i = 0; i <= N; i++) {
      const j = i % N, x = td.px[j] + td.lx[j] * off, z = td.pz[j] + td.lz[j] * off;
      pos.set([x, 0, z, x, h, z], i * 6);
      const u = i * td.sp / uLen; uv.set([u, 0, u, 1], i * 4);
      nor.set([td.lx[j] * sg, 0, td.lz[j] * sg, td.lx[j] * sg, 0.3, td.lz[j] * sg], i * 6);
    }
    const idx = [];
    for (let i = 0; i < N; i++) { const a = 2 * i, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false;
    return m;
  }

  const THEMES = {
    farm: { sky: ['#4fb0ff', '#fff1d2'], fog: [0xf3e8d0, 240, 820], hemi: [0xffffff, 0xb09a60, 0.57], dir: [0xfff0d0, 0.55], road: 'road_farm', roadLen: 18, kerb: ['#fff4d6', '#c9572c'], ground: 'grass', groundRep: 22, wall: 'fence', wallH: 1.9, wallLen: 7, arch: [0xc9572c, 0xffcc3d] },
    kitchen: { sky: ['#f7d9a8', '#fff1dd'], fog: [0xfbe8cc, 260, 900], hemi: [0xfff6e8, 0xd8b088, 0.58], dir: [0xffe6c0, 0.48], road: 'road_kitchen', roadLen: 17, kerb: ['#ffffff', '#d6343f'], ground: 'counter', groundRep: 60, wall: 'breadsticks', wallH: 1.6, wallLen: 6, arch: [0x7fb0c4, 0xf7f1e6] },
    parade: { sky: ['#6cc2ff', '#ffe7ef'], fog: [0xf4e6ee, 260, 900], hemi: [0xffffff, 0x9a98ac, 0.58], dir: [0xffffff, 0.55], road: 'road_parade', roadLen: 14, kerb: ['#ffffff', '#e4412f'], ground: 'sidewalk', groundRep: 12, wall: 'barricade', wallH: 1.7, wallLen: 7, arch: [0x2f6fd6, 0xffcc3d] },
    pumpkin: { sky: ['#160f3a', '#ff8a5c'], fog: [0x2c1f48, 35, 240], hemi: [0x7a6ac0, 0x20142a, 0.42], dir: [0xa8b8ff, 0.42], road: 'road_pumpkin', roadLen: 16, kerb: ['#ff8a1f', '#2b1838'], ground: 'duskgrass', groundRep: 22, wall: 'picket', wallH: 1.8, wallLen: 6, arch: [0x5b2a6e, 0xff8a1f] }
  };

  function kerbTex(a, b) {
    return canvasTex(16, 64, (g) => { g.fillStyle = a; g.fillRect(0, 0, 16, 32); g.fillStyle = b; g.fillRect(0, 32, 16, 32); }, true);
  }

  // ============================================================
  // BUILD A TRACK SCENE
  // ============================================================
  function buildTrack(def) {
    const td = trackData(def);
    const th = THEMES[def.id];
    const scene = new THREE.Scene();
    const anim = [];
    const r = rng(def.id.length * 7919 + 3);
    scene.fog = new THREE.Fog(th.fog[0], th.fog[1], th.fog[2]);
    scene.add(makeSky(th.sky[0], th.sky[1]));
    const hemi = new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]); scene.add(hemi);
    const dir = new THREE.DirectionalLight(th.dir[0], th.dir[1]); dir.position.set(120, 220, 90); scene.add(dir);

    // ground
    const gt = tex(th.ground); gt.repeat.set(th.groundRep, th.groundRep);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), toon(0xffffff, { map: gt }));
    ground.position.set(td.bounds.cx, 0, td.bounds.cz); scene.add(ground);

    // road + kerbs + walls
    const road = ribbon(td, td.hw, -td.hw, 0.03, th.roadLen, toon(0xffffff, { map: tex(th.road) })); scene.add(road);
    const kt = kerbTex(th.kerb[0], th.kerb[1]);
    const kmat = toon(0xffffff, { map: kt });
    scene.add(ribbon(td, td.hw + 1.3, td.hw, 0.05, 6, kmat));
    scene.add(ribbon(td, -td.hw, -td.hw - 1.3, 0.05, 6, kmat));
    const wt = tex(th.wall); wt.wrapS = THREE.RepeatWrapping;
    const wmat = toon(0xffffff, { map: wt, alphaTest: 0.5, side: THREE.DoubleSide });
    const wo = td.hw + td.offW;
    scene.add(wallRibbon(td, wo, th.wallH, th.wallLen, wmat));
    scene.add(wallRibbon(td, -wo, th.wallH, th.wallLen, wmat));

    // start line + arch
    const h0 = td.heading(0);
    const sl = new THREE.Mesh(new THREE.PlaneGeometry(td.hw * 2, 3.2).rotateX(-Math.PI / 2), basic(0xffffff, { map: tex('checker') }));
    sl.position.set(td.px[0], 0.07, td.pz[0]); sl.rotation.y = h0; scene.add(sl);
    const arch = new THREE.Group(); arch.position.set(td.px[0], 0, td.pz[0]); arch.rotation.y = h0; scene.add(arch);
    for (const sx of [1, -1]) {
      part(arch, CYL, th.arch[0], [sx * (td.hw + 2.6), 5.5, 0], [0.9, 11, 0.9], null, 0.12);
      part(arch, SPH, th.arch[1], [sx * (td.hw + 2.6), 11.3, 0], 1.3, null, 0.12);
    }
    part(arch, BOX, th.arch[0], [0, 10, 0], [td.hw * 2 + 6.5, 3.2, 0.8], null, 0.12);
    const bm = basic(0xffffff, { map: tex('banner') });
    for (const z of [0.42, -0.42]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(td.hw * 2 + 5.5, 2.6), bm);
      p.position.set(0, 10, z); if (z < 0) p.rotation.y = Math.PI; arch.add(p);
    }

    const ctx = { scene, td, r, anim, th, lights: [] };
    DECOR[def.id](ctx);
    return { scene, td, anim, hemi, dir, lights: ctx.lights, ambient: ctx.ambient };
  }

  // ---- decor helpers ----
  function findSpot(td, r, cx, cz, clear, maxR = 300) {
    for (let k = 0; k < 400; k++) {
      const rad = (k / 400) * maxR, a = r() * Math.PI * 2;
      const x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad;
      if (td.isFree(x, z, clear)) return [x, z];
    }
    return null;
  }
  function scatter(td, r, n, clear, region, extraOk) {
    const out = []; const b = td.bounds;
    const R = region || 320;
    for (let k = 0; k < n * 8 && out.length < n; k++) {
      const x = b.cx + (r() * 2 - 1) * R, z = b.cz + (r() * 2 - 1) * R;
      if (!td.isFree(x, z, clear)) continue;
      if (extraOk && !extraOk(x, z)) continue;
      out.push([x, z]);
    }
    return out;
  }
  function ringPlace(td, r, n, rmin, rmax) {
    const b = td.bounds, out = [];
    for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, d = rmin + r() * (rmax - rmin); out.push([b.cx + Math.cos(a) * d, b.cz + Math.sin(a) * d]); }
    return out;
  }
  function addTrees(ctx, n, palette, region, avoid) {
    const { scene, td, r } = ctx;
    const spots = scatter(td, r, n, 5, region, avoid);
    const tm = [], fm = [], fc = [];
    for (const [x, z] of spots) {
      const s = 0.8 + r() * 0.7;
      tm.push(M4(x, 3 * s, z, 0.9 * s, 6 * s, 0.9 * s));
      fm.push(M4(x, 8 * s, z, 4.5 * s, 4.2 * s, 4.5 * s));
      fc.push(palette[(r() * palette.length) | 0]);
      fm.push(M4(x + 1.5 * s, 10.5 * s, z - 0.8 * s, 3 * s, 2.8 * s, 3 * s));
      fc.push(palette[(r() * palette.length) | 0]);
    }
    instanced(scene, CYL_LO, toon(0x6b4226), tm, null, 0.07);
    instanced(scene, SPH_LO, toon(0xffffff), fm, fc, 0.045);
    return spots;
  }
  function addClouds(ctx, n, color = 0xffffff) {
    const { scene, r, td } = ctx;
    for (const [x, z] of ringPlace(td, r, n, 300, 800)) {
      const c = makeCloud(r, color, 0.8); c.position.set(x, 130 + r() * 80, z); c.rotation.y = r() * 6; scene.add(c);
    }
  }
  function hills(ctx, colors) {
    const { scene, r, td } = ctx;
    const mats = [], cs = [];
    for (const [x, z] of ringPlace(td, r, 14, 560, 760)) { const s = 90 + r() * 90; mats.push(M4(x, -s * 0.35, z, s * 1.4, s * 0.8, s)); cs.push(colors[(r() * colors.length) | 0]); }
    instanced(scene, SPH_LO, toon(0xffffff), mats, cs, 0.006);
  }

  const DECOR = {
    farm(ctx) {
      const { scene, td, r, anim } = ctx;
      // barn + silo in infield
      const b = td.bounds;
      const bs = findSpot(td, r, b.cx, b.cz + 10, 22, 120) || [b.cx, b.cz];
      const barn = new THREE.Group(); barn.position.set(bs[0], 0, bs[1]); barn.rotation.y = 0.4; scene.add(barn);
      part(barn, BOX, 0xd23b2f, [0, 7, 0], [24, 14, 30], null, 0.35);
      part(barn, PRISM, 0x7a2e2a, [0, 17.5, 0], [15, 7, 31.5], null, 0.35);
      part(barn, BOX, 0xfff4e6, [0, 5, 15.1], [10, 10, 0.4], null, 0.15);
      part(barn, BOX, 0xd23b2f, [0, 5, 15.3], [8.6, 8.6, 0.4]);
      for (const s of [1, -1]) part(barn, BOX, 0xfff4e6, [0, 5, 15.5], [0.8, 12, 0.3], [0, 0, s * 0.78]);
      part(barn, BOX, 0xfff4e6, [0, 15, 15.1], [5, 4, 0.4], null, 0.12);
      part(barn, BOX, 0x3a2418, [0, 15, 15.3], [3.8, 3, 0.3]);
      const ss = findSpot(td, r, bs[0] + 26, bs[1] - 6, 8, 60);
      if (ss) {
        part(scene, CYL, 0xe1d8c4, [ss[0], 13, ss[1]], [5.5, 26, 5.5], null, 0.3);
        part(scene, SPH, 0xb8443a, [ss[0], 26, ss[1]], [5.6, 4.5, 5.6], null, 0.3);
        for (let k = 0; k < 4; k++) part(scene, CYL, 0x9b9282, [ss[0], 5 + k * 6, ss[1]], [5.6, 0.4, 5.6]);
      }
      // windmill outside the track
      const wm = findSpot(td, r, b.maxx + 40, b.cz - 60, 10, 120);
      if (wm) {
        const g = new THREE.Group(); g.position.set(wm[0], 0, wm[1]); g.rotation.y = -1.2; scene.add(g);
        part(g, new THREE.CylinderGeometry(1.4, 2.8, 26, 8), 0xf1ead8, [0, 13, 0], null, null, 0.25);
        part(g, CONE, 0xc9572c, [0, 27.5, 0], [3.2, 4, 3.2], null, 0.25);
        const blades = new THREE.Group(); blades.position.set(0, 25, 2.6); g.add(blades);
        for (let i = 0; i < 4; i++) part(blades, BOX, 0xfff4e6, [0, 0, 0], [1.6, 22, 0.3], [0, 0, i * Math.PI / 2], 0.15).position.set(0, 0, 0);
        part(blades, SPH_LO, 0xc9572c, [0, 0, 0.3], 1.1, null, 0.1);
        anim.push(dt => { blades.rotation.z += dt * 0.9; });
      }
      // cornfield
      const cf = findSpot(td, r, b.minx - 30, b.cz + 40, 26, 160);
      if (cf) {
        const mats = [], cs = [];
        for (let x = -22; x <= 22; x += 3.2) for (let z = -22; z <= 22; z += 3.2) {
          const X = cf[0] + x + r() * 1.2, Z = cf[1] + z + r() * 1.2;
          if (!td.isFree(X, Z, 1.5)) continue;
          const h = 5 + r() * 2.5; mats.push(M4(X, h / 2, Z, 0.6, h, 0.6, r() * 3)); cs.push(r() < 0.5 ? '#d8b84a' : '#a8b03e');
        }
        instanced(scene, CONE, toon(0xffffff), mats, cs, 0.08);
        const sc = new THREE.Group(); sc.position.set(cf[0] + 26, 0, cf[1]); scene.add(sc);
        part(sc, CYL_LO, 0x8a5a2b, [0, 3.5, 0], [0.25, 7, 0.25], null, 0.06);
        part(sc, BOX, 0x8a5a2b, [0, 5.2, 0], [5, 0.35, 0.35], null, 0.06);
        part(sc, BOX, 0x4a7fc0, [0, 4.6, 0], [1.6, 2.2, 0.9], null, 0.08);
        part(sc, SPH, 0xf1d9a0, [0, 6.4, 0], 0.9, null, 0.08);
        part(sc, CONE, 0xc99a35, [0, 7.6, 0], [1.4, 1.2, 1.4], null, 0.08);
      }
      addTrees(ctx, 90, ['#e8742a', '#d9452b', '#f2b134', '#c9561f', '#b3c444'], 360, (x, z) => Math.hypot(x - bs[0], z - bs[1]) > 28);
      // round hay bales + pumpkins as decor
      const hb = scatter(td, r, 24, 3, 300).map(([x, z]) => M4(x, 1.6, z, 2.2, 3, 2.2, r() * 3, 0, Math.PI / 2));
      instanced(scene, CYL, toon(0xffffff, { map: tex('straw') }), hb, null, 0.08);
      const pk = scatter(td, r, 40, 1.5, 300).map(([x, z]) => { const s = 0.8 + r() * 0.9; return M4(x, 0.75 * s, z, s, s, s, r() * 3); });
      instanced(scene, PUMPKIN_LO, toon(0xf07d1a), pk, null, 0.05);
      hills(ctx, ['#a6c25a', '#c9b45a', '#9db44e', '#d6a24a']);
      addClouds(ctx, 16);
      const sun = glowSprite(0xfff2b0, 220, 0.85); sun.position.set(td.bounds.cx + 500, 360, td.bounds.cz - 700); scene.add(sun);
    },

    kitchen(ctx) {
      const { scene, td, r, anim } = ctx;
      const b = td.bounds;
      // room shell
      const RW = 470;
      const wallMat = toon(0xf6dcb0);
      const tileT = tex('tiles').clone(); tileT.needsUpdate = true; tileT.repeat.set(30, 3);
      const tileMat = toon(0xffffff, { map: tileT });
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2;
        const g = new THREE.Group(); g.position.set(b.cx + Math.sin(a) * RW, 0, b.cz + Math.cos(a) * RW); g.rotation.y = a + Math.PI; scene.add(g);
        part(g, BOX, 0, [0, 60, 0], [RW * 2, 60, 4], null, 0, tileMat);
        part(g, BOX, 0, [0, 260, 4], [RW * 2, 340, 4], null, 0, wallMat);
        for (let i = -3; i <= 3; i++) {
          part(g, BOX, 0xb9774a, [i * 120, 260, -26], [110, 90, 50], null, 0.6);
          part(g, BOX, 0xcf8d5c, [i * 120 - 27, 260, -51.5], [48, 76, 2]);
          part(g, BOX, 0xcf8d5c, [i * 120 + 27, 260, -51.5], [48, 76, 2]);
          part(g, SPH_LO, 0xf5c542, [i * 120 - 5, 240, -53], 2.2);
          part(g, SPH_LO, 0xf5c542, [i * 120 + 5, 240, -53], 2.2);
        }
        if (k === 0) {
          const w = new THREE.Mesh(new THREE.PlaneGeometry(220, 150), basic(0xffffff, { map: tex('window_view'), fog: false }));
          w.position.set(0, 150, -3); w.rotation.y = Math.PI; g.add(w);
          part(g, BOX, 0xffffff, [0, 150, -4], [232, 8, 6], null, 0.4);
          part(g, BOX, 0xffffff, [0, 150, -4], [8, 160, 6], null, 0.4);
          part(g, BOX, 0xffffff, [0, 228, -4], [236, 8, 6], null, 0.4);
          part(g, BOX, 0xffffff, [0, 72, -4], [236, 8, 6], null, 0.4);
        }
      }
      // pendant lamps
      for (const [dx, dz] of [[-120, -60], [120, 60], [0, 0]]) {
        const x = b.cx + dx, z = b.cz + dz;
        part(scene, CYL_LO, 0x2b1838, [x, 300, z], [0.6, 160, 0.6]);
        part(scene, CONE, 0x3a8d7a, [x, 215, z], [26, 18, 26], null, 0.6);
        const bulb = part(scene, SPH, 0, [x, 205, z], 7, null, 0, basic(0xfff2c4));
        const gl = glowSprite(0xffe2a0, 80, 0.5); gl.position.set(x, 200, z); scene.add(gl);
      }
      // giant objects on the counter
      const objs = [
        ['pie', 36], ['bowl', 38], ['plates', 36], ['can', 22], ['shakers', 18], ['gravyboat', 30], ['rollingpin', 30],
        ['apple', 14], ['apple', 14], ['corn', 22], ['book', 40], ['spoon', 26], ['cupcake', 14], ['butter', 20], ['pie2', 30]
      ];
      const placed = [];
      for (const [type, rad] of objs) {
        let spot = null;
        for (let k = 0; k < 120 && !spot; k++) {
          const x = b.cx + (r() * 2 - 1) * 330, z = b.cz + (r() * 2 - 1) * 330;
          if (!td.isFree(x, z, rad + 4)) continue;
          if (placed.some(p => Math.hypot(p[0] - x, p[1] - z) < p[2] + rad + 6)) continue;
          spot = [x, z, rad];
        }
        if (!spot) continue;
        placed.push(spot);
        const g = new THREE.Group(); g.position.set(spot[0], 0, spot[1]); g.rotation.y = r() * 6.28; scene.add(g);
        KITCHEN_OBJ[type](g, rad);
      }
      // crumbs
      const cr = scatter(td, r, 120, 0.5, 300).map(([x, z]) => M4(x, 0.3, z, 0.6 + r(), 0.5, 0.6 + r(), r() * 3));
      instanced(scene, BOX, toon(0xd9a65a), cr, null, 0.04);
    },

    parade(ctx) {
      const { scene, td, r, anim } = ctx;
      const b = td.bounds;
      // buildings lining the streets
      const bm = [], bc = [], rm = [], placed = [];
      const pal = ['#e8836b', '#f2d4a2', '#7fc3c9', '#c9a2d9', '#f7b05b', '#a3c96b', '#e7e1d6', '#f29fb5'];
      const tryB = (x, z, w, d, h, rot) => {
        const rad = Math.hypot(w, d) / 2;
        if (!td.isFree(x, z, rad + 3)) return;
        if (placed.some(p => Math.hypot(p[0] - x, p[1] - z) < p[2] + rad - 2)) return;
        placed.push([x, z, rad]);
        bm.push(M4(x, h / 2, z, w, h, d, rot)); bc.push(pal[(r() * pal.length) | 0]);
        rm.push(M4(x, h + 0.8, z, w + 1.5, 1.6, d + 1.5, rot));
      };
      for (let i = 0; i < td.N; i += 14) {
        for (const sd of [1, -1]) {
          const w = 18 + r() * 14, d = 16 + r() * 12, h = 26 + r() * 60;
          const off = sd * (td.hw + td.offW + 9 + d / 2 + r() * 6);
          const [x, z] = td.posAt(i, off);
          tryB(x, z, w, d, h, td.heading(i));
        }
      }
      for (const [x, z] of scatter(td, r, 60, 25, 420)) tryB(x, z, 20 + r() * 20, 20 + r() * 20, 30 + r() * 80, r() * 3);
      const winT = tex('windows');
      instanced(scene, BOX, toon(0xffffff, { map: winT }), bm, bc, 0.012);
      instanced(scene, BOX, toon(0x8a6f7a), rm, null, 0.02);
      // crowd behind barriers
      const cm = [], cc = [], hm = [], hc = [], crowd = [];
      const shirts = ['#e4412f', '#ffcc3d', '#3a8dde', '#5fbf5a', '#a77bd6', '#ff8a1f', '#ffffff', '#f29fb5'];
      const skins = ['#f6d3b3', '#e0b08a', '#c68a5c', '#8d5a3b', '#f1c9a5'];
      for (let i = 0; i < td.N; i += 2) {
        for (const sd of [1, -1]) {
          if (r() < 0.35) continue;
          const off = sd * (td.hw + td.offW + 2.2 + r() * 4.5);
          const [x, z] = td.posAt(i, off);
          if (!td.isFree(x, z, 1.2)) continue;
          const s = 0.85 + r() * 0.35;
          crowd.push({ x, z, s, ph: r() * 6.28, sp: 4 + r() * 5 });
          cc.push(shirts[(r() * shirts.length) | 0]); hc.push(skins[(r() * skins.length) | 0]);
          cm.push(M4(x, 1.2 * s, z, 0.8 * s, 2.4 * s, 0.8 * s)); hm.push(M4(x, 2.9 * s, z, 0.62 * s, 0.62 * s, 0.62 * s));
        }
      }
      const bodies = instanced(scene, CYL_LO, toon(0xffffff), cm, cc, 0.06);
      const heads = instanced(scene, SPH_LO, toon(0xffffff), hm, hc, 0.05);
      let ct = 0; const tm = new THREE.Matrix4(), pv = new V3(), qv = new THREE.Quaternion(), sv = new V3();
      anim.push(dt => {
        ct += dt;
        for (let k = 0; k < crowd.length; k++) {
          const c = crowd[k], j = Math.max(0, Math.sin(ct * c.sp + c.ph)) * 0.7 * c.s;
          tm.compose(pv.set(c.x, 1.2 * c.s + j, c.z), qv, sv.set(0.8 * c.s, 2.4 * c.s, 0.8 * c.s)); bodies.setMatrixAt(k, tm);
          tm.compose(pv.set(c.x, 2.9 * c.s + j, c.z), qv, sv.set(0.62 * c.s, 0.62 * c.s, 0.62 * c.s)); heads.setMatrixAt(k, tm);
        }
        bodies.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true;
      });
      // lamp posts
      const lp = [], lb = [];
      for (let i = 20; i < td.N; i += 45) for (const sd of [1, -1]) {
        const [x, z] = td.posAt(i, sd * (td.hw + td.offW + 1.2));
        lp.push(M4(x, 5, z, 0.3, 10, 0.3)); lb.push(M4(x, 10.3, z, 0.9, 0.9, 0.9));
      }
      instanced(scene, CYL_LO, toon(0x2f5d4a), lp, null, 0.06);
      instanced(scene, SPH_LO, toon(0xfff2c4), lb, null, 0.06);
      // decorative floating balloons above buildings
      const deco = [['pie', 0.3], ['acorn', 0.62], ['turkeyleaf', 0.9]];
      for (const [m, t] of deco) {
        const i = td.idxAtT(t), [x, z] = td.posAt(i, td.hw + 70);
        const bl = balloonModel(m); bl.position.set(x, 70, z); bl.scale.setScalar(1.6); scene.add(bl);
        const ph = r() * 6; anim.push((dt, T) => { bl.position.y = 70 + Math.sin(T * 0.6 + ph) * 3; bl.rotation.y += dt * 0.1; });
      }
      addClouds(ctx, 12);
      // bunting across a few street points
      for (const t of [0.14, 0.48, 0.79]) {
        const i = td.idxAtT(t), h = td.heading(i);
        const g = new THREE.Group(); const [x, z] = td.posAt(i); g.position.set(x, 0, z); g.rotation.y = h; scene.add(g);
        const span = td.hw + td.offW + 1;
        for (let k = 0; k < 14; k++) {
          const xx = -span + (2 * span) * (k + 0.5) / 14, yy = 12 - Math.sin(((k + 0.5) / 14) * Math.PI) * 2.2;
          const f = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.8, 3), toon(['#e4412f', '#ffcc3d', '#3a8dde', '#5fbf5a'][k % 4]));
          f.position.set(xx, yy, 0); f.rotation.x = Math.PI; g.add(f);
        }
        for (const sd of [1, -1]) part(g, CYL_LO, 0x2f5d4a, [sd * span, 6.5, 0], [0.3, 13, 0.3], null, 0.06);
      }
    },

    pumpkin(ctx) {
      const { scene, td, r, anim } = ctx;
      // moon + stars
      const moon = new THREE.Mesh(new THREE.CircleGeometry(60, 40), basic(0xfff3c4, { fog: false }));
      moon.position.set(td.bounds.cx - 600, 330, td.bounds.cz - 900); moon.lookAt(td.bounds.cx, 0, td.bounds.cz); scene.add(moon);
      const mg = glowSprite(0xffe6a8, 380, 0.55); mg.position.copy(moon.position); scene.add(mg);
      const sp = new Float32Array(600 * 3);
      for (let i = 0; i < 600; i++) { const a = r() * 6.28, e = 0.25 + r() * 1.2, R = 1200; sp.set([Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R], i * 3); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xfff6dd, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
      stars.frustumCulled = false; scene.add(stars);
      // pumpkins everywhere
      const pm = [], pc = [], st = [];
      for (const [x, z] of scatter(td, r, 230, 1.8, 360)) {
        const s = 0.8 + r() * 1.9; pm.push(M4(x, 0.78 * s, z, s, s, s, r() * 3)); pc.push(['#f07d1a', '#e8661a', '#f59a2a', '#d8581a'][(r() * 4) | 0]);
        st.push(M4(x, 1.6 * s, z, 0.14 * s, 0.5 * s, 0.14 * s));
      }
      instanced(scene, PUMPKIN_LO, toon(0xffffff), pm, pc, 0.07);
      instanced(scene, CYL_LO, toon(0x4e6b2a), st, null, 0);
      // spooky-cute trees (dark trunks, few orange leaves)
      addTrees(ctx, 50, ['#5a2a4e', '#7a3a3a', '#8a4a2a', '#3e2a4e'], 360);
      // lantern posts on both sides of the path
      const posts = [], lan = [];
      const lanMat = basic(0xffb347);
      for (let i = 0; i < td.N; i += 28) for (const sd of [1, -1]) {
        const [x, z] = td.posAt(i + (sd > 0 ? 0 : 14), sd * (td.hw + td.offW + 0.8));
        posts.push(M4(x, 2.5, z, 0.2, 5, 0.2)); lan.push(M4(x, 5.2, z, 0.55, 0.75, 0.55));
        const g = glowSprite(0xffa040, 7, 0.75); g.position.set(x, 5.2, z); scene.add(g);
      }
      instanced(scene, CYL_LO, toon(0x2b1f22), posts, null, 0.04);
      instanced(scene, SPH_LO, lanMat, lan, null, 0.04);
      // jack-o'-lanterns by the path with glowing faces
      const faceMat = basic(0xffffff, { map: tex('jackface'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      for (let k = 0; k < 16; k++) {
        const i = Math.floor(td.N * (k + 0.3) / 16), sd = k % 2 ? 1 : -1;
        const [x, z] = td.posAt(i, sd * (td.hw + td.offW + 3.5));
        if (!td.isFree(x, z, 1)) continue;
        const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = td.heading(i) + (sd > 0 ? -Math.PI / 2 : Math.PI / 2); scene.add(g);
        part(g, PUMPKIN_GEO, 0xf07d1a, [0, 1.7, 0], 2.1, null, 0.1);
        part(g, CYL_LO, 0x4e6b2a, [0, 3.4, 0], [0.25, 0.8, 0.25]);
        const f = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), faceMat); f.position.set(0, 1.8, 2.18); g.add(f);
        const gl = glowSprite(0xff9a30, 9, 0.6); gl.position.set(0, 1.8, 2.5); g.add(gl);
      }
      // a few real lights
      for (let k = 0; k < 5; k++) {
        const i = Math.floor(td.N * (k + 0.5) / 5), [x, z] = td.posAt(i, 0);
        const L = new THREE.PointLight(0xff9a40, 0.55, 60, 1.8); L.position.set(x, 7, z); scene.add(L); ctx.lights.push(L);
      }
      // hay + scarecrow + cornstalks
      const cs = [];
      for (const [x, z] of scatter(td, r, 120, 2, 330)) cs.push(M4(x, 3, z, 0.5, 6 + r() * 2, 0.5, r() * 3));
      instanced(scene, CONE, toon(0x8a7a3a), cs, null, 0.05);
      hills(ctx, ['#2a2340', '#33284a', '#231d38']);
      addClouds(ctx, 8, 0x8a6aa0);
    }
  };

  const KITCHEN_OBJ = {
    pie(g, R) {
      part(g, CYL, 0xe7b06a, [0, 3, 0], [R, 6, R], null, 0.5);
      part(g, CYL, 0xd9772b, [0, 6.1, 0], [R * 0.86, 0.4, R * 0.86]);
      part(g, new THREE.TorusGeometry(R * 0.9, 2.6, 8, 40), 0xf0c07a, [0, 6.2, 0], null, [Math.PI / 2, 0, 0], 0.4);
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; part(g, CONE, 0xfffaf0, [Math.cos(a) * R * 0.5, 8, Math.sin(a) * R * 0.5], [3, 4, 3], null, 0.25); }
    },
    pie2(g, R) { KITCHEN_OBJ.pie(g, R); part(g, SPH, 0xfffaf0, [0, 8, 0], [6, 4, 6], null, 0.3); },
    bowl(g, R) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon(0x7fb8d6, { side: THREE.DoubleSide }));
      m.position.y = R * 0.95; addOutline(m, 0.5); g.add(m);
      part(g, new THREE.TorusGeometry(R, 1.4, 8, 48), 0x9ccbe2, [0, R * 0.95, 0], null, [Math.PI / 2, 0, 0], 0.3);
      part(g, CYL, 0xfff4d0, [0, R * 0.55, 0], [R * 0.82, 0.5, R * 0.82]);
      part(g, CYL_LO, 0xb8b8c8, [R * 0.2, R * 1.2, 0], [1.2, R * 1.3, 1.2], [0, 0, -0.5], 0.2);
    },
    plates(g, R) { for (let i = 0; i < 5; i++) { part(g, CYL, 0xffffff, [0, 1.3 + i * 2.6, 0], [R - i * 0.3, 2.4, R - i * 0.3], null, 0.3); part(g, CYL, 0x3a8dde, [0, 2.5 + i * 2.6, 0], [R - i * 0.3 + 0.1, 0.25, R - i * 0.3 + 0.1]); } },
    can(g, R) {
      part(g, CYL, 0xffffff, [0, 1, 0], [R + 8, 2, R + 8], null, 0.3);
      part(g, CYL, 0xb3123a, [0, 16, 0], [R * 0.75, 28, R * 0.75], null, 0.4);
      for (let i = 0; i < 4; i++) part(g, new THREE.TorusGeometry(R * 0.76, 0.6, 6, 32), 0x8e0e2e, [0, 5 + i * 6.5, 0], null, [Math.PI / 2, 0, 0]);
    },
    shakers(g, R) {
      for (const [sx, c] of [[-10, 0xffffff], [10, 0x3a3046]]) {
        part(g, CYL, c, [sx, 16, 0], [7, 32, 7], null, 0.3);
        part(g, SPH, 0xc8c8d4, [sx, 32, 0], [7.2, 5, 7.2], null, 0.3);
      }
    },
    gravyboat(g, R) {
      part(g, SPH, 0xffffff, [0, 8, 0], [R * 0.7, 9, R * 0.42], null, 0.4);
      part(g, CYL, 0x8a5526, [0, 15.5, 0], [R * 0.6, 0.6, R * 0.36]);
      part(g, CONE, 0xffffff, [R * 0.72, 15, 0], [5, 12, 4], [0, 0, -1.9], 0.3);
      part(g, new THREE.TorusGeometry(6, 1.4, 8, 20, Math.PI), 0xffffff, [-R * 0.66, 12, 0], null, [0, 0, Math.PI / 2], 0.25);
      part(g, CYL, 0xffffff, [0, 1, 0], [R * 0.9, 2, R * 0.6], null, 0.3);
    },
    rollingpin(g, R) {
      part(g, CYL, 0xdcab6e, [0, 8, 0], [8, 70, 8], [0, 0, Math.PI / 2], 0.4);
      for (const s of [1, -1]) part(g, CYL, 0xb57f45, [s * 43, 8, 0], [3, 16, 3], [0, 0, Math.PI / 2], 0.3);
    },
    apple(g, R) {
      part(g, SPH, 0xd6343f, [0, 11, 0], [12, 11, 12], null, 0.35);
      part(g, CYL_LO, 0x5a3a20, [0, 23, 0], [0.8, 5, 0.8]);
      part(g, SPH_LO, 0x5fbf5a, [3, 24, 0], [4, 1, 2], [0, 0, 0.4], 0.2);
    },
    corn(g, R) {
      part(g, CYL, 0xffd23f, [0, 6, 0], [5.5, 36, 5.5], [0, 0, Math.PI / 2], 0.35);
      for (const s of [1, -1]) part(g, SPH, 0xffd23f, [s * 18, 6, 0], 5.5);
      for (let i = 0; i < 3; i++) part(g, SPH_LO, 0xa8c66a, [-14, 6, (i - 1) * 4], [12, 2, 4], [0, (i - 1) * 0.5, 0], 0.2);
    },
    book(g, R) {
      part(g, BOX, 0xd6343f, [0, 5, 0], [60, 10, 44], null, 0.4);
      part(g, BOX, 0xfff6e0, [2, 5, 0], [57, 8, 42]);
      part(g, BOX, 0xffcc3d, [0, 10.1, 0], [30, 0.4, 10]);
    },
    spoon(g, R) {
      part(g, BOX, 0xcf9a5e, [0, 2, 0], [50, 2.4, 4], null, 0.25);
      part(g, SPH, 0xcf9a5e, [32, 2.5, 0], [11, 2.5, 8], null, 0.25);
    },
    cupcake(g, R) {
      part(g, CYL, 0xf29fb5, [0, 5, 0], [9, 10, 9], null, 0.3);
      part(g, SPH, 0xfff6f0, [0, 12, 0], [10, 6, 10], null, 0.3);
      part(g, SPH, 0xd6343f, [0, 18, 0], 2.5, null, 0.2);
    },
    butter(g, R) {
      part(g, BOX, 0xffffff, [0, 1, 0], [34, 2, 22], null, 0.3);
      part(g, BOX, 0xffe58a, [0, 5, 0], [22, 7, 12], null, 0.3);
    }
  };

  // ============================================================
  // HAZARDS / ITEMS / FX meshes
  // ============================================================
  function makeHay() {
    const g = new THREE.Group();
    const st = tex('straw').clone(); st.needsUpdate = true; st.repeat.set(3, 1);
    part(g, CYL, 0, [0, 1.35, 0], [2.2, 2.7, 2.2], null, 0.1, toon(0xffffff, { map: st }));
    part(g, CYL, 0xf2d27a, [0, 2.72, 0], [2.0, 0.05, 2.0]);
    for (let i = 0; i < 3; i++) part(g, new THREE.TorusGeometry(1.2 - i * 0.4, 0.06, 4, 20), 0xc99a35, [0, 2.76, 0], null, [Math.PI / 2, 0, 0]);
    const sh = new THREE.Mesh(DISC, basic(0, { transparent: true, opacity: 0.25, depthWrite: false })); sh.scale.setScalar(2.8); sh.position.y = 0.06; g.add(sh);
    return g;
  }
  function makePuddle(texName, r) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r).rotateX(-Math.PI / 2), toon(0xffffff, { map: tex(texName), transparent: true, alphaTest: 0.3, depthWrite: false }));
    m.position.y = 0.09; m.renderOrder = 2;
    return m;
  }
  function makeCranberry() {
    const g = new THREE.Group(); const roll = new THREE.Group(); g.add(roll);
    part(roll, SPH, 0xc4163c, [0, 0, 0], 1.6, null, 0.08);
    part(roll, SPH_LO, 0x8e0e2e, [0, 1.5, 0], [0.3, 0.15, 0.3]);
    part(roll, SPH_LO, 0xe03a5e, [0.8, 0.6, 1.0], 0.35);
    part(g, SPH_LO, 0, [-0.55, 0.7, 0.9], [0.35, 0.22, 0.2], null, 0, basic(0xffffff));
    const sh = new THREE.Mesh(DISC, basic(0, { transparent: true, opacity: 0.25, depthWrite: false })); sh.scale.setScalar(1.6); sh.position.y = -1.54; g.add(sh);
    g.userData.roll = roll;
    return g;
  }
  function makePumpkinRoller() {
    const g = new THREE.Group(); const roll = new THREE.Group(); g.add(roll);
    part(roll, PUMPKIN_GEO, 0xf07d1a, [0, 0, 0], [2.2, 2.6, 2.2], null, 0.1);
    part(roll, CYL_LO, 0x4e6b2a, [0, 2.2, 0], [0.3, 0.9, 0.3], null, 0.05);
    const faceMat = basic(0xffffff, { map: tex('jackface'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const s of [1, -1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), faceMat); f.position.set(s * 2.3, 0, 0); f.rotation.y = s * Math.PI / 2; roll.add(f); }
    const gl = glowSprite(0xff9a30, 8, 0.55); g.add(gl);
    const sh = new THREE.Mesh(DISC, basic(0, { transparent: true, opacity: 0.3, depthWrite: false })); sh.scale.setScalar(2.3); sh.position.y = -2.1; g.add(sh);
    g.userData.roll = roll;
    return g;
  }
  function balloonModel(kind) {
    const g = new THREE.Group();
    const th = 0.35;
    if (kind === 'pumpkin') {
      part(g, PUMPKIN_GEO, 0xf07d1a, [0, 0, 0], [7, 8, 7], null, th);
      part(g, CYL_LO, 0x4e6b2a, [0, 7, 0], [1, 3, 1], null, 0.2);
      for (const s of [1, -1]) part(g, SPH_LO, 0x2b1838, [s * 2.4, 1.5, 6.4], [1, 1.4, 0.5]);
      part(g, new THREE.TorusGeometry(2.4, 0.4, 6, 16, Math.PI), 0x2b1838, [0, -1, 6.5], null, [0, 0, Math.PI]);
    } else if (kind === 'gravyboat') {
      part(g, SPH, 0xffffff, [0, 0, 0], [9, 4.5, 5], null, th);
      part(g, CYL, 0x8a5526, [0, 3.6, 0], [7.5, 0.5, 4]);
      part(g, CONE, 0xffffff, [9, 3, 0], [2.5, 6, 2.2], [0, 0, -1.9], th);
      part(g, new THREE.TorusGeometry(3, 0.8, 8, 16, Math.PI), 0xffffff, [-9, 1.5, 0], null, [0, 0, Math.PI / 2], 0.2);
      for (const s of [1, -1]) part(g, SPH_LO, 0x2b1838, [s * 2.5, 0.5, 4.9], [0.8, 1.1, 0.3]);
    } else if (kind === 'corn') {
      part(g, SPH, 0xffd23f, [0, 0, 0], [4.5, 10, 4.5], null, th);
      for (let i = 0; i < 3; i++) part(g, SPH, 0x8cc04a, [Math.cos(i * 2.1) * 3.6, -4, Math.sin(i * 2.1) * 3.6], [2, 7, 1.2], [Math.sin(i * 2.1) * 0.5, 0, -Math.cos(i * 2.1) * 0.5], 0.25);
      for (const s of [1, -1]) part(g, SPH_LO, 0x2b1838, [s * 1.6, 2, 4.2], [0.7, 1, 0.3]);
    } else if (kind === 'pie') {
      part(g, CYL, 0xe7b06a, [0, 0, 0], [8, 4, 8], null, th);
      part(g, CYL, 0xd9772b, [0, 2.1, 0], [7, 0.4, 7]);
      part(g, SPH, 0xfffaf0, [0, 3, 0], [3, 2, 3], null, 0.2);
    } else if (kind === 'acorn') {
      part(g, SPH, 0xc9893a, [0, -1, 0], [5, 6.5, 5], null, th);
      part(g, SPH, 0x7a4a22, [0, 3.2, 0], [5.6, 3, 5.6], null, th);
      part(g, CYL_LO, 0x5a3a20, [0, 6.5, 0], [0.6, 2.5, 0.6]);
    } else {
      part(g, SPH, 0xe8742a, [0, 0, 0], [8, 6, 1.5], null, th);
      part(g, SPH, 0xd9452b, [0, 0, 0.2], [5, 4, 1.4]);
    }
    return g;
  }
  function makeBalloonHazard(kind) {
    const g = new THREE.Group();
    const bl = balloonModel(kind); bl.position.y = 22; g.add(bl);
    const rope = new THREE.Mesh(CYL_LO, basic(0x2b1838)); rope.scale.set(0.06, 16, 0.06); rope.position.y = 11; g.add(rope);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex('cloud_shadow'), transparent: true, depthWrite: false }));
    shadow.scale.set(15, 1, 12); shadow.position.y = 0.11; shadow.renderOrder = 3; g.add(shadow);
    g.userData.balloon = bl; g.userData.shadow = shadow;
    return g;
  }
  function makeCannon() {
    const g = new THREE.Group();
    part(g, BOX, 0x3a8dde, [0, 0.8, 0], [2.6, 1.6, 2.6], null, 0.08);
    const barrel = new THREE.Group(); barrel.position.y = 1.7; g.add(barrel);
    part(barrel, CYL, 0xffcc3d, [0, 1.1, 0], [0.8, 2.6, 0.8], null, 0.08);
    for (let i = 0; i < 3; i++) part(barrel, CYL, ['#e4412f', '#5fbf5a', '#a77bd6'][i], [0, 0.4 + i * 0.75, 0], [0.84, 0.25, 0.84]);
    g.userData.barrel = barrel;
    return g;
  }
  function makeItemBox() {
    const g = new THREE.Group();
    const m = new THREE.Mesh(BOX, basic(0xffffff, { map: tex('itembox'), transparent: true, opacity: 0.92 }));
    m.scale.setScalar(2.1); addOutline(m, 0.08); g.add(m);
    const gl = glowSprite(0xffd23f, 5, 0.5); g.add(gl);
    g.userData.box = m;
    return g;
  }
  function makeShield() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform float t; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0-abs(dot(vN,vV)); f = pow(f,2.2); float band = step(0.5, fract(f*3.0 - t)); vec3 c = mix(vec3(1.0,0.85,0.35), vec3(1.0,1.0,0.9), band); gl_FragColor = vec4(c, 0.12 + f*0.75); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const g = new THREE.Group();
    const s = new THREE.Mesh(SPH, mat); s.scale.setScalar(2.9); s.position.y = 2.1; g.add(s);
    const ring = new THREE.Group(); ring.position.y = 2.1; g.add(ring);
    const fm = new THREE.MeshToonMaterial({ map: featherTex(['#ffcc3d', '#fff0b0', '#ffffff']), gradientMap: GRAD, alphaTest: 0.5, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(FEATHER2, fm); const a = i / 4 * Math.PI * 2; f.position.set(Math.cos(a) * 2.8, -0.8, Math.sin(a) * 2.8); f.rotation.y = -a; ring.add(f); }
    g.userData.mat = mat; g.userData.ring = ring;
    return g;
  }
  function makeStars() {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) { const s = part(g, new THREE.OctahedronGeometry(0.28), 0xffe14a, [Math.cos(i * 2.1) * 0.9, 0, Math.sin(i * 2.1) * 0.9], null, null, 0.03); }
    return g;
  }

  return {
    INK, rng, toon, basic, part, addOutline, tex, M4, instanced, buildTurkey, animateTurkey, buildTrack, trackData,
    makeSky, makeCloud, glowSprite, textSprite, Particles, makeHay, makePuddle, makeCranberry, makePumpkinRoller,
    makeBalloonHazard, makeCannon, makeItemBox, makeShield, makeStars, SPH, SPH_LO, CYL, CYL_LO, BOX, CONE, DISC, PUMPKIN_GEO,
    THEMES
  };
})();
