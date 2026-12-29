/* Часть 1 · Дизайн и графика — киношная картинка забега (решение заказчика, 28.12.2026: фотореализм, свет, материалы, отражения).
   Как устроено:
   — свет считается в линейных величинах: солнце, небо (освещённость и отражения берутся из посчитанного неба трассы) и отсвет земли;
   — кадр рисуется в свой холст со сглаживанием и глубиной, цвет в нём сжат обратимо (cEnc / cDecP), поэтому хватает обычных 8 бит
     и ничего не зависит от «половинных» форматов айфона; в прозрачности лежит зеркальность (1 — матовое, 0 — зеркало);
   — дальше проходы: контактные тени, свечение, лучи в дымке (шаги по карте теней), сборка: отражения лучами по кадру, плёночная кривая, цвет;
   — подменяются общие куски шейдеров three.js. Работает только там, где есть туман, то есть в забеге: заставка и сценка с уткой — по-старому.
   Подключается сразу после fx3d.js, до персонажей и миров. */
(function (G) {
  'use strict';
  const D = G.DUSTY, C = (D.Cine = {});
  if (!G.THREE) return;
  const V2 = THREE.Vector2, V3 = THREE.Vector3, V4 = THREE.Vector4, PI = Math.PI;
  const U = (v) => ({ value: v });

  /* ---------- общие величины всех материалов ---------- */
  C.u = {
    uSunE: U(new V3(3, 2.6, 2.1)), uSunV: U(new V3(0, 1, 0)), uSunW: U(new V3(0, 1, 0)), uSH: U(Array.from({ length: 9 }, () => new V3())),
    uPan: U(null), uDet: U(null), uFrame: U(new V4(0, 1, 1, 0)), // x: 1 — рисуем прямо на экран; y: выдержка; z: яркость «плоских» картинок; w: мокрый асфальт
    uHaze: U(new V4(0, 0, 0.0016, 0.03)), uTime: U(0), uGr: U(new V4(1, 1.06, 1.08, 0)), uGrS: U(new V3(0, 0, 0)), uGrH: U(new V3(0, 0, 0)), uNight: U(new V4(0, 0, 0, 0)), uFill: U(new V3(0, 0, 0)) // uFill — отражатель у камеры: подсвечивает героя на заставке (start3d.js), в забеге — ноль
  };
  const u = C.u;
  // вид материала: C.kind(материал, 'asphalt', { … }) — см. cSurf
  C.K = { plain: 0, asphalt: 1, stone: 2, wood: 3, cloth: 4, snow: 5, grass: 6, metal: 7, leaf: 8, water: 9, skin: 10, tartan: 11, bark: 12, glow: 13, birch: 14, puddle: 15, brick: 16, roof: 17, auto: 18, lit: 19, dust: 20 };
  C.kind = function (m, k, o) { const v = m._cine || (m._cine = new V4(0, 0, 0, 0)); v.x = C.K[k]; if (m.isMeshStandardMaterial) { m.defines = Object.assign({}, m.defines); m.defines.C_KIND = C.K[k]; } if (o) { if (o.glow != null) v.z = o.glow; if (o.refl != null) v.w = o.refl; } return m; };

  /* ---------- шейдеры: общее ---------- */
  // обратимое сжатие: яркость до 250 помещается в 8 бит, края объектов на ярком небе сглаживаются правильно
  C.glslCodec = `
    vec3 cEnc(vec3 c) { c = max(c, vec3(0.0)); return sqrt(c / (1.0 + max(max(c.r, c.g), c.b))); }
    vec3 cDecP(vec3 c) { c *= c; return c / max(1.0 - max(max(c.r, c.g), c.b), 0.004); }
    vec3 cLin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
    vec2 cOct(vec3 d) { d /= abs(d.x) + abs(d.y) + abs(d.z); vec2 p = d.y >= 0.0 ? d.xz : (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0); return p * 0.5 + 0.5; }`;
  // плёнка: мягкие света, плотные тени; часть цвета ведём по яркости — фирменные розовый и лайм не выцветают
  C.glslTone = `
    vec3 cTone(vec3 x) {
      x *= uGr.x; float l = max(dot(x, vec3(0.2126, 0.7152, 0.0722)), 1.0e-5);
      vec3 a = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); float tl = (l * (2.51 * l + 0.03)) / (l * (2.43 * l + 0.59) + 0.14);
      vec3 h = x / l * tl; h = mix(h, vec3(tl), smoothstep(0.8, 1.8, max(max(h.r, h.g), h.b)) * 0.6); a = clamp(mix(a, h, 0.38), 0.0, 1.0);
      float g = dot(a, vec3(0.2126, 0.7152, 0.0722)); a = mix(vec3(g), a, uGr.y); a += uGrS * (1.0 - smoothstep(0.0, 0.5, g)) * (0.25 + g) + uGrH * smoothstep(0.35, 1.0, g);
      a = clamp(a, 0.0, 1.0); a = mix(a, a * a * (3.0 - 2.0 * a), uGr.z - 1.0);
      return pow(a, vec3(1.0 / 2.2));
    }`;
  const PARS_F = `
#ifndef C_KIND
  #define C_KIND 0
#endif
#ifdef USE_FOG
  varying vec3 vCineP; varying vec3 vCineO;
  uniform vec3 uSunE; uniform vec3 uSunV; uniform vec3 uSunW; uniform vec3 uSH[9]; uniform sampler2D uPan; uniform highp sampler2DArray uDet;
  uniform vec4 uFrame; uniform vec4 uHaze; uniform vec4 uMat; uniform float uTime; uniform vec4 uGr; uniform vec3 uGrS; uniform vec3 uGrH; uniform vec4 uNight; uniform vec3 uFill;
  float cRefl = 0.0; vec3 cGlow = vec3(0.0); float cSkin = 0.0; float cSheen = 0.0; float cSparkle = 0.0;
  float cLum(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
  ${C.glslCodec}
  ${C.glslTone}
  // освещённость от неба, земли и домов; n — в мире
  vec3 cIrr(vec3 n) {
    return max(uSH[0] * 0.886227 + 1.023328 * (uSH[1] * n.y + uSH[2] * n.z + uSH[3] * n.x) + 0.858086 * (uSH[4] * n.x * n.y + uSH[5] * n.y * n.z + uSH[7] * n.x * n.z)
      + uSH[6] * (0.743125 * n.z * n.z - 0.247708) + uSH[8] * 0.429043 * (n.x * n.x - n.y * n.y), vec3(0.0)); }
  // отражение неба: чем шершавее, тем размытее
  vec3 cPan(vec3 d, float rough) { return cDecP(textureLod(uPan, cOct(d), sqrt(rough) * 5.0).rgb); }
  vec3 cHaze(vec3 c) {
    vec3 v = vCineP - cameraPosition; float d = length(v); v /= d;
    float a = 1.0 - exp(-d * uHaze.z * exp(-max(vCineP.y, 0.0) * uHaze.w)); a = 1.0 - (1.0 - a) * (1.0 - smoothstep(fogNear, fogFar, vFogDepth));
    vec3 s = cPan(normalize(vec3(v.x, max(v.y, 0.0) + 0.035, v.z)), 0.12);
    return mix(c, s, a * (1.0 - uMat.y)); }
#endif`;

  // поверхность: зерно, износ, нормаль и шероховатость по виду материала
  const SURF = `
#ifdef USE_FOG
  vec4 cDet(float layer, vec2 uv) { return texture(uDet, vec3(uv, layer)); }
  float cRnd(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); } float e2(float v) { return v * 2.0 - 1.0; }
  // поворот нормали по карте: касательные — из производных, развёртка не нужна
  vec3 cBump(vec3 n, vec2 uv, vec2 b) {
    vec3 q0 = dFdx(vCineP), q1 = dFdy(vCineP); vec2 s0 = dFdx(uv), s1 = dFdy(uv); vec3 q1p = cross(q1, n), q0p = cross(n, q0);
    vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float dt = max(dot(T, T), dot(B, B)); float k = dt == 0.0 ? 0.0 : inversesqrt(dt);
    return normalize(n + (T * b.x + B * b.y) * k); }
  void cSurf(inout vec3 alb, inout vec3 n, inout float rough, inout float metal, inout float ao) {
    const float k = float(C_KIND); vec3 p = vCineO, fn = cross(dFdx(p), dFdy(p)), an = abs(fn);
    vec2 uv = an.y > an.x && an.y > an.z ? p.xz : an.x > an.z ? p.zy : p.xy;
    float far = smoothstep(14.0, 70.0, vFogDepth);
    if (k < 0.5) { // краска, пластик, всё без особых примет: лёгкая неровность и пыль
      vec4 d = cDet(1.0, uv * 0.45), e = cDet(7.0, uv * 0.13); float g = max(max(alb.r, alb.g), alb.b), sat = (g - min(min(alb.r, alb.g), alb.b)) / max(g, 1.0e-3);
      alb *= 0.86 + 0.28 * e.r; alb *= 0.93 + 0.14 * d.r; rough = clamp(rough + (d.a - 0.5) * 0.22 + (e.r - 0.5) * 0.16 - sat * 0.10, 0.12, 1.0);
      n = cBump(n, uv, (d.gb - 0.5) * 0.16 * (1.0 - far));
    } else if (k < 1.5) { // асфальт: старая картинка нужна только как разметка
      vec2 q = vCineP.xz; float lum = max(max(alb.r, alb.g), alb.b), lo = min(min(alb.r, alb.g), alb.b);
      vec4 a = cDet(0.0, q * 0.62), b = cDet(7.0, q * 0.052), c = cDet(7.0, q * vec2(0.31, 0.017) + 0.37), e = cDet(7.0, q * 0.21 + 0.13);
      float paint = smoothstep(0.42, 0.56, lum + ((a.a - 0.78) * 0.34 * (1.0 - far) + (e.a - 0.52) * 0.24) * smoothstep(0.3, 0.5, lum));
      vec3 st = mix(vec3(0.068, 0.069, 0.075), vec3(0.270, 0.264, 0.256), a.r); st *= 0.70 + 0.42 * b.r + 0.30 * (c.r - 0.5); vec2 cl = floor(vec2(q.x / 2.6 + 0.5, q.y / 19.0)); float hp = cRnd(cl), gl = 0.0;
      { vec2 f = vec2(fract(q.x / 2.6 + 0.5) * 2.6, fract(q.y / 19.0) * 19.0), s = vec2(1.3 + 1.1 * cRnd(cl + 7.0), 2.0 + 5.0 * cRnd(cl + 9.0)), o = vec2(0.1, 3.0 + 6.0 * cRnd(cl + 5.0)); vec2 e = min(f - o, o + s - f); float m = min(e.x, e.y) + (e2(a.a)) * 0.02, on = step(0.80, hp); float in1 = on * smoothstep(0.0, 0.03, m), seam = on * smoothstep(0.034, 0.012, abs(m)); st *= mix(1.0, 0.62 + 0.5 * cRnd(cl + 3.0), in1); st = mix(st, vec3(0.020), seam * 0.6); gl = seam * 0.3; }
      { vec2 k = q * 0.23 + (vec2(b.g, b.b) - 0.5) * 0.55; float ed = cDet(8.0, k * 0.25).r * 0.25, cr = smoothstep(0.030, 0.006, ed + (e2(a.r)) * 0.012) * smoothstep(0.60, 0.80, e.r) * (1.0 - far); st = mix(st, vec3(0.016), cr * 0.8); }
      float tr = 0.0; for (int i = -1; i <= 1; i++) { float x = q.x - float(i) * 1.45; tr += smoothstep(0.24, 0.05, abs(abs(x) - 0.38)); } st *= 1.0 - 0.10 * tr * (0.5 + c.r); st = mix(st, vec3(0.17, 0.155, 0.13), smoothstep(1.95, 2.55, abs(q.x)) * smoothstep(0.35, 0.75, e.a) * 0.45);
      vec3 pc = alb / max(lum, 1.0e-3) * (0.66 + 0.2 * e.r) * (0.76 + 0.34 * a.r); alb = mix(st, pc, paint);
      rough = mix(0.72 + 0.22 * a.a, 0.55, paint) - gl; n = cBump(n, q, (a.gb - 0.5) * (1.45 - 0.9 * paint) * (1.0 - far * 0.85));
      float w = uFrame.w * smoothstep(0.18, 0.62, b.a * 0.6 + e.a * 0.4 + uFrame.w * 0.35) ; // влажная плёнка: темнее, глаже, отражает
      alb *= 1.0 - 0.5 * w; rough = mix(rough, 0.16 + 0.2 * a.a, w); n = normalize(mix(n, vec3(0.0, 1.0, 0.0), w * 0.82)); cRefl = w;
    } else if (k < 2.5) { // камень, бетон, плитка, штукатурка
      vec4 d = cDet(1.0, uv * 0.55), e = cDet(7.0, uv * 0.11);
      alb *= (0.80 + 0.40 * d.r) * (0.78 + 0.44 * e.r); rough = clamp(0.78 + (d.a - 0.5) * 0.3, 0.3, 1.0); n = cBump(n, uv, (d.gb - 0.5) * 0.85 * (1.0 - far));
      if (uMat.w > 0.5 && n.y > 0.6) { float w = uFrame.w * smoothstep(0.25, 0.7, e.a + uFrame.w * 0.3) * 0.8; alb *= 1.0 - 0.4 * w; rough = mix(rough, 0.22, w); n = normalize(mix(n, vec3(0.0, 1.0, 0.0), w * 0.7)); cRefl = w * 0.8; }
    } else if (k < 3.5) { vec4 d = cDet(2.0, uv.yx * 0.7); alb *= 0.62 + 0.75 * d.r; rough = 0.62 + 0.3 * d.a; n = cBump(n, uv.yx, (d.gb - 0.5) * 0.7 * (1.0 - far)); // дерево
    } else if (k < 4.5) { vec4 d = cDet(4.0, uv * 1.6); rough = 0.86; n = cBump(n, uv, (d.gb - 0.5) * 0.9 * (1.0 - far)); alb *= 0.9 + 0.2 * d.r; // ткань
    } else if (k < 5.5) { // снег: зерно, пологие наносы, голубая глубина
      vec4 a = cDet(5.0, vCineP.xz * 0.5), b = cDet(7.0, vCineP.xz * 0.06), c = cDet(5.0, vCineP.xz * 0.13 + 0.3); float hh = 1.0;
      #ifdef USE_MAP
        if (uMat.w > 0.5) { // след лыж и шагов: старая картинка тропы — как карта высот
          vec2 px = vec2(1.0 / 512.0, 1.0 / 1024.0); float h0 = cLum(texture2D(map, vUv).rgb), hx = cLum(texture2D(map, vUv + vec2(px.x, 0.0)).rgb), hy = cLum(texture2D(map, vUv + vec2(0.0, px.y)).rgb); hh = smoothstep(0.30, 0.78, h0); n = cBump(n, vUv, clamp(vec2(h0 - hx, h0 - hy) * 5.0, -0.9, 0.9) * (1.0 - far)); }
      #endif
      alb = vec3(0.84, 0.88, 0.94) * (0.84 + 0.2 * a.r) * (0.90 + 0.18 * b.r) * mix(vec3(0.60, 0.70, 0.86), vec3(1.0), hh); ao *= 0.72 + 0.28 * hh;
      rough = 0.60 + 0.3 * a.a; n = cBump(n, vCineP.xz, ((a.gb - 0.5) * 1.0 + (c.gb - 0.5) * 0.9) * (1.0 - far) + (b.gb - 0.5) * 0.5); cSparkle = 1.0 - smoothstep(6.0, 26.0, vFogDepth);
    } else if (k < 6.5) { // трава и подстилка
      vec4 a = cDet(6.0, vCineP.xz * 0.36), b = cDet(7.0, vCineP.xz * 0.045); alb *= (0.42 + 1.05 * a.r) * (0.68 + 0.64 * b.r); alb.r *= 0.86 + 0.34 * b.a;
      rough = 0.9; n = cBump(n, vCineP.xz, (a.gb - 0.5) * 1.6 * (1.0 - far)); ao *= mix(0.55 + 0.45 * a.r, 0.9, far);
    } else if (k < 7.5) { vec4 d = cDet(1.0, uv * 0.8), e = cDet(7.0, uv * 0.3); rough = clamp(rough + (d.a - 0.5) * 0.3 + (e.a - 0.5) * 0.2, 0.08, 1.0); alb *= 0.88 + 0.24 * e.r; // металл
    } else if (k > 8.5 && k < 9.5) { // вода: три слоя бегущей ряби, глубина тёмная, остальное — отражение
      vec2 q = vCineP.xz; vec4 a = cDet(7.0, q * 0.031 + uTime * vec2(0.004, 0.009)), b = cDet(7.0, q * 0.093 - uTime * vec2(0.011, 0.005)), c = cDet(7.0, q * 0.27 + uTime * vec2(0.021, 0.027));
      vec2 s = (a.gb - 0.5) * 0.8 + (b.gb - 0.5) * 0.7 + (c.gb - 0.5) * 0.45 * (1.0 - far * 0.6); n = normalize(vec3(s.x * 0.5, 1.0, s.y * 0.5)); alb = vec3(0.016, 0.052, 0.060); rough = 0.06 + 0.10 * far; cRefl = 0.96;
    } else if (k > 10.5 && k < 11.5) { // беговое покрытие: резиновая крошка
      vec4 a = cDet(0.0, vCineP.xz * 1.1 + 0.4), b = cDet(7.0, vCineP.xz * 0.05); float lum = dot(alb, vec3(0.33)), paint = smoothstep(0.42, 0.55, lum);
      alb = mix(mix(alb, vec3(dot(alb, vec3(0.33))), 0.22) * 0.72, alb, paint); alb *= mix((0.55 + 0.7 * a.r) * (0.8 + 0.4 * b.r), 0.9, paint); rough = 0.88; n = cBump(n, vCineP.xz, (a.gb - 0.5) * 1.3 * (1.0 - far));
    } else if (k > 11.5 && k < 12.5) { vec4 d = cDet(3.0, uv * vec2(0.9, 0.45)); alb *= 0.38 + 1.15 * d.r; rough = 0.9; ao *= 0.6 + 0.4 * d.a; n = cBump(n, uv, (d.gb - 0.5) * 1.5 * (1.0 - far)); // кора
    } else if (k > 19.5) { // лунный грунт: пыль, камешки, кратеры и следы
      vec2 q = vCineP.xz; vec4 a = cDet(5.0, q * 0.62), b = cDet(7.0, q * 0.07), c = cDet(0.0, q * 0.23), d = cDet(5.0, q * 0.11 + 0.4); float l0 = max(max(alb.r, alb.g), alb.b), paint = 0.0, hh = 1.0;
      #ifdef USE_MAP
        if (uMat.w > 0.5) { vec2 px = vec2(1.0 / 512.0, 1.0 / 1024.0); float h0 = cLum(texture2D(map, vUv).rgb), hx = cLum(texture2D(map, vUv + vec2(px.x, 0.0)).rgb), hy = cLum(texture2D(map, vUv + vec2(0.0, px.y)).rgb); hh = smoothstep(0.28, 0.62, h0); n = cBump(n, vUv, clamp(vec2(h0 - hx, h0 - hy) * 5.0, -0.9, 0.9) * (1.0 - far)); paint = smoothstep(0.62, 0.78, l0); }
      #endif
      vec3 g = vec3(0.165, 0.158, 0.150) * (0.60 + 0.55 * a.r) * (0.70 + 0.55 * b.r) * (0.85 + 0.3 * c.r) * mix(0.55, 1.0, hh); alb = mix(g, vec3(0.60) * (0.7 + 0.4 * a.r), paint); rough = 0.96; n = cBump(n, q, ((a.gb - 0.5) * 1.2 + (c.gb - 0.5) * 0.6 + (d.gb - 0.5) * 1.0) * (1.0 - far) + (b.gb - 0.5) * 0.4);
    } else if (k > 17.5) { // сборные модели с цветом в вершинах: материал угадываем по цвету — стекло, дерево, штукатурка, краска
      float g = max(max(alb.r, alb.g), alb.b), sat = (g - min(min(alb.r, alb.g), alb.b)) / max(g, 1.0e-3); vec4 d = cDet(1.0, uv * 0.5), e = cDet(7.0, uv * 0.10);
      bool gl = alb.b > alb.g * 1.18 && alb.b < alb.g * 2.7 && alb.b > alb.r * 1.75, wd = alb.r > alb.g * 1.35 && alb.g > alb.b * 1.35 && g < 0.5;
      if (gl) { vec2 q = vec2(e.g, e.b) - 0.5; alb = vec3(0.010, 0.013, 0.017) + alb * 0.05; rough = 0.05; n = cBump(n, uv, q * 0.05); }
      else if (wd) { vec4 w = cDet(2.0, uv.yx * 0.7); alb *= 0.55 + 0.85 * w.r; rough = 0.66 + 0.25 * w.a; n = cBump(n, uv.yx, (w.gb - 0.5) * 0.6 * (1.0 - far)); }
      else { alb *= (0.84 + 0.30 * d.r) * (0.80 + 0.40 * e.r); rough = mix(0.86, 0.42, smoothstep(0.35, 0.85, sat)); rough = g < 0.05 ? 0.5 : rough; n = cBump(n, uv, (d.gb - 0.5) * mix(0.55, 0.12, sat) * (1.0 - far)); }
    } else if (k > 16.5) { // кровля: фальцевое железо или черепица — полосы по скату, разводы
      vec4 e = cDet(7.0, uv * 0.09), d = cDet(1.0, uv * 0.5); float s = fract(uv.x / 0.62), l = smoothstep(0.0, 0.05, s) * smoothstep(1.0, 0.95, s), fw = clamp(fwidth(uv.x) / 0.62, 0.0, 1.0); alb *= mix(mix(0.62, 1.0, l), 0.95, smoothstep(0.1, 0.5, fw)) * (0.74 + 0.5 * e.r) * (0.9 + 0.2 * d.r); rough = 0.52 + 0.3 * e.a; metal = 0.25;
    } else if (k > 15.5) { // кирпичная стена: перевязка, швы, потёмнения
      vec4 d = cDet(1.0, uv * 0.6), e = cDet(7.0, uv * 0.045), g = cDet(7.0, uv * vec2(0.17, 0.03) + 0.4); vec2 bs = vec2(0.30, 0.088); float row = floor(uv.y / bs.y); vec2 q = vec2(uv.x / bs.x + mod(row, 2.0) * 0.5, uv.y / bs.y), b = fract(q), bw = fwidth(uv) / bs; float fade = 1.0 - smoothstep(0.35, 1.1, max(bw.x, bw.y)), id = cRnd(vec2(floor(q.x), row));
      float m = smoothstep(0.0, 0.05 + bw.x, b.x) * smoothstep(0.0, 0.05 + bw.x, 1.0 - b.x) * smoothstep(0.0, 0.12 + bw.y, b.y) * smoothstep(0.0, 0.12 + bw.y, 1.0 - b.y); alb *= (0.62 + 0.4 * e.r) * (0.85 + 0.3 * d.r) * mix(1.0, 0.70 + 0.6 * id, fade); alb = mix(alb, alb * 0.55 + vec3(0.10, 0.085, 0.07), (1.0 - m) * fade * 0.9); alb *= 1.0 - 0.35 * smoothstep(0.5, 0.9, g.a); rough = 0.9; n = cBump(n, uv, ((d.gb - 0.5) * 0.7 + vec2(smoothstep(0.86, 1.0, b.x) - smoothstep(0.14, 0.0, b.x), smoothstep(0.8, 1.0, b.y) - smoothstep(0.2, 0.0, b.y)) * 0.35 * fade) * (1.0 - far));
    } else if (k > 14.5) { vec2 q = vCineP.xz; vec4 a = cDet(7.0, q * 0.42 + uTime * vec2(0.016, 0.022)), b = cDet(7.0, q * 1.1 - uTime * vec2(0.03, 0.017)); n = normalize(vec3((a.g + b.g - 1.0) * 0.07, 1.0, (a.b + b.b - 1.0) * 0.07)); alb = vec3(0.012, 0.014, 0.016); rough = 0.03; cRefl = 1.0; // лужа
    } else if (k > 13.5) { vec4 d = cDet(2.0, uv.yx * vec2(0.9, 0.35)), e = cDet(7.0, uv * vec2(1.3, 3.1)); float m = smoothstep(0.66, 0.80, e.a) * smoothstep(0.35, 0.6, d.r + 0.2); alb = mix(alb * (0.78 + 0.3 * d.r), vec3(0.03, 0.028, 0.028), m); rough = 0.8; n = cBump(n, uv, (d.gb - 0.5) * 0.5 * (1.0 - far)); } // берёза
  }
#endif`;

  /* ---------- подмена кусков three.js ---------- */
  let patched = false;
  C.patch = function () {
    if (patched) return; patched = true; const S = THREE.ShaderChunk, L = THREE.ShaderLib;
    const put = (o, k, a, b) => { if (o[k].indexOf(a) < 0) throw new Error('cine3d: не найдено место правки ' + k + ': ' + a.slice(0, 40)); o[k] = o[k].replace(a, () => b); };
    // вершина: место в мире до изгиба и место на самом предмете
    S.fog_pars_vertex += '\n#ifdef USE_FOG\n  varying vec3 vCineP; varying vec3 vCineO;\n#endif';
    S.fog_pars_vertex += '\n#ifdef C_LEAF\n  uniform float uTime;\n#endif';
    const POS = (o) => `\n#ifdef USE_FOG\n  #ifdef C_LEAF\n    { vec3 w = cameraPosition + mvPosition.xyz * mat3(viewMatrix); float a = sin(uTime * 1.3 + w.x * 0.35 + w.z * 0.22) + 0.5 * sin(uTime * 3.1 + w.x * 1.7 + w.y * 1.1); mvPosition.xyz += mat3(viewMatrix) * vec3(a, 0.35 * sin(uTime * 2.3 + w.z), 0.6 * a) * 0.022 * clamp(w.y * 0.35, 0.0, 1.6); }\n  #endif\n  vCineP = cameraPosition + mvPosition.xyz * mat3(viewMatrix);\n  ${o}\n#endif\n    if (projectionMatrix[3][3] >`;
    put(S, 'project_vertex', '\n    if (projectionMatrix[3][3] >', POS(`#ifdef USE_INSTANCING
    vCineO = vCineP;
  #elif defined( USE_SKINNING )
    vCineO = position;
  #else
    vCineO = transformed * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  #endif`));
    put(L.sprite, 'vertexShader', '\n    if (projectionMatrix[3][3] >', POS('vCineO = vec3(0.0);'));
    S.fog_pars_fragment += PARS_F;
    // «плоские» материалы: картинка из старой палитры → линейный цвет и яркость, как у освещённой бумаги (или своя, если светится)
    for (const k of ['basic', 'sprite', 'points']) if (L[k]) put(L[k], 'fragmentShader', '#include <fog_fragment>', '#define C_FLAT\n#include <fog_fragment>');
    // туман → воздух; дальше — сжатие в 8 бит или сразу плёнка
    S.fog_fragment = `
#ifdef USE_FOG
  { vec3 cC = gl_FragColor.rgb;
    #ifdef C_FLAT
      cC = cLin(clamp(cC, 0.0, 1.0)) * (uMat.z > 0.0 ? uMat.z : uFrame.z);
      if (uMat.x > 18.5 && uMat.x < 19.5) { vec3 cq = floor(vCineP * vec3(0.42, 0.30, 0.42)); float ch = fract(sin(dot(cq, vec3(12.98, 78.23, 37.71))) * 43758.5), cy = fract(vCineP.y * 0.30); cC *= mix(vec3(1.0, 0.86, 0.66), vec3(1.0), ch) * (0.30 + 1.0 * ch * ch) * (0.55 + 0.75 * cy) * (1.0 - 0.4 * step(0.62, ch) * smoothstep(0.2, 0.9, abs(sin((vCineP.x + vCineP.z) * 11.0)))); } // окна горят по-разному, где-то шторы
    #endif
    #ifndef C_NOHAZE
      cC = cHaze(cC);
    #endif
    gl_FragColor.rgb = uFrame.x > 0.5 ? cTone(cC) : cEnc(cC);
    #ifdef C_LEAF
      gl_FragColor.a = diffuseColor.a * 0.999;
    #elif defined( OPAQUE )
      gl_FragColor.a = cRefl > 0.0 && uFrame.x < 0.5 ? 0.5 - 0.5 * cRefl : 1.0;
    #endif
  }
#endif`;
    S.alphatest_fragment = `
#ifdef USE_ALPHATEST
  #if defined( C_LEAF ) && defined( USE_FOG )
    { vec3 e0 = normalize(cross(dFdx(vCineP), dFdy(vCineP))); float e1 = abs(dot(e0, normalize(cameraPosition - vCineP))); diffuseColor.a *= smoothstep(0.03, 0.26, e1); diffuseColor.a = clamp((diffuseColor.a - alphaTest) / max(fwidth(diffuseColor.a), 0.02) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.06) discard; }
  #else
    if ( diffuseColor.a < alphaTest ) discard;
  #endif
#endif`;
    put(S, 'output_fragment', '#ifdef OPAQUE', '#if defined( OPAQUE ) && !defined( C_LEAF )');
    put(S, 'normal_fragment_begin', '#ifdef DOUBLE_SIDED\n\t\tnormal = normal * faceDirection;', '#if defined( DOUBLE_SIDED ) && !defined( C_LEAF )\n\t\tnormal = normal * faceDirection;');
    // материал: палитра → линейный цвет, поверхность по виду
    put(S, 'lights_physical_pars_fragment', 'struct PhysicalMaterial', SURF + '\nstruct PhysicalMaterial');
    S.lights_physical_fragment = `
#ifdef USE_FOG
  diffuseColor.rgb = cLin(clamp(diffuseColor.rgb, 0.0, 1.0)); totalEmissiveRadiance = cLin(clamp(totalEmissiveRadiance, 0.0, 1.0)) * (uMat.z > 0.0 ? uMat.z : 1.6);
  vec3 cN = inverseTransformDirection(normal, viewMatrix), cGN = cN; float cAO = 1.0;
  cSurf(diffuseColor.rgb, cN, roughnessFactor, metalnessFactor, cAO);
  normal = normalize((viewMatrix * vec4(cN, 0.0)).xyz); totalEmissiveRadiance += cGlow;
#endif
` + S.lights_physical_fragment;
    // солнце с ближней и дальней тенью вместо общего цикла источников; небо вместо полусферы
    const SUN = `
#if defined( USE_FOG ) && defined( RE_Direct )
  float cSh = 1.0;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if (receiveShadow) {
    vec3 cQ = vDirectionalShadowCoord[ 0 ].xyz; float cK = max(smoothstep(0.88, 0.98, max(abs(cQ.x - 0.5), abs(cQ.y - 0.5)) * 2.0), step(1.0, cQ.z));
    if (cK < 1.0) cSh = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
    #if NUM_DIR_LIGHT_SHADOWS > 1
    if (cK > 0.0) { vec3 cF = vDirectionalShadowCoord[ 1 ].xyz; float f = 1.0;
      if (cF.x > 0.0 && cF.x < 1.0 && cF.y > 0.0 && cF.y < 1.0 && cF.z < 1.0) { vec2 z = directionalLightShadows[ 1 ].shadowMapSize, t = 1.0 / z, q = cF.xy * z - 0.5, w = fract(q), b = (floor(q) + 0.5) * t; float cz = cF.z + directionalLightShadows[ 1 ].shadowBias;
        f = mix(mix(texture2DCompare(directionalShadowMap[ 1 ], b, cz), texture2DCompare(directionalShadowMap[ 1 ], b + vec2(t.x, 0.0), cz), w.x), mix(texture2DCompare(directionalShadowMap[ 1 ], b + vec2(0.0, t.y), cz), texture2DCompare(directionalShadowMap[ 1 ], b + t, cz), w.x), w.y);
        f = mix(f, 1.0, smoothstep(0.86, 1.0, max(abs(cF.x - 0.5), abs(cF.y - 0.5)) * 2.0)); }
      cSh = mix(cSh, f, cK); }
    #endif
  }
  #endif
  directLight.direction = uSunV; directLight.visible = true; directLight.color = uSunE * cSh;
  RE_Direct( directLight, geometry, material, reflectedLight );
  if (cSkin > 0.0) { float cW = saturate((dot(normal, uSunV) + 0.45) / 1.45); reflectedLight.directDiffuse += uSunE * (0.2 + 0.8 * cSh) * cW * cW * material.diffuseColor * vec3(0.11, 0.030, 0.012); } // свет под кожей
  if (cSparkle > 0.0) { vec2 q = vCineP.xz * 95.0; vec2 i = floor(q); float r1 = cRnd(i), r2 = cRnd(i + 57.0); vec3 g = normalize(vec3(r1 - 0.5, 0.9, r2 - 0.5)); vec3 hv = normalize(normalize(cameraPosition - vCineP) + uSunW); reflectedLight.directSpecular += uSunE * cSh * cSparkle * smoothstep(0.9965, 1.0, dot(g, hv)) * step(length(fract(q) - 0.5), 0.32) * 5.0; } // искры на снегу
  if (cSheen > 0.0) { float cV = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.5); reflectedLight.directDiffuse += uSunE * cSh * material.diffuseColor * cV * (0.10 + 0.55 * saturate(dot(-normalize(vViewPosition), uSunV))) * 0.32; } // ворс и край ткани на просвет
  if (C_KIND == 8) { // листва просвечивает
    float cT = saturate(dot(-normal, uSunV)) * 0.75 + pow(saturate(dot(normalize(vViewPosition), -uSunV)), 6.0) * 1.4; reflectedLight.directDiffuse += directLight.color * cT * material.diffuseColor * vec3(1.05, 1.0, 0.45) * 0.32 * uMat.w; reflectedLight.directSpecular *= 0.3; }
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct ) && !defined( USE_FOG )`;
    put(S, 'lights_fragment_begin', '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', SUN);
    S.lights_fragment_maps += `
#if defined( USE_FOG ) && defined( RE_IndirectSpecular )
  irradiance = vec3(0.0); iblIrradiance = cIrr(cN) * cAO;
  if (uFill.g > 0.0) { vec3 cV = cameraPosition - vCineP; float cD = length(cV); iblIrradiance += uFill * (0.25 + 0.75 * saturate(dot(cN, cV / cD))) * smoothstep(11.0, 4.0, cD) * cAO; }
  { vec3 cR = reflect(-geometry.viewDir, geometry.normal); cR = inverseTransformDirection(cR, viewMatrix); if (C_KIND == 9) { cR.y = abs(cR.y) + 0.16 + 0.34 * smoothstep(8.0, 70.0, vFogDepth); cR = normalize(cR); } float cH = saturate(1.0 + 1.6 * dot(cR, cGN)); radiance = cPan(cR, material.roughness) * cH * cH * mix(1.0, cAO, 0.7); if (C_KIND == 8) radiance *= 0.25; if (C_KIND == 9) radiance *= mix(0.8, 0.45, smoothstep(8.0, 90.0, vFogDepth)); }
#endif`;
    // общие величины — каждому материалу; у кого свой onBeforeCompile, тот зовёт C.attach сам
    C.attach = function (sh, m) { for (const k in u) sh.uniforms[k] = u[k]; sh.uniforms.uMat = { value: m._cine || (m._cine = new V4(0, 0, 0, 0)) }; m._cine.y = m._nofog ? 1 : 0; };
    THREE.Material.prototype.onBeforeCompile = function (sh) { D.Cine.attach(sh, this); };
    // fog: false у солнца, экранов и дальних картинок: шейдер тот же, просто без дымки (иначе цвет не сожмётся вместе со всеми)
    Object.defineProperty(THREE.Material.prototype, 'fog', { configurable: true, get() { return this.isShaderMaterial ? !!this._fogOwn : this._fogSet === true; }, set(v) { this._fogOwn = v; this._fogSet = true; this._nofog = v === false; if (this._cine) this._cine.y = this._nofog ? 1 : 0; } });
    const copy = THREE.Material.prototype.copy; THREE.Material.prototype.copy = function (s) { copy.call(this, s); if (s._cine) this._cine = s._cine.clone(); return this; };
    // простые «ламберты» и «фонги» — тем же физическим материалом: один шейдер вместо трёх
    const Std = THREE.MeshStandardMaterial;
    class Matte extends Std { constructor(p) { super(); this.roughness = 0.82; this.metalness = 0; if (p) { p = Object.assign({}, p); for (const k of ['shininess', 'specular', 'reflectivity', 'combine', 'envMap']) delete p[k]; this.setValues(p); } } }
    THREE.MeshLambertMaterial = Matte; THREE.MeshPhongMaterial = Matte;
  };

  /* ---------- небо и свет трассы ----------
     Небо посчитано заранее (tools/cine/bake_sky.py): окно впереди — картинкой, вся сфера — маленькой панорамой.
     Из панорамы при загрузке: карта отражений (октаэдр со ступенями размытия) и девять чисел рассеянного света. */
  const sky = {}; C.skies = sky;
  const img = (src) => { const i = new Image(); i.src = src; return i; };
  const dec = (r, g, b, o, at) => { r = r / 255; g = g / 255; b = b / 255; r *= r; g *= g; b *= b; const k = 1 / Math.max(1 - Math.max(r, g, b), 0.004); o[at] = r * k; o[at + 1] = g * k; o[at + 2] = b * k; };
  C.load = function () { // картинки распаковываются заранее, пока человек на заставке
    const J = G.DUSTY_SKY; if (!J) return; for (const k in J.w) if (!sky[k]) sky[k] = { info: J.r[k], win: img(J.w[k]), pan: img(J.p[k]) };
  };
  // панорама → линейные яркости 256×128
  function panLinear(k) {
    const s = sky[k]; if (!s || !s.pan.complete || !s.pan.naturalWidth) return null; if (s.lin) return s.lin; const W = 128, H = 64, c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(s.pan, 0, 0, 256, 128);
    const d = x.getImageData(0, 0, 256, 128).data, o = new Float32Array(W * H * 3), t = [0, 0, 0]; for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) for (let q = 0; q < 4; q++) { const p = ((y * 2 + (q >> 1)) * 256 + i * 2 + (q & 1)) * 4; dec(d[p], d[p + 1], d[p + 2], t, 0); for (let j = 0; j < 3; j++) o[(y * W + i) * 3 + j] += t[j] / 4; }
    c.width = 0; return (s.lin = o);
  }
  const RIG = {}; C.RIG = RIG; // свет трасс — ниже
  const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  let panTex = null, curKey = '';
  function buildLight(k) {
    const W = 128, H = 64, rig = RIG[k] || RIG.moscow, L = panLinear(k), s = sky[k], info = s ? s.info : { sun: [3, 2.6, 2.1], az: 38, el: 20 };
    const az = (rig.az != null ? rig.az : info.az) * PI / 180, el = (rig.el != null ? rig.el : info.el) * PI / 180, sun = new V3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const E = (rig.sun || info.sun).map((v) => v * (rig.sunK || 1)), gA = rig.ground || [0.12, 0.115, 0.11], amb = rig.sky != null ? rig.sky : 1, tint = rig.skyTint || [1, 1, 1];
    // сфера яркостей: верх — небо, низ — освещённая земля, по бокам — стены домов
    const R = new Float32Array(W * H * 3), sk = [0, 0, 0]; let ws = 0;
    for (let y = 0; y < H; y++) { const e = (0.5 - (y + 0.5) / H) * PI; for (let i = 0; i < W; i++) { const p = (y * W + i) * 3; for (let j = 0; j < 3; j++) R[p + j] = (L ? L[p + j] : [0.35, 0.5, 0.8][j]) * amb * tint[j]; if (e > 0) { const w = Math.cos(e) * Math.sin(e); ws += w; for (let j = 0; j < 3; j++) sk[j] += R[p + j] * w; } } }
    const Esky = sk.map((v) => v / ws * PI), gr = gA.map((a, j) => a * (E[j] * Math.max(0, Math.sin(el)) * 0.75 + Esky[j]) / PI), wl = rig.walls;
    for (let y = 0; y < H; y++) { const e = (0.5 - (y + 0.5) / H) * PI, d = e * 180 / PI; for (let i = 0; i < W; i++) { const a = ((i + 0.5) / W - 0.5) * 2 * PI, p = (y * W + i) * 3; let g = clamp(0.5 - d / 3, 0, 1);
      if (wl) { const side = Math.sin(a), h = (side < 0 ? wl[0] : wl[1]) * Math.pow(Math.abs(side), 0.7) * (0.75 + 0.25 * Math.sin(i * 1.7) * Math.sin(i * 0.6 + 1)); const k2 = clamp((h - d) / 2 + 0.5, 0, 1) * (1 - g), c = wl[2], lit = Math.max(0, -Math.sign(side) * sun.x) * 0.55 + 0.02; if (k2 > 0) for (let j = 0; j < 3; j++) { const v = c[j] * (E[j] * lit + Esky[j] * 0.5) / PI + (wl[3] ? wl[3][j] * (((i * 7 + y * 13) % 5) < 2 ? 1 : 0.15) : 0); R[p + j] = lerp(R[p + j], v, k2); } }
      for (let j = 0; j < 3; j++) R[p + j] = lerp(R[p + j], gr[j], g); } }
    // рассеянный свет: сферические гармоники
    const sh = u.uSH.value; sh.forEach((v) => v.set(0, 0, 0)); const dA = (2 * PI / W) * (PI / H);
    for (let y = 0; y < H; y++) { const e = (0.5 - (y + 0.5) / H) * PI, ce = Math.cos(e), Y = Math.sin(e); for (let i = 0; i < W; i++) { const a = ((i + 0.5) / W - 0.5) * 2 * PI, X = Math.sin(a) * ce, Zz = -Math.cos(a) * ce, w = dA * ce, p = (y * W + i) * 3, b = [0.282095, 0.488603 * Y, 0.488603 * Zz, 0.488603 * X, 1.092548 * X * Y, 1.092548 * Y * Zz, 0.315392 * (3 * Zz * Zz - 1), 1.092548 * X * Zz, 0.546274 * (X * X - Y * Y)];
      const cap = 24; for (let n = 0; n < 9; n++) { sh[n].x += Math.min(R[p], cap) * b[n] * w; sh[n].y += Math.min(R[p + 1], cap) * b[n] * w; sh[n].z += Math.min(R[p + 2], cap) * b[n] * w; } } }
    if (rig.amb) ['x', 'y', 'z'].forEach((a, j) => { sh[0][a] += rig.amb[j] * 3.5449; }); // ровный слабый свет там, где неба нет
    { const f = rig.fill == null ? 0.42 : rig.fill, q = [0, 1, 2].map((j) => Esky[j] * f * 0.6); ['x', 'y', 'z'].forEach((a, j) => { sh[0][a] += q[j] * 0.282; sh[2][a] += q[j] * 0.488; }); } // подсветка от камеры — как отражатель на съёмке
    // карта отражений: октаэдр 128…4, каждая ступень — своё размытие
    const mips = [], enc = (r, g, b, o, p) => { const k3 = 1 / (1 + Math.max(r, g, b)); o[p] = Math.sqrt(r * k3) * 255 + 0.5; o[p + 1] = Math.sqrt(g * k3) * 255 + 0.5; o[p + 2] = Math.sqrt(b * k3) * 255 + 0.5; o[p + 3] = 255; };
    const at = (d, o) => { const x = ((Math.atan2(d[0], -d[2]) / (2 * PI) + 0.5) * W - 0.5 + W) % W, y = clamp((0.5 - Math.asin(clamp(d[1], -1, 1)) / PI) * H - 0.5, 0, H - 1), x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, x1 = (x0 + 1) % W, y1 = Math.min(H - 1, y0 + 1); for (let j = 0; j < 3; j++) o[j] = (R[(y0 * W + x0 % W) * 3 + j] * (1 - fx) + R[(y0 * W + x1) * 3 + j] * fx) * (1 - fy) + (R[(y1 * W + x0 % W) * 3 + j] * (1 - fx) + R[(y1 * W + x1) * 3 + j] * fx) * fy; };
    // уменьшенная сфера 32×16 для широкого размытия
    const w2 = 32, h2 = 16, q2 = new Float32Array(w2 * h2 * 7); for (let y = 0; y < h2; y++) for (let i = 0; i < w2; i++) { const o = (y * w2 + i) * 7, e = (0.5 - (y + 0.5) / h2) * PI, a = ((i + 0.5) / w2 - 0.5) * 2 * PI; for (let yy = 0; yy < 4; yy++) for (let ii = 0; ii < 4; ii++) for (let j = 0; j < 3; j++) q2[o + j] += R[((y * 4 + yy) * W + i * 4 + ii) * 3 + j] / 16; q2[o + 3] = Math.sin(a) * Math.cos(e); q2[o + 4] = Math.sin(e); q2[o + 5] = -Math.cos(a) * Math.cos(e); q2[o + 6] = Math.cos(e); }
    for (let l = 0, n = 128; n >= 4; l++, n >>= 1) { const o = new Uint8Array(n * n * 4), c = [0, 0, 0], pw = [0, 420, 90, 26, 9, 3][l]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const px = (x + 0.5) / n * 2 - 1, pz = (y + 0.5) / n * 2 - 1; let dy = 1 - Math.abs(px) - Math.abs(pz), dx = px, dz = pz; if (dy < 0) { dx = (1 - Math.abs(pz)) * (px >= 0 ? 1 : -1); dz = (1 - Math.abs(px)) * (pz >= 0 ? 1 : -1); } const m = 1 / Math.hypot(dx, dy, dz), d = [dx * m, dy * m, dz * m];
      if (l < 2) { at(d, c); if (l === 1) { const c2 = [0, 0, 0]; let r = c[0], g = c[1], b = c[2]; for (let q = 0; q < 6; q++) { const f = q / 6 * 2 * PI, k4 = 0.06; const e2 = [d[0] + Math.cos(f) * k4, d[1] + Math.sin(f) * k4 * 0.8, d[2] + Math.sin(f + 1) * k4], n2 = 1 / Math.hypot(...e2); at([e2[0] * n2, e2[1] * n2, e2[2] * n2], c2); r += c2[0]; g += c2[1]; b += c2[2]; } c[0] = r / 7; c[1] = g / 7; c[2] = b / 7; } }
      else { let r = 0, g = 0, b = 0, w = 0; for (let q = 0; q < q2.length; q += 7) { const t = d[0] * q2[q + 3] + d[1] * q2[q + 4] + d[2] * q2[q + 5]; if (t <= 0) continue; const f = Math.pow(t, pw) * q2[q + 6]; if (f < 1e-5) continue; r += q2[q] * f; g += q2[q + 1] * f; b += q2[q + 2] * f; w += f; } w = 1 / Math.max(w, 1e-6); c[0] = r * w; c[1] = g * w; c[2] = b * w; }
      enc(c[0], c[1], c[2], o, (y * n + x) * 4); } mips.push({ data: o, width: n, height: n }); }
    if (panTex) panTex.dispose(); panTex = new THREE.DataTexture(mips[0].data, 128, 128, THREE.RGBAFormat); panTex.mipmaps = mips; panTex.minFilter = THREE.LinearMipmapLinearFilter; panTex.magFilter = THREE.LinearFilter; panTex.needsUpdate = true; u.uPan.value = panTex;
    C.rig = { sun, E, Esky, ground: gr, lit: (Esky[1] * 0.55 + E[1] * 0.35) / PI, key: k, ready: !!L, r: rig };
  }

  /* ---------- текстуры поверхностей: считаются один раз на видеокарте ----------
     Девять слоёв 512×512, все стыкуются. R — светлее/темнее, GB — наклон, A — шероховатость или высота. */
  const DET = `
    precision highp float; precision highp int; uniform int uL; varying vec2 vUv;
    float h1(ivec2 p, int s) { uint n = uint(p.x) * 73856093u ^ uint(p.y) * 19349663u ^ uint(s) * 83492791u; n ^= n >> 16; n *= 0x7feb352du; n ^= n >> 15; n *= 0x846ca68bu; n ^= n >> 16; return float(n) / 4294967296.0; }
    ivec2 wr(ivec2 p, ivec2 m) { return ivec2((p.x % m.x + m.x) % m.x, (p.y % m.y + m.y) % m.y); }
    float vn(vec2 p, ivec2 m, int s) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(h1(wr(i, m), s), h1(wr(i + ivec2(1, 0), m), s), f.x), mix(h1(wr(i + ivec2(0, 1), m), s), h1(wr(i + ivec2(1, 1), m), s), f.x), f.y); }
    float fbm(vec2 u, ivec2 m, int o, int s) { float a = 0.5, r = 0.0, t = 0.0; for (int i = 0; i < 8; i++) { if (i >= o) break; r += a * vn(u * vec2(m), m, s + i); t += a; a *= 0.52; m *= 2; } return r / t; }
    // ближайшая ячейка: x — расстояние, y — до второй, z — случайное число ячейки
    vec3 wo(vec2 u, ivec2 m, int s) { vec2 p = u * vec2(m); ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 c = wr(i + ivec2(x, y), m); vec2 q = vec2(x, y) + 0.12 + 0.76 * vec2(h1(c, s), h1(c, s + 1)) - f; float d = dot(q, q); if (d < a) { b = a; a = d; id = h1(c, s + 2); } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }
    // высота, светлота, шероховатость
    vec3 S(vec2 u) {
      if (uL == 0) { // асфальт: щебень разного размера в битуме, крупный — стёсан сверху
        vec3 a = wo(u, ivec2(96), 1), b = wo(u + 0.31, ivec2(168), 9); float big = step(0.62, fract(a.z * 7.31)), k = smoothstep(0.62, 0.30, a.x) * big, s = smoothstep(0.66, 0.26, b.x);
        float w = fbm(u, ivec2(7), 4, 30), h = max(k * (0.75 + 0.25 * a.z), s * 0.62 * (0.5 + 0.5 * b.z)) + 0.12 * vn(u * 340.0, ivec2(340), 3);
        float c = mix(0.10 + 0.10 * vn(u * 256.0, ivec2(256), 4), mix(0.32 + 0.5 * b.z, 0.40 + 0.6 * a.z, k), max(k, s * 0.85)); return vec3(h, c * (0.72 + 0.56 * w), 1.0 - 0.45 * max(k, s * 0.6)); }
      if (uL == 1) { // бетон и штукатурка: мелкое зерно, поры, разводы
        float f = fbm(u, ivec2(5), 7, 3), g = vn(u * 256.0, ivec2(256), 5), w = fbm(u + 0.2, ivec2(3), 4, 60); vec3 a = wo(u, ivec2(30), 40); float pore = smoothstep(0.16, 0.05, a.x) * step(0.62, a.z); return vec3(f * 0.8 + g * 0.22 - pore * 0.7, 0.22 + 0.42 * f + 0.22 * w + 0.12 * g - pore * 0.32, 0.35 + 0.4 * f + 0.2 * g); }
      if (uL == 2) { // доска: волокна вдоль x
        float w = fbm(u, ivec2(2, 5), 4, 8), y = u.y * 9.0 + w * 1.6, r = abs(fract(y) - 0.5) * 2.0, f = fbm(u, ivec2(6, 110), 3, 12); return vec3(f * 0.8 + r * 0.25, 0.25 + 0.34 * f + 0.3 * smoothstep(0.1, 0.9, r) + 0.14 * w, 0.4 + 0.5 * f); }
      if (uL == 3) { // кора: вытянутые пластины с глубокими щелями
        vec2 q = u + 0.05 * (vec2(fbm(u, ivec2(5), 3, 70), fbm(u, ivec2(5), 3, 77)) - 0.5); vec3 a = wo(q, ivec2(13, 5), 21), b = wo(q + 0.4, ivec2(26, 9), 25); float e = smoothstep(0.02, 0.28, a.y - a.x), e2 = smoothstep(0.0, 0.3, b.y - b.x), f = fbm(u, ivec2(24, 12), 5, 90); float h = e * (0.6 + 0.4 * e2) * (0.65 + 0.5 * f); return vec3(h * 1.5, 0.10 + 0.56 * h + 0.25 * f * e, h); }
      if (uL == 4) { // ткань: складки и плетение
        vec2 q = u + 0.10 * (vec2(fbm(u, ivec2(3), 3, 14), fbm(u, ivec2(3), 3, 19)) - 0.5); float f = 1.0 - abs(2.0 * fbm(q, ivec2(4, 7), 2, 33) - 1.0), g = 1.0 - abs(2.0 * fbm(q + 0.3, ivec2(8, 5), 2, 44) - 1.0); float t = sin(u.x * 1005.3) * sin(u.y * 1005.3); return vec3(pow(f, 3.0) * 1.6 + pow(g, 4.0) * 0.8 + t * 0.02, 0.5 + 0.2 * (f - 0.5) + 0.05 * t, 0.7); }
      if (uL == 5) { // снег: крупинки и заструги
        float f = fbm(u, ivec2(4, 7), 6, 2), g = vn(u * 256.0, ivec2(256), 5), g2 = vn(u * 128.0, ivec2(128), 6); return vec3(f * 1.7 + g * 0.30 + g2 * 0.26, 0.45 + 0.5 * f + 0.2 * (g - 0.5), 0.35 + 0.55 * g); }
      if (uL == 6) { // трава и опад: короткие штрихи в разные стороны, несколько слоёв
        float h = 0.0, c = 0.3; for (int i = 0; i < 5; i++) { float a = float(i) * 1.25 + 0.4; ivec2 m = ivec2(i % 2 == 0 ? 26 : 90, i % 2 == 0 ? 90 : 26); vec2 q = u + 0.02 * (vec2(fbm(u, ivec2(6), 2, 50 + i), fbm(u, ivec2(6), 2, 60 + i)) - 0.5) + float(i) * 0.171; vec3 w = wo(q, m, 100 + i * 7); float k = smoothstep(0.55, 0.12, w.x); if (k * (0.4 + 0.6 * w.z) > h) { h = k * (0.4 + 0.6 * w.z); c = 0.25 + 0.75 * w.z; } } float f = fbm(u, ivec2(5), 5, 5); return vec3(h * 1.6 + f * 0.5, c * (0.35 + 0.75 * h) * (0.6 + 0.8 * f), h); }
      if (uL == 8) { vec3 a = wo(u, ivec2(4), 131); return vec3(0.0, (a.y - a.x) * 4.0, a.z); } // трещины: расстояние до края ячейки — линия остаётся резкой при любом увеличении
      // общий шум: R — крупные разводы, GB — наклон ряби, A — пятна погуще
      float a = fbm(u, ivec2(3), 7, 200), b = fbm(u + 0.37, ivec2(5), 6, 220); return vec3(a * 2.2, smoothstep(0.25, 0.75, a), smoothstep(0.28, 0.72, b)); }
    void main() { float e = 1.0 / 512.0; vec3 c = S(vUv); float hx = S(vUv + vec2(e, 0.0)).x - S(vUv - vec2(e, 0.0)).x, hy = S(vUv + vec2(0.0, e)).x - S(vUv - vec2(0.0, e)).x; float k = uL == 7 ? 7.0 : uL == 5 ? 2.2 : uL == 4 ? 7.0 : uL == 6 ? 0.8 : uL == 3 ? 1.6 : uL == 0 ? 0.62 : 2.0; vec2 n = -vec2(hx, hy) * k;
      n /= sqrt(1.0 + dot(n, n)); gl_FragColor = vec4(clamp(c.y, 0.0, 1.0), n * 0.5 + 0.5, clamp(c.z, 0.0, 1.0)); }`;
  const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsMesh = new THREE.Mesh(tri); fsMesh.frustumCulled = false;
  const fsScene = new THREE.Scene(); fsScene.add(fsMesh);
  let ren = null;
  const quad = (m, rt, layer) => { fsMesh.material = m; ren.setRenderTarget(rt || null, layer); ren.render(fsScene, fsCam); };
  const pass = (frag, uniforms, extra) => new THREE.ShaderMaterial(Object.assign({ uniforms, vertexShader: VS, fragmentShader: frag, depthTest: false, depthWrite: false }, extra || {}));
  function makeDetail() {
    const n = 512, rt = new THREE.WebGLArrayRenderTarget(n, n, 9); rt.texture.format = THREE.RGBAFormat; rt.texture.type = THREE.UnsignedByteType; rt.depthBuffer = false; rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; rt.texture.magFilter = THREE.LinearFilter; rt.texture.minFilter = THREE.LinearFilter; rt.texture.generateMipmaps = false; rt.texture.anisotropy = Math.min(8, ren.capabilities.getMaxAnisotropy());
    const m = pass(DET, { uL: { value: 0 } }); for (let i = 0; i < 9; i++) { m.uniforms.uL.value = i; m.uniformsNeedUpdate = true; quad(m, rt, i); } ren.setRenderTarget(null); m.dispose();
    // ступени уменьшения для слоёв three r149 сам не строит
    const gl = ren.getContext(), t = ren.properties.get(rt.texture).__webglTexture; gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); ren.resetState(); C.detRT = rt; u.uDet.value = rt.texture;
  }

  /* ---------- проходы после отрисовки мира ---------- */
  const HEAD = `precision highp float; varying vec2 vUv; ${C.glslCodec}
    uniform sampler2D tDepth; uniform vec4 uProj; uniform vec4 uBend; uniform vec2 uPx; uniform mat4 uCamW; uniform vec3 uCamP; // uProj: tan по x и y, near, far
    uniform vec2 uFull; vec2 sn(vec2 q) { return (floor(q * uFull) + 0.5) / uFull; } // середина той точки, чья глубина читается
    float vz(vec2 q) { float d = texture2D(tDepth, q).r; return uProj.z * uProj.w / (uProj.w - d * (uProj.w - uProj.z)); } // расстояние вперёд, больше нуля
    vec3 vp(vec2 q, float z) { return vec3((q * 2.0 - 1.0) * uProj.xy * z, -z); }
    vec3 unb(vec3 v) { float d = max(0.0, -v.z - uBend.z); d *= d; v.y += d * uBend.x; v.x -= d * uBend.y; return v; }
    vec3 bnd(vec3 v) { float d = max(0.0, -v.z - uBend.z); d *= d; v.y -= d * uBend.x; v.x += d * uBend.y; return v; }`;
  // контактные тени: спираль из 14 точек, мелкий и крупный радиус вперемешку; рисунок поворота 4×4 потом размывается ровно квадратом 4×4
  const AO_F = HEAD + `
    void main() { vec2 uv = sn(vUv); float z = vz(uv); if (z > 170.0) { gl_FragColor = vec4(1.0, 0.0, 1.0, 1.0); return; } vec3 P = vp(uv, z);
      vec2 e = 2.0 / uFull; float zl = vz(uv - vec2(e.x, 0.0)), zr = vz(uv + vec2(e.x, 0.0)), zd = vz(uv - vec2(0.0, e.y)), zu = vz(uv + vec2(0.0, e.y));
      vec3 dx = abs(zl - z) < abs(zr - z) ? P - vp(uv - vec2(e.x, 0.0), zl) : vp(uv + vec2(e.x, 0.0), zr) - P, dy = abs(zd - z) < abs(zu - z) ? P - vp(uv - vec2(0.0, e.y), zd) : vp(uv + vec2(0.0, e.y), zu) - P; vec3 N = normalize(cross(dx, dy));
      ivec2 f = ivec2(gl_FragCoord.xy) & 3; float a = float((f.x * 5 + f.y * 11 + f.x * f.y * 3) & 15) / 16.0 * 6.2831853, s = 0.0, wS = 0.0; float px = 0.5 / uProj.x / z / uPx.x; // точек на метр
      for (int i = 0; i < 14; i++) { float big = (i & 1) == 0 ? 1.0 : 0.0, R = mix(0.42, 2.1, big), t = (float(i / 2) + 0.6) / 7.0, r = min(R * px, 90.0) * t; a += 2.39996; vec2 q = sn(uv + vec2(cos(a), sin(a)) * max(r, 1.5) * uPx); if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) continue;
        vec3 v = vp(q, vz(q)) - P; float vv = dot(v, v), vn = dot(v, N) - 0.012 - z * 0.0016; float k = max(1.0 - vv / (R * R), 0.0); s += k * k * max(vn / sqrt(vv + 1.0e-4), 0.0) * mix(1.15, 1.0, big); wS += 1.0; }
      float ao = clamp(1.0 - s / max(wS, 1.0) * 2.7, 0.0, 1.0); ao = mix(ao, 1.0, smoothstep(90.0, 170.0, z)); float zz = clamp(z / 170.0, 0.0, 1.0) * 255.0; gl_FragColor = vec4(ao, floor(zz) / 255.0, fract(zz), 1.0); }`;
  const AOB_F = `precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPx; void main() { vec4 c = texture2D(tA, vUv); float z = c.g + c.b / 255.0, s = 0.0, w = 0.0; for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec4 q = texture2D(tA, vUv + (vec2(x, y) - 1.0) * uPx); float k = max(0.01, 1.0 - smoothstep(1.0, 2.5, abs(q.g + q.b / 255.0 - z) / (0.003 + z * 0.02))); s += q.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, c.b, 1.0); }`;
  // лучи в воздухе: шаги от камеры до поверхности, в каждой точке спрашиваем карту теней — видно ли оттуда солнце
  const VOL_F = HEAD + `
    #include <packing>
    uniform sampler2D tS0; uniform sampler2D tS1; uniform mat4 uM0; uniform mat4 uM1; uniform vec3 uSunW; uniform vec4 uV; // uV: плотность, спад с высотой, дальность, сила
    float lit(vec3 w) { vec3 q = (uM0 * vec4(w, 1.0)).xyz; vec2 e = abs(q.xy - 0.5); if (max(e.x, e.y) < 0.49 && q.z < 1.0) return step(q.z - 0.002, unpackRGBAToDepth(texture2D(tS0, q.xy)));
      q = (uM1 * vec4(w, 1.0)).xyz; e = abs(q.xy - 0.5); if (max(e.x, e.y) < 0.495 && q.z < 1.0) return step(q.z - 0.003, unpackRGBAToDepth(texture2D(tS1, q.xy))); return 1.0; }
    void main() { float z = min(vz(vUv), uV.z); vec3 P = (uCamW * vec4(unb(vp(vUv, z)), 0.0)).xyz; float d = length(P); vec3 r = P / d; ivec2 f = ivec2(gl_FragCoord.xy) & 3; float j = float((f.x * 5 + f.y * 11 + f.x * f.y * 3) & 15) / 16.0;
      const int N = 18; float s = 0.0, tr = 1.0, p = 0.0; for (int i = 0; i < N; i++) { float t = (float(i) + j) / float(N); t = t * t * d; float dt = t - p; p = t; vec3 w = uCamP + r * t; float dn = uV.x * exp(-max(w.y, 0.0) * uV.y); float k = 1.0 - exp(-dn * dt); s += tr * k * lit(w); tr *= 1.0 - k; }
      float zz = clamp(vz(vUv) / 170.0, 0.0, 1.0) * 255.0; gl_FragColor = vec4(sqrt(clamp(s, 0.0, 1.0)), floor(zz) / 255.0, fract(zz), 1.0); }`;
  const DOWN_F = `precision highp float; varying vec2 vUv; ${C.glslCodec} uniform sampler2D tA; uniform vec2 uPx; uniform float uK;
    vec3 g(float x, float y) { return cDecP(texture2D(tA, vUv + vec2(x, y) * uPx).rgb); }
    void main() { vec3 c = g(0.0, 0.0) * 0.125 + (g(-1.0, -1.0) + g(1.0, -1.0) + g(-1.0, 1.0) + g(1.0, 1.0)) * 0.125 + (g(-2.0, 0.0) + g(2.0, 0.0) + g(0.0, -2.0) + g(0.0, 2.0)) * 0.0625 + (g(-2.0, -2.0) + g(2.0, -2.0) + g(-2.0, 2.0) + g(2.0, 2.0)) * 0.03125; float l = max(max(c.r, c.g), c.b); c *= mix(1.0, min(1.0, 14.0 / max(l, 1.0e-4)), uK); gl_FragColor = vec4(cEnc(c), 1.0); }`;
  const UP_F = `precision highp float; varying vec2 vUv; ${C.glslCodec} uniform sampler2D tA; uniform sampler2D tB; uniform vec2 uPx; uniform float uK;
    vec3 g(float x, float y) { return cDecP(texture2D(tA, vUv + vec2(x, y) * uPx).rgb); }
    void main() { vec3 c = g(0.0, 0.0) * 0.25 + (g(-1.0, 0.0) + g(1.0, 0.0) + g(0.0, -1.0) + g(0.0, 1.0)) * 0.125 + (g(-1.0, -1.0) + g(1.0, -1.0) + g(-1.0, 1.0) + g(1.0, 1.0)) * 0.0625; gl_FragColor = vec4(cEnc(mix(cDecP(texture2D(tB, vUv).rgb), c, uK)), 1.0); }`;
  // отражения: луч от зеркального места идёт по глубине кадра; если вышел за край или ничего не встретил — остаётся небо, оно уже в материале
  const SSR_F = HEAD + `
    uniform sampler2D tC; uniform sampler2D tB0; uniform sampler2D tB1; uniform mat4 uView; uniform float uTime; uniform vec4 uRip;
    float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main() { vec2 uv = sn(vUv); float rf = clamp(1.0 - 2.0 * texture2D(tC, uv).a, 0.0, 1.0), z = vz(uv); gl_FragColor = vec4(0.0); if (rf < 0.03 || z > 230.0) return;
      vec3 V = unb(vp(uv, z)), W = (uCamW * vec4(V, 0.0)).xyz, r0 = normalize(W); vec2 g = (uCamP + W).xz; float t1 = uTime * uRip.y; vec2 n2 = vec2(sin(g.x * 1.9 + g.y * 0.7 + t1) + sin(g.x * -1.1 + g.y * 2.3 + t1 * 1.3), sin(g.y * 2.1 - g.x * 0.6 + t1 * 0.9) + sin(g.y * 1.3 + g.x * 1.7 - t1 * 1.1)) * uRip.x * (W.y < -4.4 ? 6.0 : 1.0);
      float j = hash(gl_FragCoord.xy), j2 = hash(gl_FragCoord.yx + 17.0); n2 += vec2(j - 0.5, j2 - 0.5) * (1.0 - rf) * 0.05; vec3 N = normalize(vec3(n2.x, 1.0, n2.y)), R = reflect(r0, N); if (R.y < 0.02) { R.y = 0.02; R = normalize(R); }
      float t = 0.04 + 0.015 * z, st = 0.10 + 0.045 * z, hit = 0.0, pt = 0.0; vec2 hu = uv; vec3 w0 = uCamP + W;
      for (int i = 0; i < 24; i++) { pt = t; t += st * (0.6 + 0.8 * j); j = fract(j + 0.618); st *= 1.22; vec3 v = bnd((uView * vec4(w0 + R * t, 1.0)).xyz); if (v.z > -0.4) break; vec2 p = vec2(v.x / uProj.x, v.y / uProj.y) / -v.z * 0.5 + 0.5; if (p.x < 0.0 || p.x > 1.0 || p.y > 1.0 || p.y < 0.0) break; float sz = vz(p); if (sz > 500.0) continue; float dz = -v.z - sz;
        if (dz > 0.0 && dz < st * 1.6 + 0.25) { float lo = pt, hi = t; for (int k = 0; k < 5; k++) { float m = (lo + hi) * 0.5; vec3 vm = bnd((uView * vec4(w0 + R * m, 1.0)).xyz); vec2 pm = vec2(vm.x / uProj.x, vm.y / uProj.y) / -vm.z * 0.5 + 0.5; if (-vm.z - vz(pm) > 0.0) { hi = m; hu = pm; } else lo = m; } vec2 e = abs(hu - 0.5) * 2.0; hit = (1.0 - smoothstep(0.80, 1.0, e.x)) * (1.0 - smoothstep(0.86, 1.0, e.y)); t = hi; break; } }
      if (hit <= 0.0) return; hu = clamp(hu, 0.002, 0.998); gl_FragColor = vec4(cEnc(mix(cDecP(texture2D(tB0, hu).rgb), cDecP(texture2D(tB1, hu).rgb), clamp((1.0 - rf) * 1.2 + t * 0.02, 0.0, 1.0))), hit); }`;
  const SSRB_F = `precision highp float; varying vec2 vUv; ${C.glslCodec} uniform sampler2D tA; uniform sampler2D tC; uniform vec2 uPx; uniform vec2 uDir;
    void main() { float rf = clamp(1.0 - 2.0 * texture2D(tC, vUv).a, 0.0, 1.0); if (rf < 0.03) { gl_FragColor = vec4(0.0); return; } vec3 c = vec3(0.0); float a = 0.0, w = 0.0; vec2 d = uDir * uPx * mix(3.2, 0.7, rf * rf); for (int i = -4; i <= 4; i++) { float k = exp(-float(i * i) * 0.11); vec4 s = texture2D(tA, vUv + d * float(i)); c += cDecP(s.rgb) * s.a * k; a += s.a * k; w += k; } gl_FragColor = vec4(cEnc(c / max(a, 1.0e-3)), a / w); }`;
  // сборка кадра
  const FIN_F = HEAD + `
    uniform sampler2D tC; uniform sampler2D tAO; uniform sampler2D tVol; uniform sampler2D tR; uniform sampler2D tBl; uniform sampler2D uPan; uniform mat4 uView; uniform mat4 uPrj; uniform float uTime;
    uniform vec4 uGr; uniform vec3 uGrS; uniform vec3 uGrH; uniform vec4 uOn; uniform vec4 uLens; uniform vec3 uVolC; uniform vec4 uVolP; uniform vec3 uSunW; uniform vec2 uHalf; uniform vec2 uQuart; uniform vec4 uRip; uniform sampler2D tD1; uniform vec3 uDof; // uDof: сила, откуда и докуда размывать дальний план (только заставка); uOn: тени, отражения, лучи, свечение; uLens: виньетка, зерно, кайма, размытие скорости
    ${C.glslTone}
    vec3 pan(vec3 d, float l) { return cDecP(textureLod(uPan, cOct(d), l).rgb); }
    // четыре соседние точки огрублённой картинки, ближе по глубине — важнее: край предмета не расплывается
    float half4(sampler2D m, vec2 uv, vec2 px, float zz) { float w = 0.0, a = 0.0; vec2 h = uv / px - 0.5, f = fract(h), b = (floor(h) + 0.5) * px; for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1); vec4 t = texture2D(m, b + o * px); float k = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) + 0.02; k *= max(0.004, 1.0 - abs(t.g + t.b / 255.0 - zz) / (0.003 + zz * 0.03)); a += t.r * k; w += k; } return a / w; }
    void main() {
      vec2 uv = vUv; float z = vz(uv); vec4 s = texture2D(tC, uv); vec3 c = cDecP(s.rgb);
      vec2 q = uv - 0.5; float rr = dot(q, q);
      if (uLens.w > 0.0) { float k = uLens.w * smoothstep(0.03, 0.30, rr) * smoothstep(5.0, 9.0, z); if (k > 0.002) { vec3 a = c; for (int i = 1; i < 6; i++) a += cDecP(texture2D(tC, uv - (uv - vec2(0.5, 0.62)) * k * float(i) * 0.03).rgb); c = a / 6.0; } } // скорость: края кадра тянутся к точке схода
      if (uLens.z > 0.0) { vec2 o = q * rr * uLens.z; c.r = cDecP(texture2D(tC, uv + o).rgb).r; c.b = cDecP(texture2D(tC, uv - o).rgb).b; }
      if (uOn.x > 0.0) { // тени в углах и под предметами: собираем половинное разрешение по глубине, на солнце слабее
        float zz = clamp(z / 170.0, 0.0, 1.0), a = half4(tAO, uv, uHalf, zz); float l = max(max(c.r, c.g), c.b); a = mix(a, sqrt(a), smoothstep(0.35, 1.4, l)); a = mix(1.0, a, uOn.x); c *= mix(vec3(a), pow(vec3(a), vec3(0.86, 0.94, 1.0)), 0.7); }
      float rf = clamp(1.0 - 2.0 * s.a, 0.0, 1.0); if (uOn.y > 0.0 && rf > 0.03 && z < 230.0) { // отражения: сам луч посчитан в SSR_F, здесь — сколько его видно под этим углом
        vec4 h = texture2D(tR, uv); float hit = h.a; vec3 W = (uCamW * vec4(unb(vp(uv, z)), 0.0)).xyz, r0 = normalize(W); float cs = clamp(-r0.y, 0.0, 1.0), F = 0.025 + 0.975 * pow(1.0 - cs, 5.0); F *= mix(0.55, 1.0, rf); vec3 R = vec3(r0.x, max(-r0.y, 0.03), r0.z);
        vec3 sk = pan(normalize(R), 1.0 + 2.2 * (1.0 - rf)); c += (cDecP(h.rgb) - sk) * hit * F * rf * uOn.y; c = max(c, vec3(0.0)); }
      vec3 dr = normalize((uCamW * vec4(vp(uv, 1.0), 0.0)).xyz);
      if (uOn.z > 0.0) { float mu = dot(dr, uSunW), g = uVolP.x, ph = (1.0 - g * g) / (12.566 * pow(max(1.0 + g * g - 2.0 * g * mu, 1.0e-3), 1.5)) + uVolP.y; float v = half4(tVol, uv, uQuart, clamp(z / 170.0, 0.0, 1.0)); c += uVolC * v * v * ph * uOn.z; }
      if (uDof.x > 0.0) { float k = uDof.x * smoothstep(uDof.y, uDof.z, z); if (k > 0.01) { // портретная линза: герой и вывеска резкие, даль мягкая; точки ближе фокуса в размытие не берём
        vec3 a = vec3(0.0); float w = 0.0; for (int i = 0; i < 12; i++) { float t = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 12.0) * 3.4; vec2 q2 = uv + vec2(cos(t), sin(t)) * r * uQuart * k; float s2 = smoothstep(uDof.y * 0.8, uDof.y * 1.3, vz(q2)) + 0.002; a += cDecP(texture2D(tD1, q2).rgb) * s2; w += s2; } c = mix(c, a / w, min(1.0, k * 1.6)); } }
      if (uOn.w > 0.0) c = mix(c, cDecP(texture2D(tBl, uv).rgb), uOn.w);
      c *= 1.0 - uLens.x * smoothstep(0.10, 0.62, rr);
      vec3 o = cTone(c); float gn = fract(sin(dot(gl_FragCoord.xy + fract(uTime * 7.0) * 61.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; o += gn * uLens.y * (1.0 - 0.5 * o.g); gl_FragColor = vec4(o, 1.0); }`;
  // небо: окно впереди в полном качестве, по краям — панорама; рисуется после непрозрачного, только там, где пусто
  const SKY_V = 'varying vec3 vD; uniform mat4 uCamW; uniform vec4 uProj; void main() { vD = (uCamW * vec4(position.xy * uProj.xy, -1.0, 0.0)).xyz; gl_Position = vec4(position.xy, 1.0, 1.0); }';
  const SKY_F = `precision highp float; varying vec3 vD; ${C.glslCodec} uniform sampler2D tW; uniform sampler2D uPan; uniform vec4 uWin; uniform vec3 uSunW; uniform vec4 uSunD; uniform vec3 uTint; uniform float uFly; uniform vec4 uFrame; uniform vec4 uGr; uniform vec3 uGrS; uniform vec3 uGrH; ${C.glslTone}
    void main() { vec3 d = normalize(vD); float az = atan(d.x, -d.z), el = asin(d.y); vec2 q = vec2((az + uWin.x) / (2.0 * uWin.x), (el - uWin.y) / (uWin.z - uWin.y)); float k = uWin.w * smoothstep(0.0, 0.06, q.x) * smoothstep(1.0, 0.94, q.x) * smoothstep(1.0, 0.92, q.y);
      vec3 c = cDecP(textureLod(uPan, cOct(vec3(d.x, max(d.y, 0.035), d.z)), 0.6).rgb); if (k > 0.0) { q.y = clamp(q.y, 0.075, 1.0); c = mix(c, cDecP(textureLod(tW, q, 0.0).rgb) * uTint, k); } if (uFly > 0.0 && d.y < 0.05) { vec2 qm = vec2((az * 0.8 + uWin.x) / (2.0 * uWin.x), clamp((-el * 0.55 + 0.05 - uWin.y) / (uWin.z - uWin.y), 0.12, 0.98)); vec3 cm = mix(c, cDecP(textureLod(tW, vec2(fract(qm.x), qm.y), 0.0).rgb), uWin.w); c = mix(c, cm * 0.8 + 0.12, uFly * smoothstep(0.05, -0.10, d.y)); } float hz = smoothstep(0.075, 0.0, d.y) * (1.0 - uFly * step(d.y, 0.0)); c = mix(c, cDecP(textureLod(uPan, cOct(normalize(vec3(d.x, 0.035, d.z))), 1.7).rgb), hz * 0.85);
      float m = dot(d, uSunW); c += uSunD.rgb * (smoothstep(0.99990, 0.99996, m) * uSunD.w + pow(max(m, 0.0), 900.0) * 0.35 + pow(max(m, 0.0), 90.0) * 0.05); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.004; gl_FragColor = vec4(uFrame.x > 0.5 ? cTone(c) : cEnc(c), 1.0); }`;

  const T = {}, P = {}; let W = 0, H = 0, skyMesh = null, winTex = null, on = { ao: 1, ssr: 1, vol: 1, bloom: 1 }, level = 0; C.T = T; C.P = P;
  const rt = (w, h, o) => { const t = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), Object.assign({ minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }, o || {})); return t; };
  C.init = function (renderer) {
    renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(() => { try { makeDetail(); } catch (e) { /* соберётся при следующем старте */ } }, 0));
    ren = renderer; C.load(); if (D.Flora) D.Flora.load(); makeDetail();
    T.scene = rt(4, 4, { depthBuffer: true, samples: 4 }); T.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); T.scene.depthTexture.minFilter = T.scene.depthTexture.magFilter = THREE.NearestFilter;
    for (const k of ['ao', 'aob', 'ref', 'ref2', 'vol', 'volb', 'd0', 'd1', 'd2', 'd3', 'd4', 'u3', 'u2', 'u1', 'u0']) T[k] = rt(4, 4);
    const g = C.g = { uFull: U(new V2(1, 1)), tDepth: U(T.scene.depthTexture), uProj: U(new V4()), uBend: U(new V4()), uCamW: U(new THREE.Matrix4()), uCamP: U(new V3()), uView: U(new THREE.Matrix4()), uPrj: U(new THREE.Matrix4()) };
    const head = () => ({ tDepth: g.tDepth, uProj: g.uProj, uBend: g.uBend, uCamW: g.uCamW, uCamP: g.uCamP, uFull: g.uFull, uPx: U(new V2()) });
    P.ao = pass(AO_F, head()); P.aob = pass(AOB_F, { tA: U(T.ao.texture), uPx: U(new V2()) }); P.volb = pass(AOB_F, { tA: U(T.vol.texture), uPx: U(new V2()) });
    P.vol = pass(VOL_F, Object.assign(head(), { tS0: U(null), tS1: U(null), uM0: U(new THREE.Matrix4()), uM1: U(new THREE.Matrix4()), uSunW: u.uSunW, uV: U(new V4(0.012, 0.12, 90, 1)) }));
    P.down = pass(DOWN_F, { tA: U(null), uPx: U(new V2()), uK: U(0) }); P.up = pass(UP_F, { tA: U(null), tB: U(null), uPx: U(new V2()), uK: U(0.5) });
    P.ssr = pass(SSR_F, Object.assign(head(), { tC: U(T.scene.texture), tB0: U(T.d0.texture), tB1: U(T.d1.texture), uView: g.uView, uTime: u.uTime, uRip: U(new V4(0.006, 1.4, 1, 0)) })); P.ssrb = pass(SSRB_F, { tA: U(T.ref.texture), tC: U(T.scene.texture), uPx: U(new V2()), uDir: U(new V2(0, 2.4)) });
    P.fin = pass(FIN_F, Object.assign(head(), { tC: U(T.scene.texture), tAO: U(T.aob.texture), tVol: U(T.volb.texture), tR: U(T.ref2.texture), tBl: U(T.u0.texture), uPan: u.uPan, uView: g.uView, uPrj: g.uPrj, uTime: u.uTime, uGr: u.uGr, uGrS: u.uGrS, uGrH: u.uGrH, uOn: U(new V4(1, 1, 1, 0.1)), uLens: U(new V4(0.26, 0.026, 0, 0)), uVolC: U(new V3()), uVolP: U(new V4(0.6, 0.02, 0, 0)), uSunW: u.uSunW, uHalf: U(new V2()), uQuart: U(new V2()), uRip: U(new V4(0.006, 1.4, 1, 0)), tD1: U(T.d0.texture), uDof: C.dof = U(new V3(0, 26, 90)) }));
    const wt = winTex = new THREE.Texture(); wt.minFilter = wt.magFilter = THREE.LinearFilter; wt.generateMipmaps = false;
    P.sky = new THREE.ShaderMaterial({ uniforms: { tW: U(wt), uPan: u.uPan, uWin: U(new V4(1, 0, 1, 0)), uSunW: u.uSunW, uSunD: U(new V4(3, 2.6, 2, 30)), uTint: U(new V3(1, 1, 1)), uFly: U(0), uFrame: u.uFrame, uGr: u.uGr, uGrS: u.uGrS, uGrH: u.uGrH, uCamW: g.uCamW, uProj: g.uProj }, vertexShader: SKY_V, fragmentShader: SKY_F, depthWrite: false, depthTest: true, depthFunc: THREE.LessEqualDepth });
    C.check();
  };
  /* проба холста: рисуем клетку известного цвета и глубины и читаем обратно. Не сошлась глубина — без контактных теней, отражений и лучей;
     не сошёлся цвет — рисуем сразу на экран той же плёнкой. Игра при этом идёт в любом случае. */
  C.check = function () {
    try {
      const a = rt(8, 8, { depthBuffer: true, samples: 4 }), b = rt(8, 8); a.depthTexture = new THREE.DepthTexture(8, 8, THREE.UnsignedIntType); a.depthTexture.minFilter = a.depthTexture.magFilter = THREE.NearestFilter;
      const m1 = new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.25, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.5, 0.25, 0.75, 1.0); }' }), m2 = pass('precision highp float; varying vec2 vUv; uniform sampler2D tC; uniform sampler2D tD; void main() { gl_FragColor = vec4(texture2D(tD, vUv).r, texture2D(tC, vUv).rg, 1.0); }', { tC: U(a.texture), tD: U(a.depthTexture) }), q = new Uint8Array(4);
      quad(m1, a); quad(m2, b); ren.readRenderTargetPixels(b, 3, 3, 1, 1, q); ren.setRenderTarget(null); a.dispose(); a.depthTexture.dispose(); b.dispose(); m1.dispose(); m2.dispose();
      C.noDepth = Math.abs(q[0] - 159) > 6; C.plain = Math.abs(q[1] - 128) > 6 || Math.abs(q[2] - 64) > 6; C.probe = [q[0], q[1], q[2]];
    } catch (e) { C.plain = true; C.probe = String(e).slice(0, 80); }
  };
  C.addSky = function (scene) { if (!skyMesh) { skyMesh = new THREE.Mesh(tri, P.sky); skyMesh.frustumCulled = false; skyMesh.renderOrder = 60; } scene.add(skyMesh); };
  C.resize = function (w, h) {
    w = Math.round(w); h = Math.round(h); if (!ren || (w === W && h === H)) return; W = w; H = h; T.scene.setSize(w, h); const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2); T.ao.setSize(hw, hh); T.aob.setSize(hw, hh); T.ref.setSize(hw, hh); T.ref2.setSize(hw, hh); T.vol.setSize(Math.ceil(hw / 2), Math.ceil(hh / 2)); T.volb.setSize(Math.ceil(hw / 2), Math.ceil(hh / 2)); P.volb.uniforms.uPx.value.set(1 / T.vol.width, 1 / T.vol.height);
    let a = hw, b = hh; for (const k of ['d0', 'd1', 'd2', 'd3', 'd4']) { T[k].setSize(a, b); a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); } for (const i of [0, 1, 2, 3]) T['u' + i].setSize(T['d' + i].width, T['d' + i].height);
    C.g.uFull.value.set(w, h); P.fin.uniforms.uPx.value.set(1 / w, 1 / h); P.fin.uniforms.uHalf.value.set(1 / hw, 1 / hh); P.fin.uniforms.uQuart.value.set(1 / T.vol.width, 1 / T.vol.height); P.ao.uniforms.uPx.value.set(1 / hw, 1 / hh); P.aob.uniforms.uPx.value.set(1 / hw, 1 / hh); P.vol.uniforms.uPx.value.set(4 / w, 4 / h); P.ssr.uniforms.uPx.value.set(1 / hw, 1 / hh); P.ssrb.uniforms.uPx.value.set(1 / hw, 1 / hh);
  };

  /* ---------- свет по трассам ---------- */
  // sunK — сила солнца, sky — сила неба, ground — цвет земли для отсвета, walls — стены по бокам [высота слева, справа в градусах, цвет, огни],
  // haze — [плотность, спад], vol — [плотность лучей, спад, дальность, сила, вытянутость], wet — мокрый асфальт, grade — [выдержка, насыщенность, контраст], tone — [тень, свет]
  Object.assign(RIG, {
    moscow: { sunK: 1.15, sky: 1.1, ground: [0.16, 0.14, 0.125], walls: [34, 0, [0.42, 0.34, 0.27]], haze: [0.0002, 0.03], vol: [0.006, 0.10, 95, 0.40, 0.62], wet: 0.30, water: 1, grade: [1.08, 1.15, 1.2], tone: [[-0.004, 0.0, 0.016], [0.018, 0.006, -0.014]] },
    forest: { sunK: 0.95, sky: 1.0, skyTint: [0.86, 1.0, 1.30], ground: [0.72, 0.76, 0.82], walls: [30, 30, [0.10, 0.13, 0.12]], haze: [0.0022, 0.05], vol: [0.018, 0.09, 95, 1.15, 0.66], wet: 0, water: 1, fill: 0.5, grade: [1.18, 1.12, 1.16], tone: [[-0.006, 0.0, 0.022], [0.02, 0.008, -0.014]] },
    sadovoe: { sun: [0.20, 0.26, 0.42], az: 24, el: 42, sky: 0.8, ground: [0.10, 0.08, 0.07], walls: [46, 44, [0.18, 0.12, 0.13], [0.34, 0.19, 0.08]], haze: [0.0024, 0.03], vol: [0.006, 0.12, 80, 0.6, 0.5], wet: 0.92, disc: 0, fill: 0.8, bloom: 0.12, grade: [1.5, 1.16, 1.14], tone: [[-0.004, 0.0, 0.022], [0.02, 0.006, -0.012]] },
    gory: { sunK: 1.25, sky: 1.15, ground: [0.17, 0.13, 0.08], walls: [22, 4, [0.32, 0.2, 0.07]], haze: [0.0006, 0.03], vol: [0.008, 0.09, 95, 0.4, 0.62], wet: 0.10, water: 1, grade: [1.14, 1.2, 1.2], tone: [[-0.004, 0.0, 0.014], [0.014, 0.006, -0.010]] },
    boston: { sunK: 1.25, sky: 1.15, ground: [0.15, 0.15, 0.12], walls: [20, 20, [0.26, 0.24, 0.17]], haze: [0.0005, 0.03], vol: [0.006, 0.09, 95, 0.3, 0.6], wet: 0.06, water: 1, grade: [1.16, 1.2, 1.2], tone: [[-0.004, 0.0, 0.012], [0.010, 0.005, -0.006]] },
    moon: { sun: [5.2, 5.0, 4.75], az: 50, el: 21, sky: 0.0, amb: [0.055, 0.060, 0.072], ground: [0.16, 0.155, 0.15], haze: [0, 0.03], vol: [0, 0.1, 60, 0, 0.6], wet: 0, disc: 60, grade: [1.25, 1.08, 1.16], tone: [[0, 0, 0.008], [0, 0, 0]] }
  });
  const tv = new V3();
  // раз в кадр: трасса, камера; late — ход дня к финишу 0…1
  C.frame = function (route, camera, time, late) {
    const s = sky[route], ready = !!(s && s.pan.complete && s.pan.naturalWidth), key = route + (ready ? 1 : 0); if (key !== curKey) { curKey = key; buildLight(route); C.applyRig(route); }
    u.uTime.value = time; const g = C.g, tY = Math.tan(camera.fov * PI / 360), pe = camera.projectionMatrix.elements; g.uProj.value.set(tY * camera.aspect, tY, camera.near, camera.far); const B = D.Fx3D.BEND; g.uBend.value.set(B.down, B.side * D.Fx3D.side, B.from, 0);
    camera.updateMatrixWorld(); g.uCamW.value.copy(camera.matrixWorld); g.uCamP.value.setFromMatrixPosition(camera.matrixWorld); g.uView.value.copy(camera.matrixWorldInverse); g.uPrj.value.copy(camera.projectionMatrix); void pe;
    u.uSunV.value.copy(u.uSunW.value).transformDirection(camera.matrixWorldInverse); P.sky.uniforms.uFly.value = clamp((camera.position.y - 7) / 9, 0, 1);
  };
  C.applyRig = function (route) {
    const q = C.rig, r = q.r, f = P.fin.uniforms, sk = sky[route]; u.uSunW.value.copy(q.sun); u.uSunE.value.set(q.E[0], q.E[1], q.E[2]); u.uFrame.value.z = Math.max(0.25, q.lit); u.uFrame.value.w = r.wet; u.uHaze.value.set(0, 0, r.haze[0], r.haze[1]);
    u.uGr.value.set(r.grade[0], r.grade[1], r.grade[2], 0); u.uGrS.value.fromArray(r.tone[0]); u.uGrH.value.fromArray(r.tone[1]); P.vol.uniforms.uV.value.set(r.vol[0], r.vol[1], r.vol[2], 1); f.uVolC.value.set(q.E[0], q.E[1], q.E[2]).multiplyScalar(r.vol[3]); f.uVolP.value.set(r.vol[4], 0.02, 0, 0); on.volK = r.vol[3] > 0 ? 1 : 0; on.wet = r.wet > 0.03 || r.water ? 1 : 0;
    const J = G.DUSTY_SKY, w = P.sky.uniforms; if (sk && sk.win.complete && sk.win.naturalWidth) { winTex.image = sk.win; winTex.needsUpdate = true; const a = J.r._; w.uWin.value.set(a.az * PI / 180, a.el[0] * PI / 180, a.el[1] * PI / 180, 1); } else w.uWin.value.w = 0; w.uTint.value.setScalar(r.sky != null ? r.sky : 1); w.uSunD.value.set(q.E[0], q.E[1], q.E[2], r.disc != null ? r.disc : 26); D.Fx3D && (D.Fx3D.cineReady = true);
  };
  C._again = () => { curKey = ''; }; // пересчитать свет после правки C.RIG — для подбора
  C.sunDir = () => (C.rig ? C.rig.sun : null);
  // ступени (render3d.js, QL): 0 — всё; 1 — мягче разрешение; 2 — без лучей; 3 — без отражений по кадру, остаётся небо; 4 — без контактных теней
  C.on = on; // для проверок
  C.setLevel = function (l) { level = l; on.ao = l < 4 ? 1 : 0; on.ssr = l < 3 ? 1 : 0; on.vol = l < 2 ? 1 : 0; };
  C.plain = false; // без холстов: сразу на экран (если телефон не умеет холст с глубиной)
  C.lens = { speed: 0 };
  // шейдеры проходов заказываем заранее, вместе с остальными (render3d.js, R.load): собираются параллельно, а не по одному на первом кадре. Список дел — по одному за кадр
  C.jobs = () => (C.plain ? [] : Object.keys(P).filter((k) => P[k] && P[k].isMaterial && k !== 'sky').map((k) => () => { fsMesh.material = P[k]; ren.setRenderTarget(k === 'fin' ? null : T.scene); ren.compile(fsScene, fsCam); }));
  C.target = () => (C.plain ? null : T.scene); // холст сцены: от него зависит, какой шейдер соберёт three.js
  C.render = function (scene, camera, sun, far) {
    const gl = ren; if (C.plain) { u.uFrame.value.x = 1; gl.setRenderTarget(null); gl.render(scene, camera); return; }
    u.uFrame.value.x = 0; const au = gl.autoClear; gl.setRenderTarget(T.scene); gl.autoClear = true; gl.render(scene, camera); C.info = [gl.info.render.calls, gl.info.render.triangles]; const sa = gl.shadowMap.autoUpdate, nu = gl.shadowMap.needsUpdate; gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = false; gl.autoClear = false;
    const f = P.fin.uniforms;
    const dep = !C.noDepth; if (on.ao && dep) { quad(P.ao, T.ao); quad(P.aob, T.aob); }
    const vol = dep && on.vol && on.volK && sun && sun.shadow.map; if (vol) { const v = P.vol.uniforms; v.tS0.value = sun.shadow.map.texture; v.uM0.value.copy(sun.shadow.matrix); if (far && far.shadow.map) { v.tS1.value = far.shadow.map.texture; v.uM1.value.copy(far.shadow.matrix); } else { v.tS1.value = v.tS0.value; v.uM1.value.copy(v.uM0.value); } quad(P.vol, T.vol); quad(P.volb, T.volb); }
    // свечение: уменьшаем пять раз и собираем обратно
    const dn = P.down.uniforms, up = P.up.uniforms; let src = T.scene; for (const k of ['d0', 'd1', 'd2', 'd3', 'd4']) { dn.tA.value = src.texture; dn.uPx.value.set(1 / src.width, 1 / src.height); dn.uK.value = k === 'd0' ? 1 : 0; quad(P.down, T[k]); src = T[k]; }
    let a = T.d4; for (const i of [3, 2, 1, 0]) { up.tA.value = a.texture; up.tB.value = T['d' + i].texture; up.uPx.value.set(1 / a.width, 1 / a.height); up.uK.value = [0.62, 0.62, 0.6, 0.55][i]; quad(P.up, T['u' + i]); a = T['u' + i]; }
    const ssr = dep && on.ssr && on.wet; if (ssr) { quad(P.ssr, T.ref); quad(P.ssrb, T.ref2); }
    f.uOn.value.set(on.ao && dep ? 1 : 0, ssr ? 1 : 0, vol ? 1 : 0, C.rig.r.bloom || 0.085); f.uLens.value.w = C.lens.speed; quad(P.fin, null); gl.setRenderTarget(null); gl.autoClear = au; gl.shadowMap.autoUpdate = sa; gl.shadowMap.needsUpdate = nu;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
