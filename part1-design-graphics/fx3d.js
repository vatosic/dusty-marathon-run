/* Часть 1 · Дизайн и графика — «живая» картинка забега: изгиб мира, цветокоррекция, объёмные детали, частицы, собака.
   Всё своё, без чужих моделей. Подключается до characters/world/render3d. */
(function (G) {
  'use strict';
  const D = G.DUSTY, X = (D.Fx3D = {});
  if (!G.THREE) return;
  const PI = Math.PI;

  /* ---------- изгиб мира ----------
     Дорога уходит за горизонт вниз и плавно виляет вбок — приём современных раннеров. Делается в вершинном шейдере всех
     материалов сразу: правим общий кусок project_vertex. Включается только для камеры забега: она кладёт силу бокового изгиба
     в неиспользуемую ячейку матрицы проекции [3][3] (у обычной перспективы там 0, у теней 1) — заставку и тени не трогает.
     Длинные полосы (дорога, вода, парапет) должны быть нарезаны по длине — см. world3d.js. */
  X.BEND = { down: 0.00030, side: 0.00026, from: 10, unit: 1e-5 };
  const B = X.BEND;
  const GLSL = (v) => `
    if (projectionMatrix[3][3] > ${(B.unit * 0.5).toExponential()} && projectionMatrix[3][3] < 1.0e-3 && -${v}.z < 400.0) {
      float dBd = max(0.0, -${v}.z - ${B.from.toFixed(1)}); dBd *= dBd;
      ${v}.y -= dBd * ${B.down.toFixed(6)};
      ${v}.x += dBd * (projectionMatrix[3][3] * ${(1 / B.unit).toFixed(1)} - 2.0) * ${B.side.toFixed(6)};
    }
    gl_Position = projectionMatrix * ${v};`;
  X.bendGLSL = GLSL; // для своих шейдеров, которым нужен тот же изгиб
  let patched = false;
  X.patch = function () {
    if (patched) return; patched = true;
    const put = (o, k, a, b) => { if (o[k].indexOf(a) < 0) throw new Error('fx3d: не найдено место правки ' + k); o[k] = o[k].replace(a, b); };
    put(THREE.ShaderChunk, 'project_vertex', 'gl_Position = projectionMatrix * mvPosition;', GLSL('mvPosition'));
    put(THREE.ShaderLib.sprite, 'vertexShader', 'gl_Position = projectionMatrix * mvPosition;', GLSL('mvPosition'));
    // цветокоррекция: сочнее и контрастнее, тёплый свет и лиловая тень. Только там, где есть туман, то есть в забеге
    THREE.ShaderChunk.fog_fragment += `
    #ifdef USE_FOG
      { vec3 dC = gl_FragColor.rgb; float dL = dot(dC, vec3(0.3, 0.59, 0.11));
        dC = mix(vec3(dL), dC, 1.24); dC += vec3(0.020, 0.0, 0.035) * (1.0 - smoothstep(0.0, 0.45, dL)) + vec3(0.03, 0.018, -0.012) * smoothstep(0.5, 1.0, dL);
        gl_FragColor.rgb = clamp(dC, 0.0, 1.0); }
    #endif`;
    if (D.Cine) D.Cine.patch(); // киношная картинка (cine3d.js) заменяет и туман, и старую цветокоррекцию
  };
  // боковой изгиб s: −1…1; звать после updateProjectionMatrix
  X.setBend = function (camera, s) { X.side = s; camera.projectionMatrix.elements[15] = B.unit * (2 + s); };
  X.side = 0;
  // то же для точек в координатах камеры (имена над бегунами рисуются на 2D-слое)
  X.bendPoint = function (v) { const d = Math.max(0, -v.z - B.from), q = d * d; v.y -= q * B.down; v.x += q * X.side * B.side; return v; };

  /* ---------- отражения: маленькая карта «небо — набережная» ---------- */
  X.envMap = function (renderer) {
    const s = new THREE.Scene();
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; void main(){ float h = vP.y;
        vec3 c = h > 0.0 ? mix(vec3(1.0, 0.95, 0.88), vec3(0.25, 0.55, 0.98), smoothstep(0.0, 0.6, h)) : mix(vec3(0.62, 0.5, 0.62), vec3(0.22, 0.2, 0.3), smoothstep(0.0, -0.5, h));
        c += vec3(3.2, 2.9, 2.4) * smoothstep(0.93, 0.98, dot(vP, normalize(vec3(0.6, 0.65, 0.45))));
        c += vec3(1.0, 1.0, 1.1) * smoothstep(0.04, 0.0, abs(vP.x + 0.55)) * step(0.05, h) * 1.4;
        gl_FragColor = vec4(c, 1.0); }` });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m); s.add(ball);
    const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.02);
    pm.dispose(); ball.geometry.dispose(); m.dispose();
    return rt.texture;
  };

  /* ---------- объёмные детали ---------- */
  // брусок со скруглёнными рёбрами, центр в начале координат
  // склеить неподвижные детали одной группы с одинаковым материалом в один меш: меньше вызовов отрисовки, вид тот же
  X.fuse = function (grp) {
    grp.updateMatrix(); const by = new Map();
    for (const c of grp.children) if (c.isMesh && !c.isInstancedMesh && !Array.isArray(c.material) && !c.children.length && !c.userData.keep) { const k = c.material.uuid + (c.userData.noShadow ? 'n' : ''); if (!by.has(k)) by.set(k, []); by.get(k).push(c); }
    for (const list of by.values()) {
      if (list.length < 2) continue;
      const parts = list.map((c) => { c.updateMatrix(); const g = (c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone()).applyMatrix4(c.matrix); return g; });
      const out = new THREE.BufferGeometry();
      for (const [name, k] of [['position', 3], ['normal', 3], ['uv', 2]]) { const n = parts.reduce((s, g) => s + g.attributes.position.count, 0), a = new Float32Array(n * k); let o = 0; for (const g of parts) { if (g.attributes[name]) a.set(g.attributes[name].array, o); o += g.attributes.position.count * k; } out.setAttribute(name, new THREE.BufferAttribute(a, k)); }
      const m = new THREE.Mesh(out, list[0].material); m.userData = Object.assign({}, list[0].userData);
      list.forEach((c) => { grp.remove(c); c.geometry.dispose(); }); parts.forEach((g) => g.dispose()); grp.add(m);
    }
    return grp;
  };
  X.rbox = function (w, h, d, r, seg) {
    r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3); seg = seg || 2;
    const a = w / 2 - r, b = h / 2 - r, k = r, s = new THREE.Shape();
    // контур на радиус меньше: фаска экструзии вернёт размер и даст круглое ребро
    const c = Math.min(k, Math.min(a, b) * 0.9);
    s.moveTo(-a + c, -b); s.lineTo(a - c, -b); s.quadraticCurveTo(a, -b, a, -b + c); s.lineTo(a, b - c); s.quadraticCurveTo(a, b, a - c, b);
    s.lineTo(-a + c, b); s.quadraticCurveTo(-a, b, -a, b - c); s.lineTo(-a, -b + c); s.quadraticCurveTo(-a, -b, -a + c, -b);
    const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: seg, curveSegments: 3 });
    g.translate(0, 0, -(d - 2 * r) / 2);
    // развёртка по габаритам: u — ширина, v — высота (рисунок полос ложится на все стороны)
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    return g;
  };
  X.SEG = 18; // шаг нарезки длинных полос: прогиб между узлами 2 см — не видно
  // длинная полоса-брусок, нарезанный по z, чтобы изгибался вместе с дорогой (единичный, низ на y = 0)
  X.longBox = (len) => new THREE.BoxGeometry(1, 1, 1, 1, 1, Math.max(1, Math.ceil(len / X.SEG))).translate(0, 0.5, 0);
  // крона: облако сглаженных шаров с цветом по высоте (низ в тени, верх на солнце)
  X.crown = function (seed, tall) {
    const r = D.rng(seed), pos = [], nor = [], col = [], v = new THREE.Vector3(), n = new THREE.Vector3();
    const blobs = tall ? [[0, -0.55, 0, 0.62], [0.08, 0, 0.05, 0.68], [-0.05, 0.55, 0, 0.5], [0, 0.95, 0, 0.3]]
      : [[0, 0, 0, 0.78], [0.55, -0.12, 0.18, 0.5], [-0.52, -0.08, 0.1, 0.52], [0.05, -0.1, 0.58, 0.48], [-0.08, 0.02, -0.55, 0.46], [0.14, 0.5, 0.05, 0.5]];
    for (const b of blobs) {
      const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
      const a = r() * 6;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        const w = 1 + 0.07 * Math.sin(v.x * 7 + a) * Math.sin(v.y * 6 + a) + 0.05 * Math.sin(v.z * 9 + a);
        n.copy(v); v.multiplyScalar(b[3] * w); v.x += b[0]; v.y += b[1]; v.z += b[2];
        pos.push(v.x, v.y, v.z);
        n.multiplyScalar(0.75).addScaledVector(v, 0.45).normalize(); nor.push(n.x, n.y, n.z);
        const k = Math.max(0, Math.min(1, v.y * 0.55 + 0.52)); // затенение снизу
        col.push(0.52 + 0.55 * k, 0.6 + 0.48 * k, 0.55 + 0.25 * k);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  };

  /* ---------- окно по дистанции ----------
     Дома, деревья, фонари, тумбы стоят на всей трассе, а видно ~350 единиц. Держим полный список в памяти, а в видеокарту
     отдаём только ближайшие: подмена раз в STEP единиц пути, один вызов отрисовки, как и был. */
  X.WINDOW = { back: 55, front: 350, step: 14 };
  X.Windowed = function (im, win) { // win — своё окно трассы: в лесу туман ближе, дальше него ничего не видно
    const X_W = win || X.WINDOW;
    const n = im.count, full = [], z = new Float32Array(n), ord = [...Array(n).keys()], M = im.instanceMatrix.array;
    for (let i = 0; i < n; i++) z[i] = -M[i * 16 + 14];
    ord.sort((a, b) => z[a] - z[b]); const zs = Float32Array.from(ord, (i) => z[i]);
    const at = (v) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (zs[m] < v) lo = m + 1; else hi = m; } return lo; };
    let cap = 1; for (let i = 0; i < n; i++) cap = Math.max(cap, at(zs[i] + X_W.back + X_W.front + X_W.step) - i);
    const cut = (attr) => { const k = attr.itemSize, src = new Float32Array(n * k); ord.forEach((o, i) => { for (let j = 0; j < k; j++) src[i * k + j] = attr.array[o * k + j]; }); const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k); full.push([src, a, k]); return a; };
    im.instanceMatrix = cut(im.instanceMatrix); if (im.instanceColor) im.instanceColor = cut(im.instanceColor);
    for (const name in im.geometry.attributes) if (im.geometry.attributes[name].isInstancedBufferAttribute) im.geometry.setAttribute(name, cut(im.geometry.attributes[name]));
    im.count = Math.min(n, cap); // до первого update окно уже урезано: рисовать больше, чем есть в буфере, WebKit не даёт
    let last = 1e9;
    this.update = function (pz) {
      if (Math.abs(pz - last) < X_W.step) return; last = pz;
      const a = at(pz - X_W.back), c = Math.min(cap, at(pz + X_W.front) - a);
      im.count = Math.max(0, c); im.visible = c > 0; if (c <= 0) return;
      for (const [src, at2, k] of full) { at2.array.set(src.subarray(a * k, (a + c) * k)); at2.needsUpdate = true; }
    };
  };

  /* ---------- частицы: пыль из-под ног, брызги, конфетти при подборе ----------
     Одна пачка на всё: 160 кусочков, один вызов отрисовки, память не растёт. */
  X.Bits = function (scene) {
    const N = 160, geo = new THREE.IcosahedronGeometry(0.5, 1); // крупинки круглые, без граней
    const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.12 }), N);
    im.frustumCulled = false; im.count = N; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im);
    const P = Array.from({ length: N }, () => ({ t: 1, life: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0, g: 0, flat: 1, rx: 0, ry: 0 }));
    const c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), c0 = new THREE.Color(), m0 = new THREE.Matrix4(), qz = new THREE.Quaternion(), ez = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < N; i++) im.setColorAt(i, c.set('#ffffff'));
    let head = 0;
    this.one = function (x, y, z, vx, vy, vz, size, life, color, grav, flat) {
      const b = P[head]; b.t = 0; b.life = life; b.p.set(x, y, z); b.v.set(vx, vy, vz); b.s = size; b.g = grav; b.flat = flat || 1; b.rx = Math.random() * 6; b.ry = Math.random() * 6;
      im.setColorAt(head, c.set(color)); im.instanceColor.needsUpdate = true; head = (head + 1) % N;
    };
    const R = (a) => (Math.random() - 0.5) * 2 * a;
    /* пыль — мягкие клубы, повёрнутые к камере: встают из-под стоп, расплываются и тают (пыль — фирменный образ клуба).
       Плотность каждого клуба — своим числом aK: у россыпи three.js есть только цвет */
    const NP = 56, puff = (() => { const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n), h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }, vn = (u, v) => { const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q2 = b * b * (3 - 2 * b); return (h(i, j) * (1 - p) + h(i + 1, j) * p) * (1 - q2) + (h(i, j + 1) * (1 - p) + h(i + 1, j + 1) * p) * q2; }, fb = (u, v) => vn(u, v) * 0.5 + vn(u * 2.1 + 5, v * 2.1) * 0.27 + vn(u * 4.3, v * 4.3 + 9) * 0.15 + vn(u * 8.7 + 3, v * 8.7) * 0.08;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1, v = (j + 0.5) / n * 2 - 1, f = fb(u * 3 + 11, v * 3 + 7), r = Math.hypot(u, v) + (f - 0.5) * 0.55, a = Math.max(0, 1 - r / 0.86), o = (j * n + i) * 4, l = 205 + 90 * (f - 0.5) - 34 * v; d.data[o] = d.data[o + 1] = d.data[o + 2] = Math.min(255, l); d.data[o + 3] = 255 * Math.min(1, a * a * (3 - 2 * a) * (0.45 + 0.9 * f)) * Math.max(0, Math.min(1, (0.99 - Math.max(Math.abs(u), Math.abs(v))) * 9)); }
      x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c), mt = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }); mt.onBeforeCompile = function (sh) { if (D.Cine) D.Cine.attach(sh, this); sh.vertexShader = sh.vertexShader.replace('#include <common>', 'attribute float aK; varying float vK;\n#include <common>').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vK = aK;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', 'varying float vK;\n#include <common>').replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= vK;'); }; mt.customProgramCacheKey = () => 'puff';
      const g = new THREE.PlaneGeometry(1, 1), ak = new THREE.InstancedBufferAttribute(new Float32Array(NP), 1); ak.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aK', ak); const im2 = new THREE.InstancedMesh(g, mt, NP); im2.frustumCulled = false; im2.renderOrder = 3; im2.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < NP; i++) { im2.setColorAt(i, c0.set('#ffffff')); im2.setMatrixAt(i, m0.makeScale(0, 0, 0)); } scene.add(im2);
      return { im: im2, ak, P: Array.from({ length: NP }, () => ({ t: 1, life: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0, k: 0, r: 0, w: 0 })), head: 0 }; })();
    this.dust = (x, z, n, vz, col) => { const S = D.R || {}, tone = col || (S.snow ? '#f2f6ff' : S.id === 'moon' ? '#b9b4ae' : S.id === 'sadovoe' ? '#8f8798' : '#cdbfae'), q1 = Math.max(1, Math.round(n / 2)), big = Math.min(1.5, 0.85 + n * 0.04);
      for (let i = 0; i < q1; i++) { const b = puff.P[puff.head]; b.t = 0; b.life = 0.7 + Math.random() * 0.6; b.p.set(x + R(0.10 + n * 0.012), 0.05 + Math.random() * 0.06, z + R(0.08)); b.v.set(R(0.35 + n * 0.05), 0.22 + Math.random() * 0.34, vz * 0.6 + R(0.3)); b.s = (0.24 + Math.random() * 0.20) * big; b.k = 0.72 + Math.random() * 0.28; b.r = Math.random() * 6.28; b.w = R(0.9); puff.im.setColorAt(puff.head, c.set(tone)); puff.im.instanceColor.needsUpdate = true; puff.head = (puff.head + 1) % NP; }
      for (let i = 0; i < Math.min(5, n >> 1); i++) this.one(x + R(0.12), 0.05, z + R(0.1), R(0.9), 0.7 + Math.random() * 1.1, vz + R(0.6), 0.014 + Math.random() * 0.014, 0.36, tone, 6); };
    this.burst = (x, y, z, vz, cols) => { for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283, s = 2.2 + Math.random() * 2; this.one(x, y, z, Math.cos(a) * s, Math.sin(a) * s + 1.6, vz + R(1.6), 0.09 + Math.random() * 0.07, 0.65, cols[i % cols.length], 9, 0.35); } };
    this.splash = (x, z, vz, snow) => { for (let i = 0; i < 20; i++) this.one(x + R(0.4), 0.08, z + R(0.2), R(2.4), 2 + Math.random() * 2.6, vz + R(1.5), 0.06 + Math.random() * 0.08, 0.6, i % 3 ? (snow ? '#f4f9ff' : '#6fd0ff') : snow ? '#cfe0f6' : '#ffffff', 12); };
    this.crash = (x, y, z, vz) => { for (let i = 0; i < 12; i++) this.one(x + R(0.3), y + R(0.2), z, R(3), 1.5 + Math.random() * 3, vz + R(2), 0.09 + Math.random() * 0.08, 0.7, ['#ffd23f', '#ff7a1a', '#ffffff'][i % 3], 11, 0.4); };
    this.update = function (dt, cam) {
      for (let i = 0; i < NP; i++) { // клубы: воздух тормозит, размер растёт, плотность быстро набирается и тает
        const b = puff.P[i]; if (b.t >= b.life) { puff.ak.array[i] = 0; puff.im.setMatrixAt(i, m0.makeScale(0, 0, 0)); continue; }
        b.t += dt; b.v.multiplyScalar(Math.pow(0.10, dt)); b.p.addScaledVector(b.v, dt); const k = Math.min(1, b.t / b.life), s = b.s * (0.55 + 2.1 * Math.sqrt(k)); if (b.p.y < s * 0.32) b.p.y += (s * 0.32 - b.p.y) * Math.min(1, dt * 9);
        qz.setFromAxisAngle(ez, b.r + b.w * b.t); if (cam) q.copy(cam.quaternion).multiply(qz); else q.copy(qz); m.compose(b.p, q, sc.set(s, s, s)); puff.im.setMatrixAt(i, m); puff.ak.array[i] = b.k * Math.min(1, k * 11) * (1 - k);
      }
      puff.im.instanceMatrix.needsUpdate = true; puff.ak.needsUpdate = true;
      for (let i = 0; i < N; i++) {
        const b = P[i];
        if (b.t < b.life) {
          b.t += dt; b.v.y -= b.g * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < 0.03) { b.p.y = 0.03; b.v.y *= -0.3; }
          const k = Math.max(0, 1 - b.t / b.life), s = b.s * (b.g < 3 ? (0.5 + 1.6 * (1 - k)) * k * 1.6 : k > 0.5 ? 1 : k * 2);
          q.setFromEuler(e.set(b.rx + b.t * 9, b.ry + b.t * 7, 0)); m.compose(b.p, q, sc.set(s, s * b.flat, s));
        } else m.makeScale(0, 0, 0);
        im.setMatrixAt(i, m);
      }
      im.instanceMatrix.needsUpdate = true;
    };
  };

  /* ---------- мягкая тень-пятно под людьми: держит фигуру на земле и там, куда настоящая тень не достаёт ---------- */
  X.Blobs = function (scene, n) {
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: D.Tex.radial('rgba(16,14,20,0.42)', 'rgba(16,14,20,0)'), transparent: true, depthWrite: false }), n);
    im.frustumCulled = false; im.renderOrder = 1; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im);
    const m = new THREE.Matrix4(); let k = 0;
    this.begin = () => { k = 0; };
    this.add = (x, y, z, w, d) => { if (k >= n) return; m.makeScale(w, 1, d); m.setPosition(x, y, z); im.setMatrixAt(k++, m); };
    this.end = () => { im.count = k; im.instanceMatrix.needsUpdate = true; };
  };

  /* ---------- собака: крупная голова, короткие лапы, бандана клуба ---------- */
  X.buildDog = function (alt) { // alt — вторая собака в паре: серая с белым, лаймовый платок
    const M = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r == null ? 0.75 : r, envMap: X.env || null, envMapIntensity: 0.45 });
    const fur = M(alt ? '#5b5f78' : '#f0953a'), light = M(alt ? '#ffffff' : '#fff1dc'), dark = M('#2a1a22', 0.25), pink = M(alt ? '#c8ff1a' : '#ff2e93', 0.5), tongue = M('#ff6f91', 0.5), white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const add = (p, g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); p.add(o); return o; };
    const ball = (a, b, c) => new THREE.SphereGeometry(1, 18, 14).scale(a, b, c);
    add(body, ball(0.17, 0.165, 0.33), fur); add(body, ball(0.135, 0.12, 0.27), light, 0, -0.06, -0.02); add(body, ball(0.16, 0.17, 0.15), light, 0, 0, -0.2);
    const head = new THREE.Group(); head.position.set(0, 0.17, -0.32); body.add(head);
    add(head, ball(0.165, 0.15, 0.155), fur); add(head, ball(0.085, 0.07, 0.1), light, 0, -0.045, -0.13); add(head, ball(0.05, 0.09, 0.03), light, 0, 0.05, -0.135);
    add(head, ball(0.034, 0.026, 0.024), dark, 0, -0.012, -0.225);
    add(head, ball(0.03, 0.008, 0.06), tongue, 0.01, -0.1, -0.17).rotation.x = 0.5;
    const ears = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * 0.1, 0.1, 0.01); e.rotation.z = -s * 0.3; head.add(e); ears.push(e);
      add(e, new THREE.ConeGeometry(0.07, 0.19, 14).scale(1, 1, 0.5), fur, 0, 0.08, 0); add(e, new THREE.ConeGeometry(0.042, 0.13, 12).scale(1, 1, 0.4), pink, 0, 0.065, -0.02);
      add(head, ball(0.026, 0.032, 0.018), dark, s * 0.07, 0.03, -0.138); add(head, ball(0.009, 0.009, 0.006), white, s * 0.063, 0.043, -0.155);
    }
    add(body, new THREE.TorusGeometry(0.13, 0.03, 8, 20), pink, 0, 0.07, -0.23).rotation.x = 0.5;
    add(body, new THREE.ConeGeometry(0.11, 0.15, 3).scale(1, 1, 0.3).rotateZ(PI), pink, 0, -0.05, -0.355);
    const legs = [];
    for (const [x, z, ph] of [[-0.1, -0.2, 0], [0.1, -0.2, 0.5], [-0.1, 0.2, PI], [0.1, 0.2, PI + 0.5]]) {
      const p = new THREE.Group(); p.position.set(x, -0.08, z); body.add(p);
      add(p, new THREE.CapsuleGeometry(0.048, 0.12, 4, 10), fur, 0, -0.08, 0); add(p, ball(0.058, 0.042, 0.075), light, 0, -0.18, -0.015); legs.push({ p, ph });
    }
    const tail = new THREE.Group(); tail.position.set(0, 0.1, 0.3); body.add(tail);
    add(tail, ball(0.06, 0.13, 0.06), fur, 0, 0.09, 0.02); add(tail, ball(0.045, 0.06, 0.045), light, 0, 0.19, 0.03);
    body.scale.setScalar(1.12); X.fuse(head); X.fuse(body); ears.forEach(X.fuse); X.fuse(tail); legs.forEach((l) => X.fuse(l.p));
    return { root, animate(t) { // галоп: корпус качается, уши и хвост запаздывают
      const k = t * 13;
      for (const l of legs) l.p.rotation.x = 0.95 * Math.sin(k + l.ph);
      body.position.y = 0.31 + 0.075 * Math.abs(Math.sin(k)); body.rotation.x = 0.13 * Math.sin(k + 0.8);
      head.rotation.x = -0.12 * Math.sin(k + 0.4); ears.forEach((e) => { e.rotation.x = 0.35 * Math.sin(k - 0.7); });
      tail.rotation.z = 0.6 * Math.sin(t * 17); tail.rotation.x = -0.35;
    } };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
