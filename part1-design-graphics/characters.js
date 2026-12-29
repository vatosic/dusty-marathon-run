/* Часть 1 · Дизайн и графика — объёмные бегуны, болельщики и собака (Three.js) */
(function (G) {
  'use strict';
  const D = G.DUSTY;
  const C = (D.Chars = {});
  const PI = Math.PI;

  /* ---------- вспомогательная геометрия (кроссовки и мелкие детали) ---------- */
  let LOD = 1; // 1 — герой (подробно), 0.6 — толпа (экономно)
  const S = (n) => Math.max(4, Math.round(n * LOD));
  // Деформация вершин f(v) → v (THREE.Vector3), затем пересчёт нормалей
  function deform(g, f) {
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals();
    return g;
  }
  // Профиль, выдавленный по ширине со скруглёнными краями: (вперёд s, высота y) → объём шириной w по x
  function slab(pts, w, bevel) {
    const sh = new THREE.Shape(); pts.forEach((q, i) => (i ? sh.lineTo(q[0], q[1]) : sh.moveTo(q[0], q[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth: w - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: Math.max(1, Math.round(3 * LOD)), curveSegments: 6, steps: 1 });
    g.translate(0, 0, -(w - 2 * bevel) / 2);
    g.rotateY(PI / 2); // вперёд по профилю → −z (лицом вперёд)
    g.computeVertexNormals();
    return g;
  }
  function curve(pts) { // ломаная с промежуточными точками Катмулла — Рома, замкнутая
    const out = [], n = pts.length, K = LOD < 1 ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      for (let k = 0; k < K; k++) {
        const t = k / K, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    return out;
  }
  // Кроссовок: верх с пяточным задником и носком; подошва — толстая пена, на пятке выше, носок приподнят. Начало — голеностоп
  function shoeGeo() {
    const g = slab(curve([[-0.072, -0.052], [0.05, -0.054], [0.16, -0.05], [0.178, -0.036], [0.15, -0.02], [0.07, -0.002], [0.01, 0.028], [-0.045, 0.038], [-0.074, 0.018], [-0.08, -0.025]]), 0.078, 0.018);
    return deform(g, (v) => { const f = Math.max(0, -v.z - 0.05) / 0.13; v.x *= 1 - 0.28 * f * f; });
  }
  function soleGeo() {
    const g = slab(curve([[-0.084, -0.074], [0.05, -0.072], [0.17, -0.066], [0.192, -0.054], [0.17, -0.048], [0.05, -0.05], [-0.07, -0.042], [-0.09, -0.056]]), 0.088, 0.008);
    return deform(g, (v) => { const f = Math.max(0, -v.z - 0.05) / 0.14; v.x *= 1 - 0.25 * f * f; });
  }

  /* ---------- тело человека ----------
     Настоящая сетка человека (MakeHuman, CC0) со скелетом из 20 костей — данные в human.js (D.HUMAN), их готовит
     tools/bake_human.py. Одежда не отдельные меши: в вершинах лежат поля «майка / шорты / носки / волосы / кепка»,
     шейдер проводит по ним чёткие границы и красит в цвета конкретного человека; ткань уже отодвинута от тела.
     Жёсткие детали (кроссовки, глаза, козырёк, хвост, очки) приклеены к костям и входят в ту же геометрию.
     Герой — THREE.SkinnedMesh (подробная сетка, майка с рисунком). Толпа — InstancedMesh со скиннингом в шейдере:
     позы всех людей лежат в одной float-текстуре, строка на человека (нужен WebGL2). */
  const NB = 20, ROW = NB * 3 + 16;
  const BONE = { pelvis: 0, spineA: 1, spineB: 2, spineC: 3, neck: 4, head: 5, clavicleL: 6, upperarmL: 7, lowerarmL: 8, handL: 9, clavicleR: 10, upperarmR: 11, lowerarmR: 12, handR: 13,
    thighL: 14, calfL: 15, footL: 16, thighR: 17, calfR: 18, footR: 19 };
  // цвета: 0 кожа, 1 майка, 2 шорты, 3 носки, 4 волосы, 5 живот (майка ниже груди), 6 рукав, 7 штанина;
  // детали: 8 кроссовок, 9 подошва, 10 кепка, 11 хвост, 12 очки, 13 белок глаза, 14 радужка
  const PART = { shoe: 1, sole: 2, cap: 3, pony: 4, glasses: 5, eye: 6, iris: 7 };
  function unb64(s2, Type) {
    const bin = atob(s2), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Type(u8.buffer);
  }
  const MODELS = {};
  function model(name) {
    if (MODELS[name]) return MODELS[name];
    const h = D.HUMAN[name], n = h.n;
    const qp = unb64(h.pos, Uint16Array), pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) { const a = i % 3; pos[i] = h.lo[a] + qp[i] / 65535 * (h.hi[a] - h.lo[a]); }
    const qn = unb64(h.nor, Int8Array), nor = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) nor[i] = qn[i] / 127;
    const f8 = (b) => { const q = unb64(b, Int8Array), o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) o[i] = q[i] / 1000; return o; };
    const bw8 = unb64(h.bw, Uint8Array), bw = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) bw[i] = bw8[i] / 255;
    let uv = null;
    if (h.uv) { const q = unb64(h.uv, Uint16Array); uv = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) uv[i] = q[i] / 65535 * 2; }
    return (MODELS[name] = { n, pos, nor, idx: unb64(h.idx, Uint16Array), bi: unb64(h.bi, Uint8Array), bw, kit: f8(h.kit), kit2: f8(h.kit2), uv, bones: h.bones, info: h.info });
  }
  // жёсткие детали в позе привязки: [геометрия, кость, номер детали]
  function rigidParts(m, want) {
    const out = [], I = m.info, bp = (n) => m.bones[BONE[n]].pos;
    for (const s of ['L', 'R']) {
      const p = bp('foot' + s);
      out.push([shoeGeo().translate(p[0], p[1], p[2]), BONE['foot' + s], PART.shoe], [soleGeo().translate(p[0], p[1], p[2]), BONE['foot' + s], PART.sole]);
      const e = I['eye' + s];
      out.push([new THREE.SphereGeometry(0.0125, S(12), S(9)).translate(e[0], e[1], e[2]), BONE.head, PART.eye]);
      out.push([new THREE.SphereGeometry(0.0066, S(10), S(7)).scale(1, 1, 0.5).translate(e[0], e[1], e[2] - 0.0105), BONE.head, PART.iris]);
    }
    const ey = I.eyeL[1], ez = I.eyeL[2], hc = I.headC;
    if (want.cap) {
      // козырёк: изогнутая пластина от линии кепки на лбу
      const cn = new THREE.Vector3(0, 0.97, 0.24).normalize(), z0 = ez - 0.012, y0 = hc[1] + (0.045 - cn.z * (z0 - hc[2])) / cn.y + 0.004;
      const g = new THREE.CylinderGeometry(0.082, 0.082, 0.007, S(18), 1, false, PI * 0.5, PI); g.scale(1, 1, 0.95);
      deform(g, (v) => { v.y += -0.012 * Math.pow(v.x / 0.082, 2) - 0.25 * Math.max(0, -v.z - 0.02); });
      out.push([g.translate(0, y0, z0 + 0.01), BONE.head, PART.cap]);
    }
    if (want.pony) {
      // хвост: от затылка вниз и назад, сужается к концу
      const g = new THREE.CapsuleGeometry(0.034, 0.17, 3, S(10)); deform(g, (v) => { const t = Math.min(1, Math.max(0, (0.119 - v.y) / 0.238)); v.x *= 1 - 0.5 * t; v.z *= 1 - 0.5 * t; });
      out.push([g.translate(0, -0.1, 0).rotateX(-0.42).translate(0, hc[1] + 0.045, I.headBack - 0.012), BONE.head, PART.pony]);
    }
    if (want.glasses) out.push([new THREE.BoxGeometry(I.headHalf * 1.78, 0.03, 0.02).translate(0, ey + 0.002, ez - 0.03), BONE.head, PART.glasses]);
    return out;
  }
  function humanGeometry(name, want, lod) {
    LOD = lod;
    const m = model(name), parts = rigidParts(m, want);
    LOD = 1;
    // детали: одинаковые вершины (позиция + нормаль) склеиваем — в толпе это втрое меньше работы шейдеру
    const flat = parts.map(([g0, bone, pid]) => {
      const q = g0.index ? g0.toNonIndexed() : g0; if (!q.attributes.normal) q.computeVertexNormals();
      const P = q.attributes.position.array, Nn = q.attributes.normal.array, map = new Map(), vp = [], vn = [], ix = [];
      for (let i = 0; i < P.length; i += 3) {
        // у толпы склеиваем только по позиции (нормали усредняются — детали сглажены), у героя грани остаются чёткими
        const key = Math.round(P[i] * 5e3) + ',' + Math.round(P[i + 1] * 5e3) + ',' + Math.round(P[i + 2] * 5e3) + (lod < 1 ? '' : ',' + Math.round(Nn[i] * 8) + ',' + Math.round(Nn[i + 1] * 8) + ',' + Math.round(Nn[i + 2] * 8));
        let k = map.get(key);
        if (k === undefined) { k = vp.length / 3; map.set(key, k); vp.push(P[i], P[i + 1], P[i + 2]); vn.push(0, 0, 0); }
        vn[k * 3] += Nn[i]; vn[k * 3 + 1] += Nn[i + 1]; vn[k * 3 + 2] += Nn[i + 2];
        ix.push(k);
      }
      for (let k = 0; k < vn.length; k += 3) { const l = Math.hypot(vn[k], vn[k + 1], vn[k + 2]) || 1; vn[k] /= l; vn[k + 1] /= l; vn[k + 2] /= l; }
      return { vp, vn, ix, bone, pid };
    });
    let n = m.n, ni = m.idx.length;
    for (const f of flat) { n += f.vp.length / 3; ni += f.ix.length; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), bi = new Uint16Array(n * 4), bw = new Float32Array(n * 4), kit = new Float32Array(n * 4), kit2 = new Float32Array(n * 4),
      part = new Float32Array(n), uv = new Float32Array(n * 2), idx = new (n > 65535 ? Uint32Array : Uint16Array)(ni);
    pos.set(m.pos); nor.set(m.nor); bi.set(m.bi); bw.set(m.bw); kit.set(m.kit); kit2.set(m.kit2); idx.set(m.idx); if (m.uv) uv.set(m.uv);
    let o = m.n, oi = m.idx.length;
    for (const f of flat) {
      const c = f.vp.length / 3;
      pos.set(f.vp, o * 3); nor.set(f.vn, o * 3);
      for (let i = 0; i < c; i++) { bi[(o + i) * 4] = f.bone; bw[(o + i) * 4] = 1; part[o + i] = f.pid; }
      for (let i = 0; i < f.ix.length; i++) idx[oi + i] = o + f.ix[i];
      o += c; oi += f.ix.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('kit', new THREE.BufferAttribute(kit, 4)); g.setAttribute('kit2', new THREE.BufferAttribute(kit2, 4)); g.setAttribute('part', new THREE.BufferAttribute(part, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.userData = { bi, bw, model: m, verts: n, bodyVerts: m.n };
    return g;
  }
  // кости: в позе привязки все оси совпадают с мировыми — углы поз задаются прямо в них
  function makeBones(m, Type) {
    const bones = m.bones.map((b) => { const o = new Type(); o.name = b.name; return o; });
    m.bones.forEach((b, i) => {
      const p = b.parent < 0 ? [0, 0, 0] : m.bones[b.parent].pos;
      bones[i].position.set(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]);
      if (b.parent >= 0) bones[b.parent].add(bones[i]);
    });
    return bones;
  }
  // «пульт» позы: функции поз крутят эти узлы, apply переносит углы на кости
  function controls(bones, restY) {
    const J = {};
    for (const n of JOINTS) J[n] = new THREE.Object3D();
    J.pelvis.position.y = 0.95;
    const B = (n) => bones[BONE[n]];
    B('head').scale.setScalar(1.16); B('handL').scale.setScalar(1.18); B('handR').scale.setScalar(1.18); B('footL').scale.set(1.22, 1.12, 1.16); B('footR').scale.set(1.22, 1.12, 1.16);
    J.apply = function () {
      B('pelvis').rotation.copy(J.pelvis.rotation); B('pelvis').position.y = restY + (J.pelvis.position.y - 0.95);
      const t = J.torso.rotation;
      for (const n of ['spineA', 'spineB', 'spineC']) B(n).rotation.set(t.x / 3, t.y / 3, t.z / 3);
      B('neck').rotation.copy(J.neck.rotation); B('head').rotation.copy(J.head.rotation);
      for (const s of ['L', 'R']) {
        B('upperarm' + s).rotation.copy(J['shoulder' + s].rotation); B('lowerarm' + s).rotation.copy(J['elbow' + s].rotation);
        B('thigh' + s).rotation.copy(J['hip' + s].rotation); B('calf' + s).rotation.copy(J['knee' + s].rotation); B('foot' + s).rotation.copy(J['ankle' + s].rotation);
        // ключица чуть помогает плечу: поднятая рука тянет её вверх
        B('clavicle' + s).rotation.z = J['shoulder' + s].rotation.z * 0.18;
      }
    };
    return J;
  }
  const fin = (J) => { if (J.apply) J.apply(); };

  /* Шейдер одежды. instanced: поза и цвета — из строки float-текстуры; иначе цвета — uniform, скиннинг — обычный. */
  const KIT_FRAG = `
    float dAA(float f) { float w = fwidth(f) * 0.75 + 1e-5; return smoothstep(-w, w, f); }
    float dMt = 0.0; // 0 кожа, 1 ткань, 2 волосы, 3 кроссовок, 4 подошва, 5 гладкое
    #define vBy vBp.y
    vec3 dKit() {
      if (vPart > 0.5) { dMt = vPart < 1.5 ? 3.0 : vPart < 2.5 ? 4.0 : vPart > 3.5 && vPart < 4.5 ? 2.0 : 5.0; 
#ifndef USE_FOG
        if (dMt > 3.5 && dMt < 4.5 && vBp.y < 0.010) return step(0.42, fract(vBp.z * 30.0 + abs(fract(vBp.x * 14.0) - 0.5) * 1.4)) > 0.5 ? vec3(0.27, 0.26, 0.32) : vec3(0.11, 0.10, 0.14);
#endif
        return dKC(7 + int(vPart + 0.5)).rgb; }
      dMt = max(max(step(0.0, vKit.z), step(0.0, vKit.y)), step(0.0, vKit.x) * max(dKC(5).a, step(0.0, vKit2.x))); if (dKC(3).a < 0.75) dMt = 1.0; if (vKit.w > 0.0) dMt = 2.0; if (vKit2.w > 0.0 && dKC(10).a > 0.5) dMt = 1.0;
      vec3 c = dKC(0).rgb;
      c = mix(c, dKC(3).rgb, dAA(vKit.z));
      c = mix(c, mix(dKC(2).rgb, dKC(7).rgb, dAA(vKit2.z)), dAA(vKit.y));
      if (dKC(3).a < 0.75) { float ar = dAA(vKit2.y); c = mix(c, dKC(2).rgb, (1.0 - ar) * step(vBy, 0.95)); c = mix(c, dKC(1).rgb, ar); }   // зима: длинные штаны, рукава и варежки
      vec3 st = mix(dKC(5).rgb, dKC(1).rgb, dAA(vKit2.x));
      st = mix(st, dKC(6).rgb, dAA(vKit2.y)) * dShirtTex();
      c = mix(c, st, dAA(vKit.x) * mix(dKC(5).a, 1.0, dAA(vKit2.x)));   // открытый живот: ниже груди майки нет — видны кожа и шорты
      c = mix(c, dKC(4).rgb, dAA(vKit.w));
      vec4 cp = dKC(10); c = mix(c, cp.rgb, dAA(vKit2.w) * cp.a);
      return c;
    }`;
  // поверхность тела: кожа с лёгкой неровностью, ткань со складками, пряди, протектор
  const BODY_GLSL = `
#ifdef USE_FOG
    void cBody(inout vec3 alb, inout vec3 n, inout float rough, inout float metal, inout float ao) {
      float far = smoothstep(9.0, 30.0, vFogDepth); vec3 bn = abs(cross(dFdx(vBp), dFdy(vBp))); vec2 uv = bn.x > bn.z && bn.x > bn.y ? vBp.zy : bn.z > bn.y ? vBp.xy : vBp.xz; vec4 e = cDet(7.0, uv * 1.3);
      if (dMt < 0.5) { vec4 p = cDet(1.0, uv * 5.0); alb *= (0.88 + 0.24 * e.r) * mix(vec3(1.0), vec3(1.08, 0.93, 0.90), e.a * 0.7); rough = 0.44 + 0.2 * p.a; n = cBump(n, uv, (p.gb - 0.5) * 0.16 * (1.0 - far)); cSkin = 1.0; }
      else if (dMt < 1.5) { vec4 a = cDet(4.0, uv * vec2(1.35, 1.05) + 0.17), b = cDet(4.0, uv.yx * 2.7 + 0.4); n = cBump(n, uv, ((a.gb - 0.5) * 2.3 + (b.bg - 0.5) * 1.0) * (1.0 - far)); rough = 0.9; alb *= 0.90 + 0.2 * a.r; ao *= 0.82 + 0.36 * a.r - 0.18 * a.r; cSheen = 1.0; }
      else if (dMt < 2.5) { vec4 h = cDet(2.0, uv.yx * vec2(0.6, 2.4)); alb *= 0.45 + 1.1 * h.r; rough = 0.46; n = cBump(n, uv, (h.gb - 0.5) * 1.1 * (1.0 - far)); }
      else if (dMt < 3.5) { vec4 a = cDet(1.0, uv * 3.0); alb *= 0.84 + 0.2 * a.r; rough = 0.62; n = cBump(n, uv, (a.gb - 0.5) * 0.4 * (1.0 - far)); }
      else if (dMt < 4.5) { if (vBp.y < 0.010) { float t = step(0.42, fract(vBp.z * 30.0 + abs(fract(vBp.x * 14.0) - 0.5) * 1.4)); alb = mix(vec3(0.018, 0.018, 0.022), mix(vec3(0.05, 0.05, 0.056), vec3(0.42, 0.62, 0.03), step(0.55, fract(vBp.z * 3.1 + 0.3))), t); rough = 0.85; } else rough = 0.6; }
      else rough = 0.16; }
#endif`;
  const RIM_GLSL = '\n#ifndef USE_FOG\n  { float fr = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0); gl_FragColor.rgb += vec3(1.0, 0.93, 0.88) * fr * 0.34; }\n#endif\n';
  const SKIN_VERT = `
    uniform highp sampler2D dPose; attribute vec4 dBone; attribute vec4 dWgt;
    mat4 dBoneM(float b) { int x = int(b + 0.5) * 3; return transpose(mat4(texelFetch(dPose, ivec2(x, gl_InstanceID), 0), texelFetch(dPose, ivec2(x + 1, gl_InstanceID), 0), texelFetch(dPose, ivec2(x + 2, gl_InstanceID), 0), vec4(0.0, 0.0, 0.0, 1.0))); }
    mat4 dSkinM() { return dBoneM(dBone.x) * dWgt.x + dBoneM(dBone.y) * dWgt.y + dBoneM(dBone.z) * dWgt.z + dBoneM(dBone.w) * dWgt.w; }
    vec4 dKC(int k) { return texelFetch(dPose, ivec2(${NB * 3} + k, gl_InstanceID), 0); }`;
  function kitMaterial(instanced, uniforms) {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms); if (D.Cine) D.Cine.attach(sh, m);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 kit; attribute vec4 kit2; attribute float part; varying vec4 vKit; varying vec4 vKit2; varying float vPart; varying vec3 vBp; varying vec2 vShUv;\n' +
          (instanced ? 'flat varying int vInst;' + SKIN_VERT : 'uniform vec4 dCols[16]; vec4 dKC(int k) { return dCols[k]; }'))
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (instanced ? 'mat4 dS = dSkinM(); objectNormal = mat3(dS) * objectNormal;' : ''))
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (instanced ? 'transformed = (dS * vec4(transformed, 1.0)).xyz; vInst = gl_InstanceID;' : '') + ' vKit = kit; vKit2 = kit2; vPart = part; vBp = position; vShUv = uv;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n if (part > 0.5 && dKC(7 + int(part + 0.5)).a < 0.5) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vKit; varying vec4 vKit2; varying float vPart; varying vec3 vBp; varying vec2 vShUv;\n' +
          (instanced ? 'flat varying int vInst; uniform highp sampler2D dPose; vec4 dKC(int k) { return texelFetch(dPose, ivec2(' + (NB * 3) + ' + k, vInst), 0); } vec3 dShirtTex() { return vec3(1.0); }'
            : 'uniform vec4 dCols[16]; uniform sampler2D dShirtMap; vec4 dKC(int k) { return dCols[k]; } vec3 dShirtTex() { return texture2D(dShirtMap, vShUv).rgb; }') + KIT_FRAG)
        .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + BODY_GLSL)
        .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('cSurf(', 'cBody('))
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= dKit();')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + RIM_GLSL);
    };
    m.customProgramCacheKey = () => 'dusty-kit-' + (instanced ? 'inst' : 'hero');
    return m;
  }
  function kitDepthMaterial(uniforms) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float part;' + SKIN_VERT)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = (dSkinM() * vec4(transformed, 1.0)).xyz;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n if (part > 0.5 && dKC(7 + int(part + 0.5)).a < 0.5) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);');
    };
    m.customProgramCacheKey = () => 'dusty-kit-depth';
    return m;
  }
  // 16 цветов человека (rgba) в массив: out[o…o+63]
  const tc = new THREE.Color();
  function lookColors(look, out, o) {
    const put = (k, hex, a) => { tc.set(hex); out[o + k * 4] = tc.r; out[o + k * 4 + 1] = tc.g; out[o + k * 4 + 2] = tc.b; out[o + k * 4 + 3] = a == null ? 1 : a; };
    const skin = look.skin || '#d49a72', shirt = look.shirtTex ? '#ffffff' : (look.shirt || '#888888'), shorts = look.shorts || '#141418';
    put(0, skin); put(1, shirt); put(3, look.winter ? look.shorts || '#141418' : '#f4f4f0', look.winter ? 0.5 : 1); put(4, look.hair || '#2e211a');
    if (look.swim) { // спортивный комплект: раздельный — топ и короткие шорты, слитный — без рукавов
      put(2, look.shirt); put(7, look.shirt); put(6, skin); put(5, look.sport === 'two' ? skin : look.shirt, look.sport === 'two' ? 0 : 1); put(3, skin);
    } else { put(2, shorts); put(7, shorts); put(6, shirt); put(5, shirt); }
    put(8, look.shoes || '#f4f4f4'); put(9, '#f2f2f2');
    put(10, look.cap || '#ff2e93', look.cap ? 1 : 0); put(11, look.hair || '#2e211a', look.longHair ? 1 : 0); put(12, '#15151a', look.glasses ? 1 : 0);
    put(13, '#f4f1ea'); put(14, '#2a1c16'); put(15, '#000000');
  }

  /* ---------- позы ---------- */
  const JOINTS = ['pelvis', 'torso', 'neck', 'head', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'];
  function reset(J) { for (const n of JOINTS) J[n].rotation.set(0, 0, 0); J.pelvis.position.y = 0.95; }

  /* Беговой цикл по фазам шага. u — фаза ноги 0…1: 0 — касание, до 0,36 — опора (проседание и толчок носком),
     затем полёт и перенос с высоким подъёмом пятки. Ключи — углы в радианах при amp = 1. */
  const HIP = [[0, 0.42], [0.18, 0.05], [0.38, -0.38], [0.5, -0.3], [0.68, 0.35], [0.85, 0.68], [0.95, 0.55]];
  const KNEE = [[0, 0.28], [0.14, 0.62], [0.36, 0.32], [0.52, 1.25], [0.64, 1.75], [0.8, 0.95], [0.93, 0.35]];
  const ANKLE = [[0, 0.08], [0.15, 0.32], [0.36, -0.5], [0.48, -0.35], [0.7, 0.05], [0.9, 0.12]];
  // периодический сплайн Катмулла — Рома по ключам [u, значение]
  function kf(keys, u) {
    const n = keys.length;
    let i = n - 1;
    for (let k = 0; k < n; k++) if (keys[k][0] > u) { i = k - 1; break; }
    if (i < 0) i = n - 1;
    const at = (k) => keys[((k % n) + n) % n];
    const u1 = at(i)[0], u2 = i + 1 >= n ? at(i + 1)[0] + 1 : at(i + 1)[0];
    const t = ((u - u1 + 1) % 1) / (u2 - u1);
    const p0 = at(i - 1)[1], p1 = at(i)[1], p2 = at(i + 1)[1], p3 = at(i + 2)[1];
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  }
  // Фаза левой ноги p (2π — полный цикл, два шага), правой p + π. amp — длина шага (0..1.3)
  C.poseRun = function (J, p, amp, lean) {
    reset(J);
    amp = amp == null ? 1 : amp;
    lean = lean == null ? 0.13 : lean;
    const uL = (((p / (2 * PI)) % 1) + 1) % 1;
    for (const s of ['L', 'R']) {
      const u = s === 'L' ? uL : (uL + 0.5) % 1;
      J['hip' + s].rotation.x = kf(HIP, u) * amp;
      J['knee' + s].rotation.x = -(0.1 + (kf(KNEE, u) - 0.1) * amp);
      J['ankle' + s].rotation.x = kf(ANKLE, u) * amp;
      // рука в противофазе ноге своей стороны: вперёд выше и согнута сильнее, назад — короче
      const c = Math.cos(2 * PI * (u - 0.35));
      J['shoulder' + s].rotation.x = amp * (0.12 + 0.5 * c);
      J['shoulder' + s].rotation.z = (s === 'L' ? -1 : 1) * 0.1;
      J['shoulder' + s].rotation.y = (s === 'L' ? 1 : -1) * 0.12 * amp * Math.max(0, c); // кисть к середине корпуса
      J['elbow' + s].rotation.x = 1.5 + 0.22 * amp * c;
    }
    // таз и плечи закручиваются навстречу друг другу, голова смотрит вперёд
    const cL = Math.cos(2 * PI * (uL - 0.35));
    J.pelvis.rotation.y = 0.08 * amp * cL;
    J.pelvis.rotation.z = 0.04 * amp * Math.sin(2 * PI * uL);
    J.torso.rotation.x = -lean;
    J.torso.rotation.y = -0.18 * amp * cL;
    J.head.rotation.x = 0.04 + lean * 0.7;
    J.head.rotation.y = 0.1 * amp * cL;
    // ниже всего в середине опоры, выше всего в полёте — два раза за цикл
    J.pelvis.position.y = 0.95 - 0.03 * amp + 0.05 * amp * (1 - Math.cos(4 * PI * (uL - 0.15))) / 2;
    fin(J);
  };
  /* Шаг уставшего бегуна (кончился гель или питьё): пятка — перекат — толчок, колено почти прямое в опоре,
     руки опущены и едва машут, корпус ссутулен, голова опущена. Фаза — как у бега: 2π — два шага. */
  const HIP_W = [[0, 0.38], [0.15, 0.27], [0.4, -0.06], [0.6, -0.28], [0.75, 0.06], [0.88, 0.36]];
  const KNEE_W = [[0, 0.05], [0.12, 0.26], [0.4, 0.08], [0.62, 0.55], [0.73, 0.95], [0.88, 0.22]];
  const ANKLE_W = [[0, 0.16], [0.1, 0.0], [0.45, 0.1], [0.62, -0.35], [0.75, 0.1], [0.9, 0.14]];
  C.poseWalk = function (J, p, amp) {
    reset(J);
    amp = amp == null ? 1 : amp;
    const uL = (((p / (2 * PI)) % 1) + 1) % 1;
    for (const s of ['L', 'R']) {
      const u = s === 'L' ? uL : (uL + 0.5) % 1;
      J['hip' + s].rotation.x = kf(HIP_W, u) * amp;
      J['knee' + s].rotation.x = -kf(KNEE_W, u) * amp;
      J['ankle' + s].rotation.x = kf(ANKLE_W, u) * amp;
      const c = Math.cos(2 * PI * (u - 0.4));
      J['shoulder' + s].rotation.x = amp * (0.04 + 0.3 * c);
      J['shoulder' + s].rotation.z = (s === 'L' ? -1 : 1) * 0.06;
      J['elbow' + s].rotation.x = 0.4 + 0.15 * amp * Math.max(0, c);
    }
    const cL = Math.cos(2 * PI * (uL - 0.4));
    J.pelvis.rotation.y = 0.07 * amp * cL;
    J.pelvis.rotation.z = 0.035 * amp * Math.sin(2 * PI * uL);
    J.torso.rotation.x = -0.14; // ссутулился
    J.torso.rotation.y = -0.08 * amp * cL;
    J.head.rotation.x = 0.22;   // смотрит под ноги
    J.neck.rotation.x = 0.08;
    // выше всего в середине опоры
    J.pelvis.position.y = 0.94 + 0.018 * amp * Math.cos(4 * PI * (uL - 0.22));
    fin(J);
  };
  // Плавный переход бег ↔ шаг: w = 0 — бег, 1 — шаг
  const snap = { r: {}, y: 0 };
  C.poseGait = function (J, p, amp, lean, w) {
    if (!(w > 0.001)) return C.poseRun(J, p, amp, lean);
    if (w >= 0.999) return C.poseWalk(J, p, 1);
    C.poseRun(J, p, amp, lean);
    for (const n of JOINTS) { const r = J[n].rotation; snap.r[n] = [r.x, r.y, r.z]; }
    snap.y = J.pelvis.position.y;
    C.poseWalk(J, p, 1);
    const e = w * w * (3 - 2 * w);
    for (const n of JOINTS) { const r = J[n].rotation, a = snap.r[n]; r.set(a[0] + (r.x - a[0]) * e, a[1] + (r.y - a[1]) * e, a[2] + (r.z - a[2]) * e); }
    J.pelvis.position.y = snap.y + (J.pelvis.position.y - snap.y) * e;
    fin(J);
  };
  // k: −1 — толчок (летит вверх), 0 — верхняя точка, 1 — приземление; side — какая нога впереди
  C.poseJump = function (J, k, side) {
    reset(J);
    k = Math.max(-1, Math.min(1, k || 0));
    const up = Math.max(0, -k), dn = Math.max(0, k), mid = 1 - Math.abs(k), F = side ? 'R' : 'L', B = side ? 'L' : 'R', sg = (s) => (s === 'L' ? -1 : 1);
    J['hip' + F].rotation.x = 1.25 * up + 1.45 * mid + 0.75 * dn; J['knee' + F].rotation.x = -(1.7 * up + 1.75 * mid + 0.35 * dn);
    J['hip' + B].rotation.x = -0.55 * up + 0.75 * mid + 0.35 * dn; J['knee' + B].rotation.x = -(0.35 * up + 1.9 * mid + 0.7 * dn);
    J['ankle' + F].rotation.x = 0.25; J['ankle' + B].rotation.x = -0.5 * up + 0.2 * dn;
    for (const s of ['L', 'R']) {
      J['shoulder' + s].rotation.x = (s === B ? 1.5 : 0.2) * up + 0.5 * mid - 0.2 * dn;
      J['shoulder' + s].rotation.z = sg(s) * (0.35 * up + 1.05 * mid + 0.85 * dn); J['elbow' + s].rotation.x = 1.2 * up + 0.7 * mid + 0.5 * dn;
    }
    J.torso.rotation.x = -0.12 * up - 0.34 * mid - 0.2 * dn; J.head.rotation.x = 0.2 * mid + 0.1; J.pelvis.position.y = 0.95;
    fin(J);
  };
  /* Разминка на старте (живая заставка и отсчёт): прыжки на месте, потряхивает руками, смотрит на часы, крутит корпус, высокое колено.
     t — секунды, k: 1 — разминается, 0 — замер в стойке перед стартом. Движения сменяются плавно, круг — 21 секунда */
  const WARM = (() => {
    const Z = () => { const o = { y: 0.95 }; for (const n of JOINTS) o[n] = [0, 0, 0]; return o; }, sg = (s) => (s === 'L' ? -1 : 1), arm = (o, s, x, z, y, el) => { o['shoulder' + s] = [x, y || 0, z]; o['elbow' + s] = [el, 0, 0]; };
    // нога на месте: подъём колена и носок вниз; lift 0…1
    const leg = (o, s, lift, H) => { o['hip' + s] = [0.05 + H * lift, 0, sg(s) * 0.02]; o['knee' + s] = [-(0.14 + 1.55 * Math.min(1, lift * 1.1) * (0.45 + H * 0.5)), 0, 0]; o['ankle' + s] = [0.09 - 0.55 * lift, 0, 0]; };
    const step = (o, t, f, H, up) => { const a = t * f, l = Math.pow(Math.max(0, Math.sin(a)), 0.8), r = Math.pow(Math.max(0, -Math.sin(a)), 0.8); leg(o, 'L', l, H); leg(o, 'R', r, H); o.y = 0.925 + up * Math.abs(Math.sin(a)); o.pelvis = [0, 0.05 * Math.sin(a), 0.035 * Math.sin(a)]; return Math.sin(a); };
    return [
      [5, (t) => { const o = Z(), s = step(o, t, 8.4, 0.62, 0.055); arm(o, 'L', 0.30 - 0.42 * s, -0.12, 0.10, 1.55); arm(o, 'R', 0.30 + 0.42 * s, 0.12, -0.10, 1.55); o.torso = [-0.05, -0.10 * s, 0]; o.head = [0.05, 0.06 * s, 0]; return o; }],
      [3.4, (t) => { const o = Z(), q = Math.sin(t * 27), w = Math.sin(t * 2.3); leg(o, 'L', Math.max(0, w) * 0.35, 0.4); leg(o, 'R', Math.max(0, -w) * 0.35, 0.4); arm(o, 'L', 0.10 + 0.05 * q, -0.30 - 0.05 * q, 0, 0.32 + 0.13 * q); arm(o, 'R', 0.10 - 0.05 * q, 0.30 - 0.05 * q, 0, 0.32 - 0.13 * q); o.pelvis = [0, 0, 0.05 * w]; o.torso = [0.02, 0.05 * w, -0.05 * w]; o.head = [0.08, 0.34 * Math.sin(t * 1.5), 0.12 * w]; o.y = 0.94; return o; }],
      [3.6, (t) => { const o = Z(), b = 0.02 * Math.sin(t * 2.6); leg(o, 'L', 0, 0); leg(o, 'R', 0.12, 0.5); arm(o, 'L', 0.95 + b, 0.10, -0.75, 1.62); arm(o, 'R', 0.86 + b, 0.02, 0.62, 1.70 + 0.05 * Math.sin(t * 9)); o.torso = [-0.03, 0.10, 0.03]; o.neck = [0.10, 0, 0]; o.head = [0.46 + b, 0.26, 0]; o.pelvis = [0, 0, -0.03]; o.y = 0.94; return o; }],
      [4.2, (t) => { const o = Z(), s = Math.sin(t * 3.3); leg(o, 'L', Math.max(0, s) * 0.1, 0.4); leg(o, 'R', Math.max(0, -s) * 0.1, 0.4); o.hipL[2] = -0.10; o.hipR[2] = 0.10; arm(o, 'L', 0.75, -0.85, -0.55, 1.95); arm(o, 'R', 0.75, 0.85, 0.55, 1.95); o.pelvis = [0, 0.16 * s, 0]; o.torso = [0.02, 0.55 * s, 0]; o.head = [0.02, -0.42 * s, 0]; o.y = 0.935; return o; }],
      [4.8, (t) => { const o = Z(), s = step(o, t, 11.5, 1.30, 0.085); arm(o, 'L', 0.35 - 0.75 * s, -0.10, 0.12, 1.65); arm(o, 'R', 0.35 + 0.75 * s, 0.10, -0.12, 1.65); o.torso = [0.02, -0.14 * s, 0]; o.head = [0.02, 0.08 * s, 0]; return o; }]
    ];
  })(), WLEN = WARM.reduce((a, q) => a + q[0], 0);
  C.WARM_AT = (i) => WARM.slice(0, i).reduce((a, q) => a + q[0], 0) + 1; // секунда, когда идёт i-е движение, — для снимков
  C.poseWarm = function (J, t, k) {
    k = k == null ? 1 : k; C.poseRun(J, 0.55, 0.16, 0.15); const e = k * k * (3 - 2 * k), was = {}; for (const n of JOINTS) { const r = J[n].rotation; was[n] = [r.x, r.y, r.z]; } const wy = 0.935;
    let u = ((t % WLEN) + WLEN) % WLEN, i = 0; while (u > WARM[i][0]) { u -= WARM[i][0]; i++; } const A = WARM[i][1](t), left = WARM[i][0] - u, m = left < 0.45 ? 1 - left / 0.45 : 0, B = m > 0 ? WARM[(i + 1) % WARM.length][1](t) : A, q = m * m * (3 - 2 * m);
    for (const n of JOINTS) { const a = A[n], b = B[n], w = was[n]; J[n].rotation.set(...[0, 1, 2].map((j) => w[j] + (a[j] + (b[j] - a[j]) * q - w[j]) * e)); }
    J.pelvis.position.y = wy + (A.y + (B.y - A.y) * q - wy) * e; fin(J);
  };
  C.posePerson = function (J, pose, t, ph) {
    reset(J);
    const k = t * (pose === 'dance' ? 5.5 : 3.2) + ph;
    const arm = (s, x, z, el) => { J['shoulder' + s].rotation.x = x; J['shoulder' + s].rotation.z = z; J['elbow' + s].rotation.x = el; };
    arm('L', 0.05, -0.12, 0.25); arm('R', 0.05, 0.12, 0.25);
    switch (pose) {
      case 'wave': arm('R', 0.4, 2.5 + 0.25 * Math.sin(k * 2.2), 0.5); break;
      case 'cheer': { const w = 0.15 * Math.sin(k * 2); arm('L', 0.3, -2.7 - w, 0.2); arm('R', 0.3, 2.7 + w, 0.2); J.pelvis.position.y = 0.95 + Math.max(0, Math.sin(k * 1.4)) * 0.05; break; }
      case 'jump': { arm('L', 0.3, -2.8, 0.2); arm('R', 0.3, 2.8, 0.2); J.pelvis.position.y = 0.95 + Math.max(0, Math.sin(k * 1.4)) * 0.16; break; }
      case 'clap': { const o = (Math.sin(k * 3.5) + 1) * 0.12; arm('L', 1.25, 0.35 - o, 0.9); arm('R', 1.25, -0.35 + o, 0.9); break; }
      case 'dance': {
        const a = Math.sin(k), b = Math.sin(k + 2);
        arm('L', 0.9 + a * 0.8, -0.5, 1.2); arm('R', 0.9 + b * 0.8, 0.5, 1.2);
        J.pelvis.rotation.z = Math.sin(k * 0.5) * 0.12; J.torso.rotation.z = -Math.sin(k * 0.5) * 0.1;
        J.pelvis.position.y = 0.93 + Math.abs(Math.sin(k)) * 0.04;
        J.kneeL.rotation.x = -0.25 * Math.max(0, a); J.kneeR.rotation.x = -0.25 * Math.max(0, b);
        J.hipL.rotation.x = 0.15 * Math.max(0, a); J.hipR.rotation.x = 0.15 * Math.max(0, b);
        break;
      }
      case 'walk': {
        const s = Math.sin(k * 1.2);
        J.hipL.rotation.x = 0.35 * s; J.hipR.rotation.x = -0.35 * s;
        J.kneeL.rotation.x = -0.4 * Math.max(0, -s); J.kneeR.rotation.x = -0.4 * Math.max(0, s);
        arm('L', -0.3 * s, -0.08, 0.3); arm('R', 0.3 * s, 0.08, 0.3);
        J.pelvis.position.y = 0.94 + Math.abs(Math.cos(k * 1.2)) * 0.02;
        break;
      }
      case 'chat': {
        const s = Math.sin(k * 1.2);
        J.hipL.rotation.x = 0.3 * s; J.hipR.rotation.x = -0.3 * s;
        J.kneeL.rotation.x = -0.35 * Math.max(0, -s); J.kneeR.rotation.x = -0.35 * Math.max(0, s);
        arm('L', -0.25 * s, -0.08, 0.3); arm('R', 0.7 + 0.2 * Math.sin(k * 3), 0.15, 1.5);
        J.head.rotation.y = 0.5;
        break;
      }
      case 'camera': arm('L', 1.35, 0.3, 1.9); arm('R', 1.35, -0.3, 1.9); J.head.rotation.x = 0.05; break;
      // самокатчик: руки на руле, ноги на деке одна за другой
      case 'scooter': arm('L', 0.95, -0.15, 0.45); arm('R', 0.95, 0.15, 0.45); J.hipL.rotation.x = 0.14; J.hipR.rotation.x = -0.1; J.kneeL.rotation.x = -0.12; J.torso.rotation.x = -0.1; break;
      // волонтёр протягивает стакан
      case 'offer': arm('L', 0.05, -0.12, 0.25); arm('R', 1.35, 0.1, 0.25); J.torso.rotation.z = 0.03 * Math.sin(k); J.head.rotation.x = 0.08; break;
      case 'sign': arm('L', 0.2, -2.9, 0.15); arm('R', 0.2, 2.9, 0.15); break;
      case 'highfive': arm('L', 0.05, -0.12, 0.25); arm('R', 0.25, 1.55, 0.15); J.torso.rotation.z = 0.08; break;
      case 'dj': { arm('L', 1.0, 0.2, 1.4 + 0.2 * Math.sin(k)); arm('R', 1.0 + 0.6 * Math.max(0, Math.sin(k * 0.5)), -0.2, 1.2); J.head.rotation.x = 0.25 * Math.abs(Math.sin(k)); J.pelvis.position.y = 0.94 + Math.abs(Math.sin(k)) * 0.025; break; }
    }
    fin(J);
  };

  // Мягкий свет по контуру, как в Zwift: фигуры отделяются от фона, не меняя освещение сцены
  const RIM = function (sh) { if (D.Cine) D.Cine.attach(sh, this); sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + RIM_GLSL); };
  C.rim = (m) => { m.onBeforeCompile = RIM; return m; };

  /* ---------- одиночная фигура (герой): подробная сетка, обычный скиннинг, майка с рисунком ---------- */
  let whiteTex = null;
  C.buildRig = function (look, opts) {
    opts = opts || {};
    const name = opts.model || 'hero';
    const g = humanGeometry(name, { cap: !!look.cap, pony: !!look.longHair, glasses: !!look.glasses }, 1), m = g.userData.model;
    g.setAttribute('skinIndex', new THREE.BufferAttribute(g.userData.bi, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(g.userData.bw, 4));
    const bones = makeBones(m, THREE.Bone);
    const cols = new Float32Array(64);
    lookColors(Object.assign({}, look, { shirtTex: opts.shirtTex }), cols, 0);
    if (!whiteTex) { whiteTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); whiteTex.needsUpdate = true; }
    if (opts.shirtTex) opts.shirtTex.wrapS = THREE.RepeatWrapping;
    const uni = { dCols: { value: Array.from({ length: 16 }, (_, i) => new THREE.Vector4(cols[i * 4], cols[i * 4 + 1], cols[i * 4 + 2], cols[i * 4 + 3])) }, dShirtMap: { value: opts.shirtTex || whiteTex } };
    const mat = kitMaterial(false, uni);
    const mesh = new THREE.SkinnedMesh(g, mat);
    mesh.castShadow = true; mesh.frustumCulled = false;
    const root = new THREE.Group();
    root.add(bones[0]); root.add(mesh);
    root.updateMatrixWorld(true); // обратные матрицы костей считаются по позе привязки
    mesh.bind(new THREE.Skeleton(bones));
    if (look.belt) cols.set([...new THREE.Color(look.belt).toArray(), 1], 28), uni.dCols.value[7].set(cols[28], cols[29], cols[30], 1);
    const J = controls(bones, m.bones[0].pos[1]);
    J.root = root; J.mesh = mesh; J.mats = { shirtTex: mat }; J.cols = uni.dCols.value; J.look = look; // cols — цвета одежды: призовые кроссовки (prizes3d.js)
    J.apply();
    return J;
  };

  /* Герой забега: парень или девушка (решение заказчика, 28.12.2026) — один стиль, один скелет, одни позы и призы.
     f — девушка: топ, короткие беговые шорты с лаймовым поясом, хвост из-под кепки качается на бегу. */
  C.hero = function (f, shirtTex) {
    if (!f || !D.HUMAN.heroF) return Object.assign(C.buildRig({ skin: '#d49a72', hair: '#2e211a', shirt: '#ff2e93', shorts: '#121216', shoes: '#f4f4f4', cap: '#ff2e93', stripe: '#2a2a30' }, { shirtTex: shirtTex || D.Tex.shirt() }), { sex: 'm' });
    const J = C.buildRig({ skin: '#dba27c', hair: '#4a2a1a', shirt: '#ff2e93', shorts: '#121216', belt: '#c8ff1a', shoes: '#f4f4f4', cap: '#ff2e93', stripe: '#2a2a30' }, { model: 'heroF', shirtTex: shirtTex || D.Tex.top() });
    // хвост: три звена, каждое отстаёт от предыдущего
    const I = MODELS.heroF.info, hp = MODELS.heroF.bones[BONE.head].pos, head = J.mesh.skeleton.bones[BONE.head], mat = new THREE.MeshStandardMaterial({ color: '#4a2a1a', roughness: 0.55 }), seg = []; mat.onBeforeCompile = RIM;
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.009, 8, 16), new THREE.MeshStandardMaterial({ color: '#c8ff1a', roughness: 0.6 })), g0 = new THREE.Group(); g0.position.set(0, I.headC[1] - hp[1] + 0.006, I.headBack - hp[2] - 0.004); g0.add(tie); head.add(g0);
    let par = g0; for (let i = 0; i < 3; i++) { const g = new THREE.Group(), L = [0.1, 0.1, 0.11][i], r0 = [0.03, 0.037, 0.03][i], r1 = [0.037, 0.03, 0.005][i], pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push(new THREE.Vector2(Math.max(0.001, r0 + (r1 - r0) * t + 0.004 * Math.sin(t * PI)), -L * t)); } pts.push(new THREE.Vector2(Math.max(0.001, r1 * 0.6), -L - r1 * 0.75), new THREE.Vector2(0.0005, -L - r1)); pts.unshift(new THREE.Vector2(0.0005, r0), new THREE.Vector2(r0 * 0.7, r0 * 0.72)); const m = new THREE.Mesh(new THREE.LatheGeometry(pts.reverse(), 14), mat); m.scale.z = 0.8; m.castShadow = true; m.frustumCulled = false; g.add(m); if (i) g.position.y = -[0.1, 0.1][i - 1]; par.add(g); par = g; seg.push(g); }
    tie.frustumCulled = false; tie.rotation.x = 0.5;
    J.sway = (t, run, vx) => { const w = t * 9.2, s = run * 0.42; seg[0].rotation.set(-0.42 - 0.34 * run - 0.16 * run * Math.sin(w * 2), 0, s * Math.sin(w) - (vx || 0) * 0.02); seg[1].rotation.set(0.16 + 0.1 * run - 0.14 * run * Math.sin(w * 2 - 0.7), 0, s * 0.8 * Math.sin(w - 0.8)); seg[2].rotation.set(0.14 + 0.14 * run - 0.12 * run * Math.sin(w * 2 - 1.4), 0, s * 0.8 * Math.sin(w - 1.6)); };
    J.sway(0, 0, 0); J.sex = 'f'; return J;
  };

  /* Упрощённая фигура для дали: вершины сливаются по сетке с шагом cell (отдельно по костям и деталям), поля одежды и веса
     усредняются — силуэт, цвета и движения те же, треугольников в несколько раз меньше. Глаза вдали не нужны. */
  function decimate(g, cell) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, K1 = g.attributes.kit.array, K2 = g.attributes.kit2.array, pt = g.attributes.part.array, bi = g.userData.bi, bw = g.userData.bw, ix = g.index.array;
    const n = pt.length, map = new Map(), cl = [], of = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      if (pt[i] >= PART.eye) { of[i] = -1; continue; }
      const c = pt[i] === PART.shoe || pt[i] === PART.sole ? cell * 1.5 : cell;
      const key = pt[i] + '|' + bi[i * 4] + '|' + Math.round(P[i * 3] / c) + ',' + Math.round(P[i * 3 + 1] / (c * 1.5)) + ',' + Math.round(P[i * 3 + 2] / c);
      let k = map.get(key); if (k === undefined) { k = cl.length; map.set(key, k); cl.push({ c: 0, p: [0, 0, 0], n: [0, 0, 0], a: [0, 0, 0, 0], b: [0, 0, 0, 0], w: {}, part: pt[i] }); }
      const q = cl[k]; of[i] = k; q.c++;
      for (let j = 0; j < 3; j++) { q.p[j] += P[i * 3 + j]; q.n[j] += N[i * 3 + j]; }
      for (let j = 0; j < 4; j++) { q.a[j] += K1[i * 4 + j]; q.b[j] += K2[i * 4 + j]; if (bw[i * 4 + j] > 0) q.w[bi[i * 4 + j]] = (q.w[bi[i * 4 + j]] || 0) + bw[i * 4 + j]; }
    }
    const m = cl.length, pos = new Float32Array(m * 3), nor = new Float32Array(m * 3), kit = new Float32Array(m * 4), kit2 = new Float32Array(m * 4), part = new Float32Array(m), bo = new Uint16Array(m * 4), we = new Float32Array(m * 4), idx = [], seen = new Set();
    cl.forEach((q, i) => {
      const l = Math.hypot(q.n[0], q.n[1], q.n[2]) || 1; part[i] = q.part;
      for (let j = 0; j < 3; j++) { pos[i * 3 + j] = q.p[j] / q.c; nor[i * 3 + j] = q.n[j] / l; }
      for (let j = 0; j < 4; j++) { kit[i * 4 + j] = q.a[j] / q.c; kit2[i * 4 + j] = q.b[j] / q.c; }
      const top = Object.entries(q.w).sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((x, y) => x + y[1], 0) || 1;
      top.forEach((e, j) => { bo[i * 4 + j] = +e[0]; we[i * 4 + j] = e[1] / sum; });
    });
    for (let i = 0; i < ix.length; i += 3) {
      const x = of[ix[i]], y = of[ix[i + 1]], z = of[ix[i + 2]]; if (x < 0 || y < 0 || z < 0 || x === y || y === z || x === z) continue;
      const lo = Math.min(x, y, z), key = lo === x ? x + ',' + y + ',' + z : lo === y ? y + ',' + z + ',' + x : z + ',' + x + ',' + y;
      if (!seen.has(key)) { seen.add(key); idx.push(x, y, z); }
    }
    const o = new THREE.BufferGeometry(), put = (name, arr, k) => o.setAttribute(name, new THREE.BufferAttribute(arr, k));
    put('position', pos, 3); put('normal', nor, 3); put('uv', new Float32Array(m * 2), 2); put('kit', kit, 4); put('kit2', kit2, 4); put('part', part, 1); o.setIndex(idx);
    o.userData = { bi: bo, bw: we, model: g.userData.model }; return o;
  }

  /* ---------- толпа ----------
     Люди одного пола — один InstancedMesh; позы и цвета — строки float-текстуры, в видеопамять уходят только занятые строки.
     Два уровня подробности: ближе NEAR единиц от героя — полная сетка и тень, дальше — упрощённая без тени. */
  C.NEAR = 10;
  C.Crowd = function (scene, capacity) {
    const mk = (name, near, cap) => {
      let g = humanGeometry(name, { cap: true, pony: true, glasses: true }, 0.6); const m = g.userData.model;
      if (!near) { const full = g; g = decimate(full, 0.05); full.dispose(); }
      g.setAttribute('dBone', new THREE.BufferAttribute(new Float32Array(g.userData.bi), 4)); g.setAttribute('dWgt', new THREE.BufferAttribute(g.userData.bw, 4));
      const data = new Float32Array(ROW * cap * 4);
      const tex = new THREE.DataTexture(data, ROW, cap, THREE.RGBAFormat, THREE.FloatType);
      tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
      const uni = { dPose: { value: tex } };
      const im = new THREE.InstancedMesh(g, kitMaterial(true, uni), cap);
      if (near) im.customDepthMaterial = kitDepthMaterial(uni);
      im.castShadow = near; im.frustumCulled = false; im.count = 0;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(im);
      const bones = makeBones(m, THREE.Object3D);
      const inv = m.bones.map((b) => new THREE.Matrix4().makeTranslation(-b.pos[0], -b.pos[1], -b.pos[2]));
      return { im, data, tex, cap, near, bones, inv, J: controls(bones, m.bones[0].pos[1]), n: 0, top: m.info.top };
    };
    const nc = 36, S4 = { mn: mk('male', true, nc), fn: mk('female', true, nc), mf: mk('male', false, capacity), ff: mk('female', false, capacity) }, all = Object.values(S4);
    const mt = new THREE.Matrix4(), tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc3 = new THREE.Vector3();
    let total = 0, ref = 0;
    this.sets = S4;
    const hatM = new THREE.Matrix4(); this.hats = null; // головные уборы толпы: { begin, put(look, матрица головы), end }
    this.begin = (z) => { for (const s of all) s.n = 0; total = 0; ref = z || 0; if (this.hats) this.hats.begin(); };
    this.setShadow = (on) => { S4.mn.im.castShadow = S4.fn.im.castShadow = !!on; }; // тени толпы — первое, чем жертвуем на слабом телефоне
    this.full = () => total >= capacity;
    /** place: {x,y,z(three),ry,scale}; poseFn(J) */
    this.add = (place, look, poseFn) => {
      if (total >= capacity) return;
      let set = Math.abs(place.z - ref) < C.NEAR ? (look.female ? S4.fn : S4.mn) : null;
      if (!set || set.n >= set.cap) set = look.female ? S4.ff : S4.mf;
      const row = set.n;
      poseFn(set.J);
      set.bones[0].updateMatrixWorld(true);
      const o = row * ROW * 4, D4 = set.data;
      for (let b = 0; b < NB; b++) { // три строки матрицы 3×4: четвёртая всегда 0 0 0 1
        const E = tmp.multiplyMatrices(set.bones[b].matrixWorld, set.inv[b]).elements, p = o + b * 12;
        D4[p] = E[0]; D4[p + 1] = E[4]; D4[p + 2] = E[8]; D4[p + 3] = E[12]; D4[p + 4] = E[1]; D4[p + 5] = E[5]; D4[p + 6] = E[9]; D4[p + 7] = E[13]; D4[p + 8] = E[2]; D4[p + 9] = E[6]; D4[p + 10] = E[10]; D4[p + 11] = E[14];
      }
      lookColors(look, D4, o + NB * 12);
      // телосложение у всех разное: рост ±5 %, плотность ±7 % — стабильно для одного человека (по его внешности)
      if (look._h == null) {
        let hsh = 7; for (const k of ['skin', 'hair', 'shirt', 'shorts', 'shoes']) for (const ch of String(look[k] || '')) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
        look._h = 0.96 + (hsh % 1000) / 1000 * 0.1;
        look._w = 0.94 + ((hsh >>> 10) % 1000) / 1000 * 0.14;
      }
      const s0 = place.scale || 1;
      e.set(place.rx || 0, place.ry || 0, place.rz || 0);
      mt.compose(v.set(place.x, place.y || 0, place.z), q.setFromEuler(e), sc3.set(s0 * look._w * look._h, s0 * look._h, s0 * look._w * look._h));
      set.im.setMatrixAt(row, mt);
      if (look.hat && this.hats) this.hats.put(look, hatM.multiplyMatrices(mt, set.bones[5].matrixWorld)); // шлемы и рожки Луны (world-moon.js)
      set.n++; total++;
    };
    this.end = (renderer) => {
      if (this.hats) this.hats.end();
      for (const set of all) {
        set.im.count = set.n; set.im.visible = set.n > 0; if (!set.n) continue;
        set.im.instanceMatrix.updateRange.count = set.n * 16; set.im.instanceMatrix.needsUpdate = true;
        // шлём только занятые строки, а не всю текстуру (раньше уходило больше мегабайта за кадр)
        const t = renderer && renderer.properties.get(set.tex).__webglTexture;
        if (!t) { set.tex.needsUpdate = true; continue; }
        const gl = renderer.getContext(); renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW, set.n, gl.RGBA, gl.FLOAT, set.data);
      }
    };
  };

  C.buildDog = (alt) => D.Fx3D.buildDog(alt); // собака — в fx3d.js
})(typeof globalThis !== 'undefined' ? globalThis : window);
