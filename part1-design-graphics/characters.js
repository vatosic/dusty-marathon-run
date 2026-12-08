/* Часть 1 · Дизайн и графика — объёмные бегуны, болельщики и собака (Three.js) */
(function (G) {
  'use strict';
  const D = G.DUSTY;
  const C = (D.Chars = {});
  const PI = Math.PI;

  /* ---------- общие геометрии ---------- */
  const GEOS = {};
  let LOD = 1; // 1 — герой (подробно), 0.6 — толпа (экономно)
  const S = (n) => Math.max(4, Math.round(n * LOD));
  function lathe(points, seg, scaleZ) {
    const g = new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p[0], p[1])), S(seg), PI, PI * 2);
    g.scale(1, 1, scaleZ);
    g.computeVertexNormals();
    return g;
  }
  // Конечность — профиль вращения [радиус, y] сверху вниз; bulge(x, y, z) → множитель для z (мышечный рельеф спереди/сзади)
  function limb(points, seg, bulge) {
    const g = new THREE.LatheGeometry(points.slice().reverse().map((p) => new THREE.Vector2(p[0], p[1])), S(seg), PI, PI * 2);
    if (bulge) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * bulge(p.getX(i), p.getY(i), p.getZ(i))); }
    return g;
  }
  const gauss = (y, c, w) => Math.exp(-Math.pow((y - c) / w, 2));
  // Склейка нескольких геометрий в одну (без индексов): сложная часть тела — один меш и один экземпляр в толпе
  function merge(list) {
    const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
    let n = 0; for (const g of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of parts) {
      if (!g.attributes.normal) g.computeVertexNormals();
      pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      o += g.attributes.position.count;
    }
    const m = new THREE.BufferGeometry();
    m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return m;
  }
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
    const g = new THREE.ExtrudeGeometry(sh, { depth: w - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6, steps: 1 });
    g.translate(0, 0, -(w - 2 * bevel) / 2);
    g.rotateY(PI / 2); // вперёд по профилю → −z (лицом вперёд)
    g.computeVertexNormals();
    return g;
  }
  // Корпус: профиль вращения + анатомия. Спина — +z, грудь — −z. Плечи шире, трапеции к шее, лопатки, грудь, талия
  function torsoGeo(female) {
    const g = female
      ? lathe([[0.001, -0.13], [0.165, -0.13], [0.15, -0.04], [0.128, 0.06], [0.132, 0.16], [0.148, 0.28], [0.155, 0.4], [0.142, 0.48], [0.1, 0.54], [0.05, 0.568], [0.001, 0.575]], 28, 0.66)
      : lathe([[0.001, -0.13], [0.175, -0.13], [0.16, -0.04], [0.15, 0.06], [0.158, 0.18], [0.178, 0.31], [0.188, 0.41], [0.176, 0.49], [0.12, 0.548], [0.055, 0.575], [0.001, 0.582]], 28, 0.6);
    return deform(g, (v) => {
      const ax = Math.abs(v.x), sx = Math.sign(v.x) || 1;
      // плечевой пояс: шире в районе плеч, сверху — скат трапеций к шее
      const sh = gauss(v.y, 0.455, 0.075);
      v.x = sx * ax * (1 + (female ? 0.16 : 0.3) * sh);
      if (v.y > 0.44) v.y -= 0.03 * Math.pow(Math.min(1, ax / 0.2), 2) * ((v.y - 0.44) / 0.14);
      if (v.z > 0) {
        v.z *= 0.9; // спина площе
        v.z += 0.016 * gauss(ax, 0.085, 0.04) * gauss(v.y, 0.37, 0.07); // лопатки
        v.z -= 0.007 * gauss(v.x, 0, 0.022) * gauss(v.y, 0.25, 0.2);   // ложбинка позвоночника под тканью
      } else {
        v.z *= 1 + (female ? 0.22 * gauss(v.y, 0.3, 0.06) * gauss(ax, 0.065, 0.05) : 0.08 * gauss(v.y, 0.33, 0.08)); // грудь
      }
      // низ майки чуть шире и свободнее — ложится на шорты
      if (v.y < -0.02) { const q = (-0.02 - v.y) / 0.11; v.x *= 1 + 0.08 * q; v.z *= 1 + 0.4 * q; }
    });
  }
  // Голова: череп с затылком, сужение к подбородку, скулы; лицом к −z
  function headShape(v) {
      v.x *= 0.92; v.y *= 1.17; v.z *= 1.06;
      if (v.y < -0.01) { const k = Math.min(1, (-0.01 - v.y) / 0.1); v.x *= 1 - 0.3 * k; v.z = v.z < 0 ? v.z * (1 - 0.08 * k) - 0.012 * k : v.z * (1 - 0.35 * k); } // челюсть и подбородок
      if (v.z > 0) v.z *= 1 + 0.07 * gauss(v.y, 0.02, 0.05); // затылок
      if (v.z < 0) v.x *= 1 + 0.05 * gauss(v.y, 0.0, 0.03);  // скулы
      v.y += 0.11;
  }
  function headGeo() { return deform(new THREE.SphereGeometry(0.104, S(22), S(18)), headShape); }
  // Шапка волос / кепка повторяет форму черепа: колпак, наклонённый назад — у лба линия выше, на затылке ниже
  function skullCap(r, cover, tilt, segs) {
    const g = new THREE.SphereGeometry(r, S(segs || 22), S(12), 0, PI * 2, 0, PI * cover);
    g.rotateX(tilt);
    return deform(g, headShape);
  }
  // Длинные волосы: каскад по спине от затылка
  function longHairGeo() {
    const g = new THREE.CylinderGeometry(0.1, 0.075, 0.26, S(14), 4, true, PI * 0.15, PI * 0.7);
    g.rotateY(PI / 2 + PI * 0.0); // открытая сторона — к лицу
    return deform(g, (v) => { v.x *= 0.95; v.z = v.z * 0.8 + 0.035; v.y += 0.02; if (v.y < -0.06) v.z += (-0.06 - v.y) * 0.25; });
  }
  // Кулак: ладонь, согнутые пальцы, большой палец
  function fistGeo() {
    const palm = new THREE.SphereGeometry(0.04, S(10), S(8)); palm.scale(0.78, 1.15, 0.72); palm.translate(0, -0.292, 0);
    const fingers = new THREE.CapsuleGeometry(0.019, 0.042, 3, S(8)); fingers.rotateZ(PI / 2); fingers.translate(0, -0.322, -0.014);
    const thumb = new THREE.CapsuleGeometry(0.013, 0.03, 3, S(6)); thumb.rotateX(0.9); thumb.translate(0, -0.3, -0.032);
    return merge([palm, fingers, thumb]);
  }
  // Кроссовок: верх с пяточным задником и носком, толстая промежуточная подошва с перепадом пятка — носок
  function curve(pts) { // ломаная с промежуточными точками Катмулла — Рома, замкнутая
    const out = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      for (let k = 0; k < 4; k++) {
        const t = k / 4, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    return out;
  }
  function shoeGeo() {
    const g = slab(curve([[-0.072, -0.052], [0.05, -0.054], [0.16, -0.05], [0.178, -0.036], [0.15, -0.02], [0.07, -0.002], [0.01, 0.028], [-0.045, 0.038], [-0.074, 0.018], [-0.08, -0.025]]), 0.078, 0.018);
    // носок уже пятки и колодки
    return deform(g, (v) => { const f = Math.max(0, -v.z - 0.05) / 0.13; v.x *= 1 - 0.28 * f * f; });
  }
  function soleGeo() {
    const g = slab(curve([[-0.084, -0.074], [0.05, -0.072], [0.17, -0.066], [0.192, -0.054], [0.17, -0.048], [0.05, -0.05], [-0.07, -0.042], [-0.09, -0.056]]), 0.088, 0.008);
    return deform(g, (v) => { const f = Math.max(0, -v.z - 0.05) / 0.14; v.x *= 1 - 0.25 * f * f; });
  }
  function geos(lod) {
    lod = lod || 1;
    if (GEOS[lod]) return GEOS[lod];
    LOD = lod;
    const GEO = GEOS[lod] = {
      // торс от талии (y=0) до основания шеи
      torso: torsoGeo(false),
      torsoF: torsoGeo(true),
      // шорты начинаются под майкой (верх спрятан), сзади чуть объёмнее
      shorts: deform(lathe([[0.001, -0.04], [0.16, -0.04], [0.178, -0.08], [0.186, -0.12], [0.183, -0.17], [0.001, -0.17]], 20, 0.66), (v) => { if (v.z > 0) v.z *= 1.08; }),
      // штанина шорт: свободная, расширяется книзу, сзади чуть длиннее
      shortsLeg: (() => { const g = new THREE.CylinderGeometry(0.094, 0.104, 0.22, S(16), 2, true); g.translate(0, -0.1, 0); return deform(g, (v) => { if (v.y < -0.15 && v.z > 0) v.y -= 0.025 * (v.z / 0.1); }); })(),
      sock: (() => { const g = new THREE.CylinderGeometry(0.047, 0.05, 0.09, 12); g.translate(0, 0.01, 0); return g; })(),
      watch: (() => { const g = new THREE.TorusGeometry(0.034, 0.012, 6, 14).rotateX(PI / 2); g.translate(0, -0.25, 0); return g; })(),
      // лампас — полоска ткани по боку штанины, повторяет её изгиб
      stripe: (() => { const g = new THREE.CylinderGeometry(0.097, 0.107, 0.2, 4, 1, true, PI / 2 - 0.28, 0.56); g.translate(0, -0.1, 0); return g; })(),
      // бедро: квадрицепс спереди, сужение к колену; радиус у колена совпадает с голенью — без «шарнира»
      thigh: limb([[0.001, 0.05], [0.05, 0.045], [0.08, 0.02], [0.089, -0.06], [0.087, -0.16], [0.077, -0.27], [0.063, -0.37], [0.057, -0.43],
        [0.05, -0.47], [0.03, -0.495], [0.001, -0.5]], 14, (x, y, z) => (z < 0 ? 1 + 0.12 * gauss(y, -0.2, 0.1) : 1)),
      // голень: икроножная мышца сзади, тонкая лодыжка, плоская передняя часть
      calf: limb([[0.001, 0.045], [0.03, 0.04], [0.052, 0.015], [0.056, -0.03], [0.061, -0.1], [0.057, -0.17], [0.044, -0.27], [0.034, -0.35],
        [0.035, -0.4], [0.03, -0.43], [0.001, -0.445]], 14, (x, y, z) => (z > 0 ? 1 + 0.32 * gauss(y, -0.1, 0.07) : 0.9)),
      shoe: shoeGeo(),
      // подошва — промежуточная пена: на пятке толще, носок приподнят
      sole: soleGeo(),
      // плечо: дельта сверху, бицепс, сужение к локтю
      // плечо: дельта сверху, бицепс спереди, трицепс сзади, сужение к локтю — толще прежнего
      upperArm: limb([[0.001, 0.045], [0.04, 0.04], [0.064, 0.0], [0.066, -0.06], [0.06, -0.13], [0.052, -0.22], [0.046, -0.29], [0.034, -0.325], [0.001, -0.335]], 14,
        (x, y, z) => (z < 0 ? 1 + 0.14 * gauss(y, -0.13, 0.06) : 1 + 0.1 * gauss(y, -0.1, 0.07))),
      // рукав: купол над дельтой переходит в свободный край — рука растёт из майки, а не из щели
      sleeve: merge([
        (() => { const g = new THREE.SphereGeometry(0.078, S(14), S(8), 0, PI * 2, 0, PI * 0.5); g.scale(1, 0.75, 1.05); g.translate(0, 0.0, 0); return g; })(),
        (() => { const g = new THREE.CylinderGeometry(0.078, 0.07, 0.14, S(14), 1, true); g.translate(0, -0.07, 0); return deform(g, (v) => { if (v.y < -0.1 && v.x < 0) v.y += 0.02; }); })()
      ]),
      forearm: limb([[0.001, 0.035], [0.032, 0.03], [0.047, 0], [0.05, -0.05], [0.044, -0.13], [0.033, -0.22], [0.029, -0.25], [0.001, -0.265]], 14,
        (x, y, z) => 1 + 0.08 * gauss(y, -0.05, 0.05)),
      hand: fistGeo(),
      // шея: шире у основания (трапеции), кадык и мышцы сбоку
      neck: (() => { const g = limb([[0.001, 0.12], [0.056, 0.115], [0.057, 0.07], [0.062, 0.02], [0.08, -0.02], [0.001, -0.03]], 14); return g; })(),
      head: headGeo(),
      eyes: merge([-1, 1].map((sx) => { const e = new THREE.SphereGeometry(0.012, 6, 5); e.scale(1.3, 0.8, 0.6); e.translate(sx * 0.036, 0.123, -0.1); return e; }).concat(
        [-1, 1].map((sx) => { const b = new THREE.BoxGeometry(0.03, 0.007, 0.01); b.rotateZ(-sx * 0.08); b.translate(sx * 0.036, 0.142, -0.103); return b; }))),
      ear: (() => { const g = new THREE.SphereGeometry(0.026, 8, 6); g.scale(0.5, 1, 0.8); return g; })(),
      nose: (() => { const g = new THREE.ConeGeometry(0.018, 0.045, 6); g.rotateX(-PI / 2 - 0.35); g.scale(0.8, 1, 1); return g; })(),
      // короткая стрижка плотно по черепу: у лба выше, на затылке спускается к шее
      hair: skullCap(0.109, 0.52, 0.55),
      hairBack: longHairGeo(),
      pony: (() => { const g = new THREE.CapsuleGeometry(0.04, 0.16, 4, 8); g.translate(0, -0.06, 0); g.rotateX(0.35); g.translate(0, 0.17, 0.12); return g; })(),
      // кепка садится на голову: шесть клиньев купола, изогнутый козырёк
      capDome: deform(skullCap(0.114, 0.4, 0.18, 6 * 4), (v) => { v.y += 0.004; }),
      capBrim: (() => { const g = new THREE.CylinderGeometry(0.095, 0.095, 0.01, S(18), 1, false, PI * 0.5, PI); g.scale(1, 1, 0.95); g.translate(0, 0, -0.05);
        return deform(g, (v) => { v.y += 0.175 - 0.06 * Math.pow(Math.max(0, -v.z - 0.06) / 0.08, 1.4) * 0.5 - 0.012 * Math.pow(v.x / 0.095, 2); v.z -= 0.005; }); })(),
      capStrap: (() => { const g = new THREE.TorusGeometry(0.03, 0.007, 4, 10, PI); g.translate(0, 0.165, 0.112); return g; })(),
      glasses: (() => { const g = new THREE.BoxGeometry(0.17, 0.035, 0.03); g.translate(0, 0.12, -0.1); return g; })()
    };
    LOD = 1;
    return GEO;
  }

  const PART_COLOR = { torso: 'shirt', shorts: 'shorts', shortsL: 'shorts', shortsR: 'shorts', sleeveL: 'shirt', sleeveR: 'shirt',
    shoeL: 'shoes', shoeR: 'shoes', soleL: 'sole', soleR: 'sole', sockL: 'sole', sockR: 'sole', stripeL: 'stripe', stripeR: 'stripe', watch: 'glass', hair: 'hair', hairBack: 'hair', pony: 'hair', capDome: 'cap', capBrim: 'cap', capStrap: 'cap', glasses: 'glass', eyes: 'eyes' };
  C.partColor = (name, look) => {
    const k = PART_COLOR[name] || 'skin';
    if (k === 'sole') return '#f2f2f2';
    if (k === 'stripe') return look.swim ? look.shirt : (look.stripe || '#c8ff1a');
    if (k === 'glass') return '#15151a';
    if (k === 'eyes') return '#2a1c16';
    if (k === 'shorts' && look.swim) return look.shirt;
    return look[k] || '#888';
  };

  /**
   * Скелет: root → pelvis → torso → (neck → head), плечи → локти; бёдра → колени → голеностопы.
   * makeMesh(name, geometry) создаёт меш для части.
   */
  function skeleton(makeMesh, female, lod) {
    const g = geos(lod);
    const J = {};
    const grp = (name, parent, x, y, z) => { const o = new THREE.Group(); o.name = name; o.position.set(x, y, z); parent.add(o); J[name] = o; return o; };
    const root = new THREE.Group(); J.root = root;
    const pelvis = grp('pelvis', root, 0, 0.95, 0);
    const torso = grp('torso', pelvis, 0, 0.02, 0);
    torso.add(makeMesh('torso', female ? g.torsoF : g.torso));
    pelvis.add(makeMesh('shorts', g.shorts));
    const neck = grp('neck', torso, 0, 0.535, 0.012);
    neck.add(makeMesh('neck', g.neck));
    const head = grp('head', neck, 0, 0.085, -0.008);
    head.add(makeMesh('head', g.head));
    const earL = makeMesh('earL', g.ear); earL.position.set(-0.098, 0.11, 0.01); head.add(earL);
    const earR = makeMesh('earR', g.ear); earR.position.set(0.098, 0.11, 0.01); head.add(earR);
    const nose = makeMesh('nose', g.nose); nose.position.set(0, 0.1, -0.112); head.add(nose);
    head.add(makeMesh('eyes', g.eyes));
    head.add(makeMesh('hair', g.hair)); head.add(makeMesh('hairBack', g.hairBack)); head.add(makeMesh('pony', g.pony));
    head.add(makeMesh('capDome', g.capDome)); head.add(makeMesh('capBrim', g.capBrim)); head.add(makeMesh('capStrap', g.capStrap));
    head.add(makeMesh('glasses', g.glasses));
    const sw = female ? 0.165 : 0.205;
    for (const s of ['L', 'R']) {
      const sx = s === 'L' ? -1 : 1;
      const sh = grp('shoulder' + s, torso, sx * sw, 0.455, 0.015);
      sh.add(makeMesh('upperArm' + s, g.upperArm)); sh.add(makeMesh('sleeve' + s, g.sleeve));
      const el = grp('elbow' + s, sh, 0, -0.3, 0);
      el.add(makeMesh('forearm' + s, g.forearm)); el.add(makeMesh('hand' + s, g.hand));
      if (s === 'L') el.add(makeMesh('watch', g.watch));
      const hip = grp('hip' + s, pelvis, sx * (female ? 0.098 : 0.092), -0.04, 0);
      hip.add(makeMesh('thigh' + s, g.thigh)); hip.add(makeMesh('shorts' + s, g.shortsLeg));
      const kn = grp('knee' + s, hip, 0, -0.44, 0);
      kn.add(makeMesh('calf' + s, g.calf));
      const an = grp('ankle' + s, kn, 0, -0.42, 0);
      an.add(makeMesh('shoe' + s, g.shoe)); an.add(makeMesh('sole' + s, g.sole)); an.add(makeMesh('sock' + s, g.sock));
      const st = makeMesh('stripe' + s, g.stripe); if (sx < 0) st.rotation.y = PI; hip.add(st);
    }
    return J;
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
  };
  C.poseJump = function (J, t) {
    reset(J);
    for (const s of ['L', 'R']) {
      const k = s === 'L' ? 1 : 0.6;
      J['hip' + s].rotation.x = 0.9 * k; J['knee' + s].rotation.x = -1.5 * k; J['ankle' + s].rotation.x = 0.3;
      J['shoulder' + s].rotation.x = s === 'L' ? -0.5 : 0.9; J['shoulder' + s].rotation.z = (s === 'L' ? -1 : 1) * 0.35;
      J['elbow' + s].rotation.x = 1.3;
    }
    J.torso.rotation.x = -0.18; J.pelvis.position.y = 0.95;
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
  };

  // Мягкий свет по контуру, как в Zwift: фигуры отделяются от фона, не меняя освещение сцены
  const RIM = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' +
      '  { float fr = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0); gl_FragColor.rgb += vec3(1.0, 0.93, 0.88) * fr * 0.22; }');
  };
  C.rim = (m) => { m.onBeforeCompile = RIM; return m; };

  /* ---------- одиночная фигура (герой) ---------- */
  C.buildRig = function (look, opts) {
    opts = opts || {};
    const mats = {};
    const mat = (key, color, extra) => {
      if (!mats[key]) mats[key] = C.rim(new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0 }, extra || {})));
      return mats[key];
    };
    const J = skeleton((name, geo) => {
      let m;
      const ck = PART_COLOR[name] || 'skin';
      if (name === 'torso' && opts.shirtTex) m = mat('shirtTex', '#ffffff', { map: opts.shirtTex, roughness: 0.8 });
      else if (ck === 'skin') m = mat('skin', look.skin, { roughness: 0.55 });
      else if (ck === 'shirt') m = mat('shirt', look.shirt, { roughness: 0.8, map: D.Tex.fabric() });
      else if (ck === 'shorts') m = mat('shorts', look.shorts || '#141418', { roughness: 0.5 });
      else if (ck === 'shoes') m = mat('shoes', look.shoes, { roughness: 0.55 });
      else if (ck === 'sole') m = mat('sole', '#f4f4f4');
      else if (ck === 'stripe') m = mat('stripe', look.stripe || '#c8ff1a', { roughness: 0.5 });
      else if (ck === 'hair') m = mat('hair', look.hair, { roughness: 0.9 });
      else if (ck === 'cap') m = mat('cap', look.cap || '#ff2e93', { roughness: 0.7 });
      else if (ck === 'eyes') m = mat('eyes', '#2a1c16', { roughness: 0.3 });
      else m = mat('glass', '#15151a', { roughness: 0.2 });
      const mesh = new THREE.Mesh(geo, m);
      mesh.name = name; mesh.castShadow = true;
      if (name === 'capDome' || name === 'capBrim' || name === 'capStrap') mesh.visible = !!look.cap;
      if (name === 'pony' || name === 'hairBack') mesh.visible = !!look.longHair;
      if (name === 'glasses') mesh.visible = !!look.glasses;

      return mesh;
    }, !!look.female);
    J.mats = mats;
    return J;
  };

  /* ---------- толпа: каждая часть тела — InstancedMesh ---------- */
  C.Crowd = function (scene, capacity) {
    const parts = [];
    const tmpl = skeleton((name, geo) => {
      const m = new THREE.Mesh(geo);
      m.name = name;
      return m;
    }, false, 0.6);
    const tmplF = skeleton((name, geo) => { const m = new THREE.Mesh(geo); m.name = name; return m; }, true, 0.6);
    const names = [];
    tmpl.root.traverse((o) => { if (o.isMesh) names.push(o.name); });
    const meshesOf = (J) => { const map = {}; J.root.traverse((o) => { if (o.isMesh) map[o.name] = o; }); return map; };
    const mapM = meshesOf(tmpl), mapF = meshesOf(tmplF);
    const fabric = D.Tex.fabric();
    for (const n of names) {
      const ck = PART_COLOR[n] || 'skin';
      const mat = C.rim(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: ck === 'skin' ? 0.62 : ck === 'shorts' ? 0.5 : 0.8, map: ck === 'shirt' ? fabric : null }));
      // торс у мужской и женской фигуры разный — отдельные инстансы
      const geoM = mapM[n].geometry, geoF = mapF[n].geometry;
      const im = new THREE.InstancedMesh(geoM, mat, capacity);
      im.castShadow = true; im.frustumCulled = false; im.count = 0;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(im);
      let imF = null;
      if (geoF !== geoM) { imF = new THREE.InstancedMesh(geoF, mat, capacity); imF.castShadow = true; imF.frustumCulled = false; imF.count = 0; scene.add(imF); }
      parts.push({ name: n, im, imF, mesh: mapM[n], meshF: mapF[n] });
    }
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const col = new THREE.Color();
    let n = 0;
    this.begin = () => { n = 0; };
    this.full = () => n >= capacity;
    /** place: {x,y,z(three),ry,scale}; poseFn(J) */
    this.add = (place, look, poseFn) => {
      if (n >= capacity) return;
      const J = look.female ? tmplF : tmpl;
      poseFn(J);
      J.root.position.set(place.x, place.y || 0, place.z);
      J.root.rotation.set(place.rx || 0, place.ry || 0, place.rz || 0);
      const sc = place.scale || 1;
      // телосложение у всех разное: рост ±6 %, плотность ±7 % — стабильно для одного человека (по его внешности)
      if (look._h == null) {
        let hsh = 7; for (const k of ['skin', 'hair', 'shirt', 'shorts', 'shoes']) for (const ch of String(look[k] || '')) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
        look._h = 0.94 + (hsh % 1000) / 1000 * 0.12 - (look.female ? 0.04 : 0);
        look._w = 0.93 + ((hsh >>> 10) % 1000) / 1000 * 0.14;
      }
      J.root.scale.set(sc * look._w, sc * look._h, sc * look._w);
      J.root.updateMatrixWorld(true);
      for (const p of parts) {
        const mesh = look.female ? p.meshF : p.mesh;
        let hidden = false;
        if (p.name.startsWith('cap')) hidden = !look.cap;
        else if (p.name === 'pony' || p.name === 'hairBack') hidden = !look.longHair;
        else if (p.name === 'glasses') hidden = !look.glasses;
        else if (look.swim && (p.name === 'sleeveL' || p.name === 'sleeveR')) hidden = true;
        const target = look.female && p.imF ? p.imF : p.im;
        const other = look.female && p.imF ? p.im : p.imF;
        target.setMatrixAt(n, hidden ? zero : mesh.matrixWorld);
        col.set(look.swim && p.name === 'torso' && look.sport === 'two' ? look.skin : C.partColor(p.name, look));
        target.setColorAt(n, col);
        if (other) other.setMatrixAt(n, zero);
      }
      n++;
    };
    this.end = () => {
      for (const p of parts) {
        for (const im of [p.im, p.imF]) {
          if (!im) continue;
          im.count = n; im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
        }
      }
    };
  };

  /* ---------- собака ---------- */
  C.buildDog = function () {
    const fur = new THREE.MeshStandardMaterial({ color: '#c98b4e', roughness: 0.9 });
    const dark = new THREE.MeshStandardMaterial({ color: '#6b4a2b', roughness: 0.9 });
    const light = new THREE.MeshStandardMaterial({ color: '#f2e3cf', roughness: 0.9 });
    const black = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.4 });
    const collar = new THREE.MeshStandardMaterial({ color: '#ff2e93', roughness: 0.5 });
    const root = new THREE.Group();
    const body = new THREE.Group(); body.position.y = 0.42; root.add(body);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.4, 6, 12).rotateX(PI / 2), fur); torso.castShadow = true; body.add(torso);
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.3, 4, 8).rotateX(PI / 2), light); belly.position.set(0, -0.06, 0); body.add(belly);
    const head = new THREE.Group(); head.position.set(0, 0.12, -0.3); body.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), fur); skull.castShadow = true; head.add(skull);
    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.08, 4, 8).rotateX(PI / 2), light); snout.position.set(0, -0.03, -0.11); head.add(snout);
    const noseM = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), black); noseM.position.set(0, -0.01, -0.17); head.add(noseM);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 6), dark); ear.position.set(s * 0.065, 0.09, 0.01); ear.rotation.z = -s * 0.3; head.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), black); eye.position.set(s * 0.045, 0.03, -0.09); head.add(eye);
    }
    const col = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 14), collar); col.position.set(0, 0.06, -0.24); col.rotation.x = PI / 2.4; body.add(col);
    const legs = [];
    for (const [lx, lz, ph] of [[-0.08, -0.2, 0], [0.08, -0.2, PI], [-0.08, 0.2, PI], [0.08, 0.2, 0]]) {
      const pivot = new THREE.Group(); pivot.position.set(lx, -0.02, lz); body.add(pivot);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.3, 4, 8), fur); leg.position.y = -0.19; leg.castShadow = true; pivot.add(leg);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), light); paw.scale.set(1, 0.6, 1.3); paw.position.set(0, -0.37, -0.02); pivot.add(paw);
      legs.push({ pivot, ph });
    }
    const tail = new THREE.Group(); tail.position.set(0, 0.06, 0.32); body.add(tail);
    const tm = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.2, 4, 6), fur); tm.position.y = 0.1; tail.add(tm);
    tail.rotation.x = -0.6;
    return {
      root,
      animate(t) {
        const k = t * 15;
        for (const l of legs) l.pivot.rotation.x = 0.7 * Math.sin(k + l.ph);
        body.position.y = 0.42 + 0.03 * Math.abs(Math.sin(k));
        head.rotation.x = 0.08 * Math.sin(k);
        tail.rotation.z = 0.5 * Math.sin(t * 18);
      }
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
