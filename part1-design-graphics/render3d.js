/* Часть 1 · Дизайн и графика — 3D-рендер забега (Three.js / WebGL) */
(function (G) {
  'use strict';
  const D = G.DUSTY;
  if (!G.THREE) { D.Render3D = { supported: () => false }; return; }
  const R = (D.Render3D = {});
  const PI = Math.PI;
  const PINK = '#ff2e93', VIOLET = '#6c2bd9', LIME = '#c8ff1a', INK = '#1e0b2e';
  const Z = (z) => -z;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ступени качества (см. adapt): предел разрешения, тени толпы, тени вообще
  const QL = [{ dpr: 9, crowdShadow: true, shadows: true }, { dpr: 1.3, crowdShadow: true, shadows: true }, { dpr: 1.25, crowdShadow: false, shadows: true },
    { dpr: 1.1, crowdShadow: false, shadows: true }, { dpr: 1, crowdShadow: false, shadows: false }];
  let qLevel = 0;
  let renderer, scene, camera, overlay, octx, W = 1, H = 1, dpr = 1, odpr = 1, maxDpr = 1, reduced = false, time = 0, pitch = 0.2;
  let hemi, sun, sunFar, farZ = 1e9, bits, blobs, fxLite = false, world = null, crowd = null, crowdFar = null, player = null, curGame = null;
  const camState = { x: 0, y: 3.4, back: 6.9 };
  const pools = {};
  const speedLines = [];
  const v3 = new THREE.Vector3(), C3 = D.Cine;

  R.supported = function () {
    try {
      if (!G.THREE) return false;
      const c = document.createElement('canvas');
      return !!(G.WebGL2RenderingContext && c.getContext('webgl2')); // толпа скиннится в шейдере: нужен WebGL2 (iOS 15+)
    } catch (e) { return false; }
  };

  R.init = function (canvas, overlayCanvas) {
    D.Fx3D.patch(); // до первого шейдера: изгиб мира и цветокоррекция
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); // сглаживание — в холсте cine3d.js
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    D.Fx3D.env = null; C3.init(renderer); // отражения — от посчитанного неба трассы
    // видеокарту отобрали во время подготовки (три секунды тишины — и WebKit её сбрасывает): когда вернут, заказываем шейдеры заново
    { const el = renderer.domElement; el.addEventListener('webglcontextlost', () => { lost = true; }); el.addEventListener('webglcontextrestored', () => { lost = false; if (job && job.st >= 2 && job.st < 5) { job.f = null; job.st = 2; job.i = 0; job.open = []; job.dep = depthList(); for (const p of renderer.info.programs) p._ok = 0; } }); }
    overlay = overlayCanvas; octx = overlay.getContext('2d');
    reduced = !!(G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches);
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#d6f0ff', 110, 330);
    camera = new THREE.PerspectiveCamera(65, 1, 0.3, 600);
    camera.rotation.order = 'YXZ';
    hemi = new THREE.HemisphereLight('#d9ecff', '#a5809a', 0.66); // рассеянный свет считает cine3d.js
    sun = new THREE.DirectionalLight('#ffedc4', 0.95);
    sun.castShadow = true;
    const coarse = G.matchMedia && G.matchMedia('(pointer: coarse)').matches;
    sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
    const sc = sun.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 140;
    sun.shadow.bias = -0.00012; sun.shadow.normalBias = 0.03;
    scene.add(sun); scene.add(sun.target);
    // дальняя тень: дома и деревья до 170 единиц вперёд; обновляется раз в несколько метров пути
    sunFar = new THREE.DirectionalLight('#000000', 0); sunFar.castShadow = true; sunFar.shadow.mapSize.set(1024, 1024); sunFar.shadow.bias = -0.0006; sunFar.shadow.normalBias = 0.12; sunFar.shadow.autoUpdate = false; scene.add(sunFar); scene.add(sunFar.target);
    C3.addSky(scene);
    crowd = new D.Chars.Crowd(scene, 130);
    // танцпол Лужников и рейв-точек — отдельная толпа без теней: там до сотни человек разом, и на iPhone именно эта зона
    // просаживала кадры (тень — второй проход по всем фигурам)
    crowdFar = crowd; // теперь это делает сама толпа: вдали — лёгкие фигуры без теней
    player = D.Chars.hero(sex === 'f');
    scene.add(player.root);
    buildFx();
    bits = new D.Fx3D.Bits(scene); blobs = new D.Fx3D.Blobs(scene, 260);
    R.resize();
  };
  // кто бежит: 'm' или 'f'. Фигуру меняем на месте, призы переезжают на новую
  let sex = 'm';
  R.setSex = function (v) {
    v = v === 'f' ? 'f' : 'm'; if (v === sex) return; sex = v;
    if (!player) return; const old = player; scene.remove(old.root); old.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); player = D.Chars.hero(sex === 'f'); scene.add(player.root); R.dress(); warm = !!curGame && !onStart && !job; // на заставке герой и так в кадре
  };
  R.sex = () => sex;
  R.setReduced = (v) => { reduced = v; };

  R.resize = function () {
    if (!renderer) return;
    const coarse = G.matchMedia && G.matchMedia('(pointer: coarse)').matches;
    maxDpr = Math.min(G.devicePixelRatio || 1, coarse ? 1.5 : 2); // при сглаживании ×4 разницы с 1,75 почти не видно, точек на треть меньше
    dpr = Math.min(maxDpr, QL[qLevel].dpr);
    W = G.innerWidth; H = G.innerHeight;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); C3.resize(W * dpr, H * dpr);
    // слой с именами и линиями скорости — в своём разрешении: оно не меняется, когда 3D-картинку огрубляем ради скорости
    // (иначе имена уезжают от бегунов, а незатёртая часть слоя копит «шлейфы» — так было на iPhone 09.12.2026)
    odpr = Math.min(G.devicePixelRatio || 1, 1.75);
    overlay.width = Math.round(W * odpr); overlay.height = Math.round(H * odpr);
    const f = Math.min(H * 0.78, W * 1.6);
    camera.fov = 2 * Math.atan((H / 2) / f) * 180 / PI;
    camera.aspect = W / H; camera.updateProjectionMatrix();
    const horFrac = W < H ? (H < 700 ? 0.43 : 0.37) : 0.4;
    pitch = Math.atan(((0.5 - horFrac) * H) / f);
  };

  /* ---------- пулы предметов и препятствий ---------- */
  function std(color, extra) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.45, envMap: D.Fx3D.env || null, envMapIntensity: 0.55 }, extra || {})); }
  // Модели ништяков по видам: гели четырёх марок, три напитка, три вида еды, три бустера
  const label = (text, bg, fg, w, h) => new THREE.MeshStandardMaterial({ map: D.Tex.text(text, { bg, fg, w: w || 128, h: h || 192 }), roughness: 0.4 });
  const MODEL = {
    gel(v) {
      const g = new THREE.Group();
      const look = { sis: ['SiS', '#1f4fd1', '#ffffff'], gel4u: ['GEL4U', '#ff7a1a', '#1e0b2e'], gu: ['GU', '#e8365a', '#ffffff'], maurten: ['MAURTEN', '#f1f1ec', '#15151a'] }[v] || ['GEL', PINK, '#fff'];
      const face = label(look[0], look[1], look[2]), side = std(look[1], { roughness: 0.4 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.07), [side, side, side, side, face, face]); g.add(body);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 0.1, 8), std(v === 'maurten' ? '#15151a' : INK)); tip.position.y = 0.26; g.add(tip);
      return g;
    },
    drink(v) {
      const g = new THREE.Group();
      if (v === 'cola') {
        const face = label('COLA', '#c8102e', '#ffffff', 256, 128), metal = std('#d9d9de', { metalness: 0.7, roughness: 0.3 });
        g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 18), [face, metal, metal]));
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.03, 18), metal); top.position.y = 0.185; g.add(top);
      } else if (v === 'iso') {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.36, 16), std('#ffb21a', { roughness: 0.25, transparent: true, opacity: 0.92 })); g.add(b);
        const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.103, 0.103, 0.13, 16), [label('ISO', '#1e0b2e', '#ffb21a', 256, 128), std('#1e0b2e'), std('#1e0b2e')]); g.add(lab);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.1, 12), std('#1e0b2e')); cap.position.y = 0.23; g.add(cap);
      } else {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.4, 16), std('#9fdcff', { roughness: 0.1, transparent: true, opacity: 0.75 })); g.add(b);
        const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.12, 16), std('#ffffff')); lab.position.y = -0.02; g.add(lab);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12), std('#1b6fd1')); cap.position.y = 0.24; g.add(cap);
      }
      return g;
    },
    food(v) {
      const g = new THREE.Group();
      if (v === 'orange') {
        const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 2), std('#ff8c1a', { roughness: 0.75 })); g.add(o);
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6).scale(1, 0.3, 0.55), std('#3f8a3a')); leaf.position.set(0.04, 0.17, 0); leaf.rotation.z = -0.5; g.add(leaf);
      } else if (v === 'burger') {
        const bun = std('#d9913a', { roughness: 0.6 });
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 10, 0, PI * 2, 0, PI / 2).scale(1, 0.62, 1), bun); top.position.y = 0.06; g.add(top);
        const layer = (r, h, y, col) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 18), std(col)); m.position.y = y; g.add(m); };
        layer(0.21, 0.035, 0.045, '#5fbf3a'); layer(0.2, 0.05, 0.005, '#5a2e1a'); layer(0.215, 0.015, 0.04, '#ffcf3a'); layer(0.19, 0.06, -0.06, '#d9913a');
        const seeds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.012, 4, 3).scale(1, 0.5, 1.6), std('#fff3d6'), 9);
        const mt = new THREE.Matrix4();
        for (let i = 0; i < 9; i++) { const a = i * 2.4, rr = 0.06 + (i % 3) * 0.035; mt.makeTranslation(Math.cos(a) * rr, 0.06 + Math.sqrt(Math.max(0, 0.0256 - rr * rr)) * 0.62 + 0.04, Math.sin(a) * rr); seeds.setMatrixAt(i, mt); }
        g.add(seeds);
      } else {
        const b = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 10, 20, 2.3), std('#ffd23f', { roughness: 0.5 }));
        b.rotation.z = 0.4; b.position.y = -0.12; g.add(b);
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.08, 6), std('#6b4a2b')); st.position.set(0.21, 0.1, 0); st.rotation.z = 0.6; g.add(st);
      }
      return g;
    },
    boost(v) {
      const g = new THREE.Group();
      if (v === 'magnesium') {
        const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.14, 6, 12).rotateZ(PI / 2), std('#39e27a', { roughness: 0.3 })); a.position.x = -0.07; g.add(a);
        const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.14, 6, 12).rotateZ(PI / 2), std('#ffffff', { roughness: 0.3 })); b.position.x = 0.09; g.add(b);
      } else if (v === 'puer') {
        // пиала пуэра на блюдце
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.1, 0.16, 18, 1, true), std('#a04a26', { side: THREE.DoubleSide, roughness: 0.5 })); g.add(cup);
        const tea = new THREE.Mesh(new THREE.CircleGeometry(0.14, 18).rotateX(-PI / 2), std('#4a1c0c', { roughness: 0.15 })); tea.position.y = 0.05; g.add(tea);
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.025, 20), std('#e9dcc6')); plate.position.y = -0.09; g.add(plate);
      } else {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.34, 16), std('#8a4f22')); g.add(cup);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16), std('#ffffff')); lid.position.y = 0.19; g.add(lid);
        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.13, 0.12, 16), std(LIME, { emissive: '#4a6a00', emissiveIntensity: 0.3 })); g.add(sleeve);
      }
      return g;
    },
    pacer() {
      const g = new THREE.Group();
      const face = new THREE.MeshStandardMaterial({ map: D.Tex.text('PACE', { bg: VIOLET, fg: '#ffffff', w: 256, h: 256 }) });
      const side = std(VIOLET);
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 6).rotateX(PI / 2), [side, face, face]); g.add(s);
      return g;
    }
  };
  function makeItem(type, variant) {
    const grp = new THREE.Group();
    const col = D.ITEMS[type].color;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 3.4, 12, 1, true).translate(0, 1.7, 0),
      new THREE.MeshBasicMaterial({ map: D.Tex.glow(col), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    grp.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.5, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, depthWrite: false }));
    ring.position.y = 0.08; grp.add(ring);
    if (MODEL[type]) {
      const m = D.Fx3D.fuse(MODEL[type](variant)); m.position.y = 0.9; m.traverse((c) => { if (c.isMesh) c.castShadow = true; });
      grp.add(m); grp.userData.model = m;
    }
    if (type === 'highfive') {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: D.Tex.text('5', { bg: LIME, fg: INK, w: 128, h: 128 }) }));
      sp.scale.set(0.5, 0.5, 1); sp.position.set(-0.75, 2.5, 0); grp.add(sp);
      beam.position.x = -0.8;
      ring.position.x = -0.8;
    }
    grp.userData.ring = ring;
    return grp;
  }
  function makeObstacle(type) {
    const grp = new THREE.Group();
    // сырое пятно вокруг лужи: край растворяется
    const damp = (w, l) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-PI / 2), std('#121116', { roughness: 0.3, transparent: true, opacity: 0.7, depthWrite: false, map: D.Tex.radial('rgba(255,255,255,1)', 'rgba(255,255,255,0)') })); o.position.y = 0.009; grp.add(o); };
    if (type === 'widepuddle') {
      // одна большая лужа на две полосы: свой вытянутый контур, вода, блики, круги
      const pts = (k) => { const sh = new THREE.Shape(); for (let i = 0; i <= 64; i++) { const a = i / 64 * PI * 2, q = 1 + 0.07 * Math.sin(a * 3 + 1.1) + 0.06 * Math.sin(a * 5 + 0.4) + 0.03 * Math.sin(a * 9); const x = Math.cos(a) * (1.3 * q + k), y = Math.sin(a) * (0.44 * q + k * 0.7); if (i) sh.lineTo(x, y); else sh.moveTo(x, y); } return new THREE.ShapeGeometry(sh).rotateX(-PI / 2); };
      const layer = (k, y, m) => { const o = new THREE.Mesh(pts(k), m); o.position.y = y; grp.add(o); };
      damp(3.5, 1.45); layer(0.05, 0.013, std('#17161c', { roughness: 0.25, transparent: true, opacity: 0.5, depthWrite: false }));
      layer(0, 0.020, C3.kind(std('#0a0d10', { roughness: 0.03 }), 'puddle'));
      for (const [x, z, l] of []) { const hl = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, l, 4, 8).rotateZ(PI / 2).scale(1, 0.05, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' })); hl.position.set(x, 0.034, z); grp.add(hl); }
      const r = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 28).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false }));
      r.position.set(0.3, 0.036, 0.05); grp.add(r); grp.userData.ripple = r;
    } else if (type === 'puddle') {
      // лужа: неровный край, глянцевая вода с отражением неба, светлая кромка, круги
      const pts = (k) => { const sh = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = i / 40 * PI * 2, r = k * (1 + 0.1 * Math.sin(a * 3 + 0.6) + 0.07 * Math.sin(a * 5 + 2)); const x = Math.cos(a) * r * 0.68, y = Math.sin(a) * r * 0.42; i ? sh.lineTo(x, y) : sh.moveTo(x, y); } return new THREE.ShapeGeometry(sh, 1).rotateX(-PI / 2); };
      const layer = (k, y, m) => { const o = new THREE.Mesh(pts(k), m); o.position.y = y; grp.add(o); return o; };
      damp(1.95, 1.3); layer(1.04, 0.013, std('#17161c', { roughness: 0.25, transparent: true, opacity: 0.5, depthWrite: false }));
      layer(0.96, 0.020, C3.kind(std('#0a0d10', { roughness: 0.03 }), 'puddle'));
      const r = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 28).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false }));
      r.position.y = 0.032; grp.add(r); grp.userData.ripple = r;
    } else if (type.indexOf('fanbarrier') === 0) {
      // толстый мягкий барьер: две полосатые балки, ноги-домики, мигающие фонари. Три расцветки клуба
      const pal = [[PINK, '#ffffff'], [VIOLET, LIME], ['#ff7a1a', '#fff3d6']][+type.slice(10) || 0];
      const body = new THREE.Group(); grp.add(body); grp.userData.body = body;
      const put = (g, m, x, y, z, rx) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx || 0; body.add(o); return o; };
      const strp = std('#ffffff', { map: D.Tex.stripes(pal[0], pal[1], 6, true), roughness: 0.32 }), leg = std('#3a2d5c', { roughness: 0.35 });
      put(D.Fx3D.rbox(1.34, 0.25, 0.17, 0.06), strp, 0, 0.47, 0); put(D.Fx3D.rbox(1.22, 0.14, 0.13, 0.05), strp, 0, 0.21, 0);
      const lg = D.Fx3D.rbox(0.11, 0.62, 0.1, 0.04);
      for (const sx of [-0.5, 0.5]) { put(lg, leg, sx, 0.29, 0.13, -0.36); put(lg, leg, sx, 0.29, -0.13, 0.36); }
      grp.userData.lamps = [-0.5, 0.5].map((sx) => { put(new THREE.CylinderGeometry(0.07, 0.08, 0.05, 14), leg, sx, 0.61, 0); return put(new THREE.SphereGeometry(0.075, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffc21a' }), sx, 0.67, 0); });
    } else if (type === 'scooter' || type === 'scooter1') {
      // электросамокат: широкая дека, толстые колёса, фара с лучом; за спиной ездока — короб
      const dark = std('#2b2442', { roughness: 0.3 }), two = type === 'scooter1', acc = std(two ? PINK : LIME, { roughness: 0.3 }), tire = std('#15121f', { roughness: 0.7 });
      const put = (g, m, x, y, z, rx) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx || 0; grp.add(o); return o; };
      put(D.Fx3D.rbox(0.25, 0.085, 0.86, 0.035), acc, 0, 0.13, 0); put(D.Fx3D.rbox(0.19, 0.02, 0.62, 0.008), dark, 0, 0.18, 0.02);
      put(new THREE.CylinderGeometry(0.036, 0.045, 1.06, 12), dark, 0, 0.64, -0.38, -0.12); put(D.Fx3D.rbox(0.12, 0.3, 0.1, 0.04), acc, 0, 0.34, -0.42, -0.12);
      put(new THREE.CylinderGeometry(0.026, 0.026, 0.5, 10).rotateZ(PI / 2), dark, 0, 1.15, -0.45);
      for (const sx of [-0.25, 0.25]) put(new THREE.CapsuleGeometry(0.036, 0.09, 4, 10).rotateZ(PI / 2), std(two ? LIME : PINK, { roughness: 0.4 }), sx, 1.15, -0.45);
      put(new THREE.SphereGeometry(0.06, 14, 10), new THREE.MeshBasicMaterial({ color: '#fff7cf' }), 0, 0.98, -0.48);
      const ray = put(new THREE.ConeGeometry(0.42, 1.7, 18, 1, true).translate(0, -0.85, 0).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: '#fff2b0', transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), 0, 0.98, -0.5, -0.12); ray.userData.noShadow = true;
      for (const z of [-0.42, 0.42]) { put(new THREE.TorusGeometry(0.105, 0.048, 10, 22).rotateY(PI / 2), tire, 0, 0.15, z); put(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 14).rotateZ(PI / 2), acc, 0, 0.15, z); }
      if (!two) {
      const bag = std(VIOLET, { roughness: 0.5 }), face = std('#ffffff', { map: D.Tex.text('DUSTY', { bg: VIOLET, fg: LIME, w: 256, h: 256 }), roughness: 0.5 });
      put(D.Fx3D.rbox(0.46, 0.5, 0.34, 0.06), bag, 0, 1.36, 0.36);
      for (const s of [-1, 1]) { const f = put(new THREE.PlaneGeometry(0.24, 0.36).rotateY(s * PI / 2), face, s * 0.232, 1.36, 0.36); f.userData.noShadow = true; }
      }
    } else if (type === 'truck') {
      // поливальная машина: оранжевая кабина, цистерна с пояском, вывеска, маячки и веер воды. Нос — в z = 0, смотрит на героя
      const put = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); grp.add(o); return o; };
      const box = D.Fx3D.rbox, or = std('#ff7a1a', { roughness: 0.32 }), dark = std('#2b2442', { roughness: 0.4 }), tire = std('#17131f', { roughness: 0.75 }), glass = std('#22356e', { roughness: 0.05, metalness: 0.3 }), white = std('#ffffff', { roughness: 0.35 }), lime = std(LIME, { roughness: 0.35 });
      put(box(2.36, 1.02, 1.75, 0.09, 3), or, 0, 1.12, -0.95); put(box(2.2, 1.0, 1.55, 0.1, 3), or, 0, 2.02, -1.02);
      put(box(1.94, 0.66, 0.12, 0.05), glass, 0, 2.08, -0.25); for (const s of [-1, 1]) put(box(0.1, 0.55, 0.85, 0.04), glass, s * 1.07, 2.08, -0.98);
      put(box(1.3, 0.34, 0.1, 0.05), dark, 0, 1.2, -0.06); for (const y of [1.12, 1.28]) put(box(1.14, 0.05, 0.06, 0.02), white, 0, y, 0);
      put(box(2.46, 0.36, 0.32, 0.08), std('#ffffff', { map: D.Tex.stripes(PINK, '#ffffff', 8, true), roughness: 0.4 }), 0, 0.62, -0.1);
      for (const s of [-1, 1]) {
        put(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 20).rotateX(PI / 2), white, s * 0.92, 1.2, -0.05);
        put(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 20).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: '#fff6c8' }), s * 0.92, 1.2, -0.03);
        put(box(0.08, 0.46, 0.2, 0.03), dark, s * 1.27, 2.05, -0.3);
        for (const z of [-0.95, -3.9, -5.15]) { put(new THREE.CylinderGeometry(0.5, 0.5, 0.36, 22).rotateZ(PI / 2), tire, s * 1.02, 0.5, z); put(new THREE.CylinderGeometry(0.24, 0.24, 0.38, 14).rotateZ(PI / 2), lime, s * 1.02, 0.5, z); }
      }
      put(box(1.3, 0.28, 5.9, 0.08), dark, 0, 0.78, -3.3);
      put(new THREE.CylinderGeometry(1.02, 1.02, 4.1, 26).rotateX(PI / 2).scale(1.16, 0.95, 1), std('#2f9bff', { roughness: 0.2 }), 0, 1.86, -4.1);
      for (const z of [-2.2, -4.1, -6.0]) put(new THREE.CylinderGeometry(1.05, 1.05, 0.16, 26).rotateX(PI / 2).scale(1.16, 0.95, 1), white, 0, 1.86, z);
      const sideTx = std('#ffffff', { map: D.Tex.text('DUSTY', { bg: '#2f9bff', fg: '#ffffff', w: 512, h: 160 }), roughness: 0.4 });
      for (const s of [-1, 1]) put(new THREE.PlaneGeometry(1.7, 0.62).rotateY(s * PI / 2), sideTx, s * 1.2, 1.88, -3.15).userData.noShadow = true;
      put(box(1.9, 0.46, 0.16, 0.05), dark, 0, 2.76, -0.62);
      put(new THREE.PlaneGeometry(1.8, 0.38), new THREE.MeshBasicMaterial({ map: D.Tex.text('НЕ ПЫЛИ!', { bg: INK, fg: LIME, w: 512, h: 108, size: 84 }) }), 0, 2.76, -0.53).userData.noShadow = true;
      grp.userData.lamps = [-1, 1].map((s) => put(new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshBasicMaterial({ color: '#ff8a00' }), s * 0.98, 2.62, -0.75));
      // веер воды: две плоские струи от бампера вперёд и вниз; по краю — пена
      put(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 10).rotateZ(PI / 2), white, 0, 0.36, 0.1);
      const fan = (len, y0, spread) => {
        const N = 14, M = 5, pos = [], idx = [];
        for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const q = j / M, a = (i / N - 0.5) * spread, rr = 0.1 + len * q; pos.push(Math.sin(a) * rr, y0 * (1 - q * q) + 0.02 + 0.03 * Math.sin(i * 2.1) * q, Math.cos(a) * rr); }
        for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
      };
      const jet = (c, op) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
      grp.userData.fans = [];
      for (const s of [-1, 1]) for (const [l, y, sp, c, op] of [[1.9, 0.5, 1.15, '#8fdcff', 0.5], [1.35, 0.42, 0.9, '#ffffff', 0.55]]) { const f = put(fan(l, y, sp), jet(c, op), s * 0.62, 0, 0.12); f.userData.noShadow = true; grp.userData.fans.push(f); }
    } else if (type === 'wettrack') {
      // мокрый асфальт за машиной: длинная глянцевая полоса, нарезана по длине — изгибается вместе с дорогой
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 4; const cx = cv.getContext('2d'), gr = cx.createLinearGradient(0, 0, 64, 0);
      gr.addColorStop(0, '#000'); gr.addColorStop(0.14, '#fff'); gr.addColorStop(0.86, '#fff'); gr.addColorStop(1, '#000'); cx.fillStyle = gr; cx.fillRect(0, 0, 64, 4); // мягкие края
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1, 1, 12).rotateX(-PI / 2).translate(0, 0, -0.5), std('#23243a', { roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.55, depthWrite: false, alphaMap: new THREE.CanvasTexture(cv) }));
      p.userData.noShadow = true; grp.add(p);
    } else if (type === 'cup') {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.06, 0.2, 18), std('#ffffff', { map: D.Tex.stripes('#ffffff', PINK, 2, false), roughness: 0.35 })); grp.add(c);
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.076, 18).rotateX(-PI / 2), std('#35b8ff', { roughness: 0.05 })); w.position.y = 0.09; grp.add(w);
    } else if (type === 'dog' || type === 'dog1') {
      const d = D.Chars.buildDog(type === 'dog1'); grp.add(d.root); grp.userData.dog = d;
    } else if (type === 'camera') {
      const dark = std('#2b2442', { roughness: 0.25 }), glass = std('#2f6bff', { roughness: 0.03, metalness: 0.4 });
      const put = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); grp.add(o); return o; };
      put(D.Fx3D.rbox(0.3, 0.2, 0.15, 0.04), dark, 0, 0, 0); put(D.Fx3D.rbox(0.13, 0.08, 0.1, 0.025), dark, 0, 0.12, 0);
      put(new THREE.CylinderGeometry(0.095, 0.08, 0.2, 20).rotateX(PI / 2), dark, 0, -0.01, -0.16); put(new THREE.TorusGeometry(0.09, 0.014, 8, 22), std(PINK, { roughness: 0.3 }), 0, -0.01, -0.23); put(new THREE.SphereGeometry(0.078, 16, 10).scale(1, 1, 0.35), glass, 0, -0.01, -0.255);
      grp.userData.flash = put(D.Fx3D.rbox(0.13, 0.08, 0.05, 0.015), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0.09, 0.15, -0.03);
    } else if (type === 'sign') {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.45), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })); plane.position.y = 0.32; grp.add(plane);
      const stick = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.6, 0.03).translate(0, 0, 0), std('#6b5a4a')); grp.add(stick);
      grp.userData.plane = plane;
    } else if (type === 'flag') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.2).translate(0, 1.1, 0), std('#dddddd')); grp.add(pole);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55, 6, 1).translate(0.45, 0, 0), new THREE.MeshLambertMaterial({ map: D.Tex.text('DUSTY', { bg: PINK, fg: '#ffffff', stripe: LIME, w: 256, h: 128 }), side: THREE.DoubleSide }));
      fl.position.y = 1.95; grp.add(fl); grp.userData.cloth = fl;
    } else if (type === 'pflag') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.5).translate(0, 0.75, 0), std('#dddddd')); grp.add(pole);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.4).translate(0.35, 0, 0), new THREE.MeshLambertMaterial({ map: D.Tex.text('ПЕЙС', { bg: VIOLET, fg: '#ffffff', w: 256, h: 128 }), side: THREE.DoubleSide }));
      fl.position.y = 1.3; grp.add(fl);
    }
    for (const k of ['lamps', 'flash', 'ripple', 'plane', 'cloth', 'fans']) if (grp.userData[k]) [].concat(grp.userData[k]).forEach((o) => { o.userData.keep = true; });
    if (type === 'sign' || type === 'flag' || type === 'pflag') grp.traverse((c) => { c.userData.noShadow = true; }); // тень плаката на дороге читалась как яма
    if (type !== 'dog' && type !== 'dog1') { D.Fx3D.fuse(grp); if (grp.userData.body) D.Fx3D.fuse(grp.userData.body); }
    grp.traverse((c) => { if (c.isMesh && type.indexOf('puddle') < 0 && !c.userData.noShadow) c.castShadow = true; });
    return grp;
  }
  // прозрачное двустороннее three.js рисует в два прохода и каждый кадр заново подбирает шейдер — лишняя работа и мусор
  const onePass = (o) => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true; };
  function take(kind, make) {
    let p = pools[kind];
    if (!p) p = pools[kind] = { list: [], used: 0 };
    if (p.used >= p.list.length) { const o = make(); o.traverse((m) => { onePass(m); if (m.isMesh && m.material.side === THREE.DoubleSide && m.material.map) m.castShadow = false; }); // тень от листа с надписью не видна, а шейдер ради неё собирался бы посреди забега
      scene.add(o); p.list.push(o); }
    const o = p.list[p.used++]; o.visible = true; return o;
  }
  // другая трасса — другие препятствия: модели прошлой отпускаем вместе с надписями, иначе за пять забегов память копится
  let poolRoute = null;
  function dropPools() {
    for (const k in pools) { for (const o of pools[k].list) { o.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => m.dispose()); }); scene.remove(o); } delete pools[k]; }
    D.Tex.dropText();
  }
  function poolsBegin() { for (const k in pools) pools[k].used = 0; }
  function poolsEnd() { for (const k in pools) { const p = pools[k]; for (let i = p.used; i < p.list.length; i++) p.list[i].visible = false; } }

  /* ---------- эффекты вокруг героя ---------- */
  const BOOST_COL = { caffeine: '#ff2e93', magnesium: '#39e27a', puer: '#ff9b2e' };
  let fx = {};
  function buildFx() {
    fx.shield = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#8b5cff', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
    fx.shield.scale.set(0.7, 1.1, 0.7); scene.add(fx.shield);
    fx.aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: D.Tex.radial('rgba(255,255,255,0.7)', 'rgba(255,255,255,0)'), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    fx.aura.scale.set(2.4, 2.8, 1); scene.add(fx.aura);
    fx.rings = [];
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 8, 32).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: '#39e27a', transparent: true, depthWrite: false }));
      scene.add(r); fx.rings.push(r);
    }
    fx.ghosts = [];
  }

  /* ---------- мир ---------- */
  /* Прогрев: до старта один раз рисуем вообще всё, что встретится на трассе, — шейдеры собираются и текстуры уходят в
     видеопамять здесь, а не рывками посреди забега. Проверка: test/stall.py (сборок в забеге — 0). */
  let warm = false, frameN = 0;
  // тень россыпей (InstancedMesh) — своим материалом: на общем three.js пересобирает шейдер всякий раз, когда россыпь сменяет обычный предмет
  const depthI = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  // первая половина: все модели на месте и видимы; возвращает, что вернуть потом
  function warmA(g) {
    warm = false;
    for (const type in D.ITEMS) for (const v of D.ITEMS[type].variants || [{ id: '' }]) take('item_' + type + v.id, () => makeItem(type, v.id || undefined));
    const skin = D.Skins && D.Skins[g.route]; // у трассы свои препятствия — набережные не готовим
    if (!skin) for (const k of ['fanbarrier0', 'fanbarrier1', 'fanbarrier2', 'puddle', 'widepuddle']) take('obs_' + k, () => makeObstacle(k));
    for (const k of skin ? ['sign', 'flag', 'pflag'].concat(skin.wet ? ['wettrack'] : []) : ['truck', 'wettrack', 'scooter', 'scooter1', 'dog', 'dog1', 'camera', 'cup', 'sign', 'flag', 'pflag']) take(k, () => makeObstacle(k));
    if (skin) skin.warm({ take });
    const was = [], look = { skin: '#d49a72', hair: '#2e211a', shirt: PINK, shorts: '#111111', shoes: '#ffffff' };
    crowd.begin(0); for (const z of [0, -50]) for (const female of [false, true]) crowd.add({ x: 0, z }, Object.assign({ female }, look), (J) => D.Chars.poseRun(J, 0, 1)); crowd.end(renderer);
    blobs.begin(); blobs.add(0, 0, 0, 1, 1); blobs.end();
    scene.traverse((o) => {
      if (o.isInstancedMesh && o.castShadow && !o.customDepthMaterial) o.customDepthMaterial = depthI;
      was.push([o, o.visible, o.frustumCulled, o.count]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; // предметы дальних районов тоже собираем заранее
      onePass(o);
    });
    return was;
  }
  /* вторая: рисуем всё, что есть, — тени, картинки и состояния видеокарты готовятся здесь. По частям (k из n): за кадр — своя доля предметов,
     остальные на это время уходят со слоя камеры; полоса подготовки при этом двигается */
  let keepSh = null;
  function warmB(g, was, k, n) {
    const mesh = was.map((q) => q[0]).filter((o) => o.isMesh || o.isSprite || o.isPoints || o.isLine);
    if (!k) {
      keepSh = [renderer.shadowMap.autoUpdate, sun.castShadow]; renderer.shadowMap.autoUpdate = true; sun.castShadow = true; farZ = 1e9; // и тени тоже: их шейдеры иначе собираются на бегу
      // пустой кадр: three.js узнаёт число источников света — иначе для теней соберёт лишний набор шейдеров
      for (const o of mesh) o.layers.mask = 0; sunFar.shadow.needsUpdate = true; renderer.setRenderTarget(C3.target()); renderer.render(scene, camera); renderer.setRenderTarget(null);
    }
    mesh.forEach((o, i) => { o.layers.mask = i % n === k ? 1 : 0; });
    sunFar.shadow.needsUpdate = true; C3.render(scene, camera, sun, sunFar); if (k < n - 1) return false;
    for (const o of mesh) o.layers.mask = 1; renderer.shadowMap.autoUpdate = keepSh[0]; sun.castShadow = keepSh[1]; keepSh = null; sunFar.shadow.needsUpdate = true;
    for (const [o, v, f, c] of was) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = c; }
    const l = late; late = null; if (l) l.forEach((m) => m.dispose()); // материалы прошлого мира держали общие шейдеры — теперь можно отпустить
    return true;
  }
  /* Шейдеры теней — тоже заранее. Для тени three.js берёт свой материал и вид шейдера меняет на ходу: сторона, картинка, вырез по картинке, россыпь, скелет.
     Заказываем всё, что есть в сцене, и все сочетания, которые могут встретиться; материалы держим до следующего забега, иначе three.js выбросит шейдер */
  let depthKeep = [], depthOld = [];
  function depthList() {
    const seen = new Set(), out = [], SIDE = { 0: 1, 1: 0, 2: 2 }, add = (o, m, own, side) => { const k = [own && own !== depthI ? own.uuid : '', side, m.map ? 1 : 0, m.alphaTest > 0 ? 1 : 0, o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0, o.isSkinnedMesh ? 1 : 0].join(); if (seen.has(k)) return; seen.add(k); let d = own && own !== depthI ? own : null; if (!d) { d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depthKeep.push(d); } d.side = side; d.map = m.map || null; d.alphaMap = m.alphaMap || null; d.alphaTest = m.alphaTest || 0; out.push(Object.create(o, { material: { value: d } })); };
    depthOld = depthKeep; depthKeep = []; let skin = null; scene.traverse((o) => { if (!o.isMesh || !o.castShadow) return; if (o.isSkinnedMesh) skin = o; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) add(o, m, o.customDepthMaterial, m.shadowSide != null ? m.shadowSide : SIDE[m.side]); });
    const g = new THREE.PlaneGeometry(0.01, 0.01), m0 = new THREE.MeshBasicMaterial(), a = new THREE.Mesh(g, m0), b = new THREE.InstancedMesh(g, m0, 1); for (const side of [0, 1, 2]) { for (const map of [null, D.Tex.asphalt()]) for (const o of [a, b]) add(o, { map }, null, side); if (skin) add(skin, {}, null, side); }
    return out;
  }
  // Пока новый мир не готов, материалы прошлого не отпускаем: вместе с последним материалом three.js выбрасывает и шейдер, а он почти всегда нужен снова
  let late = null; const matDispose = THREE.Material.prototype.dispose; THREE.Material.prototype.dispose = function () { if (late && late.on) late.push(this); else matDispose.call(this); };
  /* Подготовка забега по частям, чтобы экран не замирал: мир → модели → шейдеры пачками (браузер собирает их параллельно) → прогревочный кадр.
     Возвращает долю готовности 0…1; main.js зовёт каждый кадр и показывает экран подготовки. all — всё сразу, без ожидания. */
  let job = null, lost = false, onStart = false;
  // подготовку бросили на полпути (выбрали другой забег) — возвращаем сцене всё, что меняли для прогрева
  function dropJob(J) { if (J.was) for (const [o, v, f, c] of J.was) { o.visible = v; o.frustumCulled = f; o.layers.mask = 1; if (o.isInstancedMesh) o.count = c; } if (keepSh) { renderer.shadowMap.autoUpdate = keepSh[0]; sun.castShadow = keepSh[1]; keepSh = null; } if (J.f) { try { renderer.getContext().deleteSync(J.f); } catch (e) { /* уже нет */ } } sunFar.shadow.needsUpdate = true; job = null; }
  R.load = function (g, all) {
    if (lost && job) return 0.3; // система отобрала видеокарту — ждём, пока вернёт
    if (job && job.g !== g) dropJob(job);
    if (!job || job.g !== g) { if (curGame === g && !warm) return 1; job = { g, st: 0, i: 0, t: 0 }; if (!all) return 0.02; }
    const J = job, gl = renderer.getContext(), P = renderer.info.programs, ext = gl.getExtension('KHR_parallel_shader_compile');
    if (J.st === 0) { R.prepare(g); J.st = 1; if (!all) return 0.16; }
    if (J.st === 1) { poolsBegin(); J.was = warmA(g); const seen = new Set(); J.list = []; scene.traverse((o) => { for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!m || !m.uuid) continue; const k = m.uuid + (o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0) + (o.isSkinnedMesh ? 's' : ''); if (!seen.has(k)) { seen.add(k); J.list.push(o); } } }); C3.frame(D.R.id || g.route || 'moscow', camera, time, 0); J.dep = depthList(); J.st = 2; if (!all) return 0.26; }
    // не больше шести недособранных шейдеров в очереди: иначе первый же вопрос видеокарте ждёт всю очередь, и экран стоит секундами.
    // Ничего не собирается полторы минуты — идём дальше как есть
    const open = J.open || (J.open = []), room = (max) => { const now = performance.now(); if (!ext || all || open.length < max) return true; if (now - (J.ask || 0) < 80) return false; J.ask = now; for (let i = open.length - 1; i >= 0; i--) if (!open[i].program || gl.getProgramParameter(open[i].program, ext.COMPLETION_STATUS_KHR) !== false) { open.splice(i, 1); J.wt = now; } return open.length < max || now - J.wt > 90000; }, asked = (n) => { if (P.length > n) { open.push(...P.slice(n)); J.wt = performance.now(); } };
    if (J.st === 2) { // заказываем шейдеры: понемногу за кадр
      if (!room(6)) return J.said || 0.26;
      const t0 = performance.now(), n0 = P.length, rt = renderer.getRenderTarget(); renderer.setRenderTarget(C3.target()); renderer.debug.checkShaderErrors = false; /* здесь не ждём каждый шейдер по очереди */ let part = null; const proxy = { isScene: true, fog: scene.fog, environment: scene.environment, traverseVisible: (f) => scene.traverseVisible(f), traverse: (f) => part.forEach(f) };
      while (J.i < J.list.length && (all || (performance.now() - t0 < 12 && P.length - n0 < (ext ? 5 : 2)))) { part = J.list.slice(J.i, J.i + 6); J.i += 6; renderer.compile(proxy, camera); if (!ext && !all) for (let i = J.done || n0; i < P.length; i++) { gl.getProgramParameter(P[i].program, gl.LINK_STATUS); J.done = i + 1; } }
      asked(n0); renderer.debug.checkShaderErrors = true; renderer.setRenderTarget(rt); if (J.i >= J.list.length) { J.st = 2.5; J.acts = []; const px = { isScene: true, fog: null, environment: null, traverseVisible: proxy.traverseVisible }; for (let i = 0; i < J.dep.length; i += 4) { const l = J.dep.slice(i, i + 4); J.acts.push(() => { renderer.setRenderTarget(C3.target()); px.traverse = (f) => l.forEach(f); renderer.compile(px, camera); }); } J.acts.push(...C3.jobs()); J.n = J.acts.length; } if (!all) return (J.said = 0.26 + 0.34 * Math.min(1, J.i / J.list.length)); }
    if (J.st === 2.5) { // тени и проходы — по одному делу за кадр: если делать разом, WebKit молчит секундами и отбирает видеокарту
      if (!room(6)) return J.said; const rt = renderer.getRenderTarget(), n0 = P.length; renderer.debug.checkShaderErrors = false; do { const f = J.acts.shift(); if (f) f(); } while (all && J.acts.length); renderer.debug.checkShaderErrors = true; renderer.setRenderTarget(rt); asked(n0); if (!J.acts.length) J.st = 3; if (!all) return (J.said = 0.6 + 0.2 * (1 - J.acts.length / J.n)); }
    if (J.st === 3) { if (!room(1)) return (J.said = Math.max(J.said || 0, 0.84 - 0.006 * open.length)); J.st = 4; J.k = 0; if (!all) return 0.84; } // рисовать с недособранным шейдером значит замереть намертво — ждём все
    for (const p of P) if (!p._ok) { p._ok = 1; if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) console.error('шейдер не собрался: ' + p.name + ' ' + String(gl.getProgramInfoLog(p.program) || gl.getShaderInfoLog(p.fragmentShader) || '').slice(0, 300)); }
    // порция нарисована — ждём, пока видеокарта её доделает: иначе вся очередь встаёт на первом кадре забега, уже без экрана подготовки
    const n = all ? 1 : 10, at = () => (J.st === 5 ? 0.99 : 0.84 + 0.15 * J.k / n), fence = () => { if (all || !gl.fenceSync) return; J.f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); J.ft = performance.now(); gl.flush(); };
    if (J.f) { if (!all && gl.clientWaitSync(J.f, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - J.ft < 9000) return at(); gl.deleteSync(J.f); J.f = null; }
    if (J.st < 5) { if (!warmB(g, J.was, all ? 0 : J.k, n)) { J.k++; fence(); return at(); } for (const m of depthOld) m.dispose(); depthOld = []; J.st = 5; if (!all) { fence(); return 0.99; } }
    job = null; R.loaded = P.length; return 1;
  };
  // призовые вещи героя: on — что надето (копилка в main.js); на Луне без шлема нельзя
  let trail = null, worn = {};
  R.wear = (on) => { worn = on || {}; if (player) R.dress(); };
  R.worn = () => worn;
  R.dress = () => { if (D.Prizes3D && player) D.Prizes3D.wear(player, worn, curGame && curGame.route === 'moon' ? 'helmet' : null); };
  R.prepare = function (g) {
    if (curGame === g) return;
    if (!late) late = []; late.on = true;
    if (world) D.World3D.dispose(world, scene);
    if (poolRoute !== g.route) { dropPools(); poolRoute = g.route; }
    crowd.hats = null; world = D.World3D.build(scene, g);
    if (!trail && D.Prizes3D) trail = new D.Prizes3D.Trail(scene);
    curGame = g; warm = true; R.dress(); late.on = false;
    camState.x = 0; camState.y = 3.4; camState.back = 6.9;
  };

  /* ---------- кадр ---------- */
  const LATE2 = new THREE.Color(), LATE_FOG = new THREE.Color('#ffd0b4'), LATE_SUN = new THREE.Color('#ffb870');
  // живость героя: пружина на толчке и приземлении, пыль из-под стоп, встряска камеры
  const an = { sq: 0, sv: 0, air: false, foot: 0, shake: 0, jumpN: 0, hit: 0, pick: 0 };
  // Адаптивное качество: если кадр стабильно дольше 26 мс — по шагу: мягче разрешение → без теней толпы → ещё мягче → без теней.
  // Ровные 30 кадров/с при любом качестве — это ограничение системы (режим энергосбережения iPhone), а не слабый телефон:
  // тогда возвращаем полное качество и больше не трогаем.
  let ftAvg = 16, qTimer = 0, lastNow = 0, cap30 = 0, qLock = false, qCapped = false, upTimer = 0, upNeed = 600, ups = 0;
  function setQuality(l) {
    const q = QL[l]; qLevel = l;
    const nd = Math.min(maxDpr, q.dpr);
    if (nd !== dpr) { dpr = nd; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); C3.resize(W * dpr, H * dpr); }
    C3.setLevel(l);
    if (crowd && crowd.setShadow) crowd.setShadow(q.crowdShadow);
    // Тени целиком НЕ выключаем: это пересборка всех шейдеров разом — на iPhone игра замирала (27.12.2026, Лужники).
    // На самой лёгкой ступени карта теней просто обновляется через два кадра на третий (см. R.render)
  }
  function adapt() {
    const now = performance.now();
    if (lastNow) { const ft = Math.min(100, now - lastNow); ftAvg += (ft - ftAvg) * 0.05; cap30 += ((ft > 30 && ft < 37 ? 1 : 0) - cap30) * 0.03; }
    lastNow = now; qTimer++;
    if (qLock) return;
    // тяжёлое место позади (кадры снова быстрые 10 с подряд) — возвращаем качество на шаг; каждый следующий возврат ждёт вдвое дольше
    if (qLevel > 0 && !qCapped && ups < 1) { // не больше одного возврата за забег: каждая смена пересоздаёт экранный буфер
      upTimer = ftAvg < 18.5 ? upTimer + 1 : 0;
      if (upTimer > upNeed) { setQuality(qLevel - 1); ups++; upTimer = 0; qTimer = 0; upNeed = Math.min(upNeed * 2, 7200); return; }
    }
    if (qTimer <= 120) return;
    if (qCapped) { if (ftAvg > 42) { setQuality(QL.length - 1); qLock = true; } return; } // на полном качестве хуже 30 к/с — телефон и правда слабый
    if (ftAvg > 26) {
      if (qLevel < QL.length - 1) { setQuality(qLevel + 1); qTimer = 0; }
      else if (cap30 > 0.85) { qCapped = true; setQuality(0); qTimer = 0; }
    }
  }
  // на заставке 30 кадров в секунду — норма; если выходит меньше 18, сразу начинаем на ступень легче
  let stAt = 0, stAvg = 33, stN = 0;
  function slowStart() { const now = performance.now(), ft = now - stAt; stAt = now; if (ft > 400) { stN = 0; stAvg = 33; return; } stAvg += (ft - stAvg) * 0.06; if (++stN > 70 && stAvg > 56 && !qLock && qLevel < 2) { setQuality(qLevel + 1); stN = 0; stAvg = 33; } lastNow = 0; }
  // после обрыва забега (main.js) начинаем на ступень-две легче: n — сколько раз забег уже обрывался
  R.startLighter = (n) => { fxLite = n > 1; setQuality(Math.min(QL.length - 1, 1 + n)); qLock = true; };
  R._setQuality = (l) => { qLock = true; setQuality(Math.max(0, Math.min(QL.length - 1, l))); }; // для проверок в браузере
  D._scene = () => scene; R._renderer = () => renderer; // для проверок
  R._time = (t) => { time = t; }; // для снимков: какое движение разминки в кадре
  R.quality = () => ({ level: qLevel, ft: ftAvg });
  // карта тени по участку дороги: [влево, вправо, назад, вперёд, высота предметов]; сетка привязана к своим точкам — край тени не дрожит на бегу
  const SH_NEAR = [-8.5, 8.5, 4, 30, 2.6], SH_FAR = [-34, 34, -14, 185, 16], sR = new THREE.Vector3(), sU = new THREE.Vector3(), sC = new THREE.Vector3();
  function aimShadow(l, sd, px, pz, b) {
    sR.set(0, 1, 0).cross(sd).normalize(); sU.copy(sd).cross(sR).normalize(); let r0 = 1e9, r1 = -1e9, u0 = 1e9, u1 = -1e9;
    for (let i = 0; i < 8; i++) { sC.set(b[i & 1], i & 2 ? b[4] : 0, i & 4 ? b[2] : -b[3]); const r = sC.dot(sR), v = sC.dot(sU); r0 = Math.min(r0, r); r1 = Math.max(r1, r); u0 = Math.min(u0, v); u1 = Math.max(u1, v); }
    const cam = l.shadow.camera, w = (r1 - r0) / 2, h = (u1 - u0) / 2, n = l.shadow.mapSize.x, tr = 2 * w / n, tu = 2 * h / n;
    if (cam.right !== w || cam.top !== h) { cam.left = -w; cam.right = w; cam.top = h; cam.bottom = -h; cam.near = 1; cam.far = 260; cam.updateProjectionMatrix(); }
    sC.set(px, 0, Z(pz)).addScaledVector(sR, (r0 + r1) / 2).addScaledVector(sU, (u0 + u1) / 2);
    const a = sC.dot(sR), c = sC.dot(sU); sC.addScaledVector(sR, Math.round(a / tr) * tr - a).addScaledVector(sU, Math.round(c / tu) * tu - c);
    l.target.position.copy(sC); l.target.updateMatrixWorld(); l.position.copy(sC).addScaledVector(sd, 130);
  }
  R.render = function (g, dt, state) {
    if (job || curGame !== g) R.load(g, true); // обычно всё готово заранее (R.load); проверки зовут отрисовку сразу
    if (!(state && state.start)) adapt(); else slowStart(); // заставка рисуется вполсилы — у неё своя мерка
    time += dt;
    const cut = state && state.cut != null && D.Duck ? state.cut : -1; // сценка «Утка-1» после первого места в Бостоне
    const start = state && state.start > 0 && D.Start ? state.start : 0; if (onStart && !start) { C3.u.uFill.value.set(0, 0, 0); if (C3.dof) C3.dof.value.x = 0; } onStart = start > 0; // живая заставка (start3d.js): 1 — герой разминается под аркой, к нулю камера уходит на место
    if (cut >= 0 && !D.Duck.on()) D.Duck.start(scene);
    if (cut >= 0 && cut >= D.Duck.SPACE) { D.Duck.space({ renderer, camera, player, worn }, cut, dt); cutOverlay(cut, dt); return; }
    const km = D.zToKm(g.pz);
    // камера
    const boost = g.boostT > 0 ? 1 : 0;
    const back = 6.9 + (reduced ? 0 : boost * 0.6 + clamp((g.speed - 16) / 10, 0, 0.6) * 0.6);
    camState.back += (back - camState.back) * Math.min(1, dt * 2.5);
    camState.x += (g.px * 0.55 - camState.x) * Math.min(1, dt * 5);
    camState.y += (3.4 + g.y * 0.35 - camState.y) * Math.min(1, dt * 6);
    camera.position.set(camState.x, camState.y, Z(g.pz - camState.back));
    camera.rotation.set(-pitch, 0, 0);
    const fovBoost = reduced ? 0 : boost * 4;
    const baseFov = 2 * Math.atan((H / 2) / Math.min(H * 0.78, W * 1.6)) * 180 / PI;
    camera.fov += (baseFov + fovBoost - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
    // дорога плавно виляет: изгиб зависит от места на трассе, а не от времени; у старта прямо
    const sway = reduced ? 0 : clamp(g.pz / 120, 0, 1) * (D.R.curve || 0) + clamp(g.pz / 120, 0, 1) * (D.R.sway ? D.R.sway * (0.62 * Math.sin(g.pz / 58) + 0.38 * Math.sin(g.pz / 27 + 1)) : 0.7 * Math.sin(g.pz / 105) + 0.3 * Math.sin(g.pz / 41 + 1));
    D.Fx3D.setBend(camera, sway);
    an.shake = Math.max(0, an.shake - dt * 2.6);
    if (g.hitT > an.hit + 0.1 && !reduced) an.shake = 1;
    if (!reduced && an.shake > 0) { const q = an.shake * an.shake; camera.position.x += Math.sin(time * 61) * 0.09 * q; camera.position.y += Math.sin(time * 47) * 0.08 * q; camera.rotation.z = Math.sin(time * 39) * 0.012 * q; }

    if (start) D.Start.view(start, g, camera, W, H, dt, time);
    D.World3D.update(world, g, camera, time, km);
    // свет и туман
    const late = clamp((km - 26) / 16, 0, 1);
    scene.fog.far = D.R.fog ? D.R.fog[2] : 338; scene.fog.near = scene.fog.far * (D.R.fog ? 0.52 : 0.7); // дальше — только воздух: предметы растворяются в небе
    C3.frame(g.route || 'moscow', camera, time, late); const sd = C3.sunDir();
    aimShadow(sun, sd, g.px * 0.5, g.pz, SH_NEAR);
    if (Math.abs(g.pz - farZ) > 9) { farZ = g.pz; aimShadow(sunFar, sd, 0, g.pz, SH_FAR); sunFar.shadow.needsUpdate = true; }

    if (warm) { poolsBegin(); warmB(g, warmA(g), 0, 1); }
    renderer.shadowMap.autoUpdate = QL[qLevel].shadows; if (!QL[qLevel].shadows && ++frameN % 3 === 0) renderer.shadowMap.needsUpdate = true;
    poolsBegin();
    crowd.begin(Z(g.pz)); blobs.begin();
    const zb = Z(g.pz);
    const labels = [];

    // герой
    player.root.position.set(g.px, g.y, Z(g.pz));
    if (start) player.root.position.x += D.Start.shift(start);
    player.root.rotation.set(0, 0, -clamp(g.vx * 0.026, -0.27, 0.27) * (reduced ? 0.5 : 1));
    player.root.rotation.y = -clamp(g.vx * 0.03, -0.32, 0.32) * (reduced ? 0 : 1);
    const air = g.y > 0.05;
    if (air && !an.air) { an.sv = 4.2; an.jumpN++; bits.dust(g.px, zb, 7, 0); }
    if (!air && an.air) { an.sv = -5.2; bits.dust(g.px, zb, 12, 0); }
    an.air = air;
    an.sv += (-190 * an.sq - 15 * an.sv) * Math.min(dt, 0.033); an.sq = clamp(an.sq + an.sv * Math.min(dt, 0.033), -0.2, 0.2);
    const sq = reduced ? 0 : an.sq; player.root.scale.set(1 - sq * 0.55, 1 + sq, 1 - sq * 0.55);
    const foot = Math.floor(g.phase / PI);
    if (foot !== an.foot) { an.foot = foot; if (!air && g.speed > 9 && !reduced) bits.dust(g.px + (foot % 2 ? 0.1 : -0.1), zb + 0.1, g.boostT > 0 ? 4 : 2, 1.2, g.boostT > 0 ? BOOST_COL[g.boostKind] : null); }
    if (g.pickT > an.pick + 0.1) bits.burst(g.px, g.y + 1.15, zb - 0.3, -g.speed * 0.55, [g.pickColor, '#ffffff', LIME, PINK]);
    an.pick = g.pickT; an.hit = g.hitT;
    blobs.add(player.root.position.x, 0.02, zb, 0.95 - g.y * 0.35, 0.8 - g.y * 0.3);
    const hop = start ? D.Start.jump() : null; if (hop) { const q = hop.t / 0.62, y = 4 * q * (1 - q) * 0.62; player.root.position.y = y; D.Chars.poseJump(player, q * 2 - 1, hop.side); if (!hop.up) { hop.up = 1; bits.dust(player.root.position.x, zb, 14, 0); } if (q > 0.93 && !hop.dn) { hop.dn = 1; bits.dust(player.root.position.x, zb, 18, 0); an.sv = -4.6; } }
    else if (start) { D.Chars.poseWarm(player, reduced ? 1.2 : time, start); const f2 = Math.floor(time * 8.4 / PI); if (start > 0.8 && f2 !== an.warm) { an.warm = f2; if ((time % 21) < 4.7) bits.dust(player.root.position.x + (f2 % 2 ? 0.1 : -0.1), zb + 0.06, 2, 0.4); } }
    else if (air) D.Chars.poseJump(player, -g.vy / (D.R.jumpV || D.JUMP_V), an.jumpN % 2);
    // бег, а без геля или питья — шаг (g.walkFrac 0…1 — плавный переход)
    else D.Chars.poseGait(player, g.state === 'idle' ? 0 : g.phase, g.speed > 0.5 ? clamp(0.75 + g.speed / 40, 0.75, 1.25) : 0.05, g.hitT > 0 ? 0.32 : 0.13, g.walkFrac || 0);
    if (cut >= 0) { const q = D.Duck.street({ g, camera, player, reduced }, cut, dt); if (q.y < 12) blobs.add(q.x, 0.022, q.z, 3.4 - q.y * 0.2, 7 - q.y * 0.3); }
    if (D.Prizes3D) {
      D.Prizes3D.animate(player, time, g.speed > 1 ? 1 : 0.1); if (player.sway) player.sway(g.speed > 1 ? g.phase / 9.2 : time * 0.2, g.speed > 1 ? 1 : 0.15, g.vx);
      const p = D.prize && D.prize(worn.trail); trail.update(p ? p.look : null, g.px, g.y, Z(g.pz) + 0.25, g.speed > 3 ? dt : start ? dt * 0.35 : 0, reduced ? null : bits, g.speed);
    }
    const blink = g.invulnT > 0 && g.pacerT <= 0 && !reduced && Math.floor(g.invulnT * 12) % 2;
    const bk = g.boostT > 0 ? g.boostKind : '';
    player.mats.shirtTex.emissive.set(bk ? BOOST_COL[bk] : '#000000');
    player.mats.shirtTex.emissiveIntensity = bk ? 0.25 + 0.1 * Math.sin(time * 10) : blink ? 0.2 : 0;

    // эффекты героя
    fx.shield.visible = g.pacerT > 0;
    if (fx.shield.visible) { fx.shield.position.set(g.px, g.y + 0.95, Z(g.pz)); fx.shield.material.opacity = g.pacerT < 2 ? 0.08 + 0.08 * Math.abs(Math.sin(time * 8)) : 0.16; }
    fx.aura.visible = !!bk;
    if (fx.aura.visible) { fx.aura.position.set(g.px, g.y + 1.0, Z(g.pz) + 0.3); fx.aura.material.color.set(BOOST_COL[bk]); }
    // выпил шот: вспышка под ногами и цветной хвост, пока держится
    if (g.shotT > 0.5 && !an.shot) { bits.burst(g.px, 0.6, Z(g.pz), -g.speed * 0.2, [BOOST_COL[g.boostKind] || '#ff9b2e', '#ffffff', '#ffe14a']); if (!reduced) an.shake = 0.5; } an.shot = g.shotT > 0.5;
    if (bk && !reduced) bits.one(g.px + (Math.random() - 0.5) * 0.5, g.y + 0.15 + Math.random() * 0.9, Z(g.pz) + 0.25, (Math.random() - 0.5) * 0.8, 0.8 + Math.random(), 3 + Math.random() * 3, 0.06 + Math.random() * 0.07, 0.34, Math.random() < 0.4 ? '#ffe14a' : BOOST_COL[bk], -2);
    fx.rings.forEach((r, i) => {
      r.visible = bk === 'magnesium';
      if (!r.visible) return;
      const q = (time * 0.8 + i / 3) % 1;
      r.position.set(g.px, g.y + q * 2, Z(g.pz)); r.material.opacity = (1 - q) * 0.8; r.scale.setScalar(1 + q * 0.3);
    });
    if (g.pacerT > 0) {
      const pz = g.pz + 2.6, px = g.px + 0.55;
      crowd.add({ x: px, z: Z(pz) }, { skin: '#d9a07a', hair: '#2b1d16', shirt: VIOLET, shorts: '#111', shoes: LIME }, (J) => D.Chars.poseRun(J, g.phase + 1, 1, 0.12));
      const f = take('pflag', () => makeObstacle('pflag')); f.position.set(px + 0.25, 0.9, Z(pz)); f.rotation.y = 0;
    }

    // соперники
    const vis = [];
    for (const rv of g.rivals) { const dz = rv.z - g.pz; if (dz > -2.2 && dz < 170) vis.push(rv); }
    vis.sort((a, b) => Math.abs(a.z - g.pz) - Math.abs(b.z - g.pz));
    // на масс-старте в кадре много бегунов: рисуем ближайших 36, подписываем ближайших 12
    for (let i = 0; i < Math.min(36, vis.length); i++) {
      const rv = vis[i];
      crowd.add({ x: rv.x, y: rv.y || 0, z: Z(rv.z) }, rv.look, (J) => (state && state.start != null ? D.Chars.poseWarm(J, time * (0.9 + (rv.phase % 1) * 0.2) + rv.phase * 7, 1) : D.Chars.poseRun(J, rv.phase, 0.8 + rv.v / 60, 0.12))); // до выстрела разминаются все
      const dz = rv.z - g.pz;
      if (dz < 60) blobs.add(rv.x, 0.02, Z(rv.z), 0.85, 0.75);
      if (i < 12 && dz > -0.5 && dz < 70) labels.push({ x: rv.x, y: 2.1, z: rv.z, name: (rv.star ? '★ ' : '') + (rv.label || rv.name), star: rv.star, dz }); // над бегуном — только фамилия
    }

    // болельщики, гуляющие, диджей
    const sc = g.scenery;
    const zFrom = g.pz - camState.back + 1, zTo = g.pz + 150;
    let lo = 0, hi = sc.fans.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sc.fans[m].z < zFrom) lo = m + 1; else hi = m; }
    for (let i = lo; i < sc.fans.length && sc.fans[i].z < zTo; i++) {
      const f = sc.fans[i], cw = f.zone ? crowdFar : crowd;
      if (cw.full()) continue;
      if (f.zone && f.z > g.pz + 85) continue; // танцпол Лужников — только ближняя часть
      const pose = f.sign ? 'sign' : f.pose;
      if (f.z < g.pz + 45) blobs.add(f.x, 0.075, Z(f.z), 0.8, 0.7);
      const ry = 2.5 + (f.phase - 3) * 0.08;
      cw.add({ x: f.x, z: Z(f.z), ry }, f.look, (J) => D.Chars.posePerson(J, pose, time, f.phase));
      if (f.sign && f.z < g.pz + 110) {
        const s = take('sign', () => makeObstacle('sign'));
        const tex = D.Tex.text(f.sign, { bg: (f.phase * 10 | 0) % 3 === 0 ? PINK : (f.phase * 10 | 0) % 3 === 1 ? LIME : '#ffffff', fg: (f.phase * 10 | 0) % 3 === 0 ? '#ffffff' : INK, w: 256, h: 92 });
        if (s.userData.plane.material.map !== tex) { s.userData.plane.material.map = tex; s.userData.plane.material.needsUpdate = true; }
        s.position.set(f.x - 0.05, 2.05 + (f.pose === 'jump' ? 0 : 0), Z(f.z) + 0.05); s.rotation.y = -0.64;
      } else if (f.flag && f.z < g.pz + 110) {
        const fl = take('flag', () => makeObstacle('flag'));
        fl.position.set(f.x + 0.3, 0, Z(f.z)); fl.rotation.y = -0.6;
        if (!reduced) fl.userData.cloth.rotation.y = Math.sin(time * 3 + f.phase) * 0.25;
      }
    }
    for (const w of sc.walkers) {
      let z = w.z0 + w.v * g.t, dir = Math.sign(w.v);
      if (w.range) { const p = ((w.v * g.t) % (w.range * 2) + w.range * 2) % (w.range * 2); z = w.z0 + (p < w.range ? p : w.range * 2 - p); dir = p < w.range ? Math.sign(w.v) : -Math.sign(w.v); }
      if (z < zFrom || z > zTo || crowd.full()) continue;
      const ry = dir > 0 ? 0 : PI;
      if (w.kind === 'jogger') crowd.add({ x: w.x, z: Z(z), ry }, w.look, (J) => D.Chars.poseRun(J, time * 6 + w.phase, 0.7, 0.1));
      else crowd.add({ x: w.x, z: Z(z), ry }, Object.assign({ female: true }, w.look), (J) => D.Chars.posePerson(J, w.chat && Math.sin(time * 0.7 + w.phase) > 0 ? 'chat' : 'walk', time, w.phase));
    }
    if (sc.dj.z > zFrom && sc.dj.z < g.pz + 200) {
      const lx = sc.dj.x + Math.sin(-1.05) * -0.1, lz = Z(sc.dj.z) + Math.cos(-1.05) * -0.1;
      crowd.add({ x: lx, y: 0.06, z: lz, ry: 2.09 }, { skin: '#d9a07a', hair: '#1c1c1c', shirt: VIOLET, shorts: '#111', shoes: '#fff', cap: PINK, glasses: true }, (J) => D.Chars.posePerson(J, 'dj', time, 1));
      const dzj = sc.dj.z - g.pz;
      if (dzj > -0.5 && dzj < 70) labels.push({ x: sc.dj.x, y: 2.5, z: sc.dj.z, name: '★ DJ KIM', star: true, dz: dzj });
    }
    // диджеи на сценах зоны Лужников
    for (const sg of sc.stages || []) {
      if (sg.z < zFrom || sg.z > g.pz + 200 || crowd.full()) continue;
      crowd.add({ x: sg.x, y: 0.75, z: Z(sg.z), ry: 2.17 }, sg.look || (sg.look = D.randomLook(D.rng(Math.round(sg.z)), false)), (J) => D.Chars.posePerson(J, 'dj', time, sg.z));
    }
    const lvl = state.musicLevel || 0;
    if (world.speakers) world.speakers.forEach((s) => s.scale.setScalar(1 + (reduced ? 0 : lvl * 0.12 * Math.max(0, Math.sin(time * 13)))));

    // предметы и препятствия
    const skin = D.Skins && D.Skins[g.route], api = { g, time, reduced, crowd, blobs, bits, take, Z };
    if (world.world && world.world.crowd) world.world.crowd(world, api);
    const objs = g.plan.objs;
    // мокрый след поливалки виден, и когда сама машина уже позади
    for (const o of g._trucks || (g._trucks = objs.filter((q) => q.type === 'truck'))) {
      const end = o.zr + D.TRUCK.v * D.TRUCK.far, from = Math.max(o.z + 2, g.pz - 14), len = end - from;
      if ((skin && !skin.wet) || !o.moving || len < 1 || from > g.pz + 200) continue; // мокрый след — только от поливалки
      const w = take('wettrack', () => makeObstacle('wettrack')); w.position.set(o.x, 0.013, Z(from)); w.scale.set(1, 1, len);
    }
    for (let i = Math.max(0, g.objIdx - 2); i < objs.length; i++) {
      const o = objs[i]; if (o.z > g.pz + 260) break;
      if (o.taken || o.off || o.z < g.pz - (o.type === 'truck' ? 16 : o.hit ? 6 : 1.2)) continue;
      if (o.kind === 'item') {
        if (o.type === 'highfive') {
          crowd.add({ x: o.x, z: Z(o.z), ry: PI * 0.92 }, { skin: '#f1c9a5', hair: '#5a3a22', shirt: PINK, shorts: '#1e1e28', shoes: '#fff', cap: LIME }, (J) => D.Chars.posePerson(J, 'highfive', time, o.z));
        }
        const it = take('item_' + o.type + (o.variant || ''), () => makeItem(o.type, o.variant));
        it.position.set(o.x, 0, Z(o.z));
        const m = it.userData.model;
        it.userData.ring.visible = !o.high; // шот над барьером висит на высоте прыжка
        if (m) { m.position.y = (o.high ? 1.72 : 0.95) + (reduced ? 0 : Math.sin(time * 3 + o.z) * 0.09); m.scale.setScalar(1.38); m.rotation.y = reduced ? 0.4 : time * 1.6 + o.z; }
        it.userData.ring.material.opacity = 0.4 + 0.3 * Math.sin(time * 4 + o.z);
      } else {
        if (o.hit && !o._k) { o._k = { t: 0, s: g.px > o.x ? -1 : 1 }; if (o.z > g.pz - 2) { if (o.type === 'puddle') bits.splash(o.wide ? g.px : o.x, Z(o.z), -g.speed * 0.3, D.R.snow); else bits.crash(o.x, 0.7, Z(o.z), -g.speed * 0.4); } }
        if (o._k) o._k.t += dt;
        if (skin && skin[o.type]) { // у трассы свои препятствия (D.Skins)
          if (o.type !== 'puddle' && o.type !== 'truck' && o.z < g.pz + 70) blobs.add(o.x, 0.022, Z(o.z), o.type === 'fanbarrier' ? 1.7 : o.type === 'scooter' || o.type === 'rider' ? 1.5 : 0.95, 0.85);
          skin[o.type](o, api); continue;
        }
        if (o.type !== 'puddle' && o.type !== 'truck' && o.z < g.pz + 70) blobs.add(o.x, 0.022, Z(o.z), o.type === 'fanbarrier' ? 1.7 : o.type === 'scooter' || o.type === 'rider' ? 1.5 : 0.95, 0.85);
        if (o.type === 'photographer') {
          const ry = o.walking ? PI / 2 + 0.3 : PI * 0.92;
          crowd.add({ x: o.x, z: Z(o.z), ry }, { skin: '#e0ac85', hair: '#2b1d16', shirt: '#ffd23f', shorts: '#2f3a55', shoes: '#222', cap: '#1e1e28' },
            (J) => D.Chars.posePerson(J, o.walking ? 'walk' : 'camera', time, o.z));
          const cam = take('camera', () => makeObstacle('camera'));
          if (o.walking) { cam.position.set(o.x + 0.3, 1.0, Z(o.z)); cam.rotation.set(0, ry, 0); }
          else { cam.position.set(o.x - 0.02, 1.62, Z(o.z) + 0.26); cam.rotation.set(0, ry, 0); }
          cam.userData.flash.visible = o.walking ? false : (time * 1.7 + o.z) % 1 < 0.16;
        } else if (o.type === 'scooter' || o.type === 'rider') {
          // встречный (rider) — в красной майке, едет прямо на героя; обычный —
          // едет поперёк трассы справа налево; ездок стоит на деке
          // разворачивается плавно, лицом к герою; на ходу смотрит туда, куда едет
          const tn = o.turn == null ? -1 : o.turn, ry = PI + tn * PI / 2;
          crowd.add({ x: o.x, y: 0.15, z: Z(o.z), ry }, o.alt ? { skin: '#f1c9a5', hair: '#e8c15a', longHair: true, female: true, shirt: '#ffffff', shorts: VIOLET, shoes: PINK, cap: PINK } : { skin: '#d9a07a', hair: '#1c1c1c', shirt: o.type === 'rider' ? '#ff3a2e' : '#3a7bff', shorts: '#2f3a55', shoes: '#ffffff', cap: o.type === 'rider' ? '#ffffff' : '#1e1e28' },
            (J) => D.Chars.posePerson(J, 'scooter', time, o.zr || o.z));
          const sk = o.alt ? 'scooter1' : 'scooter', sc2 = take(sk, () => makeObstacle(sk)); sc2.position.set(o.x, 0, Z(o.z)); sc2.rotation.y = ry;
        } else if (o.type === 'volunteer') {
          // волонтёр в оранжевом жилете протягивает стакан; «коварный» шагает в соседнюю полосу
          crowd.add({ x: o.x, z: Z(o.z), ry: o.walking ? PI + o.step * 0.9 : PI }, { skin: '#e3b18c', hair: '#5a3a22', longHair: (o.z | 0) % 2 === 0, female: (o.z | 0) % 2 === 0, shirt: '#ff7a1a', shorts: '#2f3a55', shoes: '#222', cap: '#ffffff' },
            (J) => D.Chars.posePerson(J, o.walking ? 'walk' : 'offer', time * (o.walking ? 2.4 : 1), o.z));
          const cup = take('cup', () => makeObstacle('cup')); cup.position.set(o.x - 0.2, 1.27, Z(o.z) + 0.52);
        } else if (o.type === 'truck') {
          const q = o._k ? o._k.t : 0, dir = o.lane ? 1 : -1; // задел — машина шарахается от героя к краю дороги
          const tr = take('truck', () => makeObstacle('truck')); tr.position.set(o.x + dir * 24 * q, reduced ? 0 : Math.abs(Math.sin(time * 9)) * 0.025, Z(o.z)); tr.rotation.y = 0;
          if (q > 0.4) tr.visible = false;
          const on = Math.floor(time * 6) % 2; tr.userData.lamps.forEach((l, k) => l.material.color.set(k === on ? '#fff1a0' : '#ff6a00'));
          tr.userData.fans.forEach((f, k) => { const w = reduced ? 1 : 0.92 + 0.1 * Math.sin(time * 21 + k * 1.9); f.scale.set(1, w, w); });
          if (!o._k) for (const dz of [1.2, 4.2]) blobs.add(o.x, 0.022, Z(o.z + dz), 2.6, 0.85);
          if (!reduced && o.moving && o.z > g.pz - 1 && o.z < g.pz + 45) for (let i = 0; i < 2; i++) bits.one(o.x + (Math.random() - 0.5) * 2.4, 0.12, Z(o.z) + 0.8 + Math.random() * 1.1, (Math.random() - 0.5) * 2.2, 1.2 + Math.random() * 1.6, 3, 0.05 + Math.random() * 0.06, 0.4, i ? '#ffffff' : '#7fd6ff', 9);
        } else if (o.type === 'dog') {
          const dk = o.alt ? 'dog1' : 'dog', d = take(dk, () => makeObstacle(dk));
          d.position.set(o.x, 0, Z(o.z)); d.rotation.y = PI + (o.turn == null ? o.dir : o.turn) * PI / 2; // разворот у края — мордой к герою
          d.userData.dog.animate(time);
        } else {
          const kind = o.type === 'fanbarrier' ? 'fanbarrier' + (Math.abs(Math.round(o.z * 7)) % 3) : o.wide ? 'widepuddle' : o.type;
          const ob = take('obs_' + kind, () => makeObstacle(kind));
          ob.position.set(o.x, 0, Z(o.z)); ob.rotation.set(0, o.type === 'puddle' && Math.round(o.z) % 2 ? PI : 0, 0); // лужи не под копирку
          ob.scale.setScalar(o.by ? clamp((o.z - o.by.z - D.TRUCK.len) / 3, 0.05, 1) : 1); // лужа от поливалки растекается
          if (o.type === 'fanbarrier') {
            const near = o.z - g.pz, bd = ob.userData.body;
            // подпрыгивает, когда герой близко, — заметно, что пора прыгать
            const hop = reduced || near > 26 ? 0 : Math.abs(Math.sin(time * 6 + o.x)) * 0.05;
            bd.position.set(0, hop, 0); bd.scale.set(1 - hop * 0.6, 1 + hop * 1.2, 1); bd.rotation.set(0, 0, 0);
            if (o._k) { const q = o._k.t; bd.position.set(o._k.s * 3.4 * q, 0.4 + 5.2 * q - 9 * q * q, -g.speed * 0.6 * q); bd.rotation.set(-7 * q, 2 * q, o._k.s * 6 * q); ob.visible = q < 1.1; }
            const on = Math.floor(time * 4 + o.x) % 2; ob.userData.lamps.forEach((l, k) => l.material.color.set(k === on ? '#fff1a0' : '#ff8a00'));
          }
          if (o.type === 'puddle') { const q = reduced ? 0.4 : (time * 0.8 + o.z) % 1; ob.userData.ripple.scale.set(0.12 + q * 0.42, 1, 0.08 + q * 0.26); ob.userData.ripple.material.opacity = 0.5 * (1 - q); }
        }
      }
    }
    poolsEnd();
    crowd.end(renderer); blobs.end(); bits.update(dt, camera);

    C3.lens.speed = reduced ? 0 : clamp((g.speed - 15) / 12, 0, 1) * 0.55 + (g.boostT > 0 ? 0.45 : 0); C3.render(scene, camera, sun, sunFar);
    if (cut >= 0) { cutOverlay(cut, dt); return; }
    if (start > 0.35) labels.length = 0; // на заставке имён нет
    drawOverlay(g, dt, labels);
    D.Msg.draw(octx, W, H, dt);
  };

  /* ---------- 2D-слой: имена и экранные эффекты ---------- */
  function project(x, y, z) {
    v3.set(x, y, Z(z)).applyMatrix4(camera.matrixWorldInverse);
    if (v3.z > -0.3) return null;
    D.Fx3D.bendPoint(v3).applyMatrix4(camera.projectionMatrix);
    return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H };
  }
  // конец сценки: герой возвращается на улицу, утка убирается
  R.cutEnd = function () { if (D.Duck && D.Duck.on()) { D.Duck.stop(player); R.dress(); camera.up.set(0, 1, 0); } };
  function cutOverlay(cut, dt) {
    octx.setTransform(odpr, 0, 0, odpr, 0, 0); octx.clearRect(0, 0, W, H); const f = D.Duck.flash(cut); if (f > 0) { octx.fillStyle = 'rgba(255,255,255,' + f + ')'; octx.fillRect(0, 0, W, H); }
    octx.globalAlpha = 1; D.Msg.draw(octx, W, H, dt);
  }
  function drawOverlay(g, dt, labels) {
    const c = octx;
    c.setTransform(odpr, 0, 0, odpr, 0, 0);
    c.clearRect(0, 0, W, H);
    // имена: без плашек, лёгкая волна, ближние приоритетнее
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    labels.sort((a, b) => a.dz - b.dz);
    const boxes = [];
    for (const lb of labels) {
      const p = project(lb.x, lb.y, lb.z); if (!p) continue;
      const dist = lb.z - (g.pz - camState.back);
      const size = clamp(H * 0.62 / dist * 0.55, 10, 17);
      const w = D.Labels.width(lb.name, lb.star, size); // шрифт в кадре не трогаем — см. labels.js
      if (p.x < -30 || p.x > W + 30) continue; // за краем экрана — не рисуем
      p.x = clamp(p.x, w / 2 + 6, W - w / 2 - 6); // у края (дорожка соперников слева) имя целиком остаётся на экране
      const box = { x0: p.x - w / 2 - 2, x1: p.x + w / 2 + 2, y0: p.y - size - 2, y1: p.y + 4 };
      if (boxes.some((b) => b.x0 < box.x1 && b.x1 > box.x0 && b.y0 < box.y1 && b.y1 > box.y0)) continue;
      boxes.push(box);
      c.globalAlpha = clamp((70 - lb.dz) / 20, 0, 1);
      D.Labels.draw(c, lb.name, lb.star, p.x, p.y, size, reduced ? 0 : size * 0.12, time);
    }
    c.globalAlpha = 1;
    const ps = project(g.px, g.y + 1.2, g.pz);
    R.playerScreen = ps;
    // линии скорости
    const f = D.speedFactors(g);
    const fast = !reduced && (g.boostT > 0 || f.cadF > 1.15);
    if (fast && speedLines.length < 26 && Math.random() < 0.8) {
      const side = Math.random() < 0.5 ? -1 : 1;
      speedLines.push({ x: W / 2 + side * W * (0.3 + Math.random() * 0.2), y: H * (0.35 + Math.random() * 0.55), v: 0, side, life: 0.35, c: g.boostT > 0 ? (Math.random() < 0.5 ? PINK : LIME) : '#ffffff' });
    }
    c.lineCap = 'round';
    const hor = H * 0.4;
    for (let i = speedLines.length - 1; i >= 0; i--) {
      const l = speedLines[i]; l.life -= dt; l.v += dt * 2600;
      if (l.life <= 0) { speedLines.splice(i, 1); continue; }
      const dx = l.side * l.v * dt * 6, dy = (l.y - hor) * 0.12;
      c.strokeStyle = l.c; c.globalAlpha = l.life * 1.6; c.lineWidth = 2;
      c.beginPath(); c.moveTo(l.x, l.y); c.lineTo(l.x + dx, l.y + dy * l.life); c.stroke();
      l.x += l.side * l.v * dt * 0.6; l.y += (l.y - hor) * dt * 1.5;
    }
    c.globalAlpha = 1;
    if (g.pickT > 0 && ps) {
      const p = 1 - g.pickT / 0.5, s = H * 0.09;
      c.strokeStyle = g.pickColor; c.globalAlpha = (1 - p) * 0.9; c.lineWidth = 3;
      c.beginPath(); c.arc(ps.x, ps.y, s * (0.4 + p * 0.9), 0, 7); c.stroke();
      c.fillStyle = g.pickColor;
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; c.beginPath(); c.arc(ps.x + Math.cos(a) * s * (0.3 + p), ps.y + Math.sin(a) * s * (0.3 + p) - p * s * 0.4, 3, 0, 7); c.fill(); }
      c.globalAlpha = 1;
    }
    if (g.flashT > 0) { c.fillStyle = 'rgba(255,255,255,' + (g.flashT / 0.4) * (reduced ? 0.25 : 0.55) + ')'; c.fillRect(0, 0, W, H); }
    if (g.hitT > 0) {
      const col = '255,122,26', a = g.hitT / 0.45 * 0.3;
      const vg = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.3, W / 2, H * 0.55, Math.max(W, H) * 0.75);
      vg.addColorStop(0, 'rgba(' + col + ',0)'); vg.addColorStop(1, 'rgba(' + col + ',' + a + ')');
      c.fillStyle = vg; c.fillRect(0, 0, W, H);
    }
  }

  /* Заставка — start3d.js: тот же мир, R.render(g, dt, { start: 1 }). */
  R.refreshShirt = function () { D.Tex.redrawShirt(); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
