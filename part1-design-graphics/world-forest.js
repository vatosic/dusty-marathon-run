/* Часть 1 · Дизайн и графика — зимняя лесная тропа (Мещерский парк): мир, обитатели и препятствия трассы «forest».
   Зима — решение заказчика, 27.12.2026: снег, лыжники, лисы, грачи.
   Всё своё, без чужих моделей. Подключается после world3d.js: общие небо, арки и рейв-точки берёт оттуда. */
(function (G) {
  'use strict';
  const D = G.DUSTY;
  if (!G.THREE) return;
  const PI = Math.PI, Z = (z) => -z;
  const PINK = '#ff2e93', VIOLET = '#6c2bd9', LIME = '#c8ff1a', INK = '#1e0b2e';
  const F = {}; (D.Worlds = D.Worlds || {}).forest = F;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = D.clamp || ((v, a, b) => Math.min(b, Math.max(a, v)));

  /* ---------- геометрия: цвет в вершинах, всё склеено — одна модель, один вызов отрисовки ---------- */
  // top — цвет верха (градиент по высоте)
  function paint(geo, color, top) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(color), b = new THREE.Color(top || color), q = new THREE.Color();
    g.computeBoundingBox(); const y0 = g.boundingBox.min.y, h = Math.max(1e-6, g.boundingBox.max.y - y0);
    for (let i = 0; i < p.count; i++) { q.copy(a).lerp(b, (p.getY(i) - y0) / h); c[i * 3] = q.r; c[i * 3 + 1] = q.g; c[i * 3 + 2] = q.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  }
  const E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
  const at = (g, x, y, z, rx, ry, rz, s) => { E.set(rx || 0, ry || 0, rz || 0); Q.setFromEuler(E); S1.set(1, 1, 1); if (s) Array.isArray(s) ? S1.set(s[0], s[1], s[2]) : S1.setScalar(s); return g.applyMatrix4(new THREE.Matrix4().compose(V.set(x, y, z), Q, S1)); };
  function merge(list) {
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const out = new THREE.BufferGeometry(); for (const [k, sz] of [['position', 3], ['normal', 3], ['color', 3]]) { const a = new Float32Array(n * sz); let o = 0; for (const g of list) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, sz)); }
    list.forEach((g) => g.dispose()); return out;
  }
  const cyl = (r0, r1, h, seg, col, top) => paint(new THREE.CylinderGeometry(r0, r1, h, seg || 10), col, top);
  const ball = (rx, ry, rz, col, top, d) => paint(new THREE.SphereGeometry(1, d || 14, Math.round((d || 14) * 0.7)).scale(rx, ry, rz), col, top);
  const box = (w, h, d, col, top) => paint(new THREE.BoxGeometry(w, h, d), col, top);
  const rbox = (w, h, d, r, col, top) => paint(D.Fx3D.rbox(w, h, d, r), col, top);
  // труба между двумя точками
  function tube(a, b, r, col) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const m = A.add(B).multiplyScalar(0.5); return paint(g.translate(m.x, m.y, m.z), col); }
  // листва: облако мягких комков, низ в тени, верх на солнце. blobs: [x, y, z, rx, ry]
  // snow — сколько снега лежит сверху (0…1)
  const SNOW = new THREE.Color('#f6fbff');
  function foliage(blobs, seed, detail, col, snow) {
    const r = D.rng(seed), pos = [], nor = [], cl = [], v = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color(), base = new THREE.Color(col || '#ffffff');
    let lo = 1e9, hi = -1e9; for (const b of blobs) { lo = Math.min(lo, b[1] - b[4]); hi = Math.max(hi, b[1] + b[4]); }
    for (const b of blobs) {
      const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, a = r() * 6;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize(); n.copy(v);
        const w = 1 + 0.09 * Math.sin(v.x * 7 + a) * Math.sin(v.z * 6 + a) + 0.05 * Math.sin(v.y * 9 + a);
        v.set(v.x * b[3] * w + b[0], v.y * b[4] * w + b[1], v.z * b[3] * w + b[2]); pos.push(v.x, v.y, v.z);
        n.y += 0.25; n.normalize(); nor.push(n.x, n.y, n.z);
        const k = clamp((v.y - lo) / (hi - lo), 0, 1), up = clamp(n.y * 0.5 + 0.5, 0, 1), s = 0.5 + 0.3 * k + 0.32 * up;
        c.copy(base).multiplyScalar(s);
        if (snow) c.lerp(SNOW, snow * clamp((n.y + 0.1 + 0.34 * Math.sin(v.x * 4.3 + a) * Math.sin(v.z * 4.7 + a * 2)) / 0.42, 0, 1));
        cl.push(c.r, c.g, c.b);
      }
      g.dispose();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); return g;
  }
  // ель: ярусы лап с рваным краем
  function spruceGeo(tiers, seg) {
    const pos = [], col = [], a = new THREE.Color('#2d6648'), b = new THREE.Color('#f2f9ff'), dk = new THREE.Color('#1b4436'), c = new THREE.Color();
    const push = (x, y, z, cc) => { pos.push(x, y, z); col.push(cc.r, cc.g, cc.b); };
    for (let t = 0; t < tiers; t++) {
      const q = t / (tiers - 1), y0 = lerp(0, 0.72, q), h = lerp(0.42, 0.3, q), R = lerp(1, 0.34, q), n = seg * 2;
      for (let i = 0; i < n; i++) {
        const p = (j) => { const an = (j % n) / n * PI * 2 + t * 0.7, tip = j % 2 === 0, rr = R * (tip ? 1 : 0.7); return [Math.cos(an) * rr, y0 - (tip ? 0.05 : -0.02), Math.sin(an) * rr]; };
        const p0 = p(i), p1 = p(i + 1);
        push(0, y0 + h, 0, c.copy(a).lerp(b, 0.06 + q * 0.3)); push(...p1, c.copy(b)); push(...p0, c.copy(b));
        push(0, y0 + 0.06, 0, dk); push(...p0, dk); push(...p1, dk);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  }
  // пучок травы, папоротник: тонкие листья; нормали вверх — свет ложится мягко, как на лужайке
  function blades(list, base, tip) {
    const pos = [], nor = [], col = [], a = new THREE.Color(base), b = new THREE.Color(tip), m = a.clone().lerp(b, 0.55);
    const v = (p, c) => { pos.push(p[0], p[1], p[2]); nor.push(0, 1, 0); col.push(c.r, c.g, c.b); };
    for (const [an, len, w, lean, x, z] of list) {
      const dx = Math.cos(an), dz = Math.sin(an), sx = -dz * w, sz = dx * w, M = [x + dx * lean * 0.45, len * 0.62, z + dz * lean * 0.45], T = [x + dx * lean, len, z + dz * lean];
      const p0 = [x - sx, 0, z - sz], p1 = [x + sx, 0, z + sz], m0 = [M[0] - sx * 0.8, M[1], M[2] - sz * 0.8], m1 = [M[0] + sx * 0.8, M[1], M[2] + sz * 0.8];
      v(p0, a); v(p1, a); v(m1, m); v(p0, a); v(m1, m); v(m0, m); v(m0, m); v(m1, m); v(T, b);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
  }

  /* ---------- текстуры ---------- */
  const canv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const tx = (c, rep) => { const t = new THREE.CanvasTexture(c); t.anisotropy = 4; if (rep !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  // рисует предмет трижды со сдвигом — чтобы плитка стыковалась по длине
  const wrapY = (x, H, y, fn) => { for (const d of [-H, 0, H]) { x.save(); x.translate(0, y + d); fn(); x.restore(); } };
  function trailTex() { // утоптанный снег: три натоптанные дорожки со следами, между ними — лыжня, она же граница полос
    const W = 512, H = 512, [c, x] = canv(W, H), r = D.rng(31);
    x.fillStyle = '#dfe9f5'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { const px = r() * W, py = r() * H, s = 30 + r() * 70, g = r() < 0.5 ? '178,198,226' : '255,255,255'; wrapY(x, H, py, () => { const q = x.createRadialGradient(px, 0, 0, px, 0, s); q.addColorStop(0, 'rgba(' + g + ',0.3)'); q.addColorStop(1, 'rgba(' + g + ',0)'); x.fillStyle = q; x.fillRect(px - s, -s, s * 2, s * 2); }); }
    for (const u of [0.204, 0.5, 0.796]) {
      const q = x.createLinearGradient((u - 0.12) * W, 0, (u + 0.12) * W, 0); q.addColorStop(0, 'rgba(176,192,216,0)'); q.addColorStop(0.5, 'rgba(176,192,216,0.62)'); q.addColorStop(1, 'rgba(176,192,216,0)'); x.fillStyle = q; x.fillRect((u - 0.12) * W, 0, 0.24 * W, H);
      for (let i = 0; i < 9; i++) { const py = i / 9 * H + r() * 10, sd = i % 2 ? 1 : -1; wrapY(x, H, py, () => { x.save(); x.translate(u * W + sd * 15 + (r() - 0.5) * 6, 0); x.rotate(sd * 0.1); x.fillStyle = 'rgba(128,150,184,0.6)'; x.beginPath(); x.ellipse(0, 0, 7.5, 12, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(0, 18, 5.5, 6.5, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.65)'; x.beginPath(); x.ellipse(-2, 13, 6, 2, 0, 0, 7); x.fill(); x.restore(); }); }
    }
    for (let i = 0; i < 3600; i++) { const v = r(); x.fillStyle = v < 0.45 ? 'rgba(150,172,206,0.35)' : 'rgba(255,255,255,0.75)'; x.fillRect(r() * W, r() * H, 1 + r() * 1.8, 1 + r() * 1.8); }
    for (const u of [0.352, 0.648]) for (const d of [-8, 8]) { const px = u * W + d; x.fillStyle = 'rgba(112,138,180,0.85)'; x.fillRect(px - 3, 0, 6, H); x.fillStyle = 'rgba(255,255,255,0.95)'; x.fillRect(px + 3, 0, 3, H); x.fillStyle = 'rgba(70,96,142,0.55)'; x.fillRect(px - 3, 0, 2, H); }
    for (let i = 0; i < 46; i++) { const px = r() * W, py = r() * H, a = r() * 6.28, l = 4 + r() * 7; wrapY(x, H, py, () => { x.strokeStyle = i % 2 ? 'rgba(104,72,48,0.55)' : 'rgba(74,112,74,0.55)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px, 0); x.lineTo(px + Math.cos(a) * l, Math.sin(a) * l); x.stroke(); }); }
    for (const e of [0, 1]) { const q = x.createLinearGradient(e ? W : 0, 0, e ? W - 60 : 60, 0); q.addColorStop(0, 'rgba(255,255,255,0.95)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(e ? W - 60 : 0, 0, 60, H); }
    return tx(c);
  }
  function plankTex() { // деревянный настил у пруда; доски поперёк, полосы — светлыми шляпками гвоздей и потёртостями
    const W = 512, H = 512, n = 16, [c, x] = canv(W, H), r = D.rng(12);
    for (let i = 0; i < n; i++) {
      const y = i * H / n, v = r(); x.fillStyle = ['#8f7257', '#9a7c60', '#85694f', '#a4876a'][Math.floor(v * 4)]; x.fillRect(0, y, W, H / n);
      for (let k = 0; k < 14; k++) { x.strokeStyle = 'rgba(90,56,28,' + (0.12 + r() * 0.16) + ')'; x.lineWidth = 1 + r(); const yy = y + 3 + r() * (H / n - 6); x.beginPath(); x.moveTo(0, yy); x.bezierCurveTo(W * 0.3, yy + (r() - 0.5) * 6, W * 0.6, yy + (r() - 0.5) * 6, W, yy); x.stroke(); }
      x.fillStyle = 'rgba(48,28,14,0.75)'; x.fillRect(0, y + H / n - 3, W, 3); x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(0, y, W, 2);
      for (const u of [0.03, 0.352, 0.648, 0.97]) { x.fillStyle = '#6d5a48'; x.beginPath(); x.arc(u * W, y + H / n / 2, 4, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.6)'; x.beginPath(); x.arc(u * W - 1, y + H / n / 2 - 1, 1.5, 0, 7); x.fill(); }
    }
    // снег набился между досками и по краям
    for (let i = 0; i < 70; i++) { const px = r() * W, py = r() * H, s = 14 + r() * 46; wrapY(x, H, py, () => { const q = x.createRadialGradient(px, 0, 0, px, 0, s); q.addColorStop(0, 'rgba(244,250,255,0.75)'); q.addColorStop(1, 'rgba(244,250,255,0)'); x.fillStyle = q; x.fillRect(px - s, -s, s * 2, s * 2); }); }
    for (const e of [0, 1]) { const q = x.createLinearGradient(e ? W : 0, 0, e ? W - 70 : 70, 0); q.addColorStop(0, 'rgba(250,253,255,1)'); q.addColorStop(1, 'rgba(250,253,255,0)'); x.fillStyle = q; x.fillRect(e ? W - 70 : 0, 0, 70, H); }
    for (const u of [0.352, 0.648]) { x.fillStyle = 'rgba(255,255,255,0.8)'; for (let y = 0; y < H; y += 128) x.fillRect(u * W - 4, y, 8, 76); }
    return tx(c);
  }
  function floorTex() { // целина: мягкие голубые тени, искры, редкие следы зверей
    const W = 512, [c, x] = canv(W, W), r = D.rng(77); x.fillStyle = '#f1f6fc'; x.fillRect(0, 0, W, W);
    const wrap = (px, py, s, fn) => { for (const dx of [-W, 0, W]) for (const dy of [-W, 0, W]) if (px + dx > -s && px + dx < W + s && py + dy > -s && py + dy < W + s) { x.save(); x.translate(px + dx, py + dy); fn(); x.restore(); } };
    for (let i = 0; i < 70; i++) { const s = 36 + r() * 80, d = r() < 0.5; wrap(r() * W, r() * W, s, () => { const q = x.createRadialGradient(0, 0, 0, 0, 0, s); q.addColorStop(0, d ? 'rgba(180,202,232,0.42)' : 'rgba(255,255,255,0.8)'); q.addColorStop(1, 'rgba(230,240,252,0)'); x.fillStyle = q; x.fillRect(-s, -s, s * 2, s * 2); }); }
    for (let i = 0; i < 900; i++) { x.fillStyle = i % 3 ? 'rgba(255,255,255,0.95)' : 'rgba(168,192,226,0.5)'; x.fillRect(r() * W, r() * W, 1.6, 1.6); }
    for (let k = 0; k < 2; k++) { let px = r() * W, py = r() * W; const a = r() * 6.28; for (let i = 0; i < 22; i++) { px = (px + Math.cos(a) * 22 + W) % W; py = (py + Math.sin(a) * 22 + W) % W; x.fillStyle = 'rgba(140,166,206,0.6)'; x.beginPath(); x.ellipse(px + (i % 2 ? 4 : -4), py, 3, 4, a, 0, 7); x.fill(); } }
    return tx(c);
  }
  function birchTex() {
    const [c, x] = canv(128, 256), r = D.rng(9); x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, 128, 256);
    const q = x.createLinearGradient(0, 0, 128, 0); q.addColorStop(0, 'rgba(150,140,140,0.35)'); q.addColorStop(0.4, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(150,140,150,0.35)'); x.fillStyle = q; x.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 34; i++) { x.fillStyle = i % 4 ? 'rgba(40,34,36,0.75)' : 'rgba(40,34,36,0.95)'; const w = i % 4 ? 8 + r() * 26 : 20 + r() * 34, h = i % 4 ? 2 + r() * 2 : 5 + r() * 7; x.beginPath(); x.ellipse(r() * 128, r() * 256, w / 2, h / 2, 0, 0, 7); x.fill(); }
    return tx(c);
  }
  function frostTex() { // плакучие берёзовые ветки в инее
    const W = 512, H = 640, [c, x] = canv(W, H), r = D.rng(19); x.lineCap = 'round';
    const dots = [], inside = (px, py) => { const u = (px - W / 2) / (W * 0.47), v = (py - H * 0.45) / (H * 0.44); return u * u + v * v < 1; };
    // ствол, от него ветви вверх и в стороны, с ветвей свисают тонкие плети
    const line = (px, py, a, len, w, curl, col) => { const pts = [[px, py]]; let qx = px, qy = py, aa = a; for (let i = 0; i < 9; i++) { aa += curl + (r() - 0.5) * 0.14; qx += Math.cos(aa) * len / 9; qy += Math.sin(aa) * len / 9; if (!inside(qx, qy)) break; pts.push([qx, qy]); } x.strokeStyle = col; for (let i = 1; i < pts.length; i++) { x.lineWidth = Math.max(1.6, w * (1 - i / 11)); x.beginPath(); x.moveTo(...pts[i - 1]); x.lineTo(...pts[i]); x.stroke(); } return pts; };
    x.strokeStyle = '#f0ecea'; x.lineWidth = 15; x.beginPath(); x.moveTo(W / 2, H); x.lineTo(W / 2 + 4, H * 0.16); x.stroke();
    for (let i = 0; i < 15; i++) {
      const sd = i % 2 ? 1 : -1, y = lerp(H * 0.72, H * 0.12, i / 14), pts = line(W / 2, y, -PI / 2 + sd * (0.95 - i * 0.035), W * (0.52 - i * 0.012), 8, sd * 0.1, '#ded9e2');
      for (let k = 2; k < pts.length; k++) for (let m = 0; m < 2; m++) { const pl = line(pts[k][0] + (r() - 0.5) * 8, pts[k][1], PI / 2 + (r() - 0.5) * 0.5 + sd * 0.12, 60 + r() * 120, 3, 0, m ? '#cbd6ea' : '#eef4fd'); for (const q of pl) if (r() < 0.75) dots.push([q[0], q[1], 2.5 + r() * 3.5]); }
    }
    for (const [px, py, s] of dots) { x.fillStyle = r() < 0.62 ? '#f7fbff' : '#d3dff2'; x.beginPath(); x.ellipse(px, py, s, s * 0.85, 0, 0, 7); x.fill(); }
    return tx(c, false);
  }
  function wallTex() { // дальний лес: три плана силуэтов в дымке
    const W = 1024, H = 256, [c, x] = canv(W, H), r = D.rng(55); x.clearRect(0, 0, W, H);
    const crowns = (col, y0, amp, n, kind) => {
      x.fillStyle = col; x.fillRect(0, y0 + amp * 0.5, W, H);
      for (let i = 0; i < n; i++) {
        const px = (i + r() * 0.8) / n * W, h = amp * (0.6 + r() * 0.8), w = W / n * (0.7 + r() * 0.5);
        for (const d of [-W, 0, W]) { x.beginPath(); if ((i + kind) % 3 === 0) { x.moveTo(px + d, y0 - h); x.lineTo(px + d + w * 0.55, y0 + amp); x.lineTo(px + d - w * 0.55, y0 + amp); } else { x.ellipse(px + d, y0 + amp * 0.35, w * 0.62, h, 0, 0, 7); } x.fill(); }
      }
    };
    crowns('#cfe0ee', 70, 34, 26, 0); crowns('#a9c4d6', 104, 34, 20, 1); crowns('#7f9fb4', 142, 36, 16, 2);
    for (let i = 0; i < 60; i++) { x.fillStyle = i % 3 ? 'rgba(78,86,104,0.5)' : 'rgba(240,244,250,0.7)'; x.fillRect(r() * W, 158 + r() * 20, 2 + r() * 4, H); }
    const q = x.createLinearGradient(0, 170, 0, H); q.addColorStop(0, 'rgba(226,238,250,0)'); q.addColorStop(1, 'rgba(232,242,252,0.95)'); x.fillStyle = q; x.fillRect(0, 170, W, H - 170);
    return tx(c);
  }

  /* ---------- мир ---------- */
  F.build = function (scene, g) {
    const W3 = D.World3D, T = D.Tex, root = new THREE.Group(); root.name = 'world'; scene.add(root);
    const L = D.WORLD_LEN, z0 = -80, z1 = L + 320, len = z1 - z0, sc = g.scenery, r = D.rng(g.seed ^ 0x3f12);
    const SEG = Math.ceil(len / D.Fx3D.SEG), roadL = g.rivalLane ? D.RIVAL_LANE.left : -2.45, kz = D.kmToZ;
    const st = { root, forest: true, landmarks: [], boats: [], dynamic: [], raves: [], windows: [] };
    const own = st.own = []; const keep = (t) => { own.push(t); return t; };
    const dist = (z) => D.DISTRICTS[D.findDistrict(clamp(D.zToKm(z), 0, 42.19))];
    const lam = (o) => new THREE.MeshLambertMaterial(o), VC = lam({ vertexColors: true }), VCI = lam({ vertexColors: true }), VC2 = lam({ vertexColors: true, side: THREE.DoubleSide });
    VC2.shadowSide = THREE.FrontSide;
    const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7, envMap: D.Fx3D.env || null, envMapIntensity: 0.4 }, o || {}));
    const pond = D.DISTRICTS.find((d) => d.pond), pz0 = kz(pond.from) + 6, pz1 = kz(pond.to) - 6;

    /* земля: цвет района плавно переходит в соседний */
    {
      const geo = new THREE.PlaneGeometry(320, len, 24, SEG).rotateX(-PI / 2).translate(0, -0.02, -(z0 + len / 2)), p = geo.attributes.position, uv = geo.attributes.uv, col = new Float32Array(p.count * 3), a = new THREE.Color(), b = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const z = -p.getZ(i); a.set(dist(z - 14).ground); b.set(dist(z + 14).ground); a.lerp(b, 0.5);
        const k = 0.96 + 0.06 * Math.sin(p.getX(i) * 0.31 + z * 0.05) * Math.sin(z * 0.11); a.multiplyScalar(k);
        col[i * 3] = a.r; col[i * 3 + 1] = a.g; col[i * 3 + 2] = a.b; uv.setXY(i, p.getX(i) / 9, z / 9);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(geo, lam({ vertexColors: true, map: keep(floorTex()) })); m.receiveShadow = true; root.add(m);
    }
    /* тропа: земля, у пруда — деревянный настил */
    {
      const road = (za, zb, mat, rep, x0, x1, u0, u1, y) => { const geo = new THREE.PlaneGeometry(x1 - x0, zb - za, 1, Math.ceil((zb - za) / D.Fx3D.SEG)).rotateX(-PI / 2).translate((x0 + x1) / 2, y, -(za + zb) / 2), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), uv.getY(i) * (zb - za) / rep); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; root.add(m); };
      const dirt = lam({ map: keep(trailTex()) }), wood = lam({ map: keep(plankTex()) });
      for (const [a, b, m, rep, y] of [[z0, pz0, dirt, 7, 0], [pz0, pz1, wood, 5, 0.03], [pz1, z1, dirt, 7, 0]]) { road(a, b, m, rep, -2.45, 2.45, 0, 1, y); if (g.rivalLane) road(a, b, m, rep, roadL, -2.45, 0.41, 0.59, y); }
      for (const xx of [roadL - 0.06, 2.51]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, pz1 - pz0, 1, 1, Math.ceil((pz1 - pz0) / D.Fx3D.SEG)), lam({ color: '#f2f8ff' })); e.position.set(xx, 0.02, -(pz0 + pz1) / 2); e.receiveShadow = true; root.add(e); }
    }
    /* общий расстановщик: список {x, z, y, ry, s:[…] | число, c} → InstancedMesh */
    const put = (geo, mat, list, o) => {
      if (!list.length) return null; o = o || {};
      if (mat === VC && list[0].c && !o.plain) mat = VCI; const im = new THREE.InstancedMesh(geo, mat, list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
      list.forEach((t, i) => { e.set(t.rx || 0, t.ry || 0, t.rz || 0); q.setFromEuler(e); Array.isArray(t.s) ? s.set(t.s[0], t.s[1], t.s[2]) : s.setScalar(t.s || 1); im.setMatrixAt(i, m4.compose(v.set(t.x, t.y || 0, Z(t.z)), q, s)); if (t.c) im.setColorAt(i, c.set(t.c)); });
      im.frustumCulled = false; im.castShadow = !!o.cast; im.receiveShadow = !!o.recv; if (o.win) im.userData.win = o.win; root.add(im); return im;
    };
    const inPond = (z, x) => z > pz0 - 8 && z < pz1 + 8 && x > 4.4;

    /* деревья: ближний ряд — подробные, дальше — попроще */
    {
      const first = { pine: [], birch: [], spruce: [] }, near = { pine: [], birch: [], spruce: [] }, far = { pine: [], birch: [], spruce: [] }, bush = [];
      const pick = (d) => { const q = r(); return q < d.pine ? 'pine' : q < d.pine + d.birch ? 'birch' : 'spruce'; };
      const row = (side, xa, xb, step, into) => {
        for (let z = -30; z < L + 200;) {
          const d = dist(z), open = d.picnic || d.lamps ? 1.35 : 1; z += step * open / (0.55 + 0.6 * d.near) * (0.6 + r() * 0.8);
          const x = side * lerp(xa, xb, r()) + (side > 0 ? 0 : -1.1); if (inPond(z, x)) continue;
          if (d.dacha && side < 0 && x < -7 && x > -24) continue;
          into[pick(d)].push({ x, z, h: 10.5 + r() * 5.5, t: r(), ry: r() * 6.28 });
        }
      };
      for (const sd of [-1, 1]) { row(sd, 4.9, 7.4, 6.4, first); row(sd, 8, 14, 3.4, near); row(sd, 15, 26, 2.5, far); row(sd, 26, 40, 2.6, far); }
      const PINE = ['#ffffff', '#f0f8f2', '#e4f0ee', '#ffffff'], BIR = ['#ffffff', '#eef3ff', '#f7f2ff', '#e6f0fb'], PG = '#4f8f5c';
      const crownB = [[0, 0, 0, 1.25, 0.46], [0.9, -0.55, 0.25, 0.78, 0.32], [-0.85, -0.35, -0.35, 0.82, 0.34], [0.12, 0.46, -0.1, 0.92, 0.4], [-0.05, 0.92, 0.05, 0.5, 0.33]];
      const hq = foliage(crownB, 4, 2, PG, 1), hq1 = foliage(crownB, 4, 1, PG, 1); // вблизи крона подробная, дальше 60 м — та же, но проще
      const hi = foliage([[0, 0, 0, 1.3, 0.5], [0.85, -0.55, 0.25, 0.8, 0.34], [-0.8, -0.35, -0.35, 0.85, 0.36], [0.1, 0.5, -0.1, 0.95, 0.42], [-0.05, 0.95, 0.05, 0.5, 0.34]], 4, 1, PG, 0.95);
      const lo = foliage([[0, 0, 0, 1.35, 0.55], [0.5, -0.5, 0.2, 0.9, 0.36], [-0.1, 0.65, 0, 0.8, 0.45]], 6, 0, PG, 0.95);
      const cards = (() => { const l = []; for (let i = 0; i < 3; i++) l.push(new THREE.PlaneGeometry(2, 2.3).translate(0, 0.42, 0).rotateY(i * PI / 3)); const pos = [], nor = [], uv = []; for (const q0 of l) { const q = q0.toNonIndexed(); pos.push(...q.attributes.position.array); uv.push(...q.attributes.uv.array); for (let i = 0; i < q.attributes.position.count; i++) nor.push(0, 1, 0); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return q; })(), frM = new THREE.MeshBasicMaterial({ map: keep(frostTex()), alphaTest: 0.3, side: THREE.DoubleSide, color: '#e9eefa' });
      const pineTr = paint(new THREE.CylinderGeometry(0.55, 1, 1, 8, 3).translate(0, 0.5, 0), '#6d5140', '#e0935a'), birTr = new THREE.CylinderGeometry(0.6, 1, 1, 9, 1).translate(0, 0.5, 0), sprTr = paint(new THREE.CylinderGeometry(0.5, 1, 1, 7).translate(0, 0.5, 0), '#5a4032', '#6b4c38');
      const bark = keep(birchTex()); bark.repeat.set(1, 4); const birM = lam({ map: bark });
      for (const [set, pc, det] of [[first, hq, true], [near, hi, true], [far, lo, false]]) {
        const sh = set === first;
        put(pineTr, VC, set.pine.map((t) => ({ x: t.x, z: t.z, ry: t.ry, rz: (t.t - 0.5) * 0.06, s: [0.24 + t.t * 0.08, t.h * 0.86, 0.24 + t.t * 0.08] })), { cast: sh });
        const crown = set.pine.map((t) => ({ x: t.x - (t.t - 0.5) * 0.06 * t.h * 0.86, z: t.z, y: t.h * 0.86, ry: t.ry, s: [1.7 + t.t * 0.7, 1.9 + t.t * 0.6, 1.7 + t.t * 0.7], c: PINE[Math.floor(t.t * 3.99)] }));
        if (sh) { put(hq, VC, crown, { win: { back: 24, front: 60, step: 6 } }); put(hq1, VC, crown, { win: { back: -60, front: 235, step: 6 } }); } else put(pc, VC, crown); if (sh) put(lo.clone(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), crown.map((q) => Object.assign({}, q, { c: null })), { cast: true });
        put(birTr, birM, set.birch.map((t) => ({ x: t.x, z: t.z, ry: t.ry, rz: (t.t - 0.5) * 0.1, s: [0.17, t.h * 0.8, 0.17] })), { cast: sh });
        put(cards, frM, set.birch.map((t) => ({ x: t.x - (t.t - 0.5) * 0.1 * t.h * 0.6, z: t.z, y: t.h * 0.5, ry: t.ry, s: [2 + t.t * 0.8, 2.5 + t.t * 0.9, 2 + t.t * 0.8], c: BIR[Math.floor(t.t * 3.99)] })), { cast: false });
        put(sprTr, VC, set.spruce.map((t) => ({ x: t.x, z: t.z, s: [0.24, 2.4, 0.24] })), { cast: false });
        put(det ? spruceGeo(6, 8) : spruceGeo(4, 5), VC, set.spruce.map((t) => ({ x: t.x, z: t.z, y: 1.1, ry: t.ry, s: [2 + t.t * 0.8, t.h * 0.85, 2 + t.t * 0.8], c: ['#ffffff', '#eef6ff', '#e2f0f0'][Math.floor(t.t * 2.99)] })), { cast: sh });
      }
      // подлесок: кусты, папоротники, трава у кромки, цветы, мухоморы, пни, валуны
      for (let z = -20; z < L + 120; z += 3.2 + r() * 4.5) { const sd = r() < 0.5 ? -1 : 1, x = sd > 0 ? 4.6 + r() * 6 : -5.6 - r() * 6; if (!inPond(z, x)) bush.push({ x, z, y: 0.35, ry: r() * 6, s: [0.55 + r() * 0.5, 0.5 + r() * 0.35, 0.55 + r() * 0.5], c: ['#ffffff', '#eef4ff', '#f4f0ff'][Math.floor(r() * 3)] }); }
      put(foliage([[0, 0, 0, 1, 0.8], [0.7, -0.1, 0.2, 0.65, 0.55], [-0.65, -0.12, -0.1, 0.7, 0.55]], 11, 1, '#a8b6c8', 1), VC, bush, { cast: true });
      // сугробы по кромке, сухие травинки, рябина со снегирями, снеговики, пни и валуны в шапках
      const drift = [], dry = [], rr = D.rng(3), tuft = [];
      for (let z = -30; z < L + 80; z += 1.7) for (const sd of [-1, 1]) { const x = sd > 0 ? 2.95 + r() * 0.35 : roadL - 0.5 - r() * 0.35; if (z > pz0 && z < pz1 && sd > 0) continue; drift.push({ x, z: z + r() * 0.6, y: -0.05, ry: (r() - 0.5) * 0.3, s: [0.75 + r() * 0.45, 0.16 + r() * 0.2, 1.5 + r() * 1.3] }); }
      for (let z = -30; z < L + 80; z += 2.6) { const sd = r() < 0.5 ? -1 : 1, x = sd > 0 ? 4 + r() * 5 : roadL - 1.6 - r() * 5; if (!inPond(z, x)) drift.push({ x, z, y: -0.1, ry: r() * 6, s: [1.4 + r() * 1.6, 0.22 + r() * 0.4, 1.6 + r() * 2] }); }
      put(paint(new THREE.SphereGeometry(1, 9, 4, 0, PI * 2, 0, PI / 2), '#e2ecf9', '#ffffff'), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#8fa6c8', emissiveIntensity: 0.22 }), drift, { recv: true });
      for (let i = 0; i < 8; i++) tuft.push([rr() * 6.28, 0.42 + rr() * 0.4, 0.014, 0.08 + rr() * 0.2, (rr() - 0.5) * 0.3, (rr() - 0.5) * 0.3]);
      for (let z = -20; z < L + 60; z += 1.9) { const x = r() < 0.5 ? 3.4 + r() * 3 : roadL - 1 - r() * 3; if (!inPond(z, x)) dry.push({ x, z, ry: r() * 6, s: 0.8 + r() * 0.7 }); }
      put(blades(tuft, '#a07a48', '#f0dcae'), VC2, dry);
      const row2 = [], man = [], stump = [], rock = [], berry = [at(cyl(0.05, 0.08, 1.7, 7, '#5a4438', '#7a6050'), 0, 0.85, 0)], rb = D.rng(21);
      for (let i = 0; i < 9; i++) { const an = i * 2.4, R = 0.5 + rb() * 0.45, y = 1.5 + rb() * 1.1; berry.push(tube([0, 1.1 + rb() * 0.4, 0], [Math.cos(an) * R, y, Math.sin(an) * R], 0.022, '#6d5444'), at(ball(0.15, 0.13, 0.15, '#b8141c', '#ff3a36', 8), Math.cos(an) * R, y - 0.1, Math.sin(an) * R), at(ball(0.17, 0.07, 0.17, '#ffffff', null, 8), Math.cos(an) * R, y + 0.03, Math.sin(an) * R)); }
      for (let i = 0; i < 3; i++) { const an = i * 2.1 + 0.6, x = Math.cos(an) * 0.42, z = Math.sin(an) * 0.42, y = 2.02 + i * 0.22; berry.push(at(ball(0.1, 0.11, 0.13, '#e8443a', '#ff6a55', 10), x, y, z), at(ball(0.085, 0.08, 0.15, '#6a7688', '#8b97a8', 8), x, y + 0.05, z - 0.06), at(ball(0.062, 0.062, 0.062, '#1c1a22', null, 8), x, y + 0.13, z + 0.06), at(cyl(0, 0.022, 0.05, 6, '#2a2a30'), x, y + 0.12, z + 0.13, PI / 2)); }
      for (let z = 24; z < L; z += 26 + r() * 34) { const x = r() < 0.5 ? 3.9 + r() * 2.2 : roadL - 1.6 - r() * 2; if (!inPond(z, x)) row2.push({ x, z, ry: r() * 6, s: 0.95 + r() * 0.5 }); }
      put(merge(berry), VC, row2, { cast: true });
      const sm = (hat) => merge([at(ball(0.44, 0.4, 0.44, '#d6e4f5', '#ffffff', 16), 0, 0.36, 0), at(ball(0.32, 0.3, 0.32, '#dfeaf8', '#ffffff', 16), 0, 0.92, 0), at(ball(0.22, 0.22, 0.22, '#e6effa', '#ffffff', 14), 0, 1.36, 0), at(cyl(0, 0.045, 0.26, 8, '#ff8a1f'), 0, 1.35, 0.32, PI / 2), at(paint(new THREE.TorusGeometry(0.21, 0.055, 8, 20), hat), 0, 1.17, 0, PI / 2), at(box(0.1, 0.36, 0.05, hat), 0.14, 0.98, 0.27, 0.2), at(cyl(0.2, 0.22, 0.24, 14, hat), 0, 1.6, 0), at(ball(0.07, 0.07, 0.07, '#ffffff', null, 8), 0, 1.75, 0), tube([0.28, 1, 0], [0.66, 1.26, 0.05], 0.02, '#6d5140'), tube([-0.28, 1, 0], [-0.64, 1.3, 0.05], 0.02, '#6d5140')].concat([-1, 1].map((q) => at(ball(0.03, 0.03, 0.02, '#1c1a22', null, 6), q * 0.08, 1.42, 0.2))).concat([0.8, 0.94, 1.06].map((y) => at(ball(0.03, 0.03, 0.02, '#1c1a22', null, 6), 0, y, 0.31))));
      for (let z = 60; z < L; z += 80 + r() * 70) { const x = r() < 0.6 ? 3.7 + r() * 1.2 : roadL - 1.3 - r(); if (!inPond(z, x)) man.push({ x, z, ry: (r() - 0.5) * 0.8, s: 0.9 + r() * 0.4 }); }
      put(sm(PINK), VC, man.filter((_, i) => i % 2), { cast: true }); put(sm(VIOLET), VC, man.filter((_, i) => i % 2 === 0), { cast: true });
      for (let z = 30; z < L; z += 34 + r() * 40) { const x = r() < 0.5 ? 3.9 + r() * 2 : roadL - 1.5 - r() * 2; if (!inPond(z, x)) (r() < 0.5 ? stump : rock).push({ x, z, ry: r() * 6, s: 0.8 + r() * 0.8 }); }
      put(merge([at(cyl(0.34, 0.44, 0.5, 14, '#5f4433', '#80604a'), 0, 0.25, 0), at(ball(0.38, 0.17, 0.38, '#dbe8f6', '#ffffff', 14), 0, 0.52, 0)]), VC, stump, { cast: true });
      put(merge([at(paint(new THREE.IcosahedronGeometry(0.55, 1), '#7d8396', '#b3bacb'), 0, 0.2, 0, 0, 0, 0, [1, 0.7, 0.85]), at(paint(new THREE.IcosahedronGeometry(0.46, 1), '#dbe8f6', '#ffffff'), -0.04, 0.44, 0, 0, 0, 0, [1.05, 0.4, 0.95])]), VC, rock, { cast: true });
    }
    /* дальняя стена леса */
    {
      const t = keep(wallTex()); t.repeat.set(len / 90, 1);
      for (const [xx, ry] of [[-46, PI / 2], [48, -PI / 2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 24, SEG, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide })); m.rotation.y = ry; m.position.set(xx, 11, -(z0 + len / 2)); root.add(m); }
    }
    /* пруд подо льдом: расчищенный каток с царапинами от коньков, лунки с рыбаками, сухой камыш, ёлочки по кругу */
    {
      const [ic, ix] = canv(512, 512), ri = D.rng(64); ix.fillStyle = '#bfe0f0'; ix.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 40; i++) { const s = 40 + ri() * 90, px = ri() * 512, py = ri() * 512, q = ix.createRadialGradient(px, py, 0, px, py, s); q.addColorStop(0, i % 2 ? 'rgba(140,196,222,0.5)' : 'rgba(240,250,255,0.6)'); q.addColorStop(1, 'rgba(190,224,240,0)'); ix.fillStyle = q; ix.fillRect(0, 0, 512, 512); }
      for (let i = 0; i < 60; i++) { ix.strokeStyle = 'rgba(255,255,255,' + (0.35 + ri() * 0.5) + ')'; ix.lineWidth = 0.8 + ri() * 1.4; const px = ri() * 512, py = ri() * 512; ix.beginPath(); ix.arc(px, py, 40 + ri() * 160, ri() * 6, ri() * 6 + 1.2); ix.stroke(); }
      for (let i = 0; i < 7; i++) { ix.strokeStyle = 'rgba(96,150,186,0.6)'; ix.lineWidth = 1.6; let px = ri() * 512, py = ri() * 512; ix.beginPath(); ix.moveTo(px, py); for (let k = 0; k < 7; k++) { px += (ri() - 0.5) * 130; py += (ri() - 0.5) * 130; ix.lineTo(px, py); } ix.stroke(); }
      const it = keep(tx(ic)); it.repeat.set(3, (pz1 - pz0) / 14);
      const shore = (x0, x1, y, mat) => { const n = Math.ceil((pz1 - pz0) / 9), geo = new THREE.PlaneGeometry(x1 - x0, pz1 - pz0, 6, n).rotateX(-PI / 2).translate((x0 + x1) / 2, y, -(pz0 + pz1) / 2), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const z = -p.getZ(i), q = clamp(Math.min(z - pz0, pz1 - z) / 26, 0, 1); if (p.getX(i) < x0 + 0.1) p.setX(i, x0 + 0.5 * Math.sin(z * 0.17) + 0.3 * Math.sin(z * 0.41) + (1 - Math.sqrt(q)) * 14); } const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; root.add(m); return m; };
      shore(5.4, 46, 0.012, lam({ color: '#a9c8de' })); shore(5.9, 46, 0.022, new THREE.MeshStandardMaterial({ map: it, roughness: 0.12, metalness: 0.15, envMap: D.Fx3D.env || null, envMapIntensity: 0.9 }));
      const reed = [], rr = D.rng(8), rl = []; for (let i = 0; i < 12; i++) rl.push([rr() * 6.28, 0.9 + rr() * 0.7, 0.02, 0.1 + rr() * 0.22, (rr() - 0.5) * 0.4, (rr() - 0.5) * 0.4]);
      const rg = merge([blades(rl, '#a8804a', '#f0dcae')].concat([[0.05, 1.45, 0], [-0.14, 1.3, 0.1]].flatMap(([x, y, z]) => [at(cyl(0.045, 0.045, 0.26, 8, '#7a4a28'), x, y, z), at(ball(0.06, 0.05, 0.06, '#ffffff', null, 8), x, y + 0.14, z), at(cyl(0.012, 0.012, y, 5, '#c8a468'), x, y / 2, z)])));
      for (let z = pz0 + 12; z < pz1 - 12; z += 7 + r() * 10) for (let i = 0; i < 3; i++) reed.push({ x: 5.8 + r() * 1.1, z: z + r() * 2, ry: r() * 6, s: 0.7 + r() * 0.5 });
      put(rg, VC2, reed);
      const fish = [], tree = []; for (let z = pz0 + 24; z < pz1 - 20; z += 13 + r() * 9) fish.push({ x: 8.5 + r() * 9, z, ry: r() * 6.28, s: 1.05 }); for (let z = pz0 + 8; z < pz1; z += 11) tree.push({ x: 20 + r() * 8, z, y: 0, s: [1, 2.6, 1] });
      const hole = [at(cyl(0.24, 0.24, 0.02, 18, '#2c5a78'), 0, 0.035, 0.75), at(paint(new THREE.TorusGeometry(0.27, 0.06, 6, 18), '#eaf4fc'), 0, 0.045, 0.75, PI / 2)];
      put(merge(make.angler(true).concat(hole)), VC, fish, { cast: true }); put(spruceGeo(5, 7), VC, tree);
      // конькобежцы: катаются по кругу
      st.skaters = []; for (let i = 0; i < 8; i++) st.skaters.push({ z: lerp(pz0 + 30, pz1 - 30, (i + r()) / 8), x: 12 + r() * 4, R: 2.2 + r() * 1.6, p: r() * 6, v: 0.7 + r() * 0.5, look: Object.assign(D.randomLook(r, false), { winter: true, cap: [PINK, LIME, '#ffffff', '#ffd23f'][i % 4] }) });
    }
    /* фонари, скамейки, указатели */
    {
      const lampL = [], bench = [], sign = [];
      for (const d of D.DISTRICTS) { const a = kz(d.from), b = kz(d.to); if (d.lamps || d.pond || d.picnic) for (let z = a + 8; z < b; z += 20) { lampL.push({ x: 3.35, z }); lampL.push({ x: roadL - 0.9, z: z + 10 }); } if (d.lamps || d.picnic || d.id === 'birch') for (let z = a + 14; z < b; z += 26 + r() * 10) bench.push({ x: 4.1, z, ry: -PI / 2 }); }
      put(merge([at(cyl(0.05, 0.08, 3.4, 10, '#26313a', '#3a4852'), 0, 1.7, 0), at(cyl(0.12, 0.15, 0.22, 10, '#26313a'), 0, 0.11, 0), at(cyl(0.2, 0.08, 0.1, 10, '#26313a'), 0, 3.45, 0), at(cyl(0.03, 0.22, 0.14, 10, '#26313a'), 0, 3.98, 0), at(ball(0.2, 0.1, 0.2, '#ffffff', null, 10), 0, 4.06, 0)]), VC, lampL, { cast: true });
      put(new THREE.SphereGeometry(0.21, 14, 10).translate(0, 3.7, 0), new THREE.MeshBasicMaterial({ color: '#ffdf9a' }), lampL);
      const bl = [at(rbox(1.7, 0.07, 0.16, 0.025, '#c98f52', '#dba869'), 0, 0.46, 0.12), at(rbox(1.7, 0.07, 0.16, 0.025, '#c98f52', '#dba869'), 0, 0.46, -0.08), at(rbox(1.7, 0.16, 0.06, 0.02, '#c98f52', '#dba869'), 0, 0.76, -0.22, -0.2), at(rbox(1.7, 0.14, 0.06, 0.02, '#c98f52', '#dba869'), 0, 0.95, -0.26, -0.2)]; for (const s of [-0.68, 0.68]) bl.push(at(box(0.07, 0.46, 0.42, '#33414a'), s, 0.23, 0), at(box(0.06, 0.62, 0.05, '#33414a'), s, 0.75, -0.24, -0.2));
      bl.push(at(rbox(1.62, 0.13, 0.4, 0.06, '#dbe8f6', '#ffffff'), 0, 0.55, 0.02), at(rbox(1.62, 0.09, 0.12, 0.04, '#ffffff'), 0, 1.06, -0.28)); put(merge(bl), VC, bench, { cast: true });
      D.DISTRICTS.slice(1).forEach((d, i) => { const grp = new THREE.Group(); grp.position.set(i % 2 ? roadL - 1.5 : 3.7, 0, Z(kz(d.from))); const m = new THREE.Mesh(merge([at(cyl(0.09, 0.11, 2.4, 10, '#6d4c34', '#8a6446'), 0, 1.2, 0), at(ball(0.16, 0.11, 0.16, '#ffffff', null, 10), 0, 2.44, 0)]), VC); m.castShadow = true; grp.add(m);
        const f = new THREE.MeshLambertMaterial({ map: T.text(d.name, { bg: '#9a6a3c', fg: '#fff3d6', w: 512, h: 96 }) }), w = lam({ color: '#80552f' }), b = new THREE.Mesh(D.Fx3D.rbox(2.3, 0.44, 0.09, 0.04), w); b.position.set(0, 1.95, 0.06); b.castShadow = true; grp.add(b); const p = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 0.36), f); p.position.set(0, 1.95, 0.115); grp.add(p); grp.rotation.y = i % 2 ? 0.25 : -0.25; root.add(grp); st.landmarks.push({ mesh: grp, z: kz(d.from) }); });
    }
    /* верёвочный парк: площадки на соснах, канатные мосты над тропой, шины */
    {
      const d = D.DISTRICTS.find((q) => q.ropes), a = kz(d.from) + 14, b = kz(d.to) - 10; let n = 0;
      for (let z = a; z < b; z += 34, n++) {
        const y = 4.9 + (n % 3) * 0.5, xl = roadL - 1.8, xr = 4.6, L2 = xr - xl, list = [];
        for (const x of [xl, xr]) list.push(at(cyl(0.2, 0.3, 11, 10, '#6d5140', '#e0935a'), x, 5.5, 0), at(cyl(0.95, 0.95, 0.12, 14, '#b98a55', '#d6aa70'), x, y, 0), at(cyl(0.34, 0.34, 0.5, 12, '#7b8f3a'), x, y - 0.5, 0));
        const N = 13; for (let i = 0; i <= N; i++) { const q = i / N, sag = -0.75 * 4 * q * (1 - q), x = lerp(xl + 0.8, xr - 0.8, q); if (n % 2 === 0) list.push(at(rbox(0.3, 0.07, 1, 0.02, '#c2935c', '#dcb27a'), x, y + sag, 0)); else if (i % 3 === 1) list.push(at(paint(new THREE.TorusGeometry(0.32, 0.11, 8, 18), ['#ff2e93', '#2b2b33', '#c8ff1a', '#2f9bff'][i % 4]), x, y + sag - 0.45, 0), tube([x, y + sag + 0.5, 0], [x, y + sag - 0.15, 0], 0.015, '#e8dcc0')); if (i < N) for (const zz of [-0.5, 0.5]) for (const dy of [0, 0.95]) { const q2 = (i + 1) / N, s2 = -0.75 * 4 * q2 * (1 - q2); list.push(tube([x, y + sag + dy, zz], [lerp(xl + 0.8, xr - 0.8, q2), y + s2 + dy, zz], 0.022, '#efe2c2')); } }
        const cr = foliage([[0, 0, 0, 1.6, 0.7], [0.9, -0.6, 0.2, 1, 0.45], [-0.9, -0.4, -0.3, 1, 0.45]], 20 + n, 1, '#4f8f5c', 0.95); list.push(at(cr, xl, 11, 0, 0, n, 0, 1.6), at(foliage([[0, 0, 0, 1.6, 0.7], [0.9, -0.6, 0.2, 1, 0.45], [-0.9, -0.4, -0.3, 1, 0.45]], 40 + n, 1, '#4a8a5a', 0.95), xr, 11.3, 0, 0, n * 2, 0, 1.6));
        const m = new THREE.Mesh(merge(list), VC); m.position.z = Z(z); m.castShadow = true; root.add(m); st.landmarks.push({ mesh: m, z });
      }
    }
    /* мостики над тропой: бревенчатые */
    for (const bk of D.BRIDGES) {
      const z = kz(bk), l = [], xl = roadL - 1.4, xr = 3.9;
      for (const x of [xl, xr]) for (const zz of [-1, 1]) l.push(at(cyl(0.2, 0.24, 4.7, 10, '#6d4c34', '#a87848'), x, 2.35, zz));
      for (let i = 0; i < 26; i++) l.push(at(rbox(0.3, 0.12, 2.7, 0.03, '#b98a55', '#d9ae76'), xl - 1.4 + i * 0.35, 4.75 + 0.35 * Math.sin(i / 25 * PI), 0));
      for (const zz of [-1.25, 1.25]) { for (let i = 0; i < 9; i++) l.push(at(cyl(0.06, 0.06, 1, 8, '#8a6446'), xl - 1.2 + i * 1.06, 5.3 + 0.35 * Math.sin(i / 8 * PI), zz)); for (let i = 0; i < 8; i++) l.push(tube([xl - 1.2 + i * 1.06, 5.8 + 0.35 * Math.sin(i / 8 * PI), zz], [xl - 1.2 + (i + 1) * 1.06, 5.8 + 0.35 * Math.sin((i + 1) / 8 * PI), zz], 0.07, '#a87848')); }
      for (let i = 0; i < 9; i++) for (const zz of [-1.25, 1.25]) l.push(at(ball(0.13, 0.09, 0.13, '#ffffff', null, 8), xl - 1.2 + i * 1.06, 5.86 + 0.35 * Math.sin(i / 8 * PI), zz)); for (let i = 0; i < 26; i++) l.push(at(ball(0.2, 0.07, 1.3, '#e6f0fb', '#ffffff', 8), xl - 1.4 + i * 0.35, 4.83 + 0.35 * Math.sin(i / 25 * PI), 0));
      const m = new THREE.Mesh(merge(l), VC); m.position.z = Z(z); m.castShadow = true; root.add(m); st.landmarks.push({ mesh: m, z });
    }
    /* дачи Переделкина: дом с верандой, штакетник, яблони */
    {
      const d = D.DISTRICTS.find((q) => q.dacha), a = kz(d.from) + 10, b = kz(d.to) - 8, pick = []; let n = 0;
      for (let z = a; z < b; z += 1.92) pick.push({ x: roadL - 2.2, z, c: Math.floor((z - a) / 26) % 2 ? '#ffffff' : '#bfe0c4' });
      const fn = [at(box(0.04, 0.06, 1.92, '#d8dcdc'), -0.04, 0.32, 0), at(box(0.04, 0.06, 1.92, '#d8dcdc'), -0.04, 0.75, 0)]; for (let i = 0; i < 6; i++) fn.push(at(box(0.05, 0.98, 0.16, '#e9ecec', '#ffffff'), 0, 0.54, -0.8 + i * 0.32), at(box(0.09, 0.06, 0.2, '#ffffff'), 0, 1.05, -0.8 + i * 0.32));
      put(merge(fn), VC, pick, { cast: true });
      const WALL = [['#4f9a72', '#6cb98e'], ['#d9a648', '#efc46a'], ['#5a86b8', '#7ba6d6'], ['#b8604a', '#d27f66']], ROOF = ['#7d4030', '#4e5a66', '#6a3a4a', '#3f6a52'];
      for (let z = a + 12; z < b - 10; z += 26, n++) {
        const [w0, w1] = WALL[n % 4], l = [], RF = ROOF[n % 4];
        l.push(at(box(6.4, 0.5, 7.4, '#8d8a88'), 0, 0.25, 0), at(box(6, 3, 7, w0, w1), 0, 2, 0)); for (let i = 0; i < 9; i++) l.push(at(box(6.06, 0.035, 7.06, w0), 0, 0.72 + i * 0.32, 0));
        const gable = new THREE.Shape(); gable.moveTo(-3, 0); gable.lineTo(3, 0); gable.lineTo(0, 2.7); gable.closePath();
        l.push(at(paint(new THREE.ExtrudeGeometry(gable, { depth: 6.9, bevelEnabled: false }), w1, w0), 0, 3.5, -3.45));
        for (const s of [-1, 1]) l.push(at(box(4.5, 0.16, 7.9, RF), s * 1.62, 4.78, 0, 0, 0, -s * 0.733), at(rbox(4.4, 0.34, 7.8, 0.15, '#dce8f6', '#ffffff'), s * 1.72, 4.95, 0, 0, 0, -s * 0.733));
        l.push(at(box(0.7, 1.5, 0.7, '#b0583f', '#c8705a'), 1.1, 6, -1.6), at(box(0.84, 0.12, 0.84, '#e8e2da'), 1.1, 6.78, -1.6), at(ball(0.4, 0.16, 0.4, '#ffffff', null, 10), 1.1, 6.86, -1.6));
        const win = (x, y, zz, ry) => { l.push(at(box(1.15, 1.3, 0.1, '#ffffff'), x, y, zz, 0, ry, 0), at(box(0.9, 1.05, 0.13, '#ffb54a', '#ffe9a0'), x, y, zz, 0, ry, 0), at(box(0.06, 1.05, 0.16, '#ffffff'), x, y, zz, 0, ry, 0), at(box(0.9, 0.06, 0.16, '#ffffff'), x, y + 0.15, zz, 0, ry, 0)); };
        win(3.02, 2.1, -1.9, PI / 2); win(3.02, 2.1, 1.9, PI / 2); win(-1.5, 2.1, 3.52, 0); win(1.5, 2.1, 3.52, 0); win(0, 4.4, 3.5, 0);
        // веранда к тропе
        l.push(at(box(2, 0.18, 3, '#b98a55', '#d6aa70'), 4, 0.6, 0), at(box(2.4, 0.12, 3.5, RF), 4.05, 3.05, 0, 0, 0, -0.16), at(rbox(2.36, 0.24, 3.44, 0.1, '#dce8f6', '#ffffff'), 4.07, 3.2, 0, 0, 0, -0.16)); for (const zz of [-1.35, 1.35]) l.push(at(cyl(0.07, 0.07, 2.4, 8, '#ffffff'), 4.85, 1.85, zz)); l.push(at(box(0.08, 2, 0.95, '#7a4a28', '#9a6238'), 3.05, 1.7, 0));
        const m = new THREE.Mesh(merge(l), VC); m.position.set(-15.5 - (n % 2) * 2, 0, Z(z)); m.castShadow = true; m.receiveShadow = true; root.add(m); st.landmarks.push({ mesh: m, z });
      }
      const ap = []; for (let z = a + 2; z < b; z += 9 + r() * 6) ap.push({ x: roadL - 4.2 - r() * 3, z, s: 0.9 + r() * 0.4, ry: r() * 6 });
      const fr = [at(cyl(0.09, 0.15, 1.5, 8, '#6d4c34'), 0, 0.75, 0), at(foliage([[0, 0, 0, 1.1, 0.9], [0.7, -0.1, 0.2, 0.7, 0.6], [-0.7, 0, -0.2, 0.7, 0.6]], 33, 1, '#b4c4d8', 1), 0, 2, 0)]; for (let i = 0; i < 14; i++) { const an = i * 2.4; fr.push(at(ball(0.1, 0.1, 0.1, '#c2141c', '#ff4a3a', 7), Math.cos(an) * 1.1, 1.7 + (i % 5) * 0.2, Math.sin(an) * 1.05)); }
      put(merge(fr), VC, ap, { cast: true });
    }
    /* поляна: столы для пикника, шатры, у финиша — огромный самовар */
    {
      const d = D.DISTRICTS.find((q) => q.picnic), a = kz(d.from) + 10, tab = [];
      for (let z = a; z < L - 12; z += 15) { tab.push({ x: 6.4 + r() * 3, z, ry: r() * 0.6 }); if (r() < 0.6) tab.push({ x: roadL - 3.5 - r() * 3, z: z + 6, ry: r() * 0.6 }); }
      const cloth = (c) => merge([at(rbox(1.9, 0.08, 1, 0.03, '#ffffff'), 0, 0.78, 0), at(box(1.92, 0.3, 0.02, c), 0, 0.66, 0.5), at(box(1.92, 0.3, 0.02, c), 0, 0.66, -0.5), at(box(1.9, 0.07, 0.3, '#b98a55'), 0, 0.45, 0.85), at(box(1.9, 0.07, 0.3, '#b98a55'), 0, 0.45, -0.85), at(box(0.1, 0.78, 1.5, '#8a6446'), 0.7, 0.39, 0), at(box(0.1, 0.78, 1.5, '#8a6446'), -0.7, 0.39, 0), at(ball(0.13, 0.17, 0.13, '#e0a020', '#ffd76a', 12), 0.5, 0.98, 0.1), at(cyl(0.06, 0.09, 0.08, 10, '#e0a020'), 0.5, 1.16, 0.1), at(cyl(0.1, 0.07, 0.12, 12, '#ffffff'), -0.2, 0.88, 0.2), at(cyl(0.1, 0.07, 0.12, 12, '#ff2e93'), -0.55, 0.88, -0.15), at(cyl(0.24, 0.2, 0.05, 14, '#f0c070', '#ffe0a0'), 0.05, 0.85, -0.2)]);
      put(cloth('#ff4a5a'), VC, tab.filter((_, i) => i % 2)); put(cloth('#2f9bff'), VC, tab.filter((_, i) => i % 2 === 0));
      const lathe = (pts, col) => new THREE.Mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), 40), std(col, { metalness: 0.85, roughness: 0.18, envMapIntensity: 1.5 }));
      const sam = new THREE.Group(), gold = '#ffc54a'; sam.add(lathe([[0, 0], [1.5, 0], [1.6, 0.22], [1.2, 0.4], [0.62, 0.62], [0.55, 1], [0.95, 1.25], [1.55, 1.7], [1.95, 2.6], [2.02, 3.6], [1.8, 4.3], [2.05, 4.42], [2.05, 4.6], [1.35, 4.75], [1, 5.05], [0.62, 5.15], [0.6, 5.7], [0.95, 5.85], [0.95, 6], [0, 6.02]], gold));
      const gm = std(gold, { metalness: 0.85, roughness: 0.2, envMapIntensity: 1.5 }), blk = std('#2a1a14');
      for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.11, 10, 24, PI * 1.2), gm); h.position.set(s * 1.95, 3.5, 0); h.rotation.z = s > 0 ? -PI * 0.6 : PI * 0.4; sam.add(h); }
      const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1, 14).rotateX(PI / 2), gm); tap.position.set(0, 1.75, 1.95); sam.add(tap); const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.4, 12), gm); nz.position.set(0, 1.55, 2.4); sam.add(nz); const kn = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.12), blk); kn.position.set(0, 2.05, 2.25); sam.add(kn);
      const pot = lathe([[0, 0], [0.42, 0.02], [0.58, 0.28], [0.5, 0.56], [0.3, 0.66], [0.32, 0.72], [0.08, 0.84], [0.1, 0.94], [0, 0.98]], '#ffffff'); pot.material.metalness = 0.05; pot.position.y = 6; sam.add(pot); const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.6, 10), pot.material); sp.position.set(0.66, 6.42, 0); sp.rotation.z = -0.8; sam.add(sp);
      const lab = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.9, 40, 1, true, -0.62, 1.24), new THREE.MeshBasicMaterial({ map: T.text('DUSTY', { bg: PINK, fg: '#ffffff', stripe: LIME, w: 512, h: 160 }) })); lab.position.y = 3.1; sam.add(lab);
      sam.traverse((o) => { if (o.isMesh && o !== lab) o.castShadow = true; }); sam.position.set(6.9, 0, Z(L + 9)); sam.rotation.y = -0.35; root.add(sam); st.landmarks.push({ mesh: sam, z: L + 9 }); st.steam = { x: 6.9, z: L + 9 }; st.puffs = []; for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.radial('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false })); root.add(s); st.puffs.push(s); }
      // ёлка у финиша
      const fir = new THREE.Group(), fm = new THREE.Mesh(spruceGeo(8, 11), VC); fm.scale.set(3.4, 10.5, 3.4); fm.position.y = 1.2; fm.castShadow = true; fir.add(fm); const tr = new THREE.Mesh(cyl(0.25, 0.32, 1.6, 10, '#5a4032'), VC); tr.position.y = 0.8; fir.add(tr); st.lights = []; for (let c = 0; c < 3; c++) { const lm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshBasicMaterial({ color: [PINK, LIME, '#ffd23f'][c] }), 24), m4 = new THREE.Matrix4(); lm.userData.c = [PINK, LIME, '#ffd23f'][c]; lm.userData.live = true; for (let i = 0; i < 24; i++) { const q = (i * 3 + c) / 72, an = q * 46; m4.makeTranslation(Math.cos(an) * 3.3 * (1 - q) * 0.93, 1.5 + q * 9.6, Math.sin(an) * 3.3 * (1 - q) * 0.93); lm.setMatrixAt(i, m4); } lm.frustumCulled = false; fir.add(lm); st.lights.push(lm); }
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshBasicMaterial({ color: '#ffe14a' })); star.position.y = 12.3; fir.add(star); fir.position.set(roadL - 5.2, 0, Z(L + 7)); root.add(fir); st.landmarks.push({ mesh: fir, z: L + 7 });
    }
    /* арки: брёвна и доска с надписью */
    const arch = (z, text, bg, fg) => {
      const grp = new THREE.Group(), xl = roadL - 0.45, xr = 2.95, l = []; for (const x of [xl, xr]) l.push(at(cyl(0.17, 0.22, 5.6, 12, '#6d4c34', '#b07e4e'), x, 2.8, 0), at(ball(0.5, 0.26, 0.5, '#dbe8f6', '#ffffff', 12), x, 0.05, 0)); l.push(at(cyl(0.13, 0.13, xr - xl + 1.4, 10, '#8a6446', '#b07e4e'), (xl + xr) / 2, 5.75, 0, 0, 0, PI / 2), at(ball((xr - xl) / 2 + 0.6, 0.1, 0.16, '#e6f0fb', '#ffffff', 16), (xl + xr) / 2, 5.89, 0), tube([xl, 4.4, 0], [xl + 1, 5.6, 0], 0.08, '#8a6446'), tube([xr, 4.4, 0], [xr - 1, 5.6, 0], 0.08, '#8a6446'));
      const m = new THREE.Mesh(merge(l), VC); m.castShadow = true; grp.add(m);
      const sd = lam({ color: bg }), f = new THREE.MeshBasicMaterial({ map: T.text(text, { bg, fg, w: 768, h: 144 }) }), b = new THREE.Mesh(new THREE.BoxGeometry(xr - xl - 0.5, 1.1, 0.16), [sd, sd, sd, sd, f, f]); b.position.set((xl + xr) / 2, 4.95, 0.1); b.castShadow = true; grp.add(b); grp.position.z = Z(z); root.add(grp); st.landmarks.push({ mesh: grp, z });
    };
    arch(D.START_Z, 'СТАРТ', VIOLET, LIME); arch(L, 'ФИНИШ', INK, '#ffffff'); for (const k of D.KM_MARKS) arch(kz(k), k + ' КМ', '#7a4a28', '#fff3d6');
    /* точки Дасти, лучи солнца, пылинки в воздухе */
    for (const rv of sc.raves) W3.raveSpot(root, st, rv.z);
    {
      const n = 420, p = new Float32Array(n * 3); st.flake = []; for (let i = 0; i < n; i++) st.flake.push({ x: (r() - 0.5) * 26, y: r() * 9, z: -r() * 44, v: 0.9 + r() * 1.1 });
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(p, 3)); const pts = new THREE.Points(pg, new THREE.PointsMaterial({ map: T.radial('rgba(255,255,255,1)', 'rgba(255,255,255,0)'), color: '#ffffff', size: 0.17, transparent: true, opacity: 0.95, depthWrite: false, fog: false })); pts.frustumCulled = false; root.add(pts); st.snow = pts;
      // стаи грачей на тропе и у тропы
      st.rooks = []; const flock = {}; for (let z = 90; z < L - 60; z += 110 + r() * 90) { const grp = new THREE.Group(), birds = [], cx = r() < 0.5 ? 3.3 : roadL - 0.9; grp.position.set(cx, 0.02, Z(z)); for (let i = 0; i < 5; i++) { const b = make.rook(flock), sd = cx > 0 ? 1 : -1; b.g.scale.setScalar(1.25); grp.add(b.g); birds.push({ m: b.g, w: b.w, x: (r() - 0.5) * 1.3, z: (r() - 0.5) * 3.4, ry: r() * 6.28, d: r() * 0.35, vx: sd * (1.2 + r() * 2.4), vz: -(2.5 + r() * 4) }); } root.add(grp); st.rooks.push({ grp, z, birds }); }
    }
    W3.sky(scene, st);
    // одежда по погоде: болельщики все в зимнем, из соперников каждый четвёртый всё равно в шортах
    const CAPS = [PINK, LIME, '#ffffff', '#ffd23f', VIOLET, '#ff7a1a'];
    sc.fans.forEach((f, i) => { f.look.winter = true; f.look.cap = f.look.cap || CAPS[i % 6]; }); g.rivals.forEach((rv, i) => { if (rv.look && i % 4) { rv.look.winter = true; rv.look.cap = rv.look.cap || CAPS[i % 6]; } });
    st.windows = root.children.filter((o) => o.isInstancedMesh && o.count > 12).map((o) => new D.Fx3D.Windowed(o, o.userData.win || { back: 24, front: 235, step: 12 }));
    return st;
  };

  F.update = function (st, g, cam, t, km) {
    for (const w of st.windows) w.update(g.pz);
    for (const l of st.landmarks) { const dz = l.z - g.pz; l.mesh.visible = dz > -24 && dz < 235; }
    if (st.water) { st.water.offset.y = -t * 0.02; st.water.offset.x = Math.sin(t * 0.3) * 0.02; }
    // снег падает вокруг камеры: хлопья живут в мировых координатах, вышедшие за край объёма возвращаются с другой стороны
    { const p = st.snow.geometry.attributes.position, a = p.array, cz = cam.position.z; for (let i = 0; i < p.count; i++) { const k = i * 3; const s = st.flake[i]; let y = s.y - ((t * s.v) % 9); if (y < 0) y += 9; const span = 44; let z = s.z - cz; z = z - Math.floor((z + 42) / span) * span; a[k] = s.x + Math.sin(t * 0.8 + i) * 0.35 + cam.position.x * 0.6; a[k + 1] = y; a[k + 2] = cz + z; } p.needsUpdate = true; }
    // грачи: сидят у тропы, при герое взлетают и уходят в лес
    for (const f of st.rooks) { const dz = f.z - g.pz, v = dz > -40 && dz < 150; f.grp.visible = v; if (!v) continue; if (dz < 21 && !f.t0) f.t0 = t; const q = f.t0 ? t - f.t0 : 0; for (const b of f.birds) { const u = Math.max(0, q - b.d); b.m.position.set(b.x + b.vx * u, u ? 0.3 * u + 1.5 * u * u : 0, b.z + b.vz * u); b.m.rotation.y = u ? Math.atan2(-b.vx, -b.vz) : b.ry; b.m.rotation.x = u ? 0.35 : 0.1 * Math.max(0, Math.sin(t * 5 + b.d * 9)); b.w.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (u ? 0.25 + 0.85 * Math.sin(u * 19) : -1.25); }); } if (q > 3.2) f.grp.visible = false; if (f.t0 && dz > 60) f.t0 = 0; }
    if (st.steam) st.puffs.forEach((s, i) => { const q = (t * 0.28 + i / st.puffs.length) % 1; s.visible = Math.abs(st.steam.z - g.pz) < 220; s.position.set(st.steam.x + Math.sin(q * 5 + i) * 0.3 + q * 0.8, 7.2 + q * 4.5, Z(st.steam.z)); s.scale.setScalar(0.8 + q * 3.2); s.material.opacity = 0.55 * (1 - q) * Math.min(1, q * 6); });
    if (st.lights) st.lights.forEach((l, i) => { l.material.color.set((Math.floor(t * 2) + i) % 3 ? l.userData.c : '#ffffff'); });
    D.World3D.skyUpdate(st, cam, t, km); D.World3D.raveUpdate(st, g, t);
  };
  F.dispose = function (st) { st.own.forEach((t) => t.dispose()); };

  /* ---------- препятствия трассы ---------- */
  const M = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.6, envMap: D.Fx3D.env || null, envMapIntensity: 0.4 }, o || {}));
  const cast = (o) => { o.traverse((c) => { if (c.isMesh) c.castShadow = true; }); return o; };
  const make = {
    // сложенные брёвна под снегом: сосна, берёза, ель
    log(k) {
      const g = new THREE.Group(), body = new THREE.Group(), l = [], bark = [['#7a5138', '#c07a4a'], ['#a8764a', '#d9a468'], ['#5a4032', '#7d5a44']][k], cut = '#f0cf9a', rr = D.rng(k + 40);
      const lg = (y, z, r, len) => { l.push(at(cyl(r, r, len, 16, bark[1], bark[0]), 0, y, z, 0, 0, PI / 2)); for (const s of [-1, 1]) { l.push(at(cyl(r * 0.9, r * 0.9, 0.02, 16, cut), s * len / 2, y, z, 0, 0, PI / 2), at(cyl(r * 0.55, r * 0.55, 0.026, 14, '#d29f62'), s * len / 2, y, z, 0, 0, PI / 2), at(cyl(r * 0.28, r * 0.28, 0.032, 10, cut), s * len / 2, y, z, 0, 0, PI / 2)); }
        for (let i = 0; i < 7; i++) { const a = rr() * 6.28, x = (rr() - 0.5) * (len - 0.2); l.push(at(cyl(0.02, 0.04, 0.12, 6, bark[0]), x, y + Math.abs(Math.sin(a)) * r, z + Math.cos(a) * r, 0.6, 0, 0.4)); } };
      lg(0.19, 0.2, 0.19, 1.36); lg(0.19, -0.2, 0.19, 1.3); lg(0.5, 0, 0.18, 1.34);
      for (let i = 0; i < 6; i++) l.push(at(ball(0.18, 0.07 + rr() * 0.03, 0.16, '#dbe8f6', '#ffffff', 10), -0.54 + i * 0.216, 0.67, (rr() - 0.5) * 0.05)); for (const z of [-0.36, 0.36]) for (let i = 0; i < 4; i++) l.push(at(ball(0.2, 0.09, 0.13, '#dbe8f6', '#ffffff', 8), -0.5 + i * 0.33, 0.03, z));
      // яркая лента — чтобы завал было видно на снегу издалека
      for (const x of [-0.42, 0.42]) l.push(at(cyl(0.2, 0.2, 0.11, 16, k === 1 ? '#ff7a1a' : PINK), x, 0.19, 0.2, 0, 0, PI / 2), at(cyl(0.19, 0.19, 0.11, 16, k === 1 ? '#ff7a1a' : PINK), x, 0.5, 0, 0, 0, PI / 2));
      body.add(new THREE.Mesh(merge(l), M())); g.add(body); g.userData.body = body; return cast(g);
    },
    // сугробик: надутый ветром снег с гребнем; из него торчит то, что потеряли до тебя. k: 0 — веточки, 1 — варежка, 2 — кончик лыжи; wide — на две полосы
    drift(k, wide) {
      const g = new THREE.Group(), rr = D.rng(60 + k * 7 + (wide ? 3 : 0)), W = wide ? 1.36 : 0.66, Dp = 0.46, NA = wide ? 40 : 28, NR = 9, ph = rr() * 6;
      const top = wide ? [[-0.66, 0.4, 0.46], [0.08, 0.24, 0.5], [0.72, 0.46, 0.42]] : [[-0.1, 0.46, 0.42], [0.3, 0.26, 0.3]]; // вершины: x, высота, ширина
      const H = (x, z, q) => { let h = 0; for (const t of top) h = Math.max(h, t[1] * Math.exp(-(((x - t[0]) / t[2]) ** 2) - (((z + 0.07) / 0.3) ** 2))); return (h + 0.05 + 0.018 * Math.sin(x * 9 + ph) * Math.sin(z * 11)) * clamp((1 - q) * 3.2, 0, 1) ** 0.6; };
      const pos = [], col = [], idx = [], lo = new THREE.Color('#5f86c8'), hi = new THREE.Color('#ffffff'), c = new THREE.Color();
      for (let i = 0; i <= NR; i++) for (let n = 0; n < NA; n++) { const q = i / NR, a = n / NA * PI * 2, e = 1 + 0.07 * Math.sin(a * 3 + ph) + 0.05 * Math.sin(a * 5 + ph * 2), x = Math.cos(a) * W * q * e, z = Math.sin(a) * Dp * q * e, y = H(x, z, q); pos.push(x, y, z); }
      for (let i = 0; i < NR; i++) for (let n = 0; n < NA; n++) { const a = i * NA + n, b = i * NA + (n + 1) % NA, d = a + NA, e = b + NA; idx.push(a, e, d, a, b, e); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      // склон, обращённый к бегуну, — в синей тени, гребень белый: на снегу сугроб читается издалека
      const nr = geo.attributes.normal; for (let i = 0; i < nr.count; i++) { const y = pos[i * 3 + 1]; c.copy(lo).lerp(hi, clamp(0.12 + y / 0.42 * 0.75 + clamp(nr.getY(i) - 0.62, 0, 1) * 0.9 - clamp(nr.getZ(i), 0, 1) * 0.35, 0, 1)); col.push(c.r, c.g, c.b); } geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const snow = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#8fa6c8', emissiveIntensity: 0.06 })); g.add(snow);
      const l = [], px = wide ? 0.7 : -0.1, py = wide ? 0.42 : 0.44; // снежные комья у подножия
      for (let i = 0; i < (wide ? 7 : 4); i++) { const a = rr() * 6.28, s = 0.035 + rr() * 0.04; l.push(at(ball(s, s * 0.8, s, '#a9c0e4', '#ffffff', 8), Math.cos(a) * W * 1.04, s * 0.5, Math.sin(a) * Dp * 1.06)); }
      if (k === 0 || wide) for (const [x, a, h] of [[px - 0.2, 0.35, 0.42], [px - 0.13, -0.25, 0.34], [px - 0.26, 0.7, 0.28]]) l.push(at(cyl(0.01, 0.018, h, 6, '#7a4f33', '#a8764a'), x, 0.3 + h * 0.4, -0.04, 0.12, 0, -a));
      if (k === 1) l.push(at(ball(0.075, 0.1, 0.05, PINK, null, 14), px, py + 0.07, -0.04, 0.2, 0, -0.25), at(ball(0.03, 0.055, 0.03, PINK, null, 10), px + 0.075, py + 0.04, -0.04, 0, 0, -0.8), at(cyl(0.062, 0.062, 0.05, 14, LIME), px - 0.02, py - 0.03, -0.04, 0.2, 0, -0.25));
      if (k === 2) l.push(at(box(0.075, 0.5, 0.022, LIME), px, py + 0.12, -0.05, -0.32, 0, 0.16), at(ball(0.0375, 0.07, 0.013, LIME, null, 12), px - 0.04, py + 0.37, -0.13, -0.6, 0, 0.16), at(box(0.077, 0.06, 0.024, PINK), px - 0.02, py + 0.24, -0.09, -0.32, 0, 0.16));
      // флажок, каким метят препятствия на лыжне
      const flag = (x, y, z, col2, s) => { l.push(at(cyl(0.013, 0.013, 0.62, 8, '#f4f4f4'), x, y + 0.24, z)); for (let i = 0; i < 5; i++) l.push(at(box(0.075, 0.2 - i * 0.034, 0.014, col2), x + s * (0.045 + i * 0.066), y + 0.44, z + 0.018 * Math.sin(i * 1.4))); };
      flag(wide ? -0.7 : 0.3, wide ? 0.34 : 0.2, 0.02, k === 1 ? '#ff7a1a' : PINK, k === 2 ? -1 : 1); if (wide) flag(1.02, 0.2, 0.02, k === 1 ? '#ff7a1a' : PINK, 1);
      g.add(new THREE.Mesh(merge(l), M())); return cast(g);
    },
    // лиса: рыжая, в паре — чернобурка. Смотрит в −z, как собака
    fox(alt) {
      const fur = alt ? ['#2c2d38', '#5a5d70'] : ['#d2560f', '#ff8f2e'], lt = alt ? '#c9cede' : '#fff4e2', dk = '#1d1718', g = new THREE.Group(), b = new THREE.Group(); g.add(b);
      b.add(new THREE.Mesh(merge([at(ball(0.155, 0.16, 0.36, ...fur), 0, 0, 0), at(ball(0.13, 0.12, 0.24, lt), 0, -0.06, -0.1), at(ball(0.15, 0.17, 0.17, ...fur), 0, 0.05, -0.27, -0.4), at(ball(0.12, 0.13, 0.1, lt), 0, 0, -0.36)]), M({ roughness: 0.85 })));
      const head = new THREE.Group(); head.position.set(0, 0.2, -0.42); b.add(head);
      head.add(new THREE.Mesh(merge([at(ball(0.15, 0.125, 0.14, ...fur), 0, 0, 0), at(paint(new THREE.ConeGeometry(0.075, 0.22, 12), lt, fur[1]), 0, -0.035, -0.19, -PI / 2), at(ball(0.026, 0.022, 0.024, dk, null, 8), 0, -0.03, -0.305),
        ...[-1, 1].flatMap((q) => [at(ball(0.07, 0.06, 0.05, lt, null, 10), q * 0.085, -0.045, -0.085), at(ball(0.024, 0.028, 0.016, dk, null, 8), q * 0.066, 0.035, -0.125), at(ball(0.008, 0.009, 0.006, '#ffffff', null, 6), q * 0.06, 0.046, -0.14), at(cyl(0, 0.062, 0.19, 10, fur[0], dk), q * 0.088, 0.16, 0.01, 0, 0, -q * 0.2), at(cyl(0, 0.036, 0.12, 8, lt), q * 0.086, 0.14, -0.03, 0, 0, -q * 0.2)])]), M({ roughness: 0.8 })));
      const legs = []; for (const [x, z, p] of [[-0.09, -0.22, 0], [0.09, -0.22, 0.5], [-0.09, 0.22, PI], [0.09, 0.22, PI + 0.5]]) { const q = new THREE.Group(); q.position.set(x, -0.06, z); q.add(new THREE.Mesh(merge([at(paint(new THREE.CapsuleGeometry(0.042, 0.16, 4, 10), dk, fur[0]), 0, -0.1, 0), at(ball(0.05, 0.035, 0.066, dk, null, 8), 0, -0.21, -0.015)]), M())); b.add(q); legs.push({ q, p }); }
      const tail = new THREE.Group(); tail.position.set(0, 0.05, 0.33); b.add(tail); tail.add(new THREE.Mesh(merge([at(ball(0.08, 0.08, 0.14, ...fur), 0, 0, 0.08), at(ball(0.115, 0.115, 0.19, ...fur), 0, 0.02, 0.26), at(ball(0.105, 0.105, 0.17, ...fur), 0, 0.05, 0.43), at(ball(0.07, 0.07, 0.13, '#ffffff', null, 12), 0, 0.085, 0.57)]), M({ roughness: 0.9 })));
      g.scale.setScalar(1.2); cast(g);
      g.userData.animate = (t) => { const k = t * 12.5; for (const l of legs) l.q.rotation.x = 1.0 * Math.sin(k + l.p); b.position.y = 0.31 + 0.09 * Math.abs(Math.sin(k)); b.rotation.x = 0.14 * Math.sin(k + 0.8); head.rotation.x = -0.12 * Math.sin(k + 0.4); tail.rotation.x = -0.25 + 0.22 * Math.sin(k - 0.9); tail.rotation.y = 0.18 * Math.sin(k * 0.5); };
      return g;
    },
    // лыжи и палки: едут под ногами конькобежным ходом (фигура — из общей толпы)
    skis(alt) {
      const g = new THREE.Group(), c = alt ? '#ff2e93' : '#ffd23f', sk = [], po = [];
      for (const q of [-1, 1]) {
        const a = new THREE.Group(); a.add(new THREE.Mesh(merge([at(rbox(0.085, 0.028, 1.62, 0.012, c), 0, 0.03, 0.05), at(rbox(0.08, 0.024, 0.2, 0.01, c), 0, 0.07, -0.83, 0.45), at(box(0.07, 0.03, 0.26, '#22222b'), 0, 0.055, 0.02)]), M({ roughness: 0.25 }))); g.add(a); sk.push({ a, q });
        const p = new THREE.Group(); p.add(new THREE.Mesh(merge([at(cyl(0.013, 0.011, 1.3, 8, '#e9edf2'), 0, -0.62, 0), at(cyl(0.02, 0.02, 0.15, 8, '#22222b'), 0, 0.02, 0), at(cyl(0.05, 0.02, 0.025, 10, c), 0, -1.17, 0)]), M())); g.add(p); po.push({ p, q });
      }
      g.userData.animate = (t) => { const v = Math.sin(t * 4.4), u = Math.cos(t * 4.4); for (const { a, q } of sk) { const w = Math.max(0, q * v); a.position.set(q * (0.13 + 0.17 * w), 0.05 * Math.max(0, -q * v), -0.12 * q * v); a.rotation.y = -q * 0.2; } for (const { p, q } of po) { p.position.set(q * 0.3, 1.12 + 0.16 * u, -0.28 - 0.18 * u); p.rotation.x = -0.62 + 0.4 * u; } };
      return cast(g);
    },
    // рыбак: тулуп, валенки, ушанка, борода. list — вернуть детали сидящего (для пруда), иначе стоит на тропе с буром
    angler(list) {
      const coat = ['#4f5d3a', '#7a8a58'], l = [], y = list ? 0 : 0.3; if (list) l.push(at(rbox(0.5, 0.36, 0.36, 0.05, '#e07a1f', '#ff9a3a'), 0, 0.2, -0.06)); else for (const q of [-1, 1]) l.push(at(cyl(0.12, 0.13, 0.56, 12, '#4a4a58', '#5e5e6e'), q * 0.14, 0.36, 0));
      for (const q of [-1, 1]) l.push(at(ball(0.115, 0.1, 0.18, '#4b4540', '#6a625a', 12), q * 0.15, 0.1, list ? 0.42 : 0.05), at(cyl(0.1, 0.105, 0.3, 12, '#5a524b'), q * 0.15, 0.24, list ? 0.36 : 0)); if (list) for (const q of [-1, 1]) l.push(at(ball(0.125, 0.12, 0.27, '#4a4a58', '#5e5e6e', 12), q * 0.15, 0.42, 0.18));
      l.push(at(ball(0.31, 0.4, 0.27, ...coat, 18), 0, 0.72 + y, 0), at(cyl(0.33, 0.37, 0.24, 18, ...coat), 0, 0.5 + y, 0), at(paint(new THREE.TorusGeometry(0.19, 0.09, 10, 20), '#b08a5a', '#dcb888'), 0, 1.06 + y, 0, PI / 2), at(box(0.07, 0.6, 0.02, '#dcb888'), 0, 0.72 + y, 0.262),
        at(ball(0.165, 0.175, 0.165, '#e6b08c', '#f0c3a0', 16), 0, 1.24 + y, 0.02), at(ball(0.15, 0.13, 0.1, '#e9e6e2', '#ffffff', 12), 0, 1.14 + y, 0.11), at(ball(0.045, 0.045, 0.05, '#ee7a6a', null, 10), 0, 1.24 + y, 0.19), at(cyl(0.18, 0.19, 0.18, 16, '#6d4a30', '#8a6040'), 0, 1.4 + y, 0), at(rbox(0.3, 0.13, 0.07, 0.03, '#a87a50', '#c99a6a'), 0, 1.4 + y, 0.16));
      for (const q of [-1, 1]) l.push(at(ball(0.05, 0.13, 0.08, '#a87a50', null, 10), q * 0.19, 1.27 + y, 0), at(ball(0.018, 0.022, 0.014, '#1c1418', null, 8), q * 0.062, 1.28 + y, 0.175), at(ball(0.11, 0.24, 0.12, ...coat, 12), q * 0.32, 0.8 + y, 0.07, -0.5, 0, q * 0.25), at(ball(0.075, 0.07, 0.1, '#c23a30', '#ff6a55', 10), q * (list ? 0.16 : 0.13), (list ? 0.62 : 0.72) + y, 0.36));
      if (list) l.push(tube([0.14, 0.66, 0.4], [0.02, 0.86, 0.72], 0.012, '#e6c88a'), tube([0.02, 0.86, 0.72], [0.01, 0.05, 0.75], 0.004, '#ffffff')); else { l.push(tube([0, 0.02, 0.42], [0, 1.3, 0.38], 0.03, '#2f9bff'), tube([-0.17, 1.02, 0.38], [0.17, 1.02, 0.38], 0.022, '#22222b'), at(ball(0.05, 0.05, 0.05, '#22222b', null, 8), 0, 1.33, 0.38)); for (let i = 0; i < 7; i++) l.push(at(cyl(0.09, 0.09, 0.016, 12, '#7cc4ff', '#ffffff'), 0, 0.1 + i * 0.075, 0.42, 0.35, i * 0.8)); }
      if (list) return l; const g = new THREE.Group(); g.add(new THREE.Mesh(merge(l), M({ roughness: 0.85 }))); return cast(g);
    },
    rook(own) { // грач: чёрный с синим отливом, светлый клюв. own — где держать общую для стаи модель
      const g = new THREE.Group(), c = ['#15151f', '#34364e'], w = []; if (own.body) { g.add(new THREE.Mesh(own.body, own.mat)); for (const q of [1, -1]) { const a = new THREE.Group(); a.position.set(q * 0.06, 0.2, 0); a.add(new THREE.Mesh(own['w' + q], own.mat)); g.add(a); w.push(a); } return { g, w }; }
      own.mat = new THREE.MeshLambertMaterial({ vertexColors: true }); g.add(new THREE.Mesh(own.body = merge([at(ball(0.09, 0.09, 0.17, ...c, 12), 0, 0.15, 0, 0.25), at(ball(0.062, 0.062, 0.07, ...c, 10), 0, 0.25, -0.13), at(cyl(0, 0.026, 0.12, 8, '#b8b2a6', '#e2dccf'), 0, 0.24, -0.23, -PI / 2), at(box(0.09, 0.014, 0.15, c[0]), 0, 0.13, 0.21, 0.2), at(ball(0.012, 0.012, 0.012, '#ffffff', null, 6), 0.045, 0.27, -0.16), at(ball(0.012, 0.012, 0.012, '#ffffff', null, 6), -0.045, 0.27, -0.16), tube([0.035, 0.08, 0], [0.035, 0, -0.01], 0.01, '#3a3436'), tube([-0.035, 0.08, 0], [-0.035, 0, -0.01], 0.01, '#3a3436')]), own.mat));
      for (const q of [1, -1]) { const a = new THREE.Group(); a.position.set(q * 0.06, 0.2, 0); a.add(new THREE.Mesh(own['w' + q] = merge([at(ball(0.17, 0.014, 0.085, ...c, 10), q * 0.15, 0, 0), at(ball(0.12, 0.01, 0.055, ...c, 8), q * 0.32, 0, 0.03, 0, -q * 0.35)]), own.mat)); g.add(a); w.push(a); } return { g, w };
    },
    poles() { const g = new THREE.Group(), l = []; for (const s of [-1, 1]) l.push(tube([s * 0.3, 0, 0.12], [s * 0.27, 1.12, -0.1], 0.014, '#e6e9ee'), at(cyl(0.022, 0.022, 0.16, 8, '#22222b'), s * 0.27, 1.14, -0.1), at(cyl(0.045, 0.02, 0.02, 10, '#ff2e93'), s * 0.3, 0.08, 0.11)); g.add(new THREE.Mesh(merge(l), M())); return cast(g); },
    // лось: нос в z = 0, смотрит на героя; ноги — отдельно, шагают
    moose(calf) {
      const c0 = calf ? '#8a5a36' : '#4e3424', c1 = calf ? '#c28a56' : '#7d5638', leg = calf ? '#d9b184' : '#cbb8a0', g = new THREE.Group(), b = new THREE.Group(), l = []; g.add(b);
      l.push(at(ball(0.44, 0.5, 0.85, c0, c1, 20), 0, 1.5, -1.5), at(ball(0.38, 0.44, 0.45, c0, c1, 18), 0, 1.78, -1.02), at(ball(0.36, 0.42, 0.42, c0, c1, 16), 0, 1.5, -2.1), at(ball(0.23, 0.3, 0.42, c0, c1, 14), 0, 1.86, -0.68, 0.35), at(ball(0.17, 0.2, 0.3, c0, c1, 16), 0, 1.92, -0.34), at(ball(0.15, 0.17, 0.24, c1, '#a8815e', 16), 0, 1.76, -0.08, 0.35), at(ball(0.16, 0.13, 0.13, '#8d6a4e', '#b8937a', 14), 0, 1.68, 0.07), at(ball(0.06, 0.22, 0.07, c0, null, 10), 0, 1.42, -0.36), at(ball(0.07, 0.1, 0.08, leg, null, 8), 0, 1.6, -2.52));
      for (const s of [-1, 1]) { l.push(at(ball(0.026, 0.034, 0.02, '#1a1010', null, 8), s * 0.15, 1.98, -0.2), at(ball(0.009, 0.011, 0.007, '#ffffff', null, 6), s * 0.16, 1.995, -0.18), at(ball(0.03, 0.022, 0.02, '#2a1a14', null, 8), s * 0.07, 1.7, 0.18), at(ball(0.06, 0.15, 0.04, c0, c1, 10), s * 0.24, 2.1, -0.52, 0, 0, -s * 1.05));
        if (!calf) { const an = '#e2c79a', a2 = '#fff0cf'; l.push(tube([s * 0.12, 2.08, -0.44], [s * 0.42, 2.28, -0.5], 0.05, an), at(ball(0.34, 0.2, 0.07, an, a2, 14), s * 0.66, 2.46, -0.52, 0.2, 0, s * 0.45)); for (let i = 0; i < 5; i++) { const q = i / 4, x = s * (0.42 + q * 0.55), y = 2.52 + q * 0.18; l.push(tube([x, y, -0.5], [x + s * (0.06 + q * 0.12), y + 0.3 - q * 0.06, -0.42], 0.034, a2)); } l.push(tube([s * 0.36, 2.3, -0.46], [s * 0.5, 2.36, -0.16], 0.034, a2)); } }
      b.add(new THREE.Mesh(merge(l), M({ roughness: 0.85 })));
      const legs = []; for (const [x, z, p] of [[-0.22, -0.95, 0], [0.22, -0.95, PI], [-0.22, -2.05, PI], [0.22, -2.05, 0]]) { const q = new THREE.Group(); q.position.set(x, 1.3, z); q.add(new THREE.Mesh(merge([at(ball(0.13, 0.34, 0.16, c0, c1, 10), 0, -0.1, 0), at(cyl(0.075, 0.055, 0.6, 10, leg, c0), 0, -0.55, 0), at(ball(0.075, 0.07, 0.08, leg, null, 8), 0, -0.72, 0), at(cyl(0.05, 0.055, 0.5, 10, leg), 0, -0.95, 0), at(cyl(0.065, 0.085, 0.11, 10, '#2a1c16'), 0, -1.24, 0.02)]), M({ roughness: 0.85 }))); b.add(q); legs.push({ q, p }); }
      if (calf) g.scale.setScalar(0.62); cast(g);
      g.userData.animate = (t) => { const k = t * (calf ? 9 : 6.4); for (const e of legs) e.q.rotation.x = 0.5 * Math.sin(k + e.p); b.position.y = 0.04 * Math.abs(Math.sin(k)); b.rotation.x = 0.02 * Math.sin(k * 2); };
      return g;
    }
  };
  D.Kit = { paint, at, merge, cyl, ball, box, rbox, tube, foliage, blades, canv, tx, wrapY, M, cast }; // общий набор для других трасс
  // поза лыжника: конёк — корпус вперёд, вес с ноги на ногу, толчок двумя руками
  const skate = (t) => (J) => {
    D.Chars.posePerson(J, 'scooter', 0, 0); const v = Math.sin(t * 4.4), u = Math.cos(t * 4.4); J.pelvis.position.y = 0.93 - 0.03 * Math.abs(u); J.pelvis.position.x = 0; J.torso.rotation.x = -0.5 - 0.12 * u; J.torso.rotation.z = -0.07 * v; J.head.rotation.x = 0.36;
    for (const [n, q] of [['L', -1], ['R', 1]]) { const w = Math.max(0, q * v); J['hip' + n].rotation.x = 0.5 - 0.22 * q * v; J['hip' + n].rotation.z = q * (0.04 + 0.2 * w); J['knee' + n].rotation.x = -0.78 + 0.4 * w; J['ankle' + n].rotation.x = 0.26; J['shoulder' + n].rotation.x = 0.95 + 0.55 * u; J['shoulder' + n].rotation.z = q * 0.16; J['elbow' + n].rotation.x = 0.7 + 0.3 * u; }
    if (J.apply) J.apply();
  };
  D.Skins = D.Skins || {};
  D.Skins.forest = {
    warm(a) { for (const k of [0, 1, 2]) a.take('f_log' + k, () => make.log(k)); for (const k of [0, 1, 2]) { a.take('f_dr' + k, () => make.drift(k)); a.take('f_drw' + k, () => make.drift(k, true)); } for (const k of [false, true]) { a.take('f_fox' + k, () => make.fox(k)); a.take('f_ski' + k, () => make.skis(k)); a.take('f_moose' + k, () => make.moose(k)); } a.take('f_angler', () => make.angler(false)); a.take('f_poles', make.poles); },
    puddle(o, a) { // за лосем сугробы вырастают на глазах — он их и нагрёб; задел — сугроб разлетается
      const k = Math.abs(Math.round(o.z * 5)) % 3, m = a.take((o.wide ? 'f_drw' : 'f_dr') + k, () => make.drift(k, !!o.wide)), up = o.by ? clamp((o.z - o.by.z - D.TRUCK.len) / 3, 0.02, 1) : 1, hit = o._k ? Math.max(0.25, 1 - o._k.t * 5) : 1;
      m.position.set(o.x, 0, a.Z(o.z)); m.rotation.y = Math.round(o.z) % 2 ? 0.12 : -0.12; m.scale.set(up * (2 - hit) ** 0.3, up * hit, up); if (o.z < a.g.pz + 70) a.blobs.add(o.x, 0.022, a.Z(o.z), (o.wide ? 3.3 : 1.75) * up, 1.5 * up);
    },
    fanbarrier(o, a) { const k = Math.abs(Math.round(o.z * 7)) % 3, m = a.take('f_log' + k, () => make.log(k)), b = m.userData.body; m.position.set(o.x, 0, a.Z(o.z)); b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); m.visible = true; if (o._k) { const q = o._k.t; b.position.set(o._k.s * 3 * q, 0.3 + 4.4 * q - 9 * q * q, -a.g.speed * 0.5 * q); b.rotation.set(-5 * q, 2 * q, o._k.s * 5 * q); m.visible = q < 1; } },
    dog(o, a) { const m = a.take('f_fox' + !!o.alt, () => make.fox(!!o.alt)); m.position.set(o.x, 0, a.Z(o.z)); m.rotation.y = PI + (o.turn == null ? o.dir : o.turn) * PI / 2; m.userData.animate(a.time + (o.alt ? 0.17 : 0)); },
    scooter(o, a) {
      const rider = o.type === 'rider', k = rider ? !!o.alt : !o.alt, tn = o.turn == null ? -1 : o.turn, ry = PI + tn * PI / 2, m = a.take('f_ski' + k, () => make.skis(k)), t = a.time + (o.zr || o.z); m.position.set(o.x, 0, a.Z(o.z)); m.rotation.y = ry; m.userData.animate(t);
      a.crowd.add({ x: o.x, y: 0.05, z: a.Z(o.z), ry }, o.alt ? { skin: '#f1c9a5', hair: '#7a4a2a', longHair: true, female: true, winter: true, shirt: '#c8ff1a', shorts: '#6c2bd9', shoes: '#ffffff', cap: '#ff2e93' } : { skin: '#d9a07a', hair: '#1c1c1c', winter: true, shirt: rider ? '#ff3a2e' : '#2f7bff', shorts: rider ? '#1e1e28' : '#1c3f94', shoes: '#ffffff', cap: rider ? '#ffffff' : '#ff3a2e', glasses: true }, skate(t));
      if (!a.reduced && Math.random() < 0.6) a.bits.one(o.x + (Math.random() - 0.5) * 0.7, 0.05, a.Z(o.z), (Math.random() - 0.5) * 1.6, 0.8 + Math.random(), rider ? 2 : 0.4, 0.05 + Math.random() * 0.05, 0.4, '#ffffff', 5);
    },
    volunteer(o, a) { const m = a.take('f_angler', () => make.angler(false)); m.position.set(o.x, o.walking ? 0.05 * Math.abs(Math.sin(a.time * 11)) : 0, a.Z(o.z)); m.rotation.y = (o.walking ? -o.step * -0.7 : 0) + 0.08 * Math.sin(a.time * 2 + (o.lane || 0)); m.rotation.z = o.walking ? 0.09 * Math.sin(a.time * 11) : 0; },
    photographer(o, a) {
      const ry = o.walking ? PI / 2 + 0.3 : PI; a.crowd.add({ x: o.x, z: a.Z(o.z), ry }, { skin: '#ecc3a0', hair: '#e8e4de', longHair: true, female: true, winter: true, shirt: '#8b5cff', shorts: '#4a3a7a', shoes: '#ffffff', cap: '#ff9ec7' }, (J) => { D.Chars.posePerson(J, 'walk', a.time * (o.walking ? 1.6 : 0.5), 1); J.elbowL.rotation.x = J.elbowR.rotation.x = 1; if (J.apply) J.apply(); });
      const p = a.take('f_poles', make.poles); p.position.set(o.x, 0, a.Z(o.z)); p.rotation.y = ry;
    },
    truck(o, a) {
      const q = o._k ? o._k.t : 0, dir = o.lane ? 1 : -1, x = o.x + dir * 16 * q;
      for (const [k, dx, dz] of [[false, -dir * 0.12 - 0.42, 0], [true, -dir * 0.12 + 0.86, 0.5]]) { const m = a.take('f_moose' + k, () => make.moose(k)); m.position.set(x + dx, 0, a.Z(o.z + dz)); m.rotation.y = 0; m.visible = q < 0.45; m.userData.animate(a.time); if (!o._k) a.blobs.add(x + dx, 0.022, a.Z(o.z + 1.4), k ? 1.1 : 1.8, 0.8); }
    }
  };
  D.Skins.forest.rider = D.Skins.forest.scooter;
  // живые фигуры мира, которых рисует общая толпа: конькобежцы на пруду
  F.crowd = function (st, a) {
    for (const s of st.skaters) { const dz = s.z - a.g.pz; if (dz < -14 || dz > 110) continue; const an = a.time * s.v + s.p; a.crowd.add({ x: s.x + Math.cos(an) * s.R, z: a.Z(s.z + Math.sin(an) * s.R * 1.6), ry: an + PI }, s.look, skate(a.time * 0.8 + s.p)); }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
