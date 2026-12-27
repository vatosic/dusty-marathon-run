/* Часть 1 · Дизайн и графика — призовые вещи на герое и шлейфы (решение заказчика, 27.12.2026).
   Правила и тексты — part2-logic-tech/prizes.js. Вещь крепится к кости скелета (голова, спина, стопы) и живёт вместе с позой:
   одинаково на заставке и в забеге. Герой смотрит в −z, камера забега видит его со спины — вещи рассчитаны на этот вид.
   Подключается после world-forest.js (набор D.Kit). Картинки призов запекает tools/bake_prizes.py из этих же моделей. */
(function (G) {
  'use strict';
  const D = G.DUSTY; if (!G.THREE || !D.Kit) return;
  const { paint, at, merge, cyl, ball, box, rbox, tube } = D.Kit, PI = Math.PI, PINK = '#ff2e93', LIME = '#c8ff1a', GOLD = '#ffc23a';
  const P3 = (D.Prizes3D = {}), clamp = D.clamp;
  const own = (m) => { m.castShadow = true; m.frustumCulled = false; return m; };
  const soft = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  const metal = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.28, envMap: D.Fx3D.env || null, envMapIntensity: 0.9, emissive: '#c87a00', emissiveIntensity: 0.3 });
  const mesh = (l, mat) => own(new THREE.Mesh(merge(l), mat));
  // мех: много мелких комков по поверхности эллипсоида
  function fur(rx, ry, rz, n, s, a, b, cut) {
    const l = []; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, h = Math.sqrt(1 - y * y), t = i * 2.4, v = [Math.cos(t) * h, y, Math.sin(t) * h]; if (cut && !cut(v)) continue; const k = s * (0.85 + 0.4 * ((i * 7) % 5) / 4), q = paint(new THREE.SphereGeometry(k, 7, 5), a, b), nn = q.attributes.normal; for (let j = 0; j < nn.count; j++) { const x = nn.getX(j) * 0.5 + v[0] * 0.8, y2 = nn.getY(j) * 0.5 + v[1] * 0.8 + 0.15, z = nn.getZ(j) * 0.5 + v[2] * 0.8, h2 = Math.hypot(x, y2, z) || 1; nn.setXYZ(j, x / h2, y2 / h2, z / h2); } l.push(q.translate(v[0] * rx, v[1] * ry, v[2] * rz)); }
    return l;
  }
  const leafShape = () => { const s = new THREE.Shape(), n = [[0, 1], [0.16, 0.62], [0.42, 0.72], [0.36, 0.42], [0.86, 0.36], [0.62, 0.08], [0.74, -0.2], [0.22, -0.16], [0.05, -0.32], [0.05, -0.62]]; s.moveTo(0, 1); for (const [x, y] of n.slice(1)) s.lineTo(x, y); for (const [x, y] of n.slice(1).reverse()) s.lineTo(-x, y); s.closePath(); return s; };

  const MAKE = {
    // ушанка: лиловая кожа, белый мех, уши на верёвочках болтаются в такт шагу
    ushanka() {
      const g = new THREE.Group(), m = soft(), c = ['#5a2fb0', '#8a55ea'], w = ['#e4dcec', '#ffffff'];
      g.add(mesh([at(ball(0.118, 0.098, 0.138, ...c, 20), 0, 0.118, 0), at(cyl(0.012, 0.012, 0.02, 8, PINK), 0, 0.216, 0),
        ...fur(0.132, 0.05, 0.152, 90, 0.024, ...w, (v) => Math.abs(v[1]) < 0.85).map((q) => q.translate(0, 0.085, 0)),
        ...fur(0.085, 0.06, 0.03, 46, 0.022, ...w).map((q) => q.translate(0, 0.145, -0.142)), at(ball(0.026, 0.026, 0.012, PINK, null, 12), 0, 0.15, -0.178)], m));
      const ears = []; for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * 0.13, 0.09, 0.012); e.add(mesh([at(rbox(0.03, 0.17, 0.12, 0.014, ...c), s * 0.006, -0.085, 0), ...fur(0.024, 0.09, 0.066, 40, 0.02, ...w).map((q) => q.translate(-s * 0.012, -0.088, 0)), tube([0, -0.17, 0], [s * 0.012, -0.25, 0.01], 0.005, PINK), at(ball(0.014, 0.014, 0.014, PINK, null, 8), s * 0.012, -0.255, 0.01)], m)); g.add(e); ears.push([e, s]); }
      g.userData.animate = (t, run) => { for (const [e, s] of ears) { e.rotation.z = s * (0.34 + 0.4 * run * Math.abs(Math.sin(t * 9 + (s > 0 ? 0.6 : 0)))); e.rotation.x = 0.18 * run * Math.sin(t * 9 + s); } };
      return g;
    },
    // мигалка: синий колпак на чёрном основании, луч бегает по кругу
    beacon() {
      const g = new THREE.Group(), glow = new THREE.MeshStandardMaterial({ color: '#2a6bff', emissive: '#2a6bff', emissiveIntensity: 1.2, roughness: 0.15, transparent: true, opacity: 0.92 });
      g.add(mesh([at(cyl(0.075, 0.088, 0.03, 24, '#1c1c26', '#4a4a5c'), 0, 0.158, 0.012), at(cyl(0.079, 0.079, 0.008, 24, '#d8dce4'), 0, 0.175, 0.012)], soft()));
      const d = own(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.066, 0.075, 24).translate(0, 0.215, 0.012), glow)), top = own(new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 8, 0, PI * 2, 0, PI / 2).scale(1, 0.5, 1).translate(0, 0.252, 0.012), glow)); d.castShadow = top.castShadow = false; g.add(d, top);
      const ray = new THREE.Group(); ray.position.set(0, 0.223, 0.012); const rm = new THREE.MeshBasicMaterial({ color: '#5a94ff', transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.75, 18, 1, true).rotateZ(PI / 2).translate(0.4, 0, 0), rm); c.rotation.y = s > 0 ? 0 : PI; c.frustumCulled = false; ray.add(c); } g.add(ray);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: D.Tex.radial('rgba(120,170,255,1)', 'rgba(60,110,255,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.position.set(0, 0.223, 0.012); g.add(sp);
      g.userData.animate = (t) => { ray.rotation.y = t * 7; const k = 0.5 + 0.5 * Math.sin(t * 14); glow.emissiveIntensity = 0.7 + 1.1 * k; sp.scale.setScalar(0.34 + 0.26 * k); };
      g.userData.animate(0.3); return g;
    },
    // лавровый венок: золотые листья в два ряда, спереди разомкнут, сзади бант
    laurel() {
      const g = new THREE.Group(), l = [], leaf = () => paint(new THREE.SphereGeometry(1, 8, 6).scale(0.017, 0.006, 0.044), '#d8901a', '#ffe08a');
      for (const s of [-1, 1]) for (let i = 0; i < 13; i++) { const a = s * (0.16 + i * 0.205), x = Math.sin(a) * 0.112, z = Math.cos(a) * 0.137, y = 0.082 + i * 0.0045; for (const k of [-1, 1]) l.push(at(leaf(), x * (1 + 0.1 * (k > 0)), y + k * 0.017, z * (1 + 0.1 * (k > 0)), k * 0.42, a + s * PI / 2 + s * 0.12 * k, s * 0.3)); }
      l.push(at(paint(new THREE.TorusGeometry(0.112, 0.006, 6, 40, PI * 1.78).rotateX(PI / 2).rotateY(-PI / 2 - PI * 0.11 + PI).scale(1, 1, 1.22), GOLD), 0, 0.095, 0));
      for (const s of [-1, 1]) l.push(at(ball(0.036, 0.02, 0.012, PINK, null, 10), s * 0.034, 0.08, 0.148, 0, 0, s * 0.4), at(box(0.02, 0.11, 0.006, PINK), s * 0.026, 0.018, 0.158, -0.14, 0, s * 0.24)); l.push(at(ball(0.014, 0.014, 0.012, '#ff7ab8', null, 8), 0, 0.078, 0.155));
      const m = metal(); g.add(mesh(l, m)); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: D.Tex.radial('rgba(255,236,170,1)', 'rgba(255,190,60,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); g.add(sp);
      g.userData.animate = (t) => { const a = t * 0.9, k = Math.max(0, Math.sin(t * 2.6)); sp.position.set(Math.sin(a) * 0.12, 0.12, Math.abs(Math.cos(a)) * 0.15); sp.scale.setScalar(0.03 + 0.16 * k * k); }; return g;
    },
    // шлем: стеклянный шар с розовым кольцом и антенной
    helmet() {
      const g = new THREE.Group(); g.add(mesh([at(paint(new THREE.TorusGeometry(0.135, 0.024, 10, 30).rotateX(PI / 2), PINK), 0, -0.085, 0), at(cyl(0.125, 0.15, 0.045, 26, '#d8dce8', '#ffffff'), 0, -0.115, 0), tube([0.13, 0.02, 0.09], [0.17, 0.27, 0.11], 0.006, '#e8ecf4'), at(ball(0.02, 0.02, 0.02, LIME, null, 10), 0.171, 0.28, 0.11), at(rbox(0.03, 0.09, 0.075, 0.01, '#e8ecf4'), 0.182, 0.03, 0), at(rbox(0.03, 0.09, 0.075, 0.01, '#e8ecf4'), -0.182, 0.03, 0)], soft()));
      g.add(P3.glass(0.198)); return g;
    },
    // крылья из осенних листьев: на спине, взмах в такт бегу. Листья черешком к плечу, остриём наружу и вниз
    wings() {
      const g = new THREE.Group(), C = ['#d83c28', '#ff8a24', '#ffb52a', '#e8502a', '#ffd548', '#f26a2a'], mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#7a2a00', emissiveIntensity: 0.4 }), W = [], S = new THREE.ShapeGeometry(leafShape()).translate(0, 0.45, 0);
      for (const s of [-1, 1]) {
        const w = new THREE.Group(), tip = new THREE.Group(), a = [], b = []; w.position.set(s * 0.045, 0.2, 0.115);
        // точка на передней кромке крыла и ряд: 0 — длинные маховые, 2 — мелкие кроющие
        const put = (list, x, y, k, ang, row, i) => list.push(at(paint(S.clone(), C[(i + row * 2) % 6], C[(i * 5 + 2) % 6]), s * x, y, 0.012 * row + 0.0016 * i, 0, 0, -s * ang, [k * 0.8, k, k]));
        for (let row = 0; row < 3; row++) { const k = [0.2, 0.15, 0.105][row]; for (let i = 0; i < 4; i++) put(a, 0.02 + i * 0.075, 0.02 + i * 0.032 - (2 - row) * 0.012, k, 2.55 - i * 0.14, row, i); for (let i = 0; i < 6; i++) put(b, i * 0.055, i * 0.042 - (2 - row) * 0.01, k * (1.08 - i * 0.02), 2.1 - i * 0.3, row, i + 3); }
        a.push(tube([0, 0, 0.03], [s * 0.3, 0.13, 0.03], 0.014, '#6a3a1c')); b.push(tube([0, 0, 0.03], [s * 0.29, 0.22, 0.03], 0.01, '#6a3a1c')); w.add(mesh(a, mat)); tip.position.set(s * 0.3, 0.13, 0); tip.add(mesh(b, mat)); w.add(tip); g.add(w); W.push([w, tip, s]);
      }
      g.userData.animate = (t, run) => { const k = Math.sin(t * (run > 0.1 ? 7 : 2.2)); for (const [w, tip, s] of W) { w.rotation.y = -s * (0.36 + 0.26 * k * (0.35 + run)); w.rotation.z = s * (0.1 + 0.16 * k * run); tip.rotation.y = -s * (0.16 - 0.24 * k * (0.35 + run)); tip.rotation.z = s * 0.1 * k * run; } };
      g.userData.animate(0.4, 0); return g;
    },
    // крылышки на пятки золотых кроссовок: веер из трёх перьев назад-вверх
    heel(s) { const l = []; for (let i = 0; i < 4; i++) { const a = 0.15 + i * 0.36, r = 0.115 - i * 0.012; l.push(at(paint(new THREE.SphereGeometry(1, 10, 7).scale(0.009, 0.021, r * 0.62), '#ffe9a8', '#ffffff'), 0, 0.01 + Math.sin(a) * r * 0.62, 0.02 + Math.cos(a) * r * 0.62, -a, 0, 0)); } l.push(at(ball(0.014, 0.024, 0.024, '#ff2e93', null, 10), 0, 0.012, 0.018)); const g = new THREE.Group(), w = mesh(l, soft()); w.position.set(s * 0.05, 0.02, 0.03); g.add(w); g.scale.setScalar(1.25); g.userData.animate = (t, run) => { w.rotation.y = s * (0.35 + 0.4 * (run || 0) * Math.sin(t * 16)); }; g.userData.animate(0, 0); return g; }
  };
  // стекло шлема: почти прозрачное, с бликом сверху и по краю
  let gm = null;
  P3.glassMat = () => gm || (gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ mat4 m = modelViewMatrix;\n#ifdef USE_INSTANCING\n m = m * instanceMatrix;\n#endif\n vec4 mvPosition = m * vec4(position, 1.0); vN = normalize(mat3(m) * normal); vV = normalize(-mvPosition.xyz);\n#include <project_vertex_tail>\n }'.replace('#include <project_vertex_tail>', D.Fx3D.bendGLSL ? D.Fx3D.bendGLSL('mvPosition') : 'gl_Position = projectionMatrix * mvPosition;'),
    fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec3 n = normalize(vN); float f = pow(1.0 - max(0.0, dot(n, normalize(vV))), 1.7); float h = smoothstep(0.955, 0.985, dot(n, normalize(vec3(-0.45, 0.72, 0.52)))) + 0.5 * smoothstep(0.975, 0.99, dot(n, normalize(vec3(0.5, 0.35, 0.8)))); gl_FragColor = vec4(mix(vec3(0.62, 0.85, 1.0), vec3(1.0), h), clamp(0.1 + f * 0.9 + h * 0.9, 0.0, 0.96)); }' }));
  P3.glass = (r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 26, 18).translate(0, 0.045, 0), P3.glassMat()); m.renderOrder = 6; m.frustumCulled = false; return m; };
  P3.make = (look, s) => MAKE[look](s);

  /* ---------- надеть ---------- */
  // on — { head, back, feet, … } из копилки призов (id), force — вещь на голову поверх выбора (на Луне шлем обязателен)
  // место → кости, на которых висит вещь. У вещи могут быть свои (MAKE.look.bones); для левой и правой — s = −1 и 1
  const SLOTS = { head: ['head'], back: ['spineC'], feet: ['footL', 'footR'] }, SHOES = { goldshoes: ['#ffb81c', '#fff0b0'] };
  MAKE.goldshoes = MAKE.heel; MAKE.nocap = ['ushanka', 'laurel']; // под ними кепки нет: козырёк торчит насквозь
  P3.kit = { MAKE, SLOTS, SHOES, soft, metal, mesh, fur, own }; // вещи за ачивки — gear3d.js
  P3.wear = function (rig, on, force) {
    const bone = (n) => rig.mesh.skeleton.bones.find((b) => b.name === n), cur = rig._wear || (rig._wear = {});
    const look = (s) => { const p = on && D.prize && D.prize(on[s]); return p && p.kind === 'wear' && MAKE[p.look] ? p.look : null; }, want = {};
    for (const s in SLOTS) want[s] = (s === 'head' && force) || look(s);
    for (const s in SLOTS) {
      if ((cur[s] || {}).look === (want[s] || undefined)) continue;
      if (cur[s]) { for (const o of cur[s].parts) { o.parent.remove(o); if (o.userData.tex) o.userData.tex.dispose(); o.traverse((q) => { if (q.geometry) q.geometry.dispose(); if (q.material && q.material !== gm && q.material.dispose) q.material.dispose(); }); } delete cur[s]; }
      if (s === 'feet' && rig.cols) { const set = (i, hex) => { const c = new THREE.Color(hex); rig.cols[i].set(c.r, c.g, c.b, 1); }, c = SHOES[want.feet] || [rig.look.shoes || '#f4f4f4', '#f2f2f2']; set(8, c[0]); set(9, c[1]); }
      if (!want[s]) continue;
      const make = MAKE[want[s]], parts = (make.bones || SLOTS[s]).map((n) => { const o = make(/L$/.test(n) ? -1 : 1, rig); bone(n).add(o); return o; }); cur[s] = { look: want[s], parts };
    }
    if (rig.cols) rig.cols[10].w = MAKE.nocap.includes(want.head) ? 0 : rig.look.cap ? 1 : 0;
  };
  // run: 0 — стоит, 1 — бежит
  P3.animate = function (rig, t, run) { const c = rig._wear; if (c) for (const s in c) for (const o of c[s].parts) if (o.userData.animate) o.userData.animate(t, run); };

  /* ---------- шлейф: светлая лента по следу героя и кусочки поверх ---------- */
  const TR = {
    snow: { a: '#ffffff', b: '#9ad4ff', k: 0.55, bits: ['#ffffff', '#e4f3ff', '#bfe2ff'], v: 1.5, g: 5, s: 0.07, n: 1.3 },
    smoke: { a: '#ff5cab', b: '#ff2e93', k: 0.6, bits: ['#ff8ac4', '#ff5cab', '#ffc2df'], v: 1, g: -1.4, s: 0.16, n: 1, life: 0.6 },
    neon: { a: '#3affea', b: '#7a3aff', k: 1, bits: ['#3affea', '#ff3ad8', '#c8ff1a'], v: 2.4, g: 0, s: 0.045, n: 1.2, add: true, two: true },
    leaves: { a: '#ff9a34', b: '#e8502a', k: 0.4, bits: ['#ffb52a', '#ff8a24', '#e8502a', '#ffd548'], v: 2.2, g: 3, s: 0.13, n: 1.2, flat: 0.12, life: 0.75 },
    gold: { a: '#ffe48a', b: '#ff9a1a', k: 0.9, bits: ['#ffd24a', '#fff2b8', '#ffb01a'], v: 2, g: 2.4, s: 0.06, n: 1.7, add: true },
    moon: { a: '#d8d0ff', b: '#8a7ad8', k: 0.6, bits: ['#d8d2e4', '#b4aec8', '#f4f0ff'], v: 1.2, g: 1.2, s: 0.09, n: 1.4, life: 0.85 }
  };
  P3.TRAILS = TR;
  P3.Trail = function (scene) {
    // лента: посередине плотная, к краям сходит на нет; тянется на LEN за героем при любой скорости
    const N = 30, LEN = 3.9, mk = () => { const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 9), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 12), 4).setUsage(THREE.DynamicDrawUsage)); for (let i = 0; i < N - 1; i++) for (const k of [0, 1]) { const q = i * 3 + k; idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.frustumCulled = false; m.visible = false; m.renderOrder = 3; scene.add(m); return m; };
    const R = [mk(), mk()], hist = [], ca = new THREE.Color(), cb = new THREE.Color(); let acc = 0;
    this.meshes = R;
    this.update = function (look, x, y, z, dt, bits, speed) {
      const T = look && TR[look]; if (!T) { R[0].visible = R[1].visible = false; hist.length = 0; return; }
      if (hist.length && Math.abs(hist[0][2] - z) > 6) hist.length = 0; // перенесли на новое место
      if (hist.length < 2 || Math.abs(hist[1][2] - z) > 0.12) { hist.unshift([x, y, z]); if (hist.length > 60) hist.pop(); } else { hist[0][0] = x; hist[0][1] = y; hist[0][2] = z; }
      ca.set(T.a); cb.set(T.b);
      R.forEach((m, r) => { m.visible = hist.length > 2 && (!r || !!T.two); if (!m.visible) return; if ((m.material.blending === THREE.AdditiveBlending) !== !!T.add) { m.material.blending = T.add ? THREE.AdditiveBlending : THREE.NormalBlending; m.material.needsUpdate = true; }
        const p = m.geometry.attributes.position, c = m.geometry.attributes.color, off = T.two ? (r ? 0.13 : -0.13) : 0, W = T.two ? 0.13 : 0.34; let h = 0;
        for (let i = 0; i < N; i++) { const u = i / (N - 1), zz = z + u * LEN; while (h < hist.length - 2 && hist[h + 1][2] < zz) h++; const a = hist[h], b = hist[h + 1], f = clamp((zz - a[2]) / Math.max(0.01, b[2] - a[2]), 0, 1), end = zz > hist[hist.length - 1][2] + 0.01, px = a[0] + (b[0] - a[0]) * f + off, py = a[1] + (b[1] - a[1]) * f + 0.05, w = W * (0.45 + 0.55 * u), q = end ? 0 : T.k * Math.pow(1 - u, 1.25) * Math.min(1, u * 9);
          for (const k of [0, 1, 2]) { p.setXYZ(i * 3 + k, px + (k - 1) * w, py, zz); c.setXYZW(i * 3 + k, ca.r + (cb.r - ca.r) * u, ca.g + (cb.g - ca.g) * u, ca.b + (cb.b - ca.b) * u, k === 1 ? q : 0); } }
        p.needsUpdate = c.needsUpdate = true; });
      if (!bits || dt <= 0) return; acc = Math.min(4, acc + T.n * dt * 62);
      while (acc >= 1) { acc--; const q = () => Math.random() - 0.5; bits.one(x + q() * 0.42, y + 0.1 + Math.random() * 0.5, z + 0.2, q() * T.v, 0.5 + Math.random() * T.v, -speed * 0.12 + Math.random() * 2.4, T.s * (0.6 + Math.random() * 0.8), T.life || 0.5, T.bits[Math.floor(Math.random() * T.bits.length)], T.g, T.flat); }
    };
    this.dispose = () => R.forEach((m) => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); });
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
