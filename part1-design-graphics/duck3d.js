/* Часть 1 · Дизайн и графика — «Утка-1»: пасхалка за первое место в Бостоне (27.12.2026).
   Чемпионов тут возят на амфибиях. За победителем приезжает своя: с клювом, глазами и, как выясняется, с двигателями.
   Кадр ведёт R.render (render3d.js): state.cut — секунды от начала сценки. До SPACE — улица у финиша, дальше — свой космос.
   Подключается после world-moon.js. */
(function (G) {
  'use strict';
  const D = G.DUSTY, PI = Math.PI; if (!G.THREE || !D.Kit || !D.Prizes3D) return;
  const { paint, at, merge, cyl, ball, box, rbox, tube, M } = D.Kit, clamp = D.clamp, lerp = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, t) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, back = (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
  const PINK = '#ff2e93', LIME = '#c8ff1a', INK = '#1e0b2e';
  const K = (D.Duck = { SPACE: 8.0, END: 12.4 });

  /* ---------- машина. Клювом в +z — к зрителю ---------- */
  function duck() {
    const g = new THREE.Group(), body = new THREE.Group(), Y = ['#f2a800', '#ffe14a'], W = 1.22; g.add(body);
    // корпус-лодка: сечения по длине
    const N = 26, R = 18, pos = [], idx = [], sec = (u) => { const nose = Math.pow(clamp((u - 0.72) / 0.28, 0, 1), 1.7), tail = Math.pow(clamp((0.1 - u) / 0.1, 0, 1), 2); return { w: W * (1 - 0.62 * nose - 0.2 * tail), b: 0.36 + 0.5 * nose + 0.18 * tail, t: 1.62 + 0.16 * nose }; };
    for (let i = 0; i <= N; i++) { const u = i / N, s = sec(u), z = -3.1 + 6.0 * u; for (let j = 0; j <= R; j++) { const a = PI * j / R, c = Math.cos(a), q = Math.sin(a), x = -s.w * Math.sign(c) * Math.pow(Math.abs(c), 0.45), y = s.t - (s.t - s.b) * Math.pow(q, 0.62); pos.push(x, y, z); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setIndex(idx); hg.computeVertexNormals(); const hull = paint(hg, ...Y);
    const l = [at(rbox(2.4, 0.2, 4.7, 0.08, '#ffffff'), 0, 1.66, -0.6), at(rbox(2.5, 0.16, 4.3, 0.07, PINK), 0, 1.24, -0.7), at(rbox(2.1, 0.1, 5.1, 0.04, '#d8dce4', '#ffffff'), 0, 2.62, -0.35)];
    // крыша на стойках, лавки, поручни
    for (const z of [-2.7, -1.3, 0.1, 1.5]) for (const s of [-1, 1]) l.push(tube([s * 0.98, 1.7, z], [s * 0.98, 2.6, z], 0.035, '#ffffff')); for (let i = 0; i < 4; i++) l.push(at(rbox(1.7, 0.1, 0.4, 0.04, PINK), 0, 1.95, -2.2 + i * 1.1), at(rbox(1.7, 0.36, 0.08, 0.03, PINK, '#ff7ab8'), 0, 2.16, -2.42 + i * 1.1));
    for (let i = 0; i < 12; i++) l.push(at(box(0.36, 0.2, 0.03, i % 2 ? '#ffffff' : PINK), -1.06 * 0 + (i - 5.5) * 0.19, 2.52, 2.21)); for (const s of [-1, 1]) for (let i = 0; i < 26; i++) l.push(at(box(0.03, 0.2, 0.2, i % 2 ? '#ffffff' : PINK), s * 1.06, 2.52, -2.86 + i * 0.2));
    // спасательные круги по бортам
    for (const s of [-1, 1]) for (const z of [-1.9, 0.4]) l.push(at(paint(new THREE.TorusGeometry(0.27, 0.075, 10, 22).rotateY(PI / 2), '#ffffff'), s * 1.26, 1.5, z), at(paint(new THREE.TorusGeometry(0.272, 0.079, 10, 6, 0.8).rotateY(PI / 2), PINK), s * 1.262, 1.5, z), at(paint(new THREE.TorusGeometry(0.272, 0.079, 10, 6, 0.8).rotateY(PI / 2).rotateX(PI), PINK), s * 1.262, 1.5, z));
    // голова: щёки, глаза, хохолок
    l.push(at(ball(0.92, 0.72, 0.62, ...Y, 26), 0, 1.92, 2.45)); for (const s of [-1, 1]) l.push(at(ball(0.25, 0.3, 0.14, '#ffffff', null, 20), s * 0.38, 2.26, 2.9, -0.1, s * 0.24), at(ball(0.13, 0.17, 0.06, '#1a1018', null, 16), s * 0.36, 2.25, 3.02, 0, s * 0.24), at(ball(0.045, 0.05, 0.03, '#ffffff', null, 10), s * 0.36 + 0.05, 2.33, 3.07), at(ball(0.14, 0.1, 0.06, '#ff9ac4', null, 12), s * 0.62, 1.9, 2.92, 0, s * 0.5)); for (const [x, q] of [[-0.09, 0.5], [0, 0], [0.09, -0.5]]) l.push(at(ball(0.05, 0.2, 0.05, ...Y, 10), x, 2.76, 2.4, -0.3, 0, q));
    // хвост и винт
    l.push(at(ball(0.48, 0.5, 0.1, ...Y, 20), 0, 1.3, 2.87), at(ball(0.99, 0.58, 0.26, ...Y, 22), 0, 1.1, -3.08)); // нос и корма закрыты
    l.push(at(ball(0.5, 0.18, 0.5, ...Y, 14), 0, 1.72, -3.12, 0.55)); body.add(new THREE.Mesh(merge([hull, ...l]), M({ side: THREE.DoubleSide, roughness: 0.45 })));
    const bill = (up) => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.bezierCurveTo(-0.62, 0.5, -0.5, 0.86, 0, 0.9); s.bezierCurveTo(0.5, 0.86, 0.62, 0.5, 0.5, 0); s.closePath(); const q = new THREE.ExtrudeGeometry(s, { depth: up ? 0.1 : 0.06, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 14 }).rotateX(PI / 2); return paint(q, '#e85a00', '#ff9a2a'); };
    const top = new THREE.Group(), low = new THREE.Group(); top.position.set(0, 1.98, 2.86); low.position.set(0, 1.84, 2.84); const tl = [bill(true)]; for (const s of [-1, 1]) tl.push(at(ball(0.03, 0.02, 0.05, '#8a2a00', null, 8), s * 0.1, 0.06, 0.24)); top.add(new THREE.Mesh(merge(tl), M({ roughness: 0.4 }))); low.add(new THREE.Mesh(merge([bill(false).scale(0.88, 1, 0.86), at(ball(0.24, 0.03, 0.36, '#ff7a9a', null, 12), 0, 0.02, 0.36)]), M({ roughness: 0.4 }))); body.add(top, low);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.66), new THREE.MeshStandardMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.35, roughness: 0.05, envMap: D.Fx3D.env || null, envMapIntensity: 1.4, depthWrite: false })); glass.position.set(0, 2.18, 1.75); body.add(glass);
    const sign = (t, o, w, h, x, y, z, ry) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: D.Tex.text(t, Object.assign({ w: 512, h: Math.round(512 * h / w) }, o)) })); f.position.set(x, y, z); f.rotation.y = ry || 0; body.add(f); }; sign('УТКА-1', { bg: INK, fg: LIME }, 1.15, 0.27, 0, 1.36, 3.0); for (const s of [-1, 1]) sign('DUSTY DUMBBELLS', { bg: PINK, fg: '#ffffff' }, 2.3, 0.3, s * 1.27, 1.12, -0.75, s * PI / 2);
    // колёса: перед взлётом прячутся
    const wheels = []; for (const s of [-1, 1]) for (const z of [-2, -0.9, 1.6]) { const w = new THREE.Group(), q = new THREE.Mesh(merge([at(cyl(0.44, 0.44, 0.32, 22, '#15151b', '#3a3a46'), 0, 0, 0, 0, 0, PI / 2), at(cyl(0.24, 0.24, 0.34, 16, PINK), 0, 0, 0, 0, 0, PI / 2), at(box(0.36, 0.08, 0.36, '#ffffff'), 0, 0, 0), at(box(0.36, 0.36, 0.08, '#ffffff'), 0, 0, 0)]), M()); w.position.set(s * 1.02, 0.44, z); w.add(q); g.add(w); wheels.push([w, q, s]); }
    // ускорители: выезжают из бортов; пламя и дым снизу
    const boost = [], fl = new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), fi = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false, fog: false }), fo = new THREE.MeshBasicMaterial({ color: '#ff5a1a', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    for (const s of [-1, 1]) { const b = new THREE.Group(); b.add(new THREE.Mesh(merge([at(cyl(0.32, 0.32, 1.9, 20, '#d8dce4', '#ffffff'), 0, 1.35, 0), at(cyl(0.02, 0.32, 0.62, 20, PINK), 0, 2.6, 0), at(cyl(0.33, 0.33, 0.16, 20, PINK), 0, 1.9, 0), at(cyl(0.33, 0.33, 0.1, 20, LIME), 0, 0.75, 0), at(cyl(0.2, 0.36, 0.32, 18, '#3a3a46', '#8a8a96'), 0, 0.26, 0), at(box(0.05, 0.6, 0.5, PINK), s * 0.36, 0.7, 0)]), M())); const f = new THREE.Group(); f.position.y = 0.12; for (const [m, r, h] of [[fo, 0.42, 2.6], [fl, 0.29, 2], [fi, 0.15, 1.2]]) f.add(new THREE.Mesh(new THREE.ConeGeometry(r, h, 16, 1, true).rotateX(PI).translate(0, -h / 2, 0), m)); b.add(f); g.add(b); boost.push([b, f, s]); }
    g.traverse((o) => { if (o.isMesh && o.material !== fl && o.material !== fi && o.material !== fo && o !== glass) o.castShadow = true; o.frustumCulled = false; });
    // open — клюв, roll — колёса, fold — 0 колёса, 1 спрятаны и ускорители наружу, burn — пламя
    g.userData.set = (t, open, roll, fold, burn) => { top.rotation.x = -0.5 * open; low.rotation.x = 0.34 * open; const k = clamp(fold, 0, 1.2); wheels.forEach(([w, q, s]) => { q.rotation.x = roll; w.position.y = 0.44 + 0.55 * Math.min(1, k); w.position.x = s * (1.02 - 0.5 * Math.min(1, k)); w.visible = k < 0.98; }); boost.forEach(([b, f, s]) => { b.position.set(s * lerp(0.7, 1.68, k), 0.1, -0.3); b.visible = k > 0.02; f.visible = burn > 0.02; f.scale.set(1, burn * (0.85 + 0.25 * Math.sin(t * 61 + s)), 1); }); };
    g.userData.body = body; g.userData.set(0, 0, 0, 0, 0); return g;
  }
  K.make = duck;

  /* ---------- сценка ---------- */
  let S = null;
  K.start = function (scene) { if (S) K.stop(); const d = duck(); scene.add(d); S = { scene, d, hero: null, space: null, smoke: 0 }; const n = 60, geo = new THREE.IcosahedronGeometry(1, 3), im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.25 }), n); im.frustumCulled = false; im.userData.live = true; scene.add(im); S.puff = { im, n, p: Array.from({ length: n }, () => ({ t: 9, l: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0 })), i: 0 }; return S; };
  const kill = (o) => { o.traverse((q) => { if (q.geometry) q.geometry.dispose(); if (q.material && q.material.dispose) q.material.dispose(); }); if (o.parent) o.parent.remove(o); };
  K.stop = function (player) { if (!S) return; if (player) { S.scene.add(player.root); player.root.scale.set(1, 1, 1); } kill(S.d); kill(S.puff.im); if (S.space) kill(S.space.s); S = null; };
  K.on = () => !!S;
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v0 = new THREE.Vector3(), s0 = new THREE.Vector3(), look = new THREE.Vector3(), from = new THREE.Vector3();
  function puffs(dt) { const P = S.puff; for (let i = 0; i < P.n; i++) { const b = P.p[i]; b.t += dt; const k = b.t / b.l, on = k < 1; b.x += b.vx * dt; b.y = Math.max(0.2, b.y + b.vy * dt); b.z += b.vz * dt; b.vx *= Math.pow(0.2, dt); b.vz *= Math.pow(0.2, dt); const s = on ? b.s * (0.35 + 1.1 * Math.sqrt(k)) * (1 - Math.pow(k, 3)) : 0.0001; P.im.setMatrixAt(i, m4.compose(v0.set(b.x, b.y, b.z), q0, s0.set(s, s, s))); } P.im.instanceMatrix.needsUpdate = true; }
  function puff(x, y, z, vx, vy, vz, s, l) { const P = S.puff, b = P.p[P.i = (P.i + 1) % P.n]; Object.assign(b, { t: 0, l, x, y, z, vx, vy, vz, s }); }
  const AT = 7.2; // где останавливается: на столько впереди героя
  // улица: приехала (0–2,4), прыжок на крышу (2,5–3,5), превращение (3,6–5), взлёт (5,1–8)
  K.street = function (a, t, dt) {
    const { g, camera, player, reduced } = a, hz = -g.pz, d = S.d, arrive = ss(0, 2.2, t), z = hz - AT - 62 * Math.pow(1 - clamp(t / 2.3, 0, 1), 2), x = lerp(-0.2, 0, arrive), up = t > 5.1 ? 0.5 * 9.2 * Math.pow(t - 5.1, 2.35) : 0;
    const stop = Math.exp(-Math.max(0, t - 2.25) * 5) * Math.sin(Math.max(0, t - 2.25) * 16), land = t > 3.45 ? Math.exp(-(t - 3.45) * 6) * Math.sin((t - 3.45) * 18) : 0, shake = reduced ? 0 : ss(3.7, 5.1, t) * (t < 5.6 ? 1 : 0.5);
    d.position.set(x + Math.sin(t * 57) * 0.035 * shake, up + Math.abs(Math.sin(t * 43)) * 0.05 * shake, z); d.rotation.set(-0.1 * stop - 0.05 * ss(5.1, 6.5, t), 0, Math.sin(t * 39) * 0.012 * shake); d.scale.set(1 + 0.05 * land, 1 - 0.1 * land, 1 + 0.03 * land);
    const quack = Math.max(0, Math.sin((t - 2.3) * 9)) * (t > 2.3 && t < 3 ? 1 : 0) + Math.max(0, Math.sin((t - 4.4) * 9)) * (t > 4.4 && t < 4.8 ? 1 : 0) + ss(5, 5.3, t) * 0.7;
    d.userData.set(t, quack, -(z - hz) * 2.2, back(clamp((t - 3.7) / 0.7, 0, 1)) * (t > 3.7 ? 1 : 0), ss(4.9, 5.3, t));
    // дым: сперва из-под днища, потом столбом
    if (t > 4.5 && t < 6.6 && !reduced) for (let i = 0; i < 3; i++) { const an = Math.random() * 6.28, v = 3 + Math.random() * 6, col = up > 1.5; puff(x + (Math.random() < 0.5 ? -1.6 : 1.6) * (col ? 0.8 : 1), col ? Math.max(0.3, up - 1.5 - Math.random() * 2) : 0.3, z + Math.random() - 0.5, col ? Math.random() - 0.5 : Math.cos(an) * v, col ? -3 : 0.4 + Math.random(), col ? 0 : Math.sin(an) * v, 0.5 + Math.random() * 0.8, 1.1 + Math.random() * 0.8); }
    puffs(dt);
    // герой: ждёт, прыгает с разворотом на крышу и машет
    const j = clamp((t - 2.5) / 0.95, 0, 1), roof = d.position.y + 2.68 * d.scale.y, hy = j < 1 ? lerp(0, 2.68, j) + 2.1 * 4 * j * (1 - j) * 0.62 : roof, hzz = lerp(hz, z - 0.3, ss(0, 1, j)); player.root.position.set(lerp(g.px, x, ss(0, 1, j)), hy, hzz); player.root.rotation.set(0, PI * ss(0.1, 0.95, j) + (j < 1 ? 0 : 0), 0); player.root.scale.setScalar(1);
    if (j > 0 && j < 1) D.Chars.poseJump(player, lerp(-1, 1, j), 0); else if (t < 2.5) D.Chars.posePerson(player, t < 0.9 ? 'stand' : 'cheer', t, 0); else D.Chars.posePerson(player, t > 5 ? 'jump' : 'wave', t * 1.1, 0);
    if (j >= 1) player.root.position.y = roof + (t > 5 ? 0 : 0);
    // камера: из-за плеча героя, потом ближе к утке, на взлёте провожает взглядом вверх. С дороги не сходит — у обочины ограда
    const k = ss(0, 1.5, t), c = ss(2.5, 4.4, t), gz = -g.pz + 6.9, top = Math.min(up, 60); from.set(lerp(camera.position.x, lerp(1.9, 1.75, c), k), lerp(camera.position.y, lerp(1.7, 1.35, c), k), lerp(gz, lerp(hz + 5, hz + 2.6, c), k));
    look.set(lerp(camera.position.x, lerp(-0.55, 0.1, c), k), lerp(camera.position.y - 1.3, lerp(1.35, 1.95, c) + top * 0.98, k), lerp(gz - 8, hz - AT + 2, k)); if (shake) { from.x += Math.sin(t * 61) * 0.05 * shake; from.y += Math.sin(t * 47) * 0.05 * shake; }
    camera.position.copy(from); camera.up.set(0, 1, 0); camera.lookAt(look); camera.fov = lerp(camera.fov, 58, k); camera.updateProjectionMatrix(); D.Fx3D.setBend(camera, 0);
    return { x, y: up, z };
  };
  // космос: своя сцена. Земля остаётся внизу, Луна растёт впереди
  K.space = function (a, t, dt) {
    const { renderer, camera, player, env } = a, u = t - K.SPACE;
    if (!S.space) {
      const s = new THREE.Scene(); s.background = new THREE.Color('#04050c'); s.fog = new THREE.Fog('#04050c', 3000, 5000); s.add(D.Worlds.moon.stars(1300, 380, false)); const sun = new THREE.DirectionalLight('#fff6e6', 1.25); sun.position.set(6, 5, 7); s.add(sun, sun.target, new THREE.HemisphereLight('#a8c4ff', '#3a3448', 0.62));
      const earth = new THREE.Sprite(new THREE.SpriteMaterial({ map: D.Worlds.moon.earthTex(), fog: false, transparent: true, depthWrite: false })), [c, x] = D.Kit.canv(512, 512), r = D.rng(17); x.save(); x.beginPath(); x.arc(256, 256, 236, 0, 7); x.clip(); x.fillStyle = '#c4c2c6'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 70; i++) { const px = r() * 512, py = r() * 512, q = 5 + Math.pow(r(), 3) * 62; x.fillStyle = 'rgba(82,80,94,' + (0.16 + r() * 0.24) + ')'; x.beginPath(); x.arc(px, py, q, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = Math.max(1.4, q * 0.1); x.beginPath(); x.arc(px, py, q, 0.3, 2.5); x.stroke(); } const q = x.createRadialGradient(330, 190, 80, 256, 256, 260); q.addColorStop(0, 'rgba(4,5,14,0)'); q.addColorStop(1, 'rgba(4,5,14,0.8)'); x.fillStyle = q; x.fillRect(0, 0, 512, 512); x.restore();
      const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: D.Kit.tx(c, false), fog: false, transparent: true, depthWrite: false })); s.add(earth, moon); S.space = { s, earth, moon };
      S.d.removeFromParent(); s.add(S.d); player.root.removeFromParent(); s.add(player.root); S.d.scale.set(1, 1, 1); if (D.Prizes3D) D.Prizes3D.wear(player, a.worn, 'helmet'); // в космосе шлем надевается сам
    }
    const sp = S.space, d = S.d, fly = ss(0, 4.4, u); d.position.set(lerp(-3.4, 0.1, ss(0, 1.8, u)) + 0.3 * Math.sin(u * 1.4), lerp(-5, -0.9, ss(0, 1.4, u)) + 0.25 * Math.sin(u * 2.1) + 7 * Math.pow(ss(3.2, 4.4, u), 2), lerp(3, 0, ss(0, 1.6, u)) - 46 * Math.pow(ss(2.9, 4.4, u), 2)); d.rotation.set(-0.42 - 0.5 * ss(2.9, 3.6, u), lerp(0.75, 0.32, ss(0, 2.4, u)) + PI * ss(2.5, 3.5, u), 0.1 * Math.sin(u * 1.7)); d.userData.set(t, Math.max(0, Math.sin(u * 8)) * (u > 0.8 && u < 1.6 ? 1 : 0.12), 0, 1, 0.9 + 0.5 * ss(2.8, 3.4, u));
    d.updateMatrixWorld(true); v0.set(0, 2.68, -0.3).applyMatrix4(d.matrixWorld); player.root.position.copy(v0); player.root.quaternion.copy(d.quaternion).multiply(q0.setFromAxisAngle(look.set(0, 1, 0), PI)); q0.identity(); player.root.scale.setScalar(1); D.Chars.posePerson(player, u < 2.6 ? 'cheer' : 'wave', u * 1.3, 0); if (D.Prizes3D) D.Prizes3D.animate(player, u, 0.2); if (player.sway) player.sway(u * 0.3, 0.5, 0);
    camera.position.set(0, 1.6, 17); camera.up.set(0, 1, 0); camera.lookAt(0, 1.5, 0); camera.fov = 50; camera.updateProjectionMatrix(); D.Fx3D.setBend(camera, 0); camera.projectionMatrix.elements[15] = 0;
    sp.earth.position.set(lerp(-9, -26, fly), lerp(-13, -31, fly), -40); sp.earth.scale.setScalar(lerp(62, 40, fly)); sp.earth.material.rotation = u * 0.05; const mk = lerp(9, 17, fly) + 60 * Math.pow(ss(2.9, 4.4, u), 3); sp.moon.position.set(lerp(9, 5, fly) * (1 - ss(2.9, 4.2, u)), lerp(14, 11, fly) * (1 - 0.4 * ss(2.9, 4.2, u)), -42); sp.moon.scale.setScalar(mk);
    sp.s.environment = env || null; renderer.render(sp.s, camera);
  };
  // белая вспышка на стыках: 0…1
  K.flash = (t) => Math.max(ss(7.55, 7.95, t) * (1 - ss(8.05, 8.6, t)), ss(K.END - 0.45, K.END - 0.05, t));
})(typeof globalThis !== 'undefined' ? globalThis : window);
