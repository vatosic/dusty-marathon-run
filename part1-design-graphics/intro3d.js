/* Часть 1 · Дизайн и графика — заставка «Пыльный бегун» (Three.js / WebGL2)
   Уровень — «шарманка» заказчика (Lusion, Active Theory, Igloo…): ночная мокрая трасса-зеркало, герой собирается из пыли
   и бежит на зарево финиша, за ним шлейф пыли; над трассой — световая вывеска DUSTY / MARATHON RUN; навстречу летят
   световые арки и разметка. Постобработка: свечение, хроматическая аберрация, зерно, виньетка. Палец крутит камеру и
   сдувает пыль, тап — волна по асфальту. Всё на одном экране; под сцену отведена середина экрана (.intro-mid). */
(function (G) {
  'use strict';
  const D = G.DUSTY, THREE = G.THREE;
  if (!THREE || !D || !D.Render3D || !D.Render3D.supported) return;
  const R = D.Render3D, PI = Math.PI;
  const PINK = '#ff2e93', VIOLET = '#6c2bd9', LIME = '#c8ff1a';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const outExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  const col3 = (h) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
  const rnd = Math.random;

  const NOISE = `
    float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }`;
  const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  /* ---------- небо: туманность, звёзды, зарево финиша впереди ---------- */
  const SKY_FRAG = `
    uniform float uT, uSurge; uniform vec3 cPink, cViolet, cLime; varying vec3 vP;` + NOISE + `
    void main(){
      vec3 d = normalize(vP);
      float az = atan(d.x, -d.z), el = d.y;
      vec3 col = mix(vec3(0.020, 0.008, 0.045), vec3(0.004, 0.002, 0.012), smoothstep(0.0, 0.7, abs(el)));
      vec2 q = vec2(d.x * 1.9 + d.y * 0.6, d.y * 2.8 - d.z * 0.9);
      float w = fbm(q * 1.3 + vec2(uT * 0.020, -uT * 0.012));
      float n = fbm(q * 2.1 + w * 1.9 + vec2(-uT * 0.015, uT * 0.020));
      float m = smoothstep(0.38, 0.85, n) * (0.25 + 0.75 * smoothstep(-0.05, 0.5, abs(el)));
      col += mix(cViolet, cPink, smoothstep(0.3, 0.8, w)) * m * 0.70;
      col += cLime * pow(smoothstep(0.55, 0.95, n * w * 2.2), 2.0) * 0.16;
      float ahead = pow(max(cos(az), 0.0), 8.0), hz = exp(-abs(el) * 9.0);
      col += (cPink * 0.8 + cViolet * 0.6) * hz * (0.08 + 0.42 * ahead) * (1.0 + uSurge * 0.7);
      col += vec3(1.0, 0.50, 0.78) * exp(-(az * az * 30.0 + el * el * 260.0)) * (0.42 + uSurge * 0.5);
      vec2 sp = vec2(az, el) * 70.0, id = floor(sp), f = fract(sp) - 0.5; float r = h21(id);
      float st = smoothstep(0.10, 0.0, length(f + (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.7)) * step(0.90, r);
      col += st * (0.45 + 0.55 * sin(uT * (1.0 + r * 3.0) + r * 40.0)) * 0.9 * smoothstep(0.03, 0.2, abs(el));
      gl_FragColor = vec4(col, 1.0);
    }`;

  /* ---------- вывеска: буквы выезжают из-под маски по одной, по ним бежит блик, на рывке — «глитч» ---------- */
  const SIGN_FRAG = `
    uniform sampler2D tMap; uniform float uT, uReveal, uSurge, uSplit; uniform float uX[6]; uniform vec3 cPink, cViolet, cLime; varying vec2 vUv;` + NOISE + `
    void main(){
      vec2 uv = vUv;
      float big = step(uSplit, uv.y);
      float slice = step(0.72, h21(vec2(floor(uv.y * 16.0), floor(uT * 20.0)))) * uSurge;
      uv.x += slice * 0.02 * sin(uT * 90.0);
      float li = 0.0; for (int i = 1; i < 5; i++) li += step(uX[i], uv.x);
      float rv = clamp(uReveal * 2.0 - mix(0.9, li * 0.17, big), 0.0, 1.0); rv = 1.0 - pow(1.0 - rv, 4.0);
      float a0 = mix(0.0, uSplit, big), a1 = mix(uSplit, 1.0, big);
      float sy = uv.y + (1.0 - rv) * (a1 - a0);
      float inside = step(sy, a1) * step(0.0, uv.x) * step(uv.x, 1.0);
      float a = texture2D(tMap, vec2(uv.x, min(sy, a1))).a * inside;
      float g = uv.x + 0.10 * sin(uT * 0.35);
      vec3 c1 = mix(cPink, mix(vec3(1.0, 0.55, 0.85), cLime, smoothstep(0.45, 0.95, g)), smoothstep(0.05, 0.6, g));
      vec3 col = mix(vec3(0.97, 0.94, 1.0), c1, big);
      float sweep = exp(-pow((uv.x + uv.y * 0.25 - fract(uT * 0.16) * 1.9 + 0.45) / 0.07, 2.0));
      col += vec3(1.0) * sweep * 0.55 * big;
      col *= 0.90 + 0.10 * sin(uv.y * 240.0 + uT * 5.0);
      col *= 1.0 + uSurge * 0.5;
      gl_FragColor = vec4(col, a);
    }`;

  /* ---------- мокрая трасса: зеркало со «смазанным» отражением, разметка и слова бегут на камеру ---------- */
  const FLOOR_FRAG = `
    uniform sampler2D tRefl, tPaint; uniform vec2 uRes; uniform float uT, uScroll, uLines; uniform vec4 uShock[2]; uniform vec3 cPink, cLime;
    varying vec3 vW;` + NOISE + `
    void main(){
      vec2 p = vW.xz; vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
      float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
      vec2 sp = vec2(p.x, p.y - uScroll);
      float rough = n2(sp * vec2(2.2, 0.5)) * 0.6 + n2(sp * vec2(9.0, 2.5)) * 0.4;
      float puddle = smoothstep(0.30, 0.68, n2(sp * vec2(0.33, 0.11) + 3.7));
      float sh = 0.0; vec2 push = vec2(0.0);
      for (int i = 0; i < 2; i++) {
        vec4 s = uShock[i]; float age = uT - s.z;
        if (s.w > 0.0 && age < 2.4) { vec2 dv = p - s.xy; float dl = length(dv); float wv = exp(-pow((dl - age * 7.0) / 0.32, 2.0)) * s.w * exp(-age * 1.5); sh += wv; push += dv / max(dl, 0.01) * wv; }
      }
      vec2 suv = gl_FragCoord.xy / uRes;
      vec2 wob = (vec2(rough, n2(sp * vec2(3.1, 0.7) + 9.0)) - 0.5) * mix(0.050, 0.010, puddle) + push * 0.035;
      vec3 refl = vec3(0.0); float tw = 0.0;
      for (int i = 0; i < 5; i++) { float k = float(i), wg = 1.0 - k * 0.17; refl += texture2D(tRefl, suv + wob + vec2(0.0, -k * 0.011 * (1.25 - puddle))).rgb * wg; tw += wg; }
      refl /= tw;
      vec3 col = vec3(0.010, 0.006, 0.018) * (0.6 + rough * 0.8);
      col += refl * (0.20 + 0.80 * fres) * mix(0.5, 1.0, puddle);
      float ax = abs(p.x), lw = fwidth(p.x) * 1.5;
      float edge = 1.0 - smoothstep(0.035, 0.035 + lw, abs(ax - 3.3));
      float dash = (1.0 - smoothstep(0.030, 0.030 + lw, abs(ax - 1.1))) * smoothstep(0.50, 0.53, fract(sp.y / 6.0));
      float paint = texture2D(tPaint, vec2((p.x + 0.95) / 1.9, -sp.y / 26.0)).a * step(ax, 0.95);
      float wear = 0.5 + 0.5 * n2(sp * vec2(13.0, 5.0));
      float marks = (edge * 0.45 + dash * 0.55 + paint * 0.8 * wear) * uLines * clamp(1.0 - dist / 110.0, 0.0, 1.0) * smoothstep(2.6, 7.5, dist);
      col += vec3(0.92, 0.88, 1.0) * marks * (0.35 + 0.35 * puddle);
      vec2 cs = p / vec2(0.36, 0.62); col *= 1.0 - 0.8 * exp(-dot(cs, cs));
      col += mix(cPink, cLime, 0.5 + 0.5 * sin(dist * 0.8 - uT * 3.0)) * sh * 0.9;
      float ahead = pow(max(dot(normalize(-V.xz), vec2(0.0, -1.0)), 0.0), 8.0);
      col = mix(col, mix(vec3(0.020, 0.008, 0.040), vec3(0.36, 0.08, 0.32), ahead), smoothstep(35.0, 190.0, dist));
      gl_FragColor = vec4(col, 1.0);
    }`;

  /* ---------- пыль: мягкие точки, вне фокуса — крупные полупрозрачные диски ---------- */
  const DUST_VERT = `
    attribute vec4 aA; uniform float uPx, uFocus, uMaxPt; varying float vA; varying vec3 vC; varying float vSoft;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float d = max(-mv.z, 0.12), life = aA.y, kind = aA.z, sd = aA.w;
      float sz = aA.x * uPx / d;
      float coc = (d - uFocus) / uFocus; float blur = 1.0 + coc * coc * (coc < 0.0 ? 22.0 : 3.0);
      float ps = sz * blur; float cl = clamp(ps, 1.2, uMaxPt);
      gl_PointSize = cl;
      float env = kind > 1.5 ? 1.0 : smoothstep(1.0, kind > 0.5 ? 0.82 : 0.75, life) * smoothstep(0.0, 0.55, life);
      vA = env * (sz * sz) / (cl * cl) * pow(blur, 0.9) * (kind > 1.5 ? 0.55 : kind > 0.5 ? 0.05 : 0.6) * step(0.0001, life);
      vSoft = kind > 0.5 && kind < 1.5 ? -1.0 : clamp((blur - 1.0) * 0.35, 0.0, 0.8);
      vec3 warm = vec3(1.0, 0.86, 0.92);
      vC = sd < 0.62 ? warm : sd < 0.84 ? vec3(1.0, 0.25, 0.62) : vec3(0.80, 1.0, 0.22);
      if (kind > 0.5 && kind < 1.5) vC = mix(vec3(1.0, 0.62, 0.78), vC, 0.25);
    }`;
  const DUST_FRAG = `
    varying float vA; varying vec3 vC; varying float vSoft;
    void main(){
      float r = length(gl_PointCoord - 0.5) * 2.0;
      float so = max(vSoft, 0.0), a = smoothstep(1.0, mix(0.0, 0.82, so), r) * (1.0 + so * 0.5 * smoothstep(0.55, 0.95, r));
      if (vSoft < 0.0) a *= a; // облачко из-под стопы — совсем мягкое
      gl_FragColor = vec4(vC, a * vA);
    }`;

  /* ---------- постобработка ---------- */
  const DOWN_FRAG = `
    uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThr; varying vec2 vUv;
    void main(){
      vec3 c = (texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb +
                texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb) * 0.25;
      float l = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * smoothstep(uThr, uThr + 0.4, l), 1.0);
    }`;
  const BLUR_FRAG = `
    uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270;
      c += (texture2D(tSrc, vUv + uDir * 1.3846154).rgb + texture2D(tSrc, vUv - uDir * 1.3846154).rgb) * 0.3162162;
      c += (texture2D(tSrc, vUv + uDir * 3.2307692).rgb + texture2D(tSrc, vUv - uDir * 3.2307692).rgb) * 0.0702703;
      gl_FragColor = vec4(c, 1.0);
    }`;
  const FINAL_FRAG = `
    uniform sampler2D tScene, tB1, tB2, tB3; uniform vec2 uRes; uniform float uT, uCA, uBloom, uFade, uFlash, uGrain; varying vec2 vUv;` + NOISE + `
    void main(){
      vec2 c = vUv - 0.5; float r2 = dot(c, c);
      vec2 dir = c * uCA * (0.5 + r2 * 4.0);
      vec3 col = vec3(texture2D(tScene, vUv + dir).r, texture2D(tScene, vUv).g, texture2D(tScene, vUv - dir).b);
      vec3 bl = texture2D(tB1, vUv).rgb * 0.45 + texture2D(tB2, vUv).rgb * 0.55 + texture2D(tB3, vUv).rgb * 0.65;
      vec3 an = texture2D(tB3, vUv + vec2(0.035, 0.0)).rgb + texture2D(tB3, vUv - vec2(0.035, 0.0)).rgb + texture2D(tB3, vUv + vec2(0.08, 0.0)).rgb * 0.6 + texture2D(tB3, vUv - vec2(0.08, 0.0)).rgb * 0.6;
      col += bl * uBloom + an * vec3(1.0, 0.45, 0.8) * 0.10 * uBloom;
      col = col / (1.0 + max(col.r, max(col.g, col.b)) * 0.30);
      col *= 1.0 - r2 * 1.15;
      col += (h21(vUv * uRes + fract(uT) * 91.7) - 0.5) * uGrain;
      col = mix(col * uFade, vec3(1.0, 0.86, 0.95), uFlash);
      gl_FragColor = vec4(col, 1.0);
    }`;

  /* ---------- текстуры: вывеска и слова на асфальте ---------- */
  const DIRT = '"Rubik Dirt", "Rubik", system-ui, -apple-system, "Segoe UI", sans-serif', TXT = '"Rubik", system-ui, -apple-system, "Segoe UI", sans-serif';
  function signTexture() {
    const c = document.createElement('canvas'), tex = new THREE.CanvasTexture(c);
    const info = { tex, xs: [0, 0.2, 0.4, 0.6, 0.8, 1], split: 0.2, aspect: 3 };
    info.draw = function () {
      const W = 2048, pad = 36, x0 = c.getContext('2d'), word = 'DUSTY', line2 = 'MARATHON RUN';
      // строка 1: Rubik Dirt во всю ширину
      x0.font = '400 400px ' + DIRT;
      const ws = Array.from(word).map((ch) => x0.measureText(ch).width), gap = 6;
      const k = (W - pad * 2) / (ws.reduce((a, b) => a + b, 0) + gap * 4), f1 = 400 * k;
      x0.font = '400 ' + f1 + 'px ' + DIRT;
      const m1 = x0.measureText(word), h1 = Math.ceil((m1.actualBoundingBoxAscent || f1 * 0.72) + 4);
      // строка 2: Rubik 900 вразрядку на ту же ширину
      const f2 = W * 0.066; x0.font = '900 ' + f2 + 'px ' + TXT;
      const ws2 = Array.from(line2).map((ch) => x0.measureText(ch).width), h2 = Math.ceil((x0.measureText('M').actualBoundingBoxAscent || f2 * 0.7) + 2);
      const g = Math.round(f1 * 0.11), H = pad * 2 + h1 + g + h2;
      if (tex.image && (c.width !== W || c.height !== H)) tex.dispose();
      c.width = W; c.height = H;
      const x = c.getContext('2d'); x.clearRect(0, 0, W, H); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
      x.font = '400 ' + f1 + 'px ' + DIRT;
      let px = pad; const xs = [0];
      Array.from(word).forEach((ch, i) => { x.fillText(ch, px, pad + h1); px += ws[i] * k + gap * k; if (i < 4) xs.push((px - gap * k / 2) / W); });
      xs.push(1);
      x.font = '900 ' + f2 + 'px ' + TXT;
      const sp2 = (W - pad * 2 - 8 - ws2.reduce((a, b) => a + b, 0)) / (line2.length - 1); px = pad + 4;
      Array.from(line2).forEach((ch, i) => { x.fillText(ch, px, H - pad); px += ws2[i] + sp2; });
      info.xs = xs; info.split = (pad + h2 + g / 2) / H; info.aspect = W / H;
      tex.needsUpdate = true;
    };
    tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
    info.draw();
    return info;
  }
  function paintTexture(maxAniso) {
    const W = 512, H = 2048, c = document.createElement('canvas'); c.width = W; c.height = H;
    const tex = new THREE.CanvasTexture(c); tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = Math.min(8, maxAniso || 1);
    const draw = function () {
      const x = c.getContext('2d'); x.clearRect(0, 0, W, H); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      x.font = '900 200px ' + TXT;
      ['DUSTY', 'MARATHON', 'RUN', '42,195'].forEach((w, i) => {
        const mw = x.measureText(w).width; x.save(); x.translate(W / 2, i * 512 + 428); x.scale(Math.min(472 / mw, 1.6), 2.35); x.fillText(w, 0, 0); x.restore();
      });
      tex.needsUpdate = true;
    };
    draw();
    return { tex, draw };
  }

  function mergeArcs(RR, tube, arcs, arcLen) {
    const pos = [], idx = []; let o = 0;
    for (let a = 0; a < arcs; a++) {
      const g = new THREE.TorusGeometry(RR, tube, 5, 44, arcLen).rotateZ(a * PI * 2 / arcs), P = g.attributes.position.array, ix = g.index.array;
      for (let i = 0; i < P.length; i++) pos.push(P[i]);
      for (let i = 0; i < ix.length; i++) idx.push(ix[i] + o);
      o += P.length / 3; g.dispose();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); return g;
  }

  /* ---------- сборка сцены ---------- */
  let I = null;
  const ZS = 38;            // вывеска — в 38 м впереди героя
  const NB = 5200, NP = 1400, NA = 2400, N = NB + NP + NA, NS = 800;
  function build(canvas) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    r.setClearColor('#06030d', 1); r.setPixelRatio(1);
    const s = new THREE.Scene(), world = new THREE.Group(); s.add(world);
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 600);
    const cP = col3(PINK), cV = col3(VIOLET), cL = col3(LIME);
    // свет: тёплый ключевой в спину героя (к камере), розовый и салатовый контровые от зарева
    const hemi = new THREE.HemisphereLight('#7a62c0', '#1a0a2e', 0.5);
    const key = new THREE.DirectionalLight('#fff0e6', 0.72); key.position.set(-2.5, 4.0, 6.0);
    const rimP = new THREE.DirectionalLight(PINK, 1.7); rimP.position.set(4.0, 2.2, -6.0);
    const rimL = new THREE.DirectionalLight(LIME, 1.15); rimL.position.set(-4.5, 1.6, -5.0);
    world.add(hemi, key, rimP, rimL);
    const lights = [[hemi, 0.5], [key, 0.72], [rimP, 1.7], [rimL, 1.15]];

    const U = { uT: { value: 0 }, uSurge: { value: 0 } };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({
      uniforms: { uT: U.uT, uSurge: U.uSurge, cPink: { value: cP }, cViolet: { value: cV }, cLime: { value: cL } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false }));
    sky.renderOrder = -10; sky.frustumCulled = false; world.add(sky);

    // вывеска — держится напротив камеры (почти не уезжает, когда камеру крутят)
    const sign = signTexture();
    const signMat = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: sign.tex }, uT: U.uT, uSurge: U.uSurge, uReveal: { value: 0 }, uSplit: { value: sign.split }, uX: { value: sign.xs }, cPink: { value: cP }, cViolet: { value: cV }, cLime: { value: cL } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: SIGN_FRAG, transparent: true, depthWrite: false });
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), signMat); signMesh.frustumCulled = false; signMesh.renderOrder = -5;
    const signPivot = new THREE.Group(); signPivot.rotation.order = 'YXZ'; signPivot.add(signMesh); world.add(signPivot);

    // световые арки: три дуги с разрывами, летят на камеру и вращаются
    const ringGeo = mergeArcs(3.5, 0.034, 3, 1.55), rings = [];
    const ringCols = [PINK, '#9a6bff', LIME, '#ffffff'];
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: ringCols[i % 4], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.position.z = -150 + i * 13.5; m.rotation.z = i * 0.7; m.userData = { spin: (i % 2 ? 1 : -1) * (0.15 + (i % 3) * 0.08), base: i % 4 === 3 ? 0.35 : 0.8 };
      world.add(m); rings.push(m);
    }
    // штрихи скорости
    const NL = 240, lp = new Float32Array(NL * 6), lc = new Float32Array(NL * 6), streaks = [];
    const pal = [[1, 1, 1], [1, 1, 1], [1, 0.18, 0.58], [0.78, 1, 0.1], [0.6, 0.42, 1]];
    for (let i = 0; i < NL; i++) {
      const a = rnd() * PI, rr = 1.6 + Math.pow(rnd(), 0.7) * 9;
      streaks.push({ x: Math.cos(a) * rr, y: 0.06 + Math.sin(a) * rr * 0.75, z: -150 + rnd() * 160, k: 0.7 + rnd() * 0.8 });
      const c = pal[Math.floor(rnd() * pal.length)]; lc.set([0, 0, 0, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], i * 6);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.BufferAttribute(lc, 3));
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    lines.frustumCulled = false; world.add(lines);

    // герой
    const shirtT = D.Tex.shirt().clone(); shirtT.needsUpdate = true; // своя копия: заставку выгружаем вместе с её видеопамятью
    const rig = D.Chars.buildRig({ skin: '#d49a72', hair: '#2e211a', shirt: PINK, shorts: '#121216', shoes: '#f4f4f4', cap: PINK, stripe: '#2a2a30' }, { shirtTex: shirtT });
    rig.mesh.castShadow = false; world.add(rig.root);
    if (D.Prizes3D) D.Prizes3D.wear(rig, R.worn ? R.worn() : {}); // призовые вещи видны и на заставке
    const bones = rig.mesh.skeleton.bones, feet = ['footL', 'footR'].map((n) => ({ b: bones.find((b) => b.name === n), y: 1, vy: 0 }));
    // точки на теле, из которых сыплется пыль (скиннинг считаем сами — их немного)
    const hg = rig.mesh.geometry, hp = hg.attributes.position.array, si = hg.attributes.skinIndex.array, sw = hg.attributes.skinWeight.array, nv = hg.userData.bodyVerts || hp.length / 3;
    const smp = { idx: new Uint32Array(NS), p: new Float32Array(NS * 3), q: new Float32Array(NS * 3), v: new Float32Array(NS * 3) };
    for (let i = 0; i < NS; i++) smp.idx[i] = Math.floor(rnd() * nv);
    // в беге пыль срывается с рук и ног (предплечья, кисти, голени, стопы), а не со спины
    smp.limb = [];
    for (let i = 0; i < NS; i++) { const v = smp.idx[i]; let k = 0; for (let q = 1; q < 4; q++) if (sw[v * 4 + q] > sw[v * 4 + k]) k = q; if (/lowerarm|hand|calf|foot/.test(bones[si[v * 4 + k]].name)) smp.limb.push(i * 3); }
    if (!smp.limb.length) smp.limb.push(0);

    // пыль
    const P = { pos: new Float32Array(N * 3), vel: new Float32Array(N * 3), a: new Float32Array(N * 4), ml: new Float32Array(N), puff: 0 };
    for (let i = 0; i < N; i++) {
      const o = i * 3, a = i * 4;
      P.a[a + 3] = rnd(); P.ml[i] = 0.7 + rnd() * 1.7;
      if (i < NB) { // старт: облако вокруг — потом слетается в фигуру
        const th = rnd() * PI * 2, rr = 2.2 + rnd() * 6, yy = rnd() * 4.5;
        P.pos[o] = Math.cos(th) * rr; P.pos[o + 1] = yy; P.pos[o + 2] = Math.sin(th) * rr * 0.7 + 1.5;
        P.a[a] = 0.008 + rnd() * rnd() * 0.024; P.a[a + 1] = 0.6; P.a[a + 2] = 0;
      } else if (i < NB + NP) { P.a[a] = 0.10 + rnd() * 0.22; P.a[a + 1] = 0; P.a[a + 2] = 1; P.pos[o + 1] = -5; }
      else {
        P.pos[o] = (rnd() - 0.5) * 16; P.pos[o + 1] = 0.05 + rnd() * rnd() * 6; P.pos[o + 2] = -70 + rnd() * 80;
        P.vel[o + 2] = 0.75 + rnd() * 0.4; P.a[a] = 0.008 + rnd() * rnd() * 0.03; P.a[a + 1] = 1; P.a[a + 2] = 2;
      }
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(P.pos, 3).setUsage(THREE.DynamicDrawUsage));
    dg.setAttribute('aA', new THREE.BufferAttribute(P.a, 4).setUsage(THREE.DynamicDrawUsage));
    const dustMat = new THREE.ShaderMaterial({ uniforms: { uPx: { value: 800 }, uFocus: { value: 7 }, uMaxPt: { value: 90 } }, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const dust = new THREE.Points(dg, dustMat); dust.frustumCulled = false; world.add(dust);

    // трасса-зеркало (в зеркальный проход не попадает)
    const paint = paintTexture(r.capabilities.getMaxAnisotropy());
    const floorMat = new THREE.ShaderMaterial({
      uniforms: { tRefl: { value: null }, tPaint: { value: paint.tex }, uRes: { value: new THREE.Vector2(1, 1) }, uT: U.uT, uScroll: { value: 0 }, uLines: { value: 0 },
        uShock: { value: [new THREE.Vector4(0, 0, -9, 0), new THREE.Vector4(0, 0, -9, 0)] }, cPink: { value: cP }, cLime: { value: cL } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: FLOOR_FRAG });
    floorMat.extensions.derivatives = true;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-PI / 2), floorMat); floor.frustumCulled = false; s.add(floor);

    // постобработка
    const fsScene = new THREE.Scene(), fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    fsMesh.frustumCulled = false; fsScene.add(fsMesh);
    const sm = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: FS_VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
    const mDown = sm(DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThr: { value: 0.5 } });
    const mBlur = sm(BLUR_FRAG, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    const mFinal = sm(FINAL_FRAG, { tScene: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uT: U.uT,
      uCA: { value: 0.002 }, uBloom: { value: 1 }, uFade: { value: 0 }, uFlash: { value: 0 }, uGrain: { value: 0.045 } });

    const el = document.getElementById('start');
    I = { r, s, world, cam, U, sky, sign, signMat, signMesh, signPivot, rings, streaks, lp, lg, rig, feet, smp, hp, si, sw, P, dg, dustMat, paint, floor, floorMat, lights,
      fsScene, fsCam, fsMesh, mDown, mBlur, mFinal, rt: null, el, t0: -1, last: 0, time: 0, scroll: 0, phase: 0, run: 0, surge: 0, nextSurge: 9, shockI: 0,
      az: 0, elv: 0, azV: 0, elV: 0, ptr: { down: false, x: 0, y: 0, sx: 0, sy: 0, t: 0, moved: false, ray: null, idle: 9 }, exit: -1, exitCb: null, fly: 0,
      q: G.DUSTY_INTRO_Q != null ? G.DUSTY_INTRO_Q : 0, qLock: G.DUSTY_INTRO_Q != null, slow: 0, frames: 0, fitN: 0 };
    if (document.fonts && document.fonts.load) {
      Promise.all([document.fonts.load('400 100px "Rubik Dirt"', 'DUSTY'), document.fonts.load('900 100px "Rubik"', 'MARATHON RUN 42,195')]).then(() => {
        if (!I) return; shirtT.needsUpdate = true; sign.draw(); paint.draw(); signMat.uniforms.uSplit.value = sign.split; signMat.uniforms.uX.value = sign.xs; I.fit = false;
      }).catch(() => {});
    }
    bindPointer(el);
    if (el) el.classList.add('gl');
    return I;
  }

  /* ---------- касания: палец крутит камеру и сдувает пыль, короткий тап — волна ---------- */
  function bindPointer(el) {
    if (!el || el._introBound) return; el._introBound = true;
    const free = (e) => !(e.target.closest && e.target.closest('button, label, a, input, .sheet'));
    el.addEventListener('pointerdown', (e) => { if (!I || !free(e) || I.exit >= 0) return; const p = I.ptr; p.down = true; p.id = e.pointerId; p.x = p.sx = e.clientX; p.y = p.sy = e.clientY; p.t = performance.now(); p.moved = false; p.idle = 0; });
    el.addEventListener('pointermove', (e) => {
      if (!I) return; const p = I.ptr; if (!p.down || e.pointerId !== p.id) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (Math.abs(p.x - p.sx) + Math.abs(p.y - p.sy) > 8) p.moved = true;
      I.azV = -dx * 0.0075; I.elV = dy * 0.004; I.az = clamp(I.az + I.azV, -1.25, 1.25); I.elv = clamp(I.elv + I.elV, -0.05, 0.42); p.idle = 0;
    });
    const up = (e) => {
      if (!I) return; const p = I.ptr; if (!p.down || (e.pointerId != null && e.pointerId !== p.id)) return; p.down = false;
      if (!p.moved && performance.now() - p.t < 350 && e.type === 'pointerup') tap(p.x, p.y);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
  }
  const _v = new THREE.Vector3(), _d = new THREE.Vector3();
  function rayAt(cx, cy) {
    const rc = I.r.domElement.getBoundingClientRect();
    _v.set(((cx - rc.left) / rc.width) * 2 - 1, -((cy - rc.top) / rc.height) * 2 + 1, 0.5).unproject(I.cam);
    _d.copy(_v).sub(I.cam.position).normalize();
    return { o: I.cam.position, d: _d };
  }
  function tap(cx, cy) {
    if (!I || I.reduced) return;
    const ry = rayAt(cx, cy); let hx = 0, hz = 0;
    if (ry.d.y < -0.01) { const k = -ry.o.y / ry.d.y; hx = ry.o.x + ry.d.x * Math.min(k, 60); hz = ry.o.z + ry.d.z * Math.min(k, 60); }
    else { hx = ry.d.x * 6; hz = -4; }
    I.floorMat.uniforms.uShock.value[I.shockI++ % 2].set(hx, hz, I.time, 1);
    I.surge = Math.max(I.surge, 0.55);
    const P = I.P;
    for (let i = 0; i < NB + NP; i++) { // пыль разлетается от точки удара
      const o = i * 3, dx = P.pos[o] - hx, dz = P.pos[o + 2] - hz, dl = Math.hypot(dx, dz) + 0.2, f = 5 / (1 + dl * dl);
      P.vel[o] += dx / dl * f; P.vel[o + 1] += f * 0.8; P.vel[o + 2] += dz / dl * f;
    }
    puff(hx, 0.04, hz, 120, 2.2);
  }
  function puff(x, y, z, n, pow) {
    const P = I.P;
    for (let k = 0; k < n; k++) {
      const i = NB + (P.puff++ % NP), o = i * 3, a = i * 4, th = rnd() * PI * 2, sp = (0.3 + rnd()) * pow;
      P.pos[o] = x + (rnd() - 0.5) * 0.12; P.pos[o + 1] = y + rnd() * 0.05; P.pos[o + 2] = z + (rnd() - 0.5) * 0.2;
      P.vel[o] = Math.cos(th) * sp * 0.7; P.vel[o + 1] = 0.15 + rnd() * 0.7 * pow * 0.5; P.vel[o + 2] = Math.sin(th) * sp * 0.5 + 0.8;
      P.a[a + 1] = 1; P.ml[i] = 1.0 + rnd() * 1.4;
    }
  }

  /* ---------- размеры и раскладка: вывеска и герой — в свободной середине экрана ---------- */
  const Q = [{ pr: 2, msaa: 4, n: N }, { pr: 1.5, msaa: 0, n: N }, { pr: 1.1, msaa: 0, n: NB + NP + NA / 2 }];
  function fit(canvas, w, h) {
    const q = Q[I.q], pr = Math.min(G.devicePixelRatio || 1, q.pr), W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr));
    if (!I.rt || I.rt.W !== W || I.rt.H !== H || I.rt.q !== I.q) {
      freeTargets();
      const mk = (ww, hh, o) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(ww)), Math.max(2, Math.round(hh)), Object.assign({ depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, o || {}));
      I.r.setSize(W, H, false);
      I.rt = { W, H, q: I.q, scene: mk(W, H, { depthBuffer: true, samples: q.msaa }), refl: mk(W / 2, H / 2, { depthBuffer: true }),
        a1: mk(W / 4, H / 4), b1: mk(W / 4, H / 4), a2: mk(W / 8, H / 8), b2: mk(W / 8, H / 8), a3: mk(W / 16, H / 16), b3: mk(W / 16, H / 16) };
      I.dg.setDrawRange(0, q.n);
    }
    I.w = w; I.h = h; I.pr = pr;
    const mid = document.querySelector('.intro-mid'), rc = mid && mid.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
    const box = rc && rc.height > 80 && rc.width > 80 ? { left: rc.left - cr.left, top: rc.top - cr.top, width: rc.width, height: rc.height } : { left: 0, top: h * 0.14, width: w, height: h * 0.52 };
    const fov = 50, f = (h / 2) / Math.tan(fov * PI / 360);
    const signW = Math.min(w * 0.93, box.width * 1.0, box.height * 1.25), signH = signW / I.sign.aspect, ov = signH * 0.06;
    const heroPx = Math.max(60, Math.min(box.height * 0.58, box.height - signH + ov - 6));
    const top = box.top + (box.height - (signH + heroPx - ov)) * 0.22, heroTop = top + signH - ov;
    const TY = 1.02, HH = 1.75;
    I.cx = box.left + box.width / 2; I.cy = heroTop + heroPx * (1 - TY / HH);
    I.fov = fov; I.f = f; I.dist = HH * f / heroPx; I.camLow = 0.30; I.TY = TY;
    const Ds = I.dist + ZS, pitch = Math.atan(I.camLow / I.dist), dyc = I.cy - (top + signH / 2);
    I.signMesh.scale.set(signW * Ds / f, signH * Ds / f, 1);
    I.signPivot.position.y = TY; // вывеска поворачивается вокруг той же точки, что и камера
    I.signMesh.position.set(0, -I.camLow + Ds * Math.tan(pitch + Math.atan(dyc / f)), -ZS);
    I.dustMat.uniforms.uFocus.value = I.dist;
    I.fit = true;
  }

  /* ---------- кадр ---------- */
  const _m = new THREE.Matrix4();
  function skin() {
    const bm = I.rig.mesh.skeleton.boneMatrices, S = I.smp, hp = I.hp, si = I.si, sw = I.sw, idt = I.dt > 0 ? 1 / I.dt : 0;
    for (let i = 0; i < NS; i++) {
      const v = S.idx[i], x = hp[v * 3], y = hp[v * 3 + 1], z = hp[v * 3 + 2]; let px = 0, py = 0, pz = 0;
      for (let k = 0; k < 4; k++) {
        const w = sw[v * 4 + k]; if (w <= 0) continue; const o = si[v * 4 + k] * 16;
        px += w * (bm[o] * x + bm[o + 4] * y + bm[o + 8] * z + bm[o + 12]); py += w * (bm[o + 1] * x + bm[o + 5] * y + bm[o + 9] * z + bm[o + 13]); pz += w * (bm[o + 2] * x + bm[o + 6] * y + bm[o + 10] * z + bm[o + 14]);
      }
      const o3 = i * 3;
      S.v[o3] = (px - S.p[o3]) * idt; S.v[o3 + 1] = (py - S.p[o3 + 1]) * idt; S.v[o3 + 2] = (pz - S.p[o3 + 2]) * idt;
      S.p[o3] = px; S.p[o3 + 1] = py; S.p[o3 + 2] = pz;
    }
  }
  function simulate(dt, t, speed) {
    const P = I.P, S = I.smp, pos = P.pos, vel = P.vel, A = P.a, ph = I.phase, gather = ph < 1, camZ = I.cam.position.z;
    const ptr = I.ptr, ray = ptr.down ? rayAt(ptr.x, ptr.y) : null, ox = ray ? ray.o.x : 0, oy = ray ? ray.o.y : 0, oz = ray ? ray.o.z : 0, rx = ray ? ray.d.x : 0, ryy = ray ? ray.d.y : 0, rz = ray ? ray.d.z : 0;
    const ex = I.exit >= 0 ? I.exit : 0, emit = 1 + I.surge * 2;
    const pull = gather ? Math.min(1, (1.5 + 16 * ph * ph) * dt) : 0;
    for (let i = 0; i < NB + NP; i++) {
      const o = i * 3, a = i * 4, body = i < NB;
      if (body && gather) {
        const j = (i % NS) * 3, dx = S.p[j] - pos[o], dy = S.p[j + 1] - pos[o + 1], dz = S.p[j + 2] - pos[o + 2];
        // слетается по спирали: тянет к точке на теле и закручивает вокруг вертикали
        const sw2 = (1 - ph) * 2.2 * dt;
        pos[o] += dx * pull - dz * sw2; pos[o + 1] += dy * pull; pos[o + 2] += dz * pull + dx * sw2;
        A[a + 1] = 0.55 + 0.35 * ph; vel[o] = vel[o + 1] = vel[o + 2] = 0;
        continue;
      }
      let life = A[a + 1];
      if (life <= 0) { if (!body) continue; }
      life -= dt / P.ml[i] * (body ? emit : 1);
      if (life <= 0) {
        if (!body) { A[a + 1] = 0; pos[o + 1] = -5; continue; }
        const j = S.limb[Math.floor(rnd() * S.limb.length)];
        pos[o] = S.p[j] + (rnd() - 0.5) * 0.02; pos[o + 1] = S.p[j + 1] + (rnd() - 0.5) * 0.02; pos[o + 2] = S.p[j + 2] + (rnd() - 0.5) * 0.02;
        // пыль срывается в стороны от силуэта — спину с надписью не закрывает
        vel[o] = S.v[j] * 0.3 + (S.p[j] > 0 ? 1 : -1) * (0.5 + rnd() * 0.9); vel[o + 1] = S.v[j + 1] * 0.3 + (rnd() - 0.5) * 0.3; vel[o + 2] = S.v[j + 2] * 0.3 - 0.3;
        life = 1; P.ml[i] = 0.55 + rnd() * 1.1;
      }
      const x = pos[o], y = pos[o + 1], z = pos[o + 2], sd = A[a + 3] * 6.28;
      const tb = body ? 3.6 : 1.1;
      let vx = vel[o], vy = vel[o + 1], vz = vel[o + 2];
      vx += (Math.sin(y * 2.1 + t * 1.3 + sd) * Math.cos(z * 1.1 - t * 0.7) * tb - vx * 1.6) * dt;
      vy += ((Math.sin(z * 1.7 + t * 0.9 + sd * 2) * Math.cos(x * 2.3 + t * 0.5) + 0.10) * tb * 0.55 - vy * 1.6) * dt;
      vz += ((speed * (body ? 0.10 : 0.34) - vz) * (body ? 2.2 : 1.0) + Math.sin(x * 1.9 - t * 1.1 + sd) * tb * 0.5) * dt;
      if (ray) { // палец сдувает пыль
        const wx = x - ox, wy = y - oy, wz = z - oz, tp = wx * rx + wy * ryy + wz * rz, cx = wx - rx * tp, cy = wy - ryy * tp, cz = wz - rz * tp, d2 = cx * cx + cy * cy + cz * cz;
        if (d2 < 0.7 && tp > 0) { const dl = Math.sqrt(d2) + 0.02, fo = (1 - d2 / 0.7) * 26 * dt / dl; vx += cx * fo; vy += cy * fo; vz += cz * fo; }
      }
      if (ex > 0) { vz += 40 * ex * dt; vx += x * 6 * ex * dt; }
      let ny = y + vy * dt; if (ny < 0.015) { ny = 0.015; vy = Math.abs(vy) * 0.3; }
      pos[o] = x + vx * dt; pos[o + 1] = ny; pos[o + 2] = z + vz * dt;
      vel[o] = vx; vel[o + 1] = vy; vel[o + 2] = vz; A[a + 1] = life;
    }
    for (let i = NB + NP; i < N; i++) { // пылинки в воздухе летят навстречу
      const o = i * 3; pos[o + 2] += speed * vel[o + 2] * dt; pos[o] += Math.sin(t * 0.7 + i) * 0.06 * dt; pos[o + 1] += Math.cos(t * 0.5 + i * 1.7) * 0.04 * dt;
      if (pos[o + 2] > camZ + 1.5) { pos[o] = (rnd() - 0.5) * 16; pos[o + 1] = 0.05 + rnd() * rnd() * 6; pos[o + 2] = -70 - rnd() * 10; }
    }
    I.dg.attributes.position.needsUpdate = true; I.dg.attributes.aA.needsUpdate = true;
  }
  function pass(mat, target) { I.fsMesh.material = mat; I.r.setRenderTarget(target); I.r.render(I.fsScene, I.fsCam); }

  R.drawHero = function (canvas, now) {
    if (!I) build(canvas);
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const reduced = !!(G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches); I.reduced = reduced;
    if (I.t0 < 0 || now - I.last > 0.6) { I.t0 = now; if (I.exit >= 0 || I.returned) { I.exit = -1; I.phase = 1; I.returned = false; } I.back = I.frames > 0; }
    let dt = Math.min(0.05, Math.max(0, now - I.last)); I.last = now;
    let didFit = false;
    if (I.w !== w || I.h !== h || !I.fit || (I.fitN = (I.fitN + 1) % 90) === 0) { fit(canvas, w, h); didFit = true; }
    if (reduced && I.still && !didFit) return; // без анимации: один кадр, перерисовка только при смене размера
    // качество: если кадр стабильно дольше 39 мс (реже ~26 к/с) — снижаем разрешение и сглаживание; ровные 30 к/с —
    // это режим энергосбережения iPhone, из-за него картинку не портим
    if (!I.qLock && !reduced && I.frames > 30) { I.slow = I.slow * 0.96 + (dt > 0.039 ? 1 : 0) * 0.04; if (I.slow > 0.6 && I.q < 2) { I.q++; I.slow = 0; I.frames = 0; fit(canvas, w, h); } }
    I.frames++;
    const tt = now - I.t0;
    if (reduced) { // без анимации: фигура сразу на месте, пыль с тела не сыплется
      dt = I.still ? 0 : 0.016; I.phase = 1;
      if (!I.calm) { I.calm = true; for (let i = 0; i < NB; i++) I.P.a[i * 4 + 1] = 0; }
    }
    const t = (I.time += dt); I.dt = dt; I.U.uT.value = t;
    // появление: пыль слетается в фигуру → зажигается свет → вывеска → рывок
    const first = !I.back;
    if (I.phase < 1) { I.phase = Math.min(1, I.phase + dt / 1.25); if (I.phase >= 1) { I.surge = 1; I.nextSurge = t + 9; puff(0, 0.05, 0, 160, 2.6); } }
    const lightK = reduced || !first ? 1 : sstep(0.75, 1.55, tt), linesK = reduced || !first ? 1 : sstep(0.35, 1.5, tt);
    const reveal = reduced || !first ? 1 : clamp((tt - 0.75) / 1.5, 0, 1);
    const fade = reduced ? 1 : sstep(0, first ? 0.5 : 0.35, tt);
    if (!reduced && I.phase >= 1 && t > I.nextSurge) { I.surge = 1; I.nextSurge = t + 8 + rnd() * 4; }
    I.surge = Math.max(0, I.surge - dt * 0.9); const sg = reduced ? 0 : I.surge * I.surge; I.U.uSurge.value = sg;
    let ex = 0; if (I.exit >= 0) { I.exit = Math.min(1, I.exit + dt / 0.7); ex = I.exit; }
    const speed = reduced ? 0 : (7 + 18 * sg + 90 * ex * ex) * (I.phase < 1 ? 0.25 + 0.75 * I.phase : 1);
    I.scroll += speed * dt; I.floorMat.uniforms.uScroll.value = I.scroll; I.floorMat.uniforms.uLines.value = linesK;
    I.lights.forEach(([l, v]) => { l.intensity = v * lightK; });
    I.signMat.uniforms.uReveal.value = reveal;

    // герой бежит на месте, мир летит навстречу
    I.run += dt * (6.4 + sg * 2.5 + ex * 6);
    D.Chars.poseRun(I.rig, reduced ? 0.9 : I.run, 1.15 + ex * 0.1, 0.14 + sg * 0.05);
    I.rig.root.position.y = reduced ? 0 : Math.abs(Math.sin(I.run)) * 0.022;
    if (D.Prizes3D) D.Prizes3D.animate(I.rig, reduced ? 0.4 : t, reduced ? 0 : 1);

    // камера: за спиной героя, слегка плавает; палец крутит, отпустили — возвращается
    const p = I.ptr;
    if (!p.down) { p.idle += dt; I.az += I.azV; I.elv += I.elV; I.azV *= Math.pow(0.02, dt); I.elV *= Math.pow(0.02, dt); if (p.idle > 0.9) { const k = 1 - Math.pow(0.12, dt); I.az -= I.az * k; I.elv -= I.elv * k; } }
    else { I.azV *= 0.6; I.elV *= 0.6; }
    I.az = clamp(I.az, -1.25, 1.25); I.elv = clamp(I.elv, -0.05, 0.42);
    const sway = reduced ? 0 : 1;
    // раз в 16 с камера сама облетает героя сбоку (видно шаг и шлейф пыли) и возвращается за спину
    const cyc = (t % 16) / 16, fly = (p.down || p.idle < 2.5 || I.phase < 1 ? 0 : 1) * sstep(0.52, 0.68, cyc) * (1 - sstep(0.84, 0.98, cyc)) * sway;
    I.fly += (fly - I.fly) * Math.min(1, dt * 3);
    const side = Math.floor(t / 16) % 2 ? -1 : 1;
    const az = I.az + 0.085 * Math.sin(t * 0.27) * sway + side * 0.66 * I.fly, elv = I.elv + 0.012 * Math.sin(t * 0.41) * sway + 0.05 * I.fly;
    const dist = I.dist * (1 + 0.035 * Math.sin(t * 0.33) * sway - 0.05 * sg + (first ? (1 - outExpo(clamp(tt / 1.8, 0, 1))) * 0.35 : 0)) ;
    const cam = I.cam;
    cam.fov = I.fov + 7 * sg + 42 * ex * ex; cam.aspect = w / h;
    cam.position.set(Math.sin(az) * Math.cos(elv) * dist, I.TY - I.camLow + Math.sin(elv) * dist, Math.cos(az) * Math.cos(elv) * dist);
    cam.up.set(Math.sin(t * 0.21) * 0.012 * sway + I.azV * 0.6, 1, 0);
    cam.lookAt(0, I.TY, 0);
    cam.setViewOffset(w, h, w / 2 - I.cx, h / 2 - I.cy, w, h);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    I.signPivot.rotation.y = az * 0.985; I.signPivot.rotation.x = -clamp(elv, -0.05, 0.05);

    // арки и штрихи
    for (const m of I.rings) {
      m.position.z += speed * dt; if (m.position.z > 14) m.position.z -= 162;
      m.rotation.z += m.userData.spin * dt * (1 + sg * 3);
      m.material.opacity = m.userData.base * sstep(-150, -95, m.position.z) * (1 - sstep(4, 13, m.position.z)) * linesK * (0.55 + 0.45 * sg);
    }
    const lp = I.lp, tail = 0.05 + speed * 0.045;
    for (let i = 0; i < I.streaks.length; i++) {
      const st = I.streaks[i]; st.z += speed * st.k * dt; if (st.z > 12) st.z -= 162;
      lp[i * 6] = st.x; lp[i * 6 + 1] = st.y; lp[i * 6 + 2] = st.z - tail * st.k; lp[i * 6 + 3] = st.x; lp[i * 6 + 4] = st.y; lp[i * 6 + 5] = st.z;
    }
    I.lg.attributes.position.needsUpdate = true;

    // пыль: точки на теле → частицы; удар стопы — облачко
    I.world.updateMatrixWorld(true); I.rig.mesh.skeleton.update(); skin();
    if (!reduced && I.phase >= 1) for (const ft of I.feet) {
      if (!ft.b) continue; const e = ft.b.matrixWorld.elements, y = e[13], vy = y - ft.y;
      if (ft.vy < -0.0005 && vy >= 0 && y < 0.16) puff(e[12], 0.05, e[14] - 0.05, 14 + Math.round(sg * 24), 0.8 + sg);
      ft.vy = vy; ft.y = y;
    }
    if (dt > 0) simulate(dt, t, speed);

    // 1) зеркальный проход → отражение; 2) сцена; 3) свечение; 4) сборка кадра
    const r = I.r, rt = I.rt, du = I.dustMat.uniforms, pxk = 1 / Math.tan(cam.fov * PI / 360) / 2;
    I.floor.visible = false; I.world.scale.y = -1; I.world.updateMatrixWorld(true);
    du.uPx.value = rt.refl.height * pxk; du.uMaxPt.value = 40 * I.pr;
    r.setRenderTarget(rt.refl); r.clear(); r.render(I.s, cam);
    I.world.scale.y = 1; I.world.updateMatrixWorld(true); I.floor.visible = true;
    I.floorMat.uniforms.tRefl.value = rt.refl.texture; I.floorMat.uniforms.uRes.value.set(rt.scene.width, rt.scene.height);
    du.uPx.value = rt.scene.height * pxk; du.uMaxPt.value = 80 * I.pr;
    r.setRenderTarget(rt.scene); r.clear(); r.render(I.s, cam);
    const chain = [[rt.scene, rt.a1, rt.b1, 0.62], [rt.a1, rt.a2, rt.b2, 0], [rt.a2, rt.a3, rt.b3, 0]];
    for (const [src, a, b, thr] of chain) {
      I.mDown.uniforms.tSrc.value = src.texture; I.mDown.uniforms.uTexel.value.set(0.5 / a.width, 0.5 / a.height); I.mDown.uniforms.uThr.value = thr > 0 ? thr : -1; pass(I.mDown, a);
      I.mBlur.uniforms.tSrc.value = a.texture; I.mBlur.uniforms.uDir.value.set(1 / a.width, 0); pass(I.mBlur, b);
      I.mBlur.uniforms.tSrc.value = b.texture; I.mBlur.uniforms.uDir.value.set(0, 1 / a.height); pass(I.mBlur, a);
    }
    const fu = I.mFinal.uniforms;
    fu.tScene.value = rt.scene.texture; fu.tB1.value = rt.a1.texture; fu.tB2.value = rt.a2.texture; fu.tB3.value = rt.a3.texture; fu.uRes.value.set(rt.W, rt.H);
    fu.uCA.value = reduced ? 0.0015 : 0.0020 + 0.006 * sg + 0.05 * ex * ex + Math.min(0.01, Math.abs(I.azV) * 0.25);
    fu.uBloom.value = 0.85 + 0.45 * sg + ex; fu.uFade.value = fade; fu.uFlash.value = Math.pow(ex, 4); fu.uGrain.value = reduced ? 0 : 0.045;
    pass(I.mFinal, null);
    if (reduced) I.still = true; else I.still = false;
    if (I.exit >= 1 && I.exitCb) { const cb = I.exitCb; I.exitCb = null; I.returned = true; freeTargets(); cb(); } // на время забега память заставки отдаём
  };
  /* Нажали «Старт»: рывок — герой уносится вперёд, вспышка; затем cb() запускает забег */
  R.introExit = function (cb) {
    if (!I || I.reduced || I.exit >= 0) { cb(); return; }
    I.exit = 0; I.exitCb = cb; I.surge = 1;
    // страховка: если кадры заставки встали и забег запустила разметка (см. index.template.html) — память всё равно отдаём
    setTimeout(() => { if (I && I.exit >= 0 && I.exitCb) { I.exitCb = null; freeTargets(); } }, 2500);
    puff(0, 0.6, 0, 300, 3);
  };
  function freeTargets() { if (I && I.rt) { Object.keys(I.rt).forEach((k) => I.rt[k] && I.rt[k].dispose && I.rt[k].dispose()); I.rt = null; I.fit = false; } }
  R.introWear = (on) => { if (I && I.rig) { D.Prizes3D.wear(I.rig, on); I.still = false; } };
  R._intro = () => I; // для проверок в браузере
  R.disposeHero = function () {
    if (!I) return;
    freeTargets();
    const r = I.r, cv = r.domElement;
    [I.scene, I.s].forEach((s) => s && s.traverse && s.traverse((o) => { if (o.geometry) o.geometry.dispose(); }));
    r.dispose(); r.forceContextLoss();
    // у холста с потерянным контекстом новый не получить — ставим на его место чистый
    if (cv.parentNode) { const n = cv.cloneNode(false); n.width = n.height = 1; cv.parentNode.replaceChild(n, cv); cv.width = cv.height = 1; }
    if (I.el) I.el.classList.remove('gl'); I = null;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
