/* Часть 1 · Дизайн и графика — живая заставка (решение заказчика, 28.12.2026: фотореализм во всех играх).
   Отдельной сцены у заставки больше нет: это старт выбранного забега. Пока игрок смотрит на экран, мир готовится по частям (main.js, R.load),
   до готовности стоит снимок того же места (start/*.webp, tools/shoot_start.py), потом картинка оживает: герой разминается под аркой
   DUSTY MARATHON RUN, палец поворачивает камеру, тап — прыжок. «Старт» — камера поднимается на своё место в забеге, без загрузки.
   Здесь: вывеска на стартовой арке, камера заставки, касания. Разминка — C.poseWarm (characters.js). Без WebGL2 заставку рисует render2d.js. */
(function (G) {
  'use strict';
  const D = G.DUSTY, THREE = G.THREE;
  if (!THREE || !D || !D.Render3D) return;
  const R = D.Render3D, S = (D.Start = {}), PI = Math.PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, ease = (t) => t * t * (3 - 2 * t);

  /* ---------- вывеска: объёмные буквы по контурам Rubik 900, краска — с крапинами Rubik Dirt ---------- */
  // контуры «DUSTY»: высота прописной 1000, ширина слова GLYPH.w; b — тела букв, h — отверстие в D
  const GLYPH = { w: 4878, b: [[13,977,3,964,0,949,0,51,3,38,9,27,23,17,39,14,472,14,539,20,619,35,678,55,737,85,781,117,806,142,832,174,852,205,871,243,882,276,893,320,899,362,903,420,904,551,898,647,891,690,877,737,859,776,839,808,812,842,788,867,763,889,735,908,697,930,621,961,558,976,512,982,454,986,38,986,24,983],[1034,977,1025,966,1021,951,1022,342,1031,277,1048,221,1071,176,1102,133,1132,103,1163,79,1194,60,1240,39,1283,25,1342,11,1394,4,1455,0,1510,1,1566,6,1655,24,1704,40,1746,59,1782,81,1811,105,1852,149,1883,200,1904,253,1917,318,1921,367,1921,947,1918,960,1912,972,1900,982,1883,986,1612,986,1594,982,1580,969,1574,950,1574,381,1571,357,1560,324,1550,309,1538,298,1510,284,1470,278,1430,284,1402,298,1389,311,1379,327,1369,360,1367,945,1363,966,1348,981,1330,986,1058,986,1044,983],[2290,977,2220,951,2193,936,2157,913,2125,886,2088,843,2072,818,2057,786,2047,754,2040,720,2038,687,2039,657,2044,618,2050,592,2061,564,2080,528,2106,496,2142,464,2188,435,2248,410,2315,390,2372,379,2489,361,2533,350,2555,340,2568,330,2575,317,2575,303,2571,295,2563,288,2539,278,2508,272,2463,270,2427,274,2404,281,2345,318,2324,325,2038,325,2028,320,2020,313,2016,303,2015,290,2024,238,2042,191,2064,155,2085,129,2117,100,2151,76,2196,51,2244,31,2288,19,2331,10,2381,4,2439,0,2510,1,2567,6,2628,16,2675,29,2710,41,2760,63,2819,101,2866,146,2899,192,2920,241,2926,266,2931,303,2932,338,2930,372,2918,427,2897,475,2875,504,2847,532,2814,555,2774,576,2719,596,2661,611,2595,624,2497,638,2441,650,2421,658,2407,667,2398,679,2395,694,2401,710,2415,721,2440,728,2464,730,2491,727,2506,722,2524,713,2559,688,2581,683,2874,683,2883,687,2891,694,2896,704,2898,715,2890,758,2872,799,2857,824,2838,850,2814,875,2781,904,2748,926,2704,950,2632,978,2591,988,2544,995,2482,1000,2447,1000,2364,993],[3001,981,2988,968,2982,947,2982,727,2984,713,2991,701,3005,691,3022,688,3244,688,3250,684,3250,53,3255,34,3270,19,3289,14,3564,14,3585,20,3598,34,3603,52,3603,684,3609,688,3831,688,3848,691,3861,700,3868,712,3871,726,3871,948,3865,968,3851,981,3833,986,3020,986],[3914,981,3905,972,3900,962,3900,951,3903,941,4214,326,4215,50,4222,31,4236,18,4253,14,4523,14,4537,16,4545,20,4558,35,4562,54,4563,327,4873,940,4877,958,4872,973,4861,983,4848,986,4583,986,4567,984,4552,978,4538,965,4528,951,4393,679,4388,675,4385,678,4250,950,4241,963,4226,977,4214,983,4195,986,3929,986]], h: [[351,716,431,716,461,713,481,707,502,696,522,679,536,660,543,641,549,604,553,513,551,429,546,369,537,341,522,319,503,302,479,290,440,284,353,284,347,288,347,710]] };
  // тело буквы: лицо с фаской и боковины; сглаживаем нормаль там, где контур плавный
  function letters() {
    const p = [], n = [], u = [], side = { p: [], n: [] }, DZ = 150, B = 13;
    const ring = (a) => { const q = []; for (let i = 0; i < a.length; i += 2) q.push([a[i], a[i + 1]]); return q; };
    const area = (q) => q.reduce((s, v, i) => { const w = q[(i + 1) % q.length]; return s + v[0] * w[1] - w[0] * v[1]; }, 0);
    // нормали рёбер и вершин; k — в какую сторону от контура «наружу»
    const prep = (q) => { const N = q.length, e = q.map((v, i) => { const w = q[(i + 1) % N], x = w[0] - v[0], y = w[1] - v[1], l = Math.hypot(x, y) || 1; return [y / l, -x / l]; });
      const at = (i, k) => { const a = e[(i - 1 + N) % N], b = e[i], own = k ? b : a, d = a[0] * b[0] + a[1] * b[1]; if (d < 0.72) return own; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
      const mid = q.map((v, i) => { const a = e[(i - 1 + N) % N], b = e[i], x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1, c = Math.max(0.5, (a[0] * x + a[1] * y) / l); return [v[0] - x / l * B / c, v[1] - y / l * B / c]; }); return { e, at, mid }; };
    const quad = (o, a, b, c, d, na, nb, nc, nd) => { for (const [v, m] of [[a, na], [b, nb], [c, nc], [a, na], [c, nc], [d, nd]]) { o.p.push(...v); const l = Math.hypot(...m); o.n.push(m[0] / l, m[1] / l, m[2] / l); if (o.u) o.u.push(v[0] / GLYPH.w, v[1] / 1000); } };
    const front = { p, n, u };
    for (const b of GLYPH.b) {
      const out = ring(b); if (area(out) < 0) out.reverse(); const inn = GLYPH.h.map(ring).filter((h) => h[0][0] > Math.min(...out.map((v) => v[0])) && h[0][0] < Math.max(...out.map((v) => v[0]))); inn.forEach((h) => { if (area(h) > 0) h.reverse(); });
      const rs = [out].concat(inn), pr = rs.map(prep);
      const sh = new THREE.Shape(pr[0].mid.map((v) => new THREE.Vector2(v[0], v[1]))); pr.slice(1).forEach((h) => sh.holes.push(new THREE.Path(h.mid.map((v) => new THREE.Vector2(v[0], v[1])))));
      const g = new THREE.ShapeGeometry(sh), P = g.attributes.position, ix = g.index.array; for (let i = 0; i < ix.length; i++) { p.push(P.getX(ix[i]), P.getY(ix[i]), DZ); n.push(0, 0, 1); u.push(P.getX(ix[i]) / GLYPH.w, P.getY(ix[i]) / 1000); } g.dispose();
      rs.forEach((q, r) => { const N = q.length, { at, mid } = pr[r]; for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = q[i], c = q[j], na = at(i, 1), nc = at(j, 0), za = DZ - B;
        quad(front, [a[0], a[1], za], [c[0], c[1], za], [mid[j][0], mid[j][1], DZ], [mid[i][0], mid[i][1], DZ], [na[0], na[1], 0.7], [nc[0], nc[1], 0.7], [nc[0] * 0.5, nc[1] * 0.5, 1], [na[0] * 0.5, na[1] * 0.5, 1]);
        quad(side, [a[0], a[1], 0], [c[0], c[1], 0], [c[0], c[1], za], [a[0], a[1], za], [na[0], na[1], 0], [nc[0], nc[1], 0], [nc[0], nc[1], 0], [na[0], na[1], 0]); } });
    }
    const mk = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); if (o.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); return g; };
    return [mk(front), mk(side)];
  }
  // краска: слово шрифтом клуба поверх грунта — где в буквах крапины, виден грунт
  const paints = [], painted = {};
  function paint(fg, base) {
    if (painted[fg]) return painted[fg];
    const c = document.createElement('canvas'), W = 1024, H = 210; c.width = W; c.height = H; const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
    const draw = () => { const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, W, H); x.fillStyle = fg; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = '400 200px "Rubik Dirt", "Rubik", system-ui, -apple-system, "Segoe UI", sans-serif';
      const m = x.measureText('DUSTY'), l = m.actualBoundingBoxLeft, w = m.actualBoundingBoxRight + l, a = m.actualBoundingBoxAscent, h = a + m.actualBoundingBoxDescent; x.save(); x.scale(W / w, H / h); x.fillText('DUSTY', l, a); x.restore(); t.needsUpdate = true; };
    draw(); paints.push(draw); return (painted[fg] = t);
  }
  // «MARATHON RUN» вразрядку на всю ширину таблички
  function plate(bg) {
    const id = 'p' + bg; if (painted[id]) return painted[id]; const c = document.createElement('canvas'), W = 1024, H = 64; c.width = W; c.height = H; const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
    const draw = () => { const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, W, H); x.fillStyle = '#ffffff'; x.textBaseline = 'middle'; x.font = '900 44px "Rubik", system-ui, -apple-system, "Segoe UI", sans-serif'; const s = Array.from('MARATHON RUN'), w = s.map((q) => x.measureText(q).width), gap = (W - 44 - w.reduce((a, b) => a + b, 0)) / (s.length - 1); let px = 22; s.forEach((q, i) => { x.fillText(q, px, H / 2 + 3); px += w[i] + gap; }); t.needsUpdate = true; };
    draw(); paints.push(draw); return (painted[id] = t);
  }
  if (typeof document !== 'undefined' && document.fonts && document.fonts.load) Promise.all([document.fonts.load('400 100px "Rubik Dirt"', 'DUSTY'), document.fonts.load('900 44px "Rubik"', 'MARATHON RUN')]).then(() => paints.forEach((f) => f())).catch(() => {});

  // цвета трасс: буквы, грунт под краской, боковина, доска с подписью; lit — светится сама
  const LOOK = {
    forest: ['#c8ff1a', '#efe9da', '#4a2f86', '#2a1650'], moscow: ['#c8ff1a', '#e6dfd2', '#33205c', '#1e0b2e'], sadovoe: ['#c8ff1a', '#8fae3a', '#1b1430', '#0e0a18', 1.15],
    gory: ['#fff4dc', '#d9744a', '#7a2a14', '#5a1c0c'], boston: ['#ffd23f', '#f0ead8', '#17325f', '#10244a'], moon: ['#ffffff', '#b9b4c4', '#d61f77', '#0e0a18', 0.55]
  };
  /* Вывеска на стартовой арке: root — куда поставить, xl/xr — опоры, y — середина щита, z — плоскость щита (м от арки к зрителю) */
  S.sign = function (root, route, z, xl, xr, y, dz) {
    const L = LOOK[route] || LOOK.moscow, w = xr - xl + 0.25, k = w / GLYPH.w, grp = new THREE.Group(), K = D.Cine && D.Cine.kind ? D.Cine.kind : (m) => m, [gf, gs] = letters(), h = k * 1000;
    const mf = K(new THREE.MeshStandardMaterial({ map: paint(L[0], L[1]), roughness: 0.42, metalness: 0 }), 'plain'); if (L[4]) { mf.emissiveMap = mf.map; mf.emissive = new THREE.Color('#ffffff'); mf._cine.z = L[4]; } else { mf.emissiveMap = mf.map; mf.emissive = new THREE.Color('#ffffff'); mf._cine.z = 0.10; } // днём краска чуть просвечивает: солнце светит в спину арке
    const ms = K(new THREE.MeshStandardMaterial({ color: L[2], roughness: 0.5 }), 'plain'), a = new THREE.Mesh(gf, mf), b = new THREE.Mesh(gs, ms); for (const m of [a, b]) { m.scale.setScalar(k); m.castShadow = true; m.receiveShadow = true; m.position.set((xl + xr - w) / 2, y - h / 2 + 0.12, dz); grp.add(m); }
    // табличка «MARATHON RUN» на двух тросах под буквами
    const bh = w * 0.062, bw = w * 0.985, by = y - h / 2 - 0.06 - bh / 2, tx = plate(L[3]), sd = K(new THREE.MeshStandardMaterial({ color: L[3], roughness: 0.6 }), 'plain'), fc = new THREE.MeshBasicMaterial({ map: tx });
    const board = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.07), [sd, sd, sd, sd, fc, sd]); board.position.set((xl + xr) / 2, by, dz + 0.10); board.castShadow = true; grp.add(board);
    S.top = [y + h / 2 + 0.16, by - bh / 2, w]; S.cx = (xl + xr) / 2; grp.position.z = -z; root.add(grp); return grp;
  };

  /* ---------- камера заставки: длиннофокусная, низкая; в кадр вписаны арка с вывеской и герой от кепки до кроссовок ---------- */
  const HERO = 1.79, V = { key: '', d: 6.7, h: 1.25, f: 880, p: 0.12 }; S.view_ = V;
  const ptr = { down: false, az: 0, el: 0, va: 0, ve: 0, x: 0, y: 0, sx: 0, sy: 0, t: 0, moved: false, idle: 9 }; S.ptr = ptr;
  S.busy = () => ptr.down || ptr.idle < 0.6 || Math.abs(ptr.az) > 0.02; // камеру крутят — рисуем каждый кадр
  const Z1 = D.START_Z || 14; let jump = null;
  // отражатель у камеры: солнце почти везде светит навстречу, без него спина с надписью тонет в тени
  const FILL = { forest: [0.95, 0.92, 0.95], moscow: [0.85, 0.82, 0.78], sadovoe: [0.46, 0.42, 0.45], gory: [0.75, 0.72, 0.68], boston: [0.75, 0.72, 0.68], moon: [0.52, 0.52, 0.54] };
  function fit(W, H, top) {
    const mid = document.querySelector('.intro-mid'), rc = mid && mid.getBoundingClientRect(), t = rc && rc.height > 80 ? rc.top : H * 0.09, b = rc && rc.height > 80 ? rc.bottom : H * 0.6, key = [W, H, Math.round(t), Math.round(b), Math.round(top[0] * 10), S.wide].join(); if (key === V.key) return; V.key = key;
    // перебор: расстояние, высота и линза, при которых герой крупнее всего, а вывеска целиком между верхней строкой и кепкой
    const Z0 = D.START_Z, y = (f, p, Y, h, z) => H / 2 - f * Math.tan(Math.atan((Y - h) / z) + p); let best = -1e9;
    for (let f = W * 1.7; f <= W * 2.6; f += W * 0.1) for (let d = 4.4; d <= 12; d += 0.15) for (let h = 0.55; h <= 2.0; h += 0.05) {
      const p = Math.atan((H / 2 - (b - 6)) / f) + Math.atan(h / d), hy = y(f, p, HERO, h, d), sT = y(f, p, top[0], h, d + Z0), sB = y(f, p, top[1], h, d + Z0), w = top[2] * f / (d + Z0) / Math.cos(p); if (sT < t + 10 || hy < sB + 8 || w > W * S.wide) continue;
      const q = (b - 6 - hy) + w * 0.8 - Math.max(0, sT - t - 10) * 0.35; if (q > best) { best = q; V.f = f; V.d = d; V.h = h; V.p = p; } }
    if (best < -1e8) { V.f = W * 2; V.d = 7; V.h = 1.2; V.p = 0.12; }
  }
  // k: 1 — заставка, 0 — обычная камера забега (её положение уже стоит в camera)
  S.view = function (k, g, camera, W, H, dt, time) {
    const top = S.top || [6.4, 4.2, 7.3]; fit(W, H, top); const e = ease(clamp(k, 0, 1));
    if (!ptr.down) { ptr.idle += dt; ptr.az += ptr.va; ptr.el += ptr.ve; const q = Math.pow(0.02, dt); ptr.va *= q; ptr.ve *= q; if (ptr.idle > 1.1) { const r = 1 - Math.pow(0.16, dt); ptr.az -= ptr.az * r; ptr.el -= ptr.el * r; } } else { ptr.va *= 0.6; ptr.ve *= 0.6; }
    ptr.az = clamp(ptr.az, -0.85, 0.85); ptr.el = clamp(ptr.el, -0.02, 0.36);
    const az = (ptr.az + 0.022 * Math.sin(time * 0.31)) * e, el = ptr.el * e + 0.004 * Math.sin(time * 0.43) * e, rx = camera.rotation.x, px = camera.position.x, py = camera.position.y, back = camera.position.z + g.pz, rf = (H / 2) / Math.tan(camera.fov * PI / 360);
    const f = Math.exp(lerp(Math.log(rf), Math.log(V.f), e)), d = lerp(back, V.d, e) * (1 + 0.012 * Math.sin(time * 0.23) * e), h = lerp(py, V.h, e), pitch = lerp(-rx, V.p, e), TY = 1.05, dh = Math.sin(el) * d;
    camera.fov = 2 * Math.atan((H / 2) / f) * 180 / PI; camera.position.set(lerp(px, g.px + S.shift(k), e) + Math.sin(az) * d, h + dh, -g.pz + Math.cos(az) * d * Math.cos(el)); camera.rotation.set(-(pitch + Math.atan(dh / d) * 0.98), az, 0); camera.updateProjectionMatrix(); void TY;
    if (D.Cine) { const q = FILL[g.route] || FILL.moscow; D.Cine.u.uFill.value.set(q[0], q[1], q[2]).multiplyScalar(e); if (D.Cine.dof) D.Cine.dof.value.set(e * 0.42, V.d + Z1 + 8, V.d + Z1 + 120); }
    if (jump) { jump.t += dt; if (jump.t > 0.62) jump = null; }
  };
  S.wide = 0.88; // какую долю ширины экрана может занять вывеска
  S.cx = 0; S.shift = (k) => S.cx * ease(clamp(k, 0, 1)); // на заставке герой стоит по оси арки, к выстрелу переходит на свою дорожку
  S.jump = () => jump; // тапнули по герою — подпрыгнул: {t, side}

  /* ---------- касания ---------- */
  S.bind = function (el, onTap) {
    if (!el || el._startBound) return; el._startBound = true; const free = (e) => !(e.target.closest && e.target.closest('button, label, a, input, .sheet'));
    el.addEventListener('pointerdown', (e) => { if (!free(e)) return; ptr.down = true; ptr.id = e.pointerId; ptr.x = ptr.sx = e.clientX; ptr.y = ptr.sy = e.clientY; ptr.t = performance.now(); ptr.moved = false; ptr.idle = 0; });
    el.addEventListener('pointermove', (e) => { if (!ptr.down || e.pointerId !== ptr.id) return; const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y; ptr.x = e.clientX; ptr.y = e.clientY; if (Math.abs(ptr.x - ptr.sx) + Math.abs(ptr.y - ptr.sy) > 8) ptr.moved = true; ptr.va = -dx * 0.0055; ptr.ve = dy * 0.0026; ptr.az += ptr.va; ptr.el += ptr.ve; ptr.idle = 0; });
    const up = (e) => { if (!ptr.down || (e.pointerId != null && e.pointerId !== ptr.id)) return; ptr.down = false; if (!ptr.moved && e.type === 'pointerup' && performance.now() - ptr.t < 350 && !jump) { jump = { t: 0, side: Math.random() < 0.5 ? 0 : 1 }; if (onTap) onTap(); } };
    for (const n of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(n, up);
  };
  S.reset = () => { ptr.az = ptr.el = ptr.va = ptr.ve = 0; ptr.idle = 9; jump = null; V.key = ''; };
  void R;
})(typeof globalThis !== 'undefined' ? globalThis : window);
