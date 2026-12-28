/* Часть 1 · Дизайн и графика — деревья и трава из настоящих веток: крона собрана из карточек с листьями, цветами или хвоей
   (tools/cine/leaves.cpp рисует каждый лист), стволы — с изгибом и сучьями. Свет сквозь листву и тень с просветами — cine3d.js. */
(function (G) {
  'use strict';
  const D = G.DUSTY, F = (D.Flora = {});
  if (!G.THREE) return;
  const PI = Math.PI, V3 = THREE.Vector3, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, sst = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* ---------- картинки веток ----------
     В файле слева цвет, справа прозрачность. Ступени уменьшения считаем сами: доля листвы на каждой та же, что в полном размере, — дальняя крона не лысеет. */
  const img = {}, tex = {};
  F.load = function () { const L = G.DUSTY_LEAF; if (L) for (const k in L) if (!img[k]) { img[k] = new Image(); img[k].src = L[k]; } };
  function fill(k) {
    const im = img[k], t = tex[k]; if (!im || !im.complete || !im.naturalWidth || t._full) return; const n = im.naturalHeight, c = document.createElement('canvas'); c.width = n * 2; c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, n * 2, n).data; c.width = 0;
    let a = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) { const p = ((n - 1 - y) * n + i) * 4, q = (y * n * 2 + i) * 4; a[p] = d[q]; a[p + 1] = d[q + 1]; a[p + 2] = d[q + 2]; a[p + 3] = d[q + n * 4]; }
    const cover = (b, s) => { let v = 0; for (let i = 3; i < b.length; i += 4) if (b[i] * s > 127) v++; return v / (b.length / 4); }, want = cover(a, 1), mips = [{ data: a, width: n, height: n }];
    for (let m = n >> 1; m >= 1; m >>= 1) { const b = new Uint8Array(m * m * 4), w = m * 2; for (let y = 0; y < m; y++) for (let i = 0; i < m; i++) { let r = 0, g = 0, l = 0, s = 0, sa = 0; for (let q = 0; q < 4; q++) { const p = ((y * 2 + (q >> 1)) * w + i * 2 + (q & 1)) * 4, e = a[p + 3] + 8; r += a[p] * e; g += a[p + 1] * e; l += a[p + 2] * e; s += e; sa += a[p + 3]; } const p = (y * m + i) * 4; b[p] = r / s; b[p + 1] = g / s; b[p + 2] = l / s; b[p + 3] = sa / 4; }
      a = b; const o = b.slice(); if (m > 3) { let lo = 0.6, hi = 5; for (let it = 0; it < 9; it++) { const mid = (lo + hi) / 2; if (cover(b, mid) < want) lo = mid; else hi = mid; } for (let i = 3; i < o.length; i += 4) o[i] = Math.min(255, b[i] * hi); } mips.push({ data: o, width: m, height: m }); }
    t.image = { data: mips[0].data, width: n, height: n }; t.mipmaps = mips; t._full = true; t.dispose(); t.needsUpdate = true;
  }
  F.tex = function (k) {
    if (!tex[k]) { const t = tex[k] = new THREE.DataTexture(new Uint8Array([90, 120, 60, 255]), 1, 1, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; F.load(); const im = img[k]; if (im && !(im.complete && im.naturalWidth)) im.addEventListener('load', () => fill(k)); }
    fill(k); return tex[k];
  };
  // материал листвы: просвечивает на солнце, край сглажен покрытием точек; o.tint — общий оттенок, o.sway — качание
  F.mat = function (k, o) {
    o = o || {}; const m = new THREE.MeshStandardMaterial({ map: F.tex(k), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.4, roughness: o.rough || 0.62, color: o.tint || '#ffffff' }); m.defines = Object.assign({ C_LEAF: '' }, m.defines); m.alphaToCoverage = true; return D.Cine ? D.Cine.kind(m, 'leaf', { refl: o.thru == null ? 1 : o.thru }) : m;
  };
  // тень листвы — с просветами
  const dep = {}; F.depth = (k) => dep[k] || (dep[k] = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: F.tex(k), alphaTest: 0.5, side: THREE.DoubleSide }));

  /* ---------- геометрия из карточек ---------- */
  function Cards() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  // b — черешок, up — куда растёт, t — вправо, s — размер, nf(точка) → нормаль, cf(точка) → оттенок
  Cards.prototype.add = function (b, up, t, s, nf, cf, w) { const k = this.p.length / 3, v = new V3(); for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { v.copy(b).addScaledVector(t, x * s * (w || 1)).addScaledVector(up, y * s); this.p.push(v.x, v.y, v.z); const n = nf(v); this.n.push(n.x, n.y, n.z); const c = cf(v); this.c.push(c[0], c[1], c[2]); this.u.push(x + 0.5, y); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  Cards.prototype.geo = function () { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; };
  /* крона: blobs — [x, y, z, радиус, полувысота]; o.n — сколько веток, o.size — их размер, o.up — насколько тянутся вверх (сосна — сильно) */
  F.crown = function (blobs, o) {
    o = Object.assign({ n: 64, size: 1.0, seed: 3, up: 0.45, wild: 0.55, dark: 0.60 }, o); const r = D.rng(o.seed), cd = new Cards(), C = new V3(); let W = 0, lo = 1e9, hi = -1e9;
    const B = blobs.map((b) => { const w = b[3] * b[3] * 0.4 + b[3] * b[4] * 0.6; W += w; C.addScaledVector(new V3(b[0], b[1], b[2]), w); lo = Math.min(lo, b[1] - b[4]); hi = Math.max(hi, b[1] + b[4]); return { c: new V3(b[0], b[1], b[2]), r: b[3], h: b[4], w }; }); C.multiplyScalar(1 / W);
    const deep = (p) => { let m = 9; for (const b of B) m = Math.min(m, Math.hypot((p.x - b.c.x) / b.r, (p.y - b.c.y) / b.h, (p.z - b.c.z) / b.r)); return m; }, d = new V3(), p = new V3(), out = new V3(), up = new V3(), t = new V3(), q = new V3(), base = new V3(), n = new V3();
    for (const b of B) { const m = Math.max(4, Math.round(o.n * b.w / W)); for (let k = 0; k < m; k++) {
      let y = 1 - 2 * (k + 0.5) / m, a = k * 2.39996 + r() * 0.7 + b.r * 9; for (let tr = 0; tr < 5; tr++) { const h = Math.sqrt(Math.max(0, 1 - y * y)); d.set(Math.cos(a) * h, y, Math.sin(a) * h); const f = 0.58 + 0.36 * r(); p.set(b.c.x + d.x * b.r * f, b.c.y + d.y * b.h * f, b.c.z + d.z * b.r * f); let ok = true; for (const e of B) if (e !== b && Math.hypot((p.x - e.c.x) / e.r, (p.y - e.c.y) / e.h, (p.z - e.c.z) / e.r) < 0.5) ok = false; if (ok) break; y = r() * 2 - 1; a = r() * 6.28; }
      out.copy(d).multiplyScalar(0.7).addScaledVector(q.copy(p).sub(C).normalize(), 0.5).normalize(); up.copy(out).add(q.set((r() - 0.5) * o.wild * 2, o.up + (r() - 0.5) * o.wild, (r() - 0.5) * o.wild * 2)).normalize();
      // карточка разворачивается лицом вдоль дороги или к ней: ребром к бегуну веток не видно
      let best = -1; for (let tr = 0; tr < 4; tr++) { q.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); n.crossVectors(up, q).normalize(); const s2 = Math.abs(n.z) + 0.55 * Math.abs(n.x) + r() * 0.35; if (s2 > best) { best = s2; base.copy(n); } } t.crossVectors(up, base).normalize();
      const s = o.size * (0.78 + 0.44 * r()), cv = 0.92 + 0.16 * r(), hue = (r() - 0.5) * 0.10, o2 = out.clone(), pc = p.clone(); base.copy(p).addScaledVector(up, -s * 0.52);
      cd.add(base, up, t, s, (v) => { q.copy(v).sub(pc).multiplyScalar(0.7 / s).add(o2); q.y += 0.18; return q.normalize(); }, (v) => { const e = lerp(o.dark, 1, sst(0.30, 1.05, deep(v))) * lerp(0.80, 1.04, sst(lo, hi, v.y)) * cv; return [e * (1 + hue), e, e * (1 - hue * 0.6)]; }, o.wide); } }
    return cd.geo();
  };
  // ель: ярусы лап, нижние длиннее и провисают; высота 1, радиус 1 — растягивается экземпляром
  F.spruce = function (o) {
    o = Object.assign({ rows: 11, per: 9, seed: 5, asp: 0.36 }, o); const r = D.rng(o.seed), cd = new Cards(), up = new V3(), t = new V3(), n = new V3(), b = new V3(), A = o.asp; // asp — радиус к высоте: в этих долях считаем направления, чтобы лапы не перекосило растяжением
    for (let i = 0; i < o.rows; i++) { const k = i / (o.rows - 1), y = lerp(0.10, 0.93, Math.pow(k, 0.92)), R = Math.pow(1 - k, 0.82) * 0.94 + 0.10, m = Math.max(3, Math.round(o.per * (0.45 + 0.65 * (1 - k)))), a0 = r() * 6.28; for (let j = 0; j < m; j++) { const a = a0 + (j + (r() - 0.5) * 0.5) / m * 2 * PI, dr = lerp(0.62, -0.15, k) + (r() - 0.5) * 0.25, ca = Math.cos(a), sa = Math.sin(a), roll = (r() - 0.5) * 0.7; up.set(ca * Math.cos(dr), -Math.sin(dr), sa * Math.cos(dr)); t.set(-sa, roll, ca).normalize(); n.crossVectors(t, up); if (n.y < 0) n.multiplyScalar(-1);
      const s = R * (0.95 + 0.25 * r()), c = 0.86 + 0.2 * r(), nn = n.clone().multiplyScalar(0.7).add(new V3(ca * 0.55, 0.25, sa * 0.55)).normalize(); b.set(ca * 0.02, y / A, sa * 0.02);
      cd.add(b, up, t, s, () => nn, (v) => { const e = c * lerp(0.52, 1.04, sst(0.1, 0.95, Math.hypot(v.x, v.z) / Math.max(R, 0.12))) * lerp(0.82, 1.02, k); return [e, e, e]; }, 1.05); } }
    b.set(0, 0.86 / A, 0); for (let i = 0; i < 2; i++) { const a = i * PI / 2; t.set(Math.cos(a), 0, Math.sin(a)); up.set(0, 1, 0); cd.add(b, up, t, 0.16 / A, () => new V3(Math.sin(a) * 0.4, 0.8, Math.cos(a) * 0.4).normalize(), () => [1, 1, 1], 0.5); }
    const g = cd.geo(), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * A); return g;
  };
  // отдельные листья: list — [x, y, z, размер, поворот, наклон, оттенок]; лежат на земле или на куче, край чуть загнут
  F.leaflets = function (list) { const cd = new Cards(), up = new V3(), t = new V3(), n = new V3(), b = new V3(), c = new THREE.Color(); for (const [x, y, z, s, a, tilt, col] of list) { up.set(Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt)); t.set(-Math.sin(a), tilt * 0.3, Math.cos(a)).normalize(); n.crossVectors(t, up).normalize(); if (n.y < 0) n.multiplyScalar(-1); const m = n.clone(); c.set(col || '#ffffff'); b.set(x, y, z).addScaledVector(up, -s * 0.5); cd.add(b, up, t, s, () => m, () => [c.r, c.g, c.b], 1); } const g = cd.geo(), p = g.attributes.position; for (let i = 3; i < p.count; i += 4) p.setY(i, p.getY(i) + 0.22 * Math.hypot(p.getX(i) - p.getX(i - 1), p.getZ(i) - p.getZ(i - 1))); return g; };
  // трава кустиками: list — [x, z, размер]; карточки крест-накрест
  F.grass = function (list, seed) { const r = D.rng(seed || 7), cd = new Cards(), up = new V3(), t = new V3(), b = new V3(); for (const [x, z, s] of list) { const a = r() * PI; for (let i = 0; i < 2; i++) { const e = a + i * 1.45 + r() * 0.3; t.set(Math.cos(e), 0, Math.sin(e)); up.set((r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3).normalize(); b.set(x, -0.02, z); const c = 0.8 + 0.35 * r(); cd.add(b, up, t, s * (0.8 + 0.4 * r()), () => new V3(0, 1, 0), (v) => { const k = c * (v.y < 0.05 ? 0.55 : 1.05); return [k, k, k]; }, 1.3); } } return cd.geo(); };
  /* ствол: высота 1 до развилки, дальше сучья к точкам limbs (в тех же долях); r — радиус внизу, col — низ и верх */
  F.trunk = function (o) {
    o = Object.assign({ r: 0.2, top: 0.6, bend: 0.05, seed: 2, limbs: [], col: ['#ffffff', '#ffffff'], sides: 9, rings: 6, root: 1.35 }, o); const rr = D.rng(o.seed), pos = [], nor = [], col = [], idx = [], a = new THREE.Color(o.col[0]), b = new THREE.Color(o.col[1]), c = new THREE.Color();
    const tube = (pts, r0, r1, sides, foot) => { const k0 = pos.length / 3, m = pts.length, dir = new V3(), u = new V3(), w = new V3(), q = new V3(); for (let i = 0; i < m; i++) { dir.copy(pts[Math.min(m - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); u.set(1, 0, 0).addScaledVector(dir, -dir.x).normalize(); w.crossVectors(dir, u); const k = i / (m - 1), rad = lerp(r0, r1, k) * (foot && i === 0 ? o.root : 1); for (let j = 0; j <= sides; j++) { const e = j / sides * 2 * PI, bump = 1 + 0.10 * Math.sin(e * 3 + k * 5 + r0 * 40) * (foot ? 1 : 0.4); q.copy(u).multiplyScalar(Math.cos(e)).addScaledVector(w, Math.sin(e)); pos.push(pts[i].x + q.x * rad * bump, pts[i].y + q.y * rad * bump, pts[i].z + q.z * rad * bump); nor.push(q.x, q.y, q.z); c.copy(a).lerp(b, clamp(pts[i].y, 0, 1)); const g = foot && i === 0 ? 0.7 : 1; col.push(c.r * g, c.g * g, c.b * g); if (i < m - 1 && j < sides) { const v = k0 + i * (sides + 1) + j; idx.push(v, v + sides + 1, v + 1, v + 1, v + sides + 1, v + sides + 2); } } } };
    const P = [], bx = (rr() - 0.5) * 2 * o.bend, bz = (rr() - 0.5) * 2 * o.bend; for (let i = 0; i <= o.rings; i++) { const k = i / o.rings; P.push(new V3(bx * Math.sin(k * 2.6), k, bz * Math.sin(k * 2.2))); } tube(P, o.r, o.r * o.top, o.sides, true); const T = P[P.length - 1];
    for (const l of o.limbs) { const e = new V3(l[0], l[1], l[2]), s = T.clone().lerp(P[P.length - 2], l[4] || 0), m = s.clone().lerp(e, 0.5); m.y += 0.04; m.x += (rr() - 0.5) * 0.05; tube([s, s.clone().lerp(m, 0.5), m, e], o.r * (l[3] || 0.45), o.r * 0.12, 5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
  };
  /* ---------- породы ---------- размеры в метрах: дерево m.h высотой, экземпляр растягивает его под своё */
  const BLOB = {
    round: [[0, 4.55, 0, 1.6, 1.5], [1.0, 4.05, 0.35, 1.05, 0.95], [-1.0, 4.15, -0.25, 1.1, 1.0], [0.15, 5.75, -0.1, 1.15, 1.0], [-0.2, 3.95, 1.0, 1.0, 0.85], [0.3, 4.05, -1.0, 0.95, 0.85]],
    tall: [[0, 2.6, 0, 0.72, 1.2], [0.05, 4.3, 0, 0.88, 1.5], [-0.04, 6.1, 0.03, 0.66, 1.4], [0, 7.4, 0, 0.36, 0.8]],
    wide: [[0, 4.7, 0, 1.9, 1.45], [1.35, 4.2, 0.4, 1.3, 1.0], [-1.35, 4.3, -0.3, 1.35, 1.05], [0.2, 5.8, -0.1, 1.45, 1.0], [-0.3, 4.1, 1.3, 1.2, 0.9], [0.4, 4.15, -1.3, 1.15, 0.9]],
    weep: [[0, 5.2, 0, 1.0, 1.7], [0.55, 4.2, 0.3, 0.85, 1.3], [-0.55, 4.0, -0.25, 0.85, 1.25], [0.05, 6.6, 0, 0.7, 1.1]],
    pads: [[0, 11.2, 0, 1.7, 0.62], [1.35, 10.3, 0.4, 1.15, 0.44], [-1.3, 10.55, -0.5, 1.2, 0.46], [0.2, 12.1, -0.15, 1.3, 0.55], [-0.1, 12.9, 0.05, 0.75, 0.45], [0.9, 9.3, -0.6, 0.8, 0.32]],
    pile: [[0, 0.02, 0, 0.95, 0.24], [0.5, 0, 0.3, 0.6, 0.16], [-0.45, 0, -0.2, 0.6, 0.16]],
    bush: [[0, 0.42, 0, 0.75, 0.5], [0.5, 0.32, 0.2, 0.5, 0.36], [-0.5, 0.34, -0.15, 0.55, 0.38]] };
  F.BLOB = BLOB;
  const LIMB = [[1.1, 4.1, 0.35, 0.5], [-1.05, 4.2, -0.3, 0.5, 0.5], [0.15, 5.6, -0.1, 0.62], [-0.2, 4.0, 1.0, 0.42, 1], [0.3, 4.1, -1.0, 0.42, 0.8]];
  const MODEL = F.MODEL = {
    linden: { h: 7, tex: 'linden', blobs: 'round', n: 96, size: 1.3, fork: 2.7, r: 0.15, bark: ['#5b4c40', '#6d5c4d'], limbs: LIMB, tints: ['#ffffff', '#f4ffdc', '#e4f2d6', '#fff8cc'] },
    poplar: { h: 8.2, tex: 'birch', blobs: 'tall', n: 84, size: 1.05, up: 1.3, wild: 0.35, fork: 2.2, r: 0.13, bark: ['#6a5f52', '#8a7c68'], limbs: [[0.1, 6.5, 0, 0.7]], tints: ['#ffffff', '#f0ffd8', '#fff6c4', '#e8f6d8'] },
    maple: { h: 7, tex: 'maple', blobs: 'wide', n: 104, size: 1.45, fork: 2.6, r: 0.17, bark: ['#54443a', '#6e5a4a'], limbs: LIMB, thru: 1.25, tints: ['#ffffff'] },
    birch: { h: 7.8, tex: 'birch', blobs: 'weep', n: 84, size: 1.15, up: 0.1, wild: 0.7, fork: 3.4, r: 0.11, barkKind: 'birch', bark: ['#e9e4dc', '#f6f2ec'], limbs: [[0.5, 4.6, 0.3, 0.4], [-0.5, 4.9, -0.25, 0.4, 0.5], [0.05, 6.8, 0, 0.7]], tints: ['#ffffff', '#fff4c0'] },
    cherry: { h: 5.6, tex: 'blossom', blobs: 'wide', n: 104, size: 1.15, fork: 1.9, r: 0.14, k: 0.8, bark: ['#4a3834', '#5f4a44'], limbs: LIMB, thru: 0.9, dark: 0.74, tints: ['#ffffff', '#fff0f4', '#ffe6ee', '#fffafa'] },
    pine: { h: 13.4, tex: 'pine', blobs: 'pads', n: 86, size: 1.5, up: 1.1, wild: 0.5, fork: 9.2, r: 0.19, top: 0.62, bend: 0.03, bark: ['#5a463a', '#c07a48'], limbs: [[1.35, 10.2, 0.4, 0.34], [-1.3, 10.45, -0.5, 0.34, 0.6], [0.2, 12.4, -0.1, 0.8], [0.9, 9.3, -0.6, 0.25, 1]], thru: 0.3, dark: 0.66, tints: ['#ffffff', '#f2f8ff', '#eef6f4', '#ffffff'] },
    frost: { h: 11, tex: 'frost', blobs: 'weep', scale: 1.42, n: 78, size: 1.8, up: 0.1, wild: 0.75, fork: 6.2, r: 0.12, barkKind: 'birch', bark: ['#e6e2dc', '#f7f4f0'], limbs: [[0.75, 6.8, 0.4, 0.4], [-0.75, 7.2, -0.35, 0.4, 0.5], [0.05, 9.8, 0, 0.7]], thru: 0.5, dark: 0.86, tints: ['#ffffff', '#f0f4ff'] },
    bush: { h: 1, tex: 'linden', blobs: 'bush', n: 30, size: 0.62, fork: 0, tints: ['#ffffff', '#eef8dc'] },
    snowbush: { h: 1, tex: 'pine', blobs: 'bush', n: 26, size: 0.8, up: 1.0, fork: 0, thru: 0.4, dark: 0.7, tints: ['#ffffff', '#f2f6ff'] },
    fir: { h: 9, tex: 'fir', spruce: true, fork: 0, tints: ['#ffffff', '#f0f6e8'] },
    leaves: { h: 1, tex: 'maple', blobs: 'pile', n: 30, size: 0.62, up: 0.1, wild: 1.4, fork: 0, tints: ['#ffffff'] },
    spruce: { h: 9, tex: 'spruce', spruce: true, fork: 0, tints: ['#ffffff', '#eef4ff', '#f4f8ff'] } };
  const built = {};
  // геометрия породы: вблизи подробная, вдали вчетверо меньше карточек, но крупнее
  F.geo = function (k) {
    if (built[k]) return built[k]; const m = MODEL[k]; if (m.spruce) { const g = (o) => { const q = F.spruce(o); return q.scale(2.05, m.h, 2.05); }; return (built[k] = { near: g({ rows: 12, per: 10, asp: 2.05 / m.h }), far: g({ rows: 7, per: 6, seed: 9, asp: 2.05 / m.h }), trunk: F.trunk({ r: 0.13, top: 0.2, col: ['#4a382e', '#5a4436'], rings: 4 }).scale(1, m.h * 0.8, 1) }); }
    const s = m.scale || 1, B = BLOB[m.blobs].map((b) => b.map((v) => v * s)), kk = m.k || 1; if (kk !== 1) B.forEach((b) => { b[1] = m.fork + (b[1] - 2.7) * kk; });
    const o = { n: m.n, size: m.size, seed: 7, up: m.up, wild: m.wild, dark: m.dark }; for (const q in o) if (o[q] == null) delete o[q];
    const limbs = m.limbs ? m.limbs.map((l) => { const y = kk !== 1 ? m.fork + (l[1] - 2.7) * kk : l[1]; return [l[0], y / m.fork, l[2], l[3], l[4]]; }) : [];
    return (built[k] = { near: F.crown(B, o), far: F.crown(B, Object.assign({}, o, { n: Math.round(m.n * 0.3), size: m.size * 1.72, seed: 11 })), trunk: m.fork ? F.trunk({ r: m.r, top: m.top || 0.72, bend: m.bend || 0.06, limbs, col: m.bark }).scale(1, m.fork, 1) : null });
  };
  F._fresh = (k) => { const w = built[k]; delete built[k]; const g = F.geo(k); if (w) built[k] = w; return g; }; // без общей копии — для запекания картинок (games/tools/trace_kit.js)
  /* посадка: list — [{x, z, y, ry, s, c}], z — вдоль трассы вперёд; s — рост к росту породы (число или [в стороны, вверх]); o.lod — где кончается подробная крона, o.front — докуда видно */
  F.plant = function (root, k, list, o) {
    if (!list.length) return; o = Object.assign({ lod: 58, front: 235, back: 24, cast: true, farCast: true }, o); const m = MODEL[k], g = F.geo(k), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new V3(), s = new V3(), c = new THREE.Color();
    const im = (geo, mat, win, cast, tint) => { const i = new THREE.InstancedMesh(geo.clone(), mat, list.length); list.forEach((t, j) => { const a = Array.isArray(t.s) ? t.s : [t.s || 1, t.s || 1]; e.set(t.rx || 0, t.ry || 0, t.rz || 0); q.setFromEuler(e); i.setMatrixAt(j, M4.compose(v.set(t.x, t.y || 0, -t.z), q, s.set(a[0], a[1], a[0]))); if (tint) i.setColorAt(j, c.set(t.c || m.tints[Math.floor((t.t == null ? (j * 0.618) % 1 : t.t) * (m.tints.length - 0.01))])); }); i.frustumCulled = false; i.receiveShadow = true; i.castShadow = !!cast; i.userData.win = win; if (tint) i.customDepthMaterial = F.depth(m.tex); root.add(i); return i; };
    const mat = o.mat || F.mat(m.tex, { thru: m.thru, tint: o.tint });
    if (o.lod > 0) im(g.near, mat, { back: o.back, front: o.lod, step: 5 }, o.cast, true); im(g.far, mat, { back: o.lod > 0 ? -o.lod : o.back, front: o.front, step: 10 }, o.farCast, true); if (g.trunk) im(g.trunk, F.bark('#ffffff', m.barkKind || 'bark'), { back: o.back, front: Math.min(o.front, 170), step: 10 }, o.cast, false);
  };
  F.bark = (color, k) => { const m = new THREE.MeshStandardMaterial({ color: color || '#ffffff', vertexColors: true, roughness: 0.92 }); return D.Cine ? D.Cine.kind(m, k || 'bark') : m; };
})(typeof globalThis !== 'undefined' ? globalThis : window);
