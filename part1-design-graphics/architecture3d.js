/* Часть 1 · Дизайн и графика — архитектура набережных: стили зданий по районам и объёмные ориентиры */
(function (G) {
  'use strict';
  const D = G.DUSTY;
  const A3 = (D.Arch3D = {});
  const PI = Math.PI;
  const Z = (z) => -z; // мировая координата → Three.js (вперёд = −z)
  const STYLE_ID = { panel: 0, stalin: 1, classic: 2, merchant: 2, brick: 3, modern: 4, sport: 5 };
  const lam = (color, extra) => { const m = new THREE.MeshLambertMaterial(Object.assign({ color }, extra || {})); m.flatShading = false; /* грани и так плоские: нормали в геометрии */ return D.Cine ? D.Cine.kind(m, extra && extra.flatShading ? 'roof' : 'stone') : m; };
  const std = (color, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8 }, extra || {}));
  const shade = (hex, k) => { const c = new THREE.Color(hex); c.r = Math.min(1, c.r * (1 + k)); c.g = Math.min(1, c.g * (1 + k)); c.b = Math.min(1, c.b * (1 + k)); return '#' + c.getHexString(); };

  /* Фасады: окна, стены и витрины считаются по мировым координатам; стиль — атрибут aStyle.
     Окно утоплено в стену (параллакс и откосы), в стекле — небо и берег, за ним шторы и глубина комнаты; стены — кирпич, руст, штукатурка со швами и подтёками. */
  const FACADE_PARS = `
    uniform vec3 winColor; varying float vStyle; varying vec3 vWPos; varying vec3 vWN;
    float fB(float v, float a, float b, float w) { return smoothstep(a - w, a + w, v) * (1.0 - smoothstep(b - w, b + w, v)); }
    float fH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    // что за стеклом: шторы по краям, тёмная комната, кое-где свет
    vec3 fRoom(vec2 q, vec4 W, vec2 id, inout float lit) { float h = fH(id + 3.7), g = fH(id + 11.3), x = (q.x - W.x) / (W.y - W.x), y = (q.y - W.z) / (W.w - W.z); vec3 c = winColor * winColor * 0.05 + vec3(0.006, 0.007, 0.009); c *= 0.6 + 0.9 * (1.0 - y);
      float cu = h < 0.62 ? smoothstep(0.0, 0.03, abs(x - 0.5) - (0.18 + 0.24 * g)) : h < 0.80 ? step(1.0 - g * 0.7, y) : 0.0; vec3 cl = mix(vec3(0.36, 0.33, 0.28), mix(vec3(0.30, 0.20, 0.14), vec3(0.24, 0.28, 0.30), g), step(0.55, fract(g * 7.0))); cl *= 0.55 + 0.45 * sin(x * 60.0 + g * 9.0) * sin(x * 60.0 + g * 9.0); lit = step(1.0 - uNight.x, fH(id + 21.9)); return mix(c, cl * 0.42, cu); }
    void cFacade(inout vec3 alb, inout vec3 n, inout float rough, inout float metal, inout float ao) {
      float st = floor(vStyle + 0.5), dist = vFogDepth, far = smoothstep(18.0, 80.0, dist); vec3 wall = alb * alb * 0.25 + alb * 0.72; float y = vWPos.y;
      if (abs(vWN.y) > 0.5) { vec4 d = cDet(1.0, vWPos.xz * 0.4), e = cDet(7.0, vWPos.xz * 0.06); alb = wall * (0.55 + 0.3 * d.r) * (0.7 + 0.5 * e.r); rough = 0.8; return; }
      bool sd = abs(vWN.x) > 0.5; vec3 N = sd ? vec3(sign(vWN.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(vWN.z)), T = sd ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); float u = sd ? vWPos.z : vWPos.x;
      vec3 V = normalize(vWPos - cameraPosition); vec2 vt = vec2(dot(V, T), V.y) / max(-dot(V, N), 0.06); vt = clamp(vt, -4.0, 4.0); vec2 fw = clamp(fwidth(vec2(u, y)), vec2(0.004), vec2(2.0));
      bool stalin = st > 0.5 && st < 1.5, classic = st > 1.5 && st < 2.5, brick = st > 2.5 && st < 3.5, modern = st > 3.5 && st < 4.5, sport = st > 4.5;
      float gh = stalin ? 4.4 : brick ? 4.4 : classic ? 3.8 : 3.4, sx = stalin ? 2.7 : classic ? 3.0 : brick ? 3.8 : modern ? 1.6 : 3.1, sy = brick ? 4.4 : modern ? 3.6 : 3.4, dep = brick ? 0.30 : modern ? 0.05 : stalin ? 0.26 : 0.18; bool gr = y < gh && !modern;
      if (modern) gh = 0.0; vec2 c = vec2(floor(u / sx), floor((y - gh) / sy)), f = vec2(u - c.x * sx, y - gh - c.y * sy); vec4 W = stalin ? vec4(0.80, 1.90, 0.62, 2.72) : classic ? vec4(0.95, 2.05, 0.85, 2.65) : brick ? vec4(1.05, 2.75, 0.90, 3.55) : modern ? vec4(0.05, 1.55, 0.55, 3.50) : vec4(0.75, 2.30, 0.95, 2.45);
      if (gr) { sx = stalin ? 5.4 : classic ? 3.0 : brick ? 3.8 : 6.2; c = vec2(floor(u / sx), -1.0); f = vec2(u - c.x * sx, y); bool shop = fH(c + st) < (stalin ? 0.7 : 0.35); W = shop ? vec4(0.55, sx - 0.55, 0.45, gh - 0.95) : vec4(sx * 0.5 - 0.6, sx * 0.5 + 0.6, 1.0, gh - 1.1); if (sport) W = vec4(0.15, sx - 0.15, 0.4, gh - 0.4); dep = 0.35; }
      // стена
      vec4 dA = cDet(1.0, vec2(u, y) * 0.5), dB = cDet(7.0, vec2(u, y) * 0.07), dC = cDet(7.0, vec2(u * 0.6, y * 0.07) + 0.3); vec3 w = wall * (0.80 + 0.36 * dA.r) * (0.80 + 0.36 * dB.r); float r = 0.86, a = 1.0; vec3 nn = cBump(N, vec2(u, y), (dA.gb - 0.5) * 0.45 * (1.0 - far));
      float over = f.x > W.x - 0.1 && f.x < W.y + 0.1 ? 1.0 : 0.4; w *= 1.0 - 0.34 * smoothstep(0.52, 0.85, dC.a) * over * step(f.y, W.z) ; // подтёки под окнами
      if (brick) { float row = floor(y / 0.077), bx = u / 0.26 + mod(row, 2.0) * 0.5; vec2 b = vec2(fract(bx), fract(y / 0.077)), bw = fw / vec2(0.26, 0.077); float fade = 1.0 - smoothstep(0.35, 1.1, max(bw.x, bw.y)); float m = fB(b.x, 0.03, 0.97, bw.x * 0.7) * fB(b.y, 0.09, 0.91, bw.y * 0.7), id = fH(vec2(floor(bx), row)); vec3 bc = w * mix(0.95, 0.58 + 0.8 * id, fade); bc = mix(bc, bc * vec3(0.55, 0.5, 0.52), step(0.90, id) * fade); w = mix(bc, mix(vec3(0.30, 0.27, 0.235), bc, m), fade * 0.9 + 0.0); nn = normalize(nn + (T * (smoothstep(0.90, 1.0, b.x) - smoothstep(0.10, 0.0, b.x)) + vec3(0.0, 1.0, 0.0) * (smoothstep(0.8, 1.0, b.y) - smoothstep(0.2, 0.0, b.y))) * 0.35 * fade); if (gr) w *= 0.8; }
      else if (modern) { w = vec3(0.10, 0.11, 0.12); r = 0.35; metal = 0.6; }
      else if (stalin && (gr || y < gh + sy)) { vec2 bs = vec2(1.35, 0.55); float row = floor(y / bs.y); vec2 b = vec2(fract(u / bs.x + mod(row, 2.0) * 0.5), fract(y / bs.y)), bw = fw / bs; float j = fB(b.x, 0.025, 0.975, bw.x) * fB(b.y, 0.055, 0.945, bw.y); w *= mix(0.42, 1.0, j) * (0.86 + 0.24 * fH(vec2(floor(u / bs.x + mod(row, 2.0) * 0.5), row))); nn = normalize(nn + (T * (smoothstep(0.93, 1.0, b.x) - smoothstep(0.07, 0.0, b.x)) + vec3(0.0, 1.0, 0.0) * (smoothstep(0.86, 1.0, b.y) - smoothstep(0.14, 0.0, b.y))) * 0.6 * (1.0 - far)); if (gr) w *= 0.78; }
      else if (!gr && !classic && !stalin && !sport) { float jx = fB(fract(u / sx), 0.0, 0.012, fw.x / sx) + fB(fract((y - gh) / sy), 0.0, 0.012, fw.y / sy); w *= 1.0 - 0.45 * min(jx, 1.0); w *= 0.92 + 0.12 * fH(c + 0.5); } // стыки панелей
      if (!gr && (stalin || classic)) { // пояс между этажами и наличники
        float bd = fB(f.y, 0.0, 0.16, fw.y), sh = fB(f.y, -0.02, 0.0, 0.10) + smoothstep(sy - 0.20, sy, f.y); w *= 1.0 + 0.16 * bd; w *= 1.0 - 0.35 * clamp(sh, 0.0, 1.0) * (1.0 - bd); vec2 o = vec2(0.17, 0.15); float fr = fB(f.x, W.x - o.x, W.y + o.x, fw.x) * fB(f.y, W.z - o.y, W.w + o.y * 1.6, fw.y); vec3 fc = classic ? vec3(0.62, 0.60, 0.55) : w * 1.16; w = mix(w, fc * (0.85 + 0.2 * dA.r), fr); float hd = fB(f.x, W.x - 0.32, W.y + 0.32, fw.x) * fB(f.y, W.w + 0.26, W.w + 0.40, fw.y); w = mix(w, fc * 1.1, hd); w *= 1.0 - 0.45 * fB(f.x, W.x - 0.28, W.y + 0.28, 0.06) * fB(f.y, W.w + 0.10, W.w + 0.26, 0.05) * (1.0 - fr * 0.6); float sl = fB(f.x, W.x - 0.24, W.y + 0.24, fw.x) * fB(f.y, W.z - 0.24, W.z - 0.13, fw.y); w = mix(w, fc * 1.12, sl);
        if (stalin) { float pu = mod(u, sx * 2.0), pl = fB(pu, -0.02, 0.46, fw.x) * step(gh + sy, y); w *= 1.0 + 0.12 * pl; nn = normalize(nn + T * pl * (smoothstep(0.34, 0.46, pu) - smoothstep(0.10, 0.0, pu)) * 0.8 * (1.0 - far)); } }
      if (gr) { float bl = smoothstep(0.75, 0.0, y); w *= 1.0 - 0.35 * bl * (0.5 + 0.8 * dC.r); a *= 0.62 + 0.38 * smoothstep(0.0, 1.4, y); }
      // окно: проём, откосы, рама, стекло
      float inX = fB(f.x, W.x, W.y, fw.x * 0.6), inY = fB(f.y, W.z, W.w, fw.y * 0.6); if (brick && !gr) { float ar = length(vec2((f.x - (W.x + W.y) * 0.5) / ((W.y - W.x) * 0.5), max(0.0, f.y - (W.w - 0.55)) / 0.55)); inY = fB(f.y, W.z, W.w + 0.2, fw.y * 0.6) * (1.0 - smoothstep(1.0 - fw.x, 1.0 + fw.x, ar)); } float win = inX * inY * step(gr ? 0.0 : gh, y);
      if (win > 0.003) { vec2 q = f + vt * dep; float tx = vt.x > 0.0 ? (W.y - f.x) / vt.x : (W.x - f.x) / min(vt.x, -1.0e-4), ty = vt.y > 0.0 ? (W.w - f.y) / vt.y : (W.z - f.y) / min(vt.y, -1.0e-4), t = min(tx, ty); vec3 gc, gn; float gr2, ga = 1.0, gm = 0.0;
        if (t < dep && far < 0.98) { gn = tx < ty ? T * -sign(vt.x) : vec3(0.0, -sign(vt.y), 0.0); gc = (classic ? vec3(0.60, 0.58, 0.54) : wall) * 0.95; gr2 = 0.85; ga = 0.62; }
        else { q = clamp(q, vec2(W.x, W.z), vec2(W.y, W.w)); float bw = brick ? 0.035 : modern ? 0.03 : 0.065, lx = min(q.x - W.x, W.y - q.x), ly = min(q.y - W.z, W.w - q.y), e = min(lx, ly), mx = 1.0; vec2 k = brick ? vec2(0.425, 0.53) : vec2(1.0e3); 
          if (gr) { mx = min(abs(mod(q.x - W.x, 1.45) - 0.0), abs(q.y - (W.w - 0.55))); } else if (brick) { vec2 z = abs(fract((q - W.xz) / k + 0.5) - 0.5) * k; mx = min(z.x, z.y); } else if (modern) mx = 1.0; else if (classic || stalin) mx = min(abs(q.x - (W.x + W.y) * 0.5), abs(q.y - mix(W.z, W.w, 0.70))); else mx = abs(q.x - mix(W.x, W.y, 0.36));
          float fr = 1.0 - smoothstep(bw - fw.x * 0.5, bw + fw.x * 0.5, min(e, mx + bw * 0.45)); fr = mix(fr, 0.22, smoothstep(0.05, 0.16, fw.x)); vec2 id = c + vec2(gr ? 50.0 : 0.0, floor(vWPos.x * 0.02) + floor(vWPos.z * 0.004)); float lit = 0.0; vec3 room = fRoom(q, W, id, lit); if (gr) room = mix(room, vec3(0.05, 0.045, 0.04), 0.5);
          vec3 fc = brick ? vec3(0.03, 0.032, 0.035) : modern ? vec3(0.08) : gr ? vec3(0.035, 0.032, 0.03) : fH(c + 40.0) < 0.78 ? vec3(0.58, 0.57, 0.54) : vec3(0.16, 0.09, 0.05); gc = mix(room, fc, fr); gr2 = mix(0.05, 0.5, fr); vec2 wv = (vec2(fH(id + 1.1), fH(id + 5.3)) - 0.5) * (modern ? 0.030 : 0.016) + (dB.gb - 0.5) * 0.03; gn = normalize(N + T * wv.x + vec3(0.0, wv.y, 0.0)); ga = 0.9;
          if (modern) { float sp = 1.0 - fB(f.y, 0.55, 3.55, fw.y); gc = mix(gc, vec3(0.06, 0.075, 0.09), sp); }
          cGlow += mix(vec3(1.0, 0.62, 0.30), vec3(0.95, 0.80, 0.60), fH(id + 9.0)) * (1.0 - fr) * (lit * (0.35 + 0.65 * fH(id + 2.0)) * uNight.y + (gr ? uNight.z : 0.0)) * (0.45 + 0.9 * smoothstep(W.z, W.w, q.y)) * win * (0.35 + 4.0 * room.g / 0.14 * 0.35); }
        w = mix(w, gc, win); r = mix(r, gr2, win); nn = normalize(mix(nn, gn, win)); a = mix(a, ga, win); metal *= 1.0 - win; }
      alb = w; rough = r; n = nn; ao = a; }`;
  A3.facade = function (winColor, color) {
    const m = new THREE.MeshLambertMaterial({ color: color || '#ffffff' });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.winColor = { value: new THREE.Color(winColor) }; if (D.Cine) D.Cine.attach(sh, m);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aStyle; varying float vStyle; varying vec3 vWPos; varying vec3 vWN;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wp = vec4(transformed, 1.0);
          vec3 wn = objectNormal;
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
          #endif
          wp = modelMatrix * wp; vWPos = wp.xyz; vWN = normalize(mat3(modelMatrix) * wn); vStyle = aStyle;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n#ifdef USE_FOG\n' + FACADE_PARS + '\n#endif')
        .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('cSurf(', 'cFacade('));
    };
    return m;
  };

  /* Геометрии: всё стоит на y = 0. Создаются при первой постройке — без WebGL модуль не трогает THREE */
  let unitBox, prismZ, prismX, cylGeo, coneGeo, tentGeo, octaGeo, onionGeo;
  const styledCache = {};
  function initGeo() {
    if (unitBox) return;
    unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    prismZ = (() => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5); })(); // конёк вдоль z
    prismX = prismZ.clone().rotateY(PI / 2); // фронтон, обращённый к ±x
    cylGeo = new THREE.CylinderGeometry(1, 1, 1, 14).translate(0, 0.5, 0);
    coneGeo = new THREE.ConeGeometry(1, 1, 12).translate(0, 0.5, 0);
    tentGeo = new THREE.ConeGeometry(1, 1, 4).rotateY(PI / 4).translate(0, 0.5, 0).toNonIndexed(); tentGeo.computeVertexNormals();
    octaGeo = new THREE.OctahedronGeometry(1);
    // луковичная глава
    onionGeo = new THREE.LatheGeometry([[0, 0], [0.82, 0.04], [1, 0.32], [0.96, 0.58], [0.62, 0.92], [0.26, 1.22], [0.07, 1.5], [0, 1.6]].map((p) => new THREE.Vector2(p[0], p[1])), 18);
  }
  const styledGeo = (sid) => {
    if (!styledCache[sid]) { const g = unitBox.clone(); g.setAttribute('aStyle', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(sid), 1)); styledCache[sid] = g; }
    return styledCache[sid];
  };

  // Пачка одинаковых деталей → один InstancedMesh (z — уже в координатах Three.js)
  function Batch(geo, mat, cast) { this.geo = geo; this.mat = mat; this.cast = cast; this.items = []; }
  Batch.prototype.add = function (x, y, z, sx, sy, sz, color, ry, style) { this.items.push([x, y, z, sx, sy, sz, color, ry || 0, style || 0]); };
  Batch.prototype.build = function (root, styled) {
    const n = this.items.length;
    if (!n) return null;
    const geo = styled ? this.geo.clone() : this.geo;
    const im = new THREE.InstancedMesh(geo, this.mat, n);
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const st = styled ? new Float32Array(n) : null;
    this.items.forEach((it, i) => {
      q.setFromAxisAngle(up, it[7]);
      im.setMatrixAt(i, mt.compose(v.set(it[0], it[1], it[2]), q, s.set(it[3], it[4], it[5])));
      im.setColorAt(i, c.set(it[6]));
      if (st) st[i] = it[8];
    });
    if (st) geo.setAttribute('aStyle', new THREE.InstancedBufferAttribute(st, 1));
    im.frustumCulled = false; im.castShadow = !!this.cast; // тени на дома не падают: карта теней накрывает только дорогу
    root.add(im);
    return im;
  };

  /* Квартал вдоль набережной: корпус + детали своего стиля */
  A3.buildCity = function (root, sc) {
    initGeo();
    const body = new Batch(unitBox, A3.facade('#2c3e57'));
    const towers = new Batch(unitBox, A3.facade('#2c3e57'));
    const trim = lam('#ffffff');
    const plinth = new Batch(unitBox, trim), cornice = new Batch(unitBox, trim), balcony = new Batch(unitBox, trim), roofBox = new Batch(unitBox, trim);
    const roofs = new Batch(prismZ, lam('#ffffff', { flatShading: true }));
    const spires = new Batch(coneGeo, lam('#ffffff')), stars = new Batch(octaGeo, std('#e0b23c', { metalness: 0.7, roughness: 0.3, emissive: '#5a3a00' }));
    const columns = new Batch(cylGeo, trim), pediments = new Batch(prismX, trim), chimneys = new Batch(cylGeo, trim);
    const roofCols = ['#7d8a8c', '#4c8a64', '#8e4a3a', '#6b7280'];
    for (const b of sc.buildings) {
      if (b.kremlin) continue;
      const cz = Z(b.z + b.len / 2), cx = b.xf - b.depth / 2;
      body.add(cx, 0, cz, b.depth, b.h, b.len, b.color, 0, STYLE_ID[b.style] || 0);
      const dark = shade(b.color, -0.2), light = shade(b.color, 0.12);
      switch (b.style) {
        case 'stalin': {
          towers.add(cx + 0.08, 0, cz, b.depth + 0.16, 4.62, b.len + 0.2, dark, 0, 1); cornice.add(cx + 0.14, 4.5, cz, b.depth + 0.28, 0.24, b.len + 0.34, light); // нижний этаж — витрины и руст (шейдер), над ним пояс
          cornice.add(cx + 0.2, b.h - 0.25, cz, b.depth + 0.4, 0.6, b.len + 0.5, light);
          cornice.add(cx, b.h + 0.35, cz, b.depth - 0.8, 1.1, b.len - 0.8, b.color); // аттик
          if (b.tower) {
            const w1 = Math.min(b.depth, b.len) * 0.5, tz = Z(b.z + b.len - w1 / 2 - 0.6), h1 = b.h * 0.32, w2 = w1 * 0.62, h2 = b.h * 0.2, hs = b.h * 0.3;
            towers.add(cx, b.h, tz, w1, h1, w1, b.color, 0, 1);
            cornice.add(cx, b.h + h1 - 0.2, tz, w1 + 0.5, 0.5, w1 + 0.5, light);
            towers.add(cx, b.h + h1, tz, w2, h2, w2, b.color, 0, 1);
            spires.add(cx, b.h + h1 + h2, tz, w2 * 0.32, hs, w2 * 0.32, '#c9a23a');
            stars.add(cx, b.h + h1 + h2 + hs + 0.45, tz, 0.5, 0.6, 0.5, '#ffffff');
          }
          break;
        }
        case 'classic': {
          cornice.add(cx + 0.15, b.h - 0.2, cz, b.depth + 0.3, 0.5, b.len + 0.4, '#f4efe4');
          if (b.portico) {
            // портик: колонны, антаблемент и фронтон к дороге
            const n = b.len > 22 ? 6 : 4, span = Math.min(b.len - 2, n * 2.2), colH = Math.min(b.h * 0.62, 9);
            for (let i = 0; i < n; i++) columns.add(b.xf + 1.1, 0, Z(b.z + b.len / 2 - span / 2 + (i + 0.5) * span / n), 0.38, colH, 0.38, '#f4f1ea');
            cornice.add(b.xf + 0.75, colH, cz, 1.7, 0.7, span + 0.6, '#f4efe4');
            pediments.add(b.xf + 0.75, colH + 0.7, cz, 1.7, Math.min(2.6, span * 0.18), span + 0.6, '#f4efe4');
          }
          break;
        }
        case 'merchant':
          cornice.add(cx + 0.12, b.h - 0.15, cz, b.depth + 0.25, 0.35, b.len + 0.3, '#f4efe4');
          roofs.add(cx, b.h + 0.2, cz, b.depth + 0.5, b.depth * 0.32, b.len + 0.5, roofCols[Math.floor(b.z) % 3]);
          break;
        case 'brick':
          cornice.add(cx + 0.1, b.h - 0.3, cz, b.depth + 0.2, 0.6, b.len + 0.2, dark);
          roofs.add(cx, b.h, cz, b.depth + 0.3, b.depth * 0.18, b.len + 0.3, '#5d5f66');
          if (b.chimney) chimneys.add(b.xf - b.depth * 0.7, 0, Z(b.z + b.len * 0.3), 0.9, b.h + 14 + (b.len % 8), 0.9, dark);
          break;
        case 'modern':
          cornice.add(cx, b.h, cz, b.depth + 0.1, 0.4, b.len + 0.1, '#3a4656');
          roofBox.add(cx - 1, b.h + 0.4, cz, b.depth * 0.4, 2.2, b.len * 0.35, '#9aa4ae');
          break;
        case 'panel':
          cornice.add(cx, b.h, cz, b.depth + 0.1, 0.5, b.len + 0.1, dark);
          if (!b.back) {
            for (let f = 1; f < b.floors; f++) for (let c = 0; c < b.cols; c += 2) {
              const bz = Z(b.z + (c + 0.5) * b.len / b.cols), by = f * 3.4 + 0.05;
              balcony.add(b.xf + 0.45, by, bz, 0.9, 0.12, 1.7, '#d8d8d4');
              balcony.add(b.xf + 0.88, by + 0.12, bz, 0.06, 0.95, 1.7, ['#c96a4f', '#6f8ba6', '#e6d4a0'][c % 3]);
            }
          }
          break;
        case 'sport':
          cornice.add(cx, b.h, cz, b.depth + 0.6, 0.45, b.len + 0.6, '#d0d6da');
          break;
      }
    }
    body.build(root, true); towers.build(root, true);
    for (const bt of [plinth, cornice, roofs, spires, stars, columns, pediments, chimneys, balcony, roofBox]) bt.build(root);
  };

  /* ---------- объёмные ориентиры: локально +x смотрит на дорогу, z — вдоль набережной ---------- */
  const facadeCache = {};
  const facadeOf = (color, win) => { const k = color + (win || ''); if (!facadeCache[k]) facadeCache[k] = A3.facade(win || '#2c3e57', color); return facadeCache[k]; };
  const GOLD = () => std('#e0b23c', { metalness: 0.75, roughness: 0.28, emissive: '#3a2600' });
  function LM() { this.g = new THREE.Group(); }
  // корпус с фасадом стиля (окна в шейдере)
  LM.prototype.box = function (x, y, z, w, h, d, color, style, win) {
    const m = new THREE.Mesh(styledGeo(STYLE_ID[style] != null ? STYLE_ID[style] : 0), facadeOf(color, win));
    m.scale.set(w, h, d); m.position.set(x, y, z); m.receiveShadow = true; this.g.add(m); return m;
  };
  LM.prototype.mesh = function (geo, mat, x, y, z, sx, sy, sz, ry) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); if (ry) m.rotation.y = ry; this.g.add(m); return m;
  };
  LM.prototype.plain = function (x, y, z, w, h, d, color) { return this.mesh(unitBox, lam(color), x, y, z, w, h, d); };
  LM.prototype.dome = function (x, y, z, r, mat, cross) {
    this.mesh(onionGeo, mat, x, y, z, r, r, r);
    if (cross) { const gm = GOLD(); this.plain(x, y + r * 1.6, z, 0.12 * r, r * 0.7, 0.12 * r, '#d4a63a').material = gm; this.plain(x, y + r * 1.95, z, 0.12 * r, 0.1 * r, 0.5 * r, '#d4a63a').material = gm; }
  };
  LM.prototype.text = function (text, x, y, z, w, h, opts, ry) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: D.Tex.text(text, opts), transparent: opts.bg === 'none', alphaTest: opts.bg === 'none' ? 0.4 : 0, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.y = ry == null ? PI / 2 : ry; this.g.add(m); return m;
  };
  // ступенчатая высотка: ярусы, карнизы, шпиль со звездой
  function skyscraper(L, color, tiers, spireH) {
    let y = 0;
    for (const [w, h, d] of tiers) { L.box(0, y, 0, w, h, d, color, 'stalin'); L.plain(0, y + h - 0.4, 0, w + 0.8, 0.8, d + 0.8, shade(color, 0.12)); y += h; }
    const top = tiers[tiers.length - 1];
    L.mesh(coneGeo, lam(shade(color, -0.1)), 0, y, 0, top[0] * 0.33, spireH, top[0] * 0.33);
    L.mesh(octaGeo, GOLD(), 0, y + spireH + 1.2, 0, 1.4, 1.8, 1.4);
    return y;
  }

  const MODELS = {
    // Центр международной торговли
    wtc(L) {
      L.box(0, 0, 0, 30, 14, 60, '#d9dde2', 'modern', '#3b5f86');
      L.box(0, 0, -6, 18, 72, 18, '#eef0f2', 'modern', '#3b5f86');
      L.plain(0, 72, -6, 12, 4, 12, '#c9ced4');
    },
    // Дом Правительства: белый корпус, башня с часами и флагом
    whitehouse(L) {
      L.box(0, 0, 0, 34, 20, 76, '#f4f4f0', 'classic');
      L.plain(0.4, 19.6, 0, 34.8, 0.8, 76.8, '#e6e6e0');
      L.box(0, 0, 0, 20, 50, 20, '#f7f7f3', 'classic');
      L.plain(0, 50, 0, 14, 8, 14, '#e0e0da');
      L.mesh(new THREE.CylinderGeometry(1, 1, 0.3, 28).rotateZ(PI / 2), GOLD(), 7.2, 54, 0, 2.6, 2.6, 2.6);
      L.plain(0, 58, 0, 0.3, 9, 0.3, '#dddddd');
      [['#ffffff', 66.2], ['#1f4fbf', 65.3], ['#d02a2a', 64.4]].forEach(([c, y]) => L.plain(0, y, 2.6, 0.1, 0.9, 4.6, c));
    },
    // высотка МИД на Смоленской
    mid(L) {
      skyscraper(L, '#cdb58e', [[40, 26, 64], [28, 30, 36], [18, 22, 20], [12, 8, 12]], 22);
      for (const z of [-26, 26]) { L.box(0, 26, z, 9, 9, 9, '#cdb58e', 'stalin'); L.mesh(coneGeo, lam('#bfa27a'), 0, 35, z, 2.4, 7, 2.4); }
    },
    // доходные дома Ростовской набережной
    rostov(L) {
      const cols = ['#f0d58a', '#e8b7a0', '#cfe0c8', '#f3e6c8', '#f5c9c9'];
      for (let i = 0; i < 5; i++) {
        const z = -32 + i * 16, h = 14 + (i % 2) * 4;
        L.box(0, 0, z, 12, h, 15.6, cols[i], 'merchant');
        L.plain(0.2, h - 0.2, z, 12.5, 0.4, 16, '#f4efe4');
        L.mesh(prismZ, lam('#8a8f9c', { flatShading: true }), 0, h + 0.2, z, 12.6, 4, 16);
      }
    },
    // фабрика «Московский шёлк»: кирпич, арочные окна, труба
    silk(L) {
      L.box(0, 0, 0, 24, 18, 72, '#a9452f', 'brick', '#3a2a24');
      L.mesh(prismZ, lam('#5d5f66', { flatShading: true }), 0, 18, 0, 24.4, 4, 72.4);
      L.mesh(cylGeo, lam('#8e3d2c'), -4, 0, 24, 1.6, 44, 1.6);
      for (const y of [14, 28, 40]) L.mesh(cylGeo, lam('#e8dccb'), -4, y, 24, 1.7, 0.6, 1.7);
      L.text('МОСКОВСКИЙ ШЁЛК', 12.06, 15.5, -6, 30, 3, { bg: '#8e3d2c', fg: '#fff7fb', w: 1024, h: 102 });
    },
    // Новодевичий монастырь: стены с башнями, собор с главами, колокольня
    novodevichy(L) {
      const red = '#c8473a', white = '#f4f1ea';
      L.plain(30, 0, 0, 1.6, 9, 100, red); L.plain(-30, 0, 0, 1.6, 9, 100, red);
      L.plain(0, 0, 50, 60, 9, 1.6, red); L.plain(0, 0, -50, 60, 9, 1.6, red);
      const mer = new Batch(unitBox, lam(white));
      for (let z = -49; z <= 49; z += 3) { mer.add(30, 9, z, 1.4, 1.4, 1.6, white); mer.add(-30, 9, z, 1.4, 1.4, 1.6, white); }
      for (let x = -28; x <= 28; x += 3) { mer.add(x, 9, 50, 1.6, 1.4, 1.4, white); mer.add(x, 9, -50, 1.6, 1.4, 1.4, white); }
      mer.build(L.g);
      for (const x of [-30, 30]) for (const z of [-50, 50]) {
        L.plain(x, 0, z, 6, 15, 6, red);
        L.mesh(tentGeo, lam('#2f6a46', { flatShading: true }), x, 15, z, 4.4, 8, 4.4);
        L.dome(x, 23, z, 0.7, GOLD());
      }
      // Смоленский собор
      L.box(-4, 0, -10, 18, 17, 22, white, 'classic');
      L.mesh(cylGeo, lam(white), -4, 17, -10, 2.4, 4, 2.4); L.dome(-4, 21, -10, 3.2, GOLD(), true);
      for (const [dx, dz] of [[-5, -6], [5, -6], [-5, 6], [5, 6]]) { L.mesh(cylGeo, lam(white), -4 + dx, 17, -10 + dz, 1.5, 3, 1.5); L.dome(-4 + dx, 20, -10 + dz, 2, lam('#2b2b2b')); }
      // колокольня
      let y = 0;
      for (const [w, h] of [[8, 14], [6, 10], [4, 9], [2.8, 8]]) { L.plain(8, y, 16, w, h, w, white); L.plain(8, y + h - 1, 16, w + 0.3, 1, w + 0.3, red); y += h; }
      L.dome(8, y, 16, 1.6, GOLD(), true);
    },
    // Большая спортивная арена «Лужники»
    luzhniki(L) {
      const wall = D.Tex.stripes('#f4f4f0', '#cfd3d6', 8, false).clone(); wall.needsUpdate = true; wall.wrapS = THREE.RepeatWrapping; wall.repeat.set(14, 1);
      L.mesh(new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0), lam('#ffffff', { map: wall, side: THREE.DoubleSide }), 0, 0, 0, 46, 24, 60);
      L.mesh(new THREE.CylinderGeometry(1, 1, 1, 72).translate(0, 0.5, 0), lam('#cfd3d6'), 0, 0, 0, 48, 3, 62);
      L.mesh(new THREE.RingGeometry(0.62, 1.04, 72).rotateX(-PI / 2), lam('#dfe3e6', { side: THREE.DoubleSide }), 0, 24, 0, 46, 1, 60);
      L.mesh(new THREE.CircleGeometry(0.62, 48).rotateX(-PI / 2), lam('#4f9a52'), 0, 3.2, 0, 46, 1, 60);
      for (const [x, z] of [[38, 48], [-38, 48], [38, -48], [-38, -48]]) { L.plain(x, 0, z, 0.8, 40, 0.8, '#9aa3ad'); L.mesh(unitBox, new THREE.MeshBasicMaterial({ color: '#fff6d0' }), x, 40, z, 1, 2, 5); }
      L.text('ЛУЖНИКИ', 46.6, 13, 0, 40, 5, { bg: 'none', fg: '#1e0b2e', w: 1024, h: 128 });
    },
    // Министерство обороны на Фрунзенской: ризалит с колоннадой
    mod(L) {
      L.box(0, 0, 0, 30, 28, 110, '#d8c7a0', 'stalin');
      L.plain(0.3, 27.6, 0, 30.6, 0.8, 110.6, '#e8dcbf');
      L.box(2, 0, 0, 34, 36, 32, '#e2d3ae', 'stalin');
      for (let i = 0; i < 8; i++) L.mesh(cylGeo, lam('#f0e6d0'), 19.6, 0, -14 + i * 4, 0.7, 30, 0.7);
      L.plain(19.6, 30, 0, 1.6, 1.4, 32, '#f0e6d0');
      L.mesh(prismX, lam('#cdb88f', { flatShading: true }), 2, 36, 0, 34, 5, 32);
    },
    // Храм Христа Спасителя: куб с закомарами, барабан, золотые главы
    hhs(L) {
      const white = '#f7f5ef';
      L.box(0, 0, 0, 52, 32, 52, white, 'classic');
      const arch = (() => { const s = new THREE.Shape(); s.absarc(0, 0, 7, 0, PI, false); s.lineTo(7, 0); return new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: false }); })();
      for (let k = 0; k < 4; k++) for (const o of [-17, 0, 17]) {
        const m = L.mesh(arch, lam('#efeadd'), 0, 32, 0, 1, 1, 1, k * PI / 2);
        m.position.set(Math.cos(k * PI / 2) * 25.6 + Math.sin(k * PI / 2) * o, 32, -Math.sin(k * PI / 2) * 25.6 + Math.cos(k * PI / 2) * o);
        m.rotation.y = k * PI / 2 + PI / 2;
      }
      const drum = D.Tex.stripes('#f7f5ef', '#d9d2c2', 12, false).clone(); drum.needsUpdate = true; drum.wrapS = THREE.RepeatWrapping; drum.repeat.set(4, 1);
      L.mesh(new THREE.CylinderGeometry(1, 1, 1, 32).translate(0, 0.5, 0), lam('#ffffff', { map: drum }), 0, 32, 0, 11, 16, 11);
      L.dome(0, 48, 0, 11, GOLD(), true);
      for (const x of [-19, 19]) for (const z of [-19, 19]) { L.plain(x, 32, z, 7, 9, 7, white); L.dome(x, 41, z, 3.5, GOLD(), true); }
    },
    // Кремль: Большой Кремлёвский дворец, Иван Великий, Успенский собор
    palace(L) {
      L.box(0, 0, 0, 30, 24, 110, '#efe2b8', 'classic');
      L.mesh(prismZ, lam('#4c8a64', { flatShading: true }), 0, 24, 0, 30.6, 5, 110.6);
      L.mesh(cylGeo, lam('#efe2b8'), 0, 26, 0, 3.2, 5, 3.2); L.dome(0, 31, 0, 3.2, lam('#4c8a64'));
      const white = lam('#f4f1ea');
      let y = 0;
      for (const [r, h] of [[5, 30], [4.2, 20], [3.4, 14], [2.4, 6]]) { L.mesh(new THREE.CylinderGeometry(r * 0.9, r, 1, 8).translate(0, 0.5, 0), white, -6, y, 40, 1, h, 1); y += h; }
      L.dome(-6, y, 40, 3.2, GOLD(), true);
      L.box(10, 0, 22, 16, 18, 20, '#f4f1ea', 'classic');
      L.dome(10, 18, 22, 3, GOLD(), true);
      for (const [dx, dz] of [[-4.5, -5], [4.5, -5], [-4.5, 5], [4.5, 5]]) L.dome(10 + dx, 18, 22 + dz, 2.1, GOLD(), true);
    },
    // том берег: гостиница «Украина»
    ukraina(L) {
      skyscraper(L, '#d9cfb8', [[34, 30, 70], [24, 40, 30], [14, 30, 16], [9, 8, 9]], 30);
      for (const z of [-30, 30]) { L.box(0, 30, z, 10, 12, 10, '#d9cfb8', 'stalin'); L.mesh(coneGeo, lam('#c9bfa6'), 0, 42, z, 2.6, 9, 2.6); }
    },
    // памятник Петру I на стрелке реки
    petr(L) {
      const bronze = std('#8a7650', { metalness: 0.45, roughness: 0.45 }), patina = std('#6f8f80', { metalness: 0.25, roughness: 0.55 });
      L.mesh(cylGeo, lam('#8d8079'), 0, -2.3, 0, 10, 2.2, 10);
      L.mesh(cylGeo, lam('#9b8f86'), 0, -0.1, 0, 5.5, 7, 5.5);
      for (const [y, w, l] of [[6.9, 9, 26], [11, 7, 20], [14.6, 5, 14]]) {
        L.mesh(unitBox, patina, 0, y, 0, w, 4, l);
        L.mesh(prismX, patina, 0, y, -l / 2 - 1.5, w, 4, 3);
      }
      L.mesh(cylGeo, bronze, 0, 18.6, 0, 0.6, 30, 0.6);
      for (const [y, s] of [[22, 12], [30, 10], [37, 7]]) L.mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#6a6048', side: THREE.DoubleSide }), 0, y, 1.2, s, s * 0.7, 1, PI / 2);
      L.mesh(new THREE.CapsuleGeometry(1.1, 3.6, 4, 10).translate(0, 2.9, 0), bronze, 0, 48.6, 0, 1, 1, 1);
      L.mesh(cylGeo, bronze, 0.6, 52, 0, 0.35, 3.5, 0.35).rotation.z = -1;
    },
    // фабрика «Красный Октябрь» с буквами на крыше
    krasny(L) {
      L.box(0, 0, 0, 28, 22, 80, '#9c4a36', 'brick', '#3a2a24');
      L.box(-6, 0, 52, 20, 16, 30, '#a9452f', 'brick', '#3a2a24');
      L.mesh(cylGeo, lam('#8e3d2c'), -8, 0, -30, 1.4, 40, 1.4);
      L.plain(13, 22, 0, 0.3, 6, 60, '#2a2a33');
      L.text('КРАСНЫЙ ОКТЯБРЬ', 13.3, 25, 0, 60, 6, { bg: 'none', fg: '#e8253a', w: 1024, h: 102 });
    },
    // Дом на набережной
    domnab(L) {
      L.box(0, 0, 0, 50, 34, 120, '#9a958c', 'stalin');
      L.plain(0.3, 33.6, 0, 50.6, 0.8, 120.6, '#b0aba2');
      L.box(-10, 34, 30, 22, 8, 26, '#9a958c', 'stalin');
    }
  };

  A3.Batch = Batch;

  A3.unitBox = () => { initGeo(); return unitBox; };
  A3.landmark = function (kind) {
    initGeo();
    const L = new LM();
    if (MODELS[kind]) MODELS[kind](L);
    L.g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    return L.g;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
