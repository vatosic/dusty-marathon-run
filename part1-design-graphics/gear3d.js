/* Часть 1 · Дизайн и графика — вещи за ачивки (решение заказчика, 28.12.2026). Правила — part2-logic-tech/achievements.js.
   Те же правила, что у призов (prizes3d.js): вещь висит на кости, герой смотрит в −z, рассчитана на вид со спины.
   Размеры — в координатах кости. Руки на бегу согнуты: «вниз» в мире — это +z кисти. rig.sex — 'm' или 'f': талия разная. */
(function (G) {
  'use strict';
  const D = G.DUSTY; if (!G.THREE || !D.Prizes3D) return;
  const P3 = D.Prizes3D, { MAKE, SLOTS, SHOES, soft, metal, mesh, fur, own } = P3.kit, { paint, at, cyl, ball, box, rbox, tube } = D.Kit, PI = Math.PI;
  const PINK = '#ff2e93', LIME = '#c8ff1a', VIOLET = '#6c2bd9', INK = '#1e0b2e', GOLD = '#ffc23a';
  const group = (...m) => { const g = new THREE.Group(); g.add(...m.filter(Boolean)); return g; }, torus = (R, r, c, top, seg) => paint(new THREE.TorusGeometry(R, r, 10, seg || 30), c, top);
  const sign = (t, o, w, h, geo) => { const m = new THREE.Mesh(geo || new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: D.Tex.text(t, Object.assign({ w: 512, h: Math.round(512 * h / w) }, o)), roughness: 0.7 })); m.frustumCulled = false; return m; };
  Object.assign(SLOTS, { hands: ['handL', 'handR'], hand: ['handR'], arm: ['lowerarmL'], waist: ['pelvis'] });
  SHOES.boots = ['#ffcf1a', '#ffffff']; SHOES.slippers = ['#ff8ac4', '#ffffff']; MAKE.nocap.push('straws');

  Object.assign(MAKE, {
    // белые перчатки мультяшного дворецкого: манжет и три строчки
    gloves(s) {
      const w = ['#dfe3ee', '#ffffff'], l = [at(ball(0.05, 0.07, 0.066, ...w, 16), s * 0.024, -0.052, -0.004), at(ball(0.05, 0.058, 0.064, ...w, 14), s * 0.028, -0.112, -0.004), at(ball(0.02, 0.042, 0.022, ...w, 10), s * 0.012, -0.07, -0.062, 0.5), at(cyl(0.05, 0.042, 0.05, 18, ...w), s * 0.012, 0.012, 0), at(torus(0.05, 0.011, PINK).rotateX(PI / 2), s * 0.012, 0.038, 0)];
      for (const z of [-0.026, -0.002, 0.022]) l.push(at(box(0.006, 0.05, 0.006, '#5a6072'), s * 0.073, -0.05, z)); return group(mesh(l, soft()));
    },
    // поролоновая рука: болельщицкая, показывает вперёд
    foam(s) {
      const c = ['#a8dc00', '#d4ff3a'], l = [at(rbox(0.09, 0.25, 0.25, 0.04, ...c), 0, -0.13, 0), at(rbox(0.086, 0.3, 0.085, 0.038, ...c), 0, -0.36, -0.07), at(rbox(0.086, 0.14, 0.08, 0.036, ...c), 0, -0.1, -0.16, 0.7), at(rbox(0.1, 0.05, 0.19, 0.02, PINK), 0, 0.01, 0)]; for (const z of [0.0, 0.075]) l.push(at(rbox(0.088, 0.1, 0.066, 0.03, ...c), 0, -0.265, z + 0.016));
      const g = group(mesh(l, soft())); for (const q of [-1, 1]) { const t = sign('DUSTY', { bg: LIME, fg: INK }, 0.2, 0.075); t.position.set(q * 0.046, -0.14, 0.012); t.rotation.set(0, q * PI / 2, 0); t.rotation.order = 'YXZ'; t.rotation.z = q * PI / 2; g.add(t); } g.position.x = s * 0.02; return g;
    },
    // гипс на предплечье: повязка витками и подписи тех, в кого врезался
    cast() {
      const l = [at(cyl(0.056, 0.05, 0.21, 22, '#e6e4de', '#ffffff'), 0, -0.13, -0.008)]; for (let i = 0; i < 6; i++) l.push(at(torus(0.0535 - i * 0.0009, 0.006, '#d4d0c6', '#ffffff', 22).rotateX(PI / 2 + 0.14 * (i % 2 ? 1 : -1)), 0, -0.04 - i * 0.036, -0.008));
      const g = group(mesh(l, soft())); [['ЛОСЬ', PINK, 0.6, -0.075], ['ПРОСТИ', '#1c5ad8', 2.4, -0.12], ['ДЕРЖИСЬ', '#1a8a4a', 4.4, -0.16], ['КОРГИ', '#e8502a', 1.5, -0.19]].forEach(([t, c, a, y]) => { const m = sign(t, { bg: '#fbfaf6', fg: c }, 0.075, 0.03, new THREE.CylinderGeometry(0.0565, 0.0565, 0.032, 12, 1, true, a, 1.35)); m.position.set(0, y, -0.008); m.rotation.z = 0.05; g.add(m); }); return g;
    },
    // трость: на бегу висит вниз и болтается
    cane(s) {
      const l = [tube([0, -0.06, -0.1], [0, -0.06, 0.6], 0.016, '#7a4418'), at(ball(0.018, 0.018, 0.03, '#2a1a10', null, 10), 0, -0.06, 0.61), at(cyl(0.02, 0.02, 0.03, 14, GOLD).rotateX(PI / 2), 0, -0.06, -0.06)]; for (let i = 0; i < 8; i++) { const a = PI * i / 8, b = PI * (i + 1) / 8, R = 0.055, p = (q) => [0, -0.06 - R + R * Math.cos(q), -0.1 - R * Math.sin(q)]; l.push(tube(p(a), p(b), 0.017, '#7a4418'), at(ball(0.017, 0.017, 0.017, '#7a4418', null, 10), ...p(b))); }
      const m = mesh(l, soft()), g = group(m); g.position.x = s * 0.02; g.userData.animate = (t, run) => { m.rotation.x = 0.12 + 0.16 * (run || 0) * Math.sin(t * 9); m.rotation.y = 0.1 * (run || 0) * Math.cos(t * 9); }; return g;
    },
    // пояс чемпиона: большая бляха сзади, две малые по бокам
    belt(s, rig) {
      const f = rig && rig.sex === 'f', rx = f ? 0.186 : 0.18, rz = f ? 0.128 : 0.134, y = f ? 0.055 : 0.045, cz = f ? -0.082 : -0.094, band = new THREE.CylinderGeometry(1, 1, 0.085, 40, 1, true).scale(rx, 1, rz); band.computeVertexNormals();
      const l = [at(paint(band, '#22222e', '#4a4a5c'), 0, y, cz), at(torus(1, 0.05, PINK, null, 44).rotateX(PI / 2).scale(rx, 0.12, rz), 0, y + 0.042, cz), at(torus(1, 0.05, PINK, null, 44).rotateX(PI / 2).scale(rx, 0.12, rz), 0, y - 0.042, cz)], bz = cz + rz + 0.008, m = [at(cyl(0.092, 0.098, 0.018, 34, '#e09a10', '#ffe48a').rotateX(PI / 2), 0, y, bz), at(torus(0.09, 0.011, GOLD, '#fff0b0', 34), 0, y, bz + 0.01)];
      for (let i = 0; i < 12; i++) { const a = i * PI / 6; m.push(at(ball(0.011, 0.011, 0.008, i % 2 ? PINK : LIME, null, 8), Math.cos(a) * 0.076, y + Math.sin(a) * 0.076, bz + 0.013)); } m.push(at(box(0.07, 0.014, 0.012, INK), 0, y + 0.014, bz + 0.013)); for (const q of [-1, 1]) m.push(at(box(0.016, 0.05, 0.014, INK), q * 0.032, y + 0.014, bz + 0.013), at(box(0.012, 0.036, 0.014, INK), q * 0.046, y + 0.014, bz + 0.013), at(cyl(0.042, 0.046, 0.014, 22, '#e09a10', '#ffe48a').rotateX(PI / 2), 0, 0, 0).rotateY(q * 1.02).translate(q * rx * 0.86, y, cz + rz * 0.56));
      const g = group(mesh(l, soft()), mesh(m, metal())), t = sign('ЧЕМПИОН', { bg: INK, fg: GOLD }, 0.1, 0.026); t.position.set(0, y - 0.036, bz + 0.017); g.add(t); return g;
    },
    // надувная утка: круг на поясе, голова впереди, хвост сзади
    duck(s, rig) {
      const Y = ['#f2a800', '#ffe14a'], cz = -0.09, ring = torus(0.268, 0.088, ...Y, 40).rotateX(PI / 2).scale(1, 0.92, 0.9), l = [at(ring, 0, 0.05, cz), at(ball(0.1, 0.12, 0.1, ...Y, 18), 0, 0.17, cz - 0.27), at(ball(0.115, 0.11, 0.115, ...Y, 20), 0, 0.3, cz - 0.31), at(ball(0.07, 0.022, 0.06, '#e85a00', '#ff9a2a', 14), 0, 0.285, cz - 0.43), at(ball(0.07, 0.05, 0.1, ...Y, 12), 0, 0.14, cz + 0.3, -0.7), at(ball(0.045, 0.032, 0.07, ...Y, 10), 0, 0.2, cz + 0.36, -0.9), at(cyl(0.014, 0.016, 0.03, 12, '#ffffff'), 0.15, 0.13, cz + 0.2)];
      for (const q of [-1, 1]) l.push(at(ball(0.03, 0.036, 0.014, '#ffffff', null, 12), q * 0.05, 0.33, cz - 0.405, 0, q * 0.3), at(ball(0.015, 0.02, 0.01, '#1a1018', null, 10), q * 0.05, 0.33, cz - 0.418)); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + 0.2; l.push(at(ball(0.034, 0.012, 0.034, i % 2 ? '#ffffff' : PINK, null, 10), Math.sin(a) * 0.29, 0.125, cz + Math.cos(a) * 0.262)); }
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, envMap: D.Fx3D.env || null, envMapIntensity: 0.6 }), o = mesh(l, m), g = group(o); g.userData.animate = (t, run) => { o.position.y = 0.022 * (run || 0) * Math.abs(Math.sin(t * 9)); o.rotation.set(0.03 * (run || 0) * Math.sin(t * 9), 0, 0.05 * (run || 0) * Math.sin(t * 4.6)); }; return g;
    },
    // лосиные рога: лопаты с отростками
    antlers() {
      const c = ['#8a5a2c', '#e8c08a'], l = [at(torus(0.1, 0.012, '#5a3a1c', null, 26).rotateX(PI / 2).scale(1, 1, 1.18), 0, 0.12, 0.006)]; for (const s of [-1, 1]) {
        const sh = new THREE.Shape(); [[0, 0], [0.06, -0.035], [0.15, -0.045], [0.235, -0.01], [0.3, 0.045], [0.262, 0.05], [0.285, 0.125], [0.236, 0.092], [0.225, 0.19], [0.178, 0.112], [0.148, 0.205], [0.115, 0.11], [0.07, 0.165], [0.056, 0.075], [0, 0.035]].forEach(([x, y], i) => (i ? sh.lineTo(s * x, y) : sh.moveTo(s * x, y))); sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelSize: 0.011, bevelThickness: 0.011, bevelSegments: 2, curveSegments: 2 }); g.computeVertexNormals(); l.push(tube([s * 0.075, 0.15, 0], [s * 0.15, 0.205, 0.005], 0.021, '#8a5a2c'), at(paint(g, ...c), s * 0.135, 0.195, -0.008, -0.16, s * -0.16, 0, 1.12), at(ball(0.026, 0.018, 0.026, '#6a4420', null, 10), s * 0.075, 0.148, 0)); }
      return group(mesh(l, soft()));
    },
    // дорожный конус вместо шапки
    cone() {
      const l = [at(rbox(0.27, 0.024, 0.27, 0.01, '#d84a00', '#ff7a1a'), 0, 0.165, 0), at(cyl(0.024, 0.106, 0.34, 28, '#f05a00', '#ff8a2a'), 0, 0.345, 0), at(cyl(0.0725, 0.0868, 0.062, 28, '#ffffff'), 0, 0.298, 0), at(cyl(0.0516, 0.0628, 0.046, 28, '#ffffff'), 0, 0.392, 0)]; const o = mesh(l, soft()), g = group(o); g.userData.animate = (t, run) => { o.rotation.set(0.05 + 0.03 * (run || 0) * Math.sin(t * 18), 0.5, 0.09 + 0.05 * (run || 0) * Math.sin(t * 9)); }; g.userData.animate(0, 0); return g;
    },
    // каска с двумя бутылками, трубочки ко рту
    straws() {
      const l = [at(paint(new THREE.SphereGeometry(1, 28, 12, 0, PI * 2, 0, PI / 2).scale(0.122, 0.118, 0.146), '#d81a78', '#ff6ab4'), 0, 0.072, 0), at(cyl(0.128, 0.134, 0.014, 30, PINK).scale(1, 1, 1.18), 0, 0.074, -0.004), at(ball(0.07, 0.01, 0.07, PINK, null, 16), 0, 0.074, -0.13), at(rbox(0.032, 0.026, 0.25, 0.012, LIME), 0, 0.182, 0.004)];
      for (const [s, a, b] of [[-1, '#7a3a14', '#c8782a'], [1, '#18a85a', '#5af09a']]) { const x = s * 0.168; l.push(at(cyl(0.036, 0.036, 0.13, 18, a, b), x, 0.115, 0.01), at(cyl(0.014, 0.034, 0.04, 16, b), x, 0.198, 0.01), at(cyl(0.017, 0.017, 0.022, 14, '#ffffff'), x, 0.226, 0.01), at(rbox(0.03, 0.05, 0.05, 0.01, '#22222e'), s * 0.13, 0.1, 0.01), at(cyl(0.0375, 0.0375, 0.045, 18, '#ffffff'), x, 0.11, 0.01)); const p = [[x, 0.24, 0.01], [s * 0.19, 0.25, -0.06], [s * 0.165, 0.12, -0.17], [s * 0.09, 0.01, -0.185], [s * 0.012, -0.018, -0.155]]; for (let i = 0; i < 4; i++) l.push(tube(p[i], p[i + 1], 0.0065, LIME), at(ball(0.0066, 0.0066, 0.0066, LIME, null, 6), ...p[i + 1])); }
      return group(mesh(l, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, envMap: D.Fx3D.env || null, envMapIntensity: 0.5 })));
    },
    // налобный фонарь: луч вперёд, сзади батарейка с красным огоньком
    lamp() {
      const l = [at(paint(new THREE.CylinderGeometry(1, 1, 0.03, 34, 1, true).scale(0.1, 1, 0.128), LIME), 0, 0.105, -0.004), at(rbox(0.066, 0.05, 0.04, 0.012, '#22222e', '#5a5a6c'), 0, 0.108, -0.138), at(rbox(0.074, 0.046, 0.03, 0.012, '#22222e', '#5a5a6c'), 0, 0.108, 0.134)], m = soft(); m.side = THREE.DoubleSide; const g = group(mesh(l, m)), add = (geo, c, o) => { const q = new THREE.Mesh(geo, new THREE.MeshBasicMaterial(Object.assign({ color: c, fog: false }, o))); q.frustumCulled = false; g.add(q); return q; };
      add(new THREE.SphereGeometry(0.02, 14, 10).translate(0, 0.108, -0.158), '#fffbe0'); const led = add(new THREE.SphereGeometry(0.008, 8, 6).translate(0.02, 0.112, 0.151), '#ff2a2a'), cg = new THREE.ConeGeometry(1.25, 6.4, 28, 8, true).translate(0, -3.2, 0), cc = [], cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) { const k = Math.pow(1 + cp.getY(i) / 6.4, 3); cc.push(k, k * 0.93, k * 0.68); } cg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); // луч тает к концу
      const ray = add(cg.rotateX(PI / 2 - 0.36), '#ffffff', { vertexColors: true, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); ray.position.set(0, 0.108, -0.16); ray.userData.ray = true;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: D.Tex.radial('rgba(255,248,210,1)', 'rgba(255,220,130,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.position.set(0, 0.11, -0.17); sp.scale.setScalar(0.34); g.add(sp); // пятно света на дороге впереди: держится у земли, даже когда герой прыгает
      const pool = add(new THREE.PlaneGeometry(1.9, 4.4).rotateX(-PI / 2), '#ffffff', { map: D.Tex.radial('rgba(255,240,190,1)', 'rgba(255,225,150,0)'), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }); pool.renderOrder = 2; pool.userData.ray = true; const w = new THREE.Vector3();
      g.userData.animate = (t) => { led.visible = Math.sin(t * 6) > -0.2; if (!g.parent) return; w.setFromMatrixPosition(g.parent.matrixWorld); const y = w.y; pool.visible = y > 0.8 && y < 5; pool.position.set(0, (0.04 - y) / 1.16, -3.1); }; return g;
    },
    // резиновые сапоги: голенище на голени, сам сапог — перекрашенный кроссовок
    boots() { const l = [at(cyl(0.066, 0.054, 0.21, 22, '#e8a800', '#ffdf3a'), 0.003, -0.315, 0.018), at(torus(0.065, 0.011, '#ffffff', null, 24).rotateX(PI / 2), 0.003, -0.21, 0.018), at(cyl(0.0675, 0.0655, 0.03, 22, PINK), 0.003, -0.245, 0.018), at(rbox(0.012, 0.05, 0.024, 0.005, '#e8a800'), 0.003, -0.2, 0.086)]; return group(mesh(l, soft())); },
    // тапочки: пушистые, с ушами
    slippers(s) { const w = ['#ff7ab8', '#ffd0e6'], l = [...fur(0.05, 0.034, 0.108, 84, 0.019, ...w, (v) => v[1] > -0.3).map((q) => q.translate(0, 0.006, -0.052))]; for (const q of [-1, 1]) l.push(at(ball(0.014, 0.058, 0.02, ...w, 10), q * 0.022, 0.085, -0.055, 0.35, 0, -q * 0.3), at(ball(0.007, 0.036, 0.012, '#ffffff', null, 8), q * 0.023, 0.084, -0.067, 0.35, 0, -q * 0.3), at(ball(0.008, 0.009, 0.006, '#1a1018', null, 8), q * 0.02, 0.022, -0.168)); l.push(at(ball(0.009, 0.007, 0.007, '#ff2e93', null, 8), 0, 0.01, -0.174), at(ball(0.026, 0.026, 0.026, '#ffffff', null, 12), 0, 0.03, 0.065)); return group(mesh(l, soft())); },
    // спойлер: антикрыло на стойках
    spoiler() {
      const l = [at(rbox(0.66, 0.026, 0.17, 0.012, '#1a1a24', '#5a5a70'), 0, 0.3, 0.27, 0.2), at(rbox(0.6, 0.016, 0.06, 0.007, LIME), 0, 0.332, 0.348, 0.5)]; for (const s of [-1, 1]) l.push(at(rbox(0.02, 0.15, 0.22, 0.008, PINK, '#ff7ab8'), s * 0.335, 0.29, 0.275), tube([s * 0.1, 0.09, 0.075], [s * 0.13, 0.29, 0.25], 0.013, '#d8dce4'), tube([s * 0.1, 0.17, 0.07], [s * 0.13, 0.29, 0.22], 0.01, '#d8dce4'), at(rbox(0.05, 0.13, 0.02, 0.008, '#22222e'), s * 0.1, 0.13, 0.072)); const g = group(mesh(l, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, envMap: D.Fx3D.env || null, envMapIntensity: 0.7 }))), t = sign('ДАСТИ GT', { bg: '#1a1a24', fg: '#ffffff' }, 0.36, 0.075); t.position.set(0, 0.292, 0.358); t.rotation.x = 0.12; g.add(t); g.userData.animate = (q, run) => { g.children[0].rotation.x = 0.012 * (run || 0) * Math.sin(q * 23); }; return g;
    },
    // рюкзак, из которого торчат бананы
    bananas() {
      const l = [at(rbox(0.29, 0.33, 0.15, 0.05, '#5a22b8', '#8a55ea'), 0, 0.1, 0.145), at(rbox(0.22, 0.14, 0.06, 0.025, '#7a3ade', '#a578f4'), 0, 0.03, 0.225), at(rbox(0.295, 0.03, 0.156, 0.012, LIME), 0, 0.235, 0.145)]; for (const s of [-1, 1]) l.push(tube([s * 0.1, 0.24, 0.07], [s * 0.105, 0.29, -0.03], 0.017, '#3a1488'), tube([s * 0.105, 0.29, -0.03], [s * 0.13, 0.16, -0.13], 0.017, '#3a1488'), tube([s * 0.13, 0.16, -0.13], [s * 0.15, 0, 0.05], 0.015, '#3a1488'));
      for (const [x, z, a, r, k] of [[-0.09, 0.12, 0.5, -0.4, 1], [0.0, 0.17, -0.2, 0.2, 1.15], [0.09, 0.12, -0.6, 0.5, 1], [0.04, 0.09, 0.1, -0.9, 0.95]]) { const b = paint(new THREE.TorusGeometry(0.11, 0.026, 9, 16, 1.7), '#e8b400', '#ffee5a').scale(k, k, k); l.push(at(b.translate(-0.11 * k, 0, 0), x, 0.24, z, 0, r * 2, a), at(ball(0.014, 0.022, 0.014, '#5a3a14', null, 8), x, 0.24, z)); }
      const g = group(mesh(l, soft())), t = sign('ЭТО НЕ МНЕ', { bg: PINK, fg: '#ffffff' }, 0.2, 0.056); t.position.set(0, 0.035, 0.257); g.add(t); return g;
    },
    // накидка из фольги: мнётся и хлопает на бегу
    foil(s, rig) {
      const f = rig && rig.sex === 'f', X = 14, Y = 14, geo = new THREE.PlaneGeometry(1, 1, X, Y), p = geo.attributes.position, c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d'), r = D.rng(31), q = x.createLinearGradient(0, 0, 512, 512); [['#f4f6fa', 0], ['#aab2c2', 0.22], ['#ffffff', 0.4], ['#98a2b6', 0.62], ['#eef2f8', 0.8], ['#b4bccc', 1]].forEach(([a, k]) => q.addColorStop(k, a)); x.fillStyle = q; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 190; i++) { const a = r() * 512, b = r() * 512; x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(70,80,108,0.26)'; x.beginPath(); x.moveTo(a, b); x.lineTo(a + r() * 80 - 40, b + r() * 80 - 40); x.lineTo(a + r() * 90 - 45, b + r() * 90 - 45); x.fill(); } x.textAlign = 'center'; x.font = '900 104px Rubik, system-ui, sans-serif'; x.fillStyle = PINK; x.fillText('DUSTY', 256, 236); x.font = '800 40px Rubik, system-ui, sans-serif'; x.fillStyle = INK; x.fillText('42,195 И ЖИВ' + (f ? 'А' : ''), 256, 292);
      const t = new THREE.CanvasTexture(c), m = own(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, color: '#e6ebf4', metalness: 0.4, roughness: 0.27, envMap: D.Fx3D.env || null, envMapIntensity: 1, flatShading: true, emissive: '#6a7488', emissiveIntensity: 0.2 }))), k = group(m, mesh([at(ball(0.024, 0.02, 0.018, PINK, null, 10), 0, 0.27, -0.135), tube([-0.13, 0.275, 0.02], [0, 0.27, -0.135], 0.012, '#d8dee8'), tube([0.13, 0.275, 0.02], [0, 0.27, -0.135], 0.012, '#d8dee8')], soft())); k.userData.tex = t;
      k.userData.animate = (time, run) => { run = run || 0; for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) { const u = i / X * 2 - 1, v = j / Y, w = 0.15 + 0.17 * Math.sqrt(v), fl = 0.1 + run * (0.62 + 0.08 * Math.sin(time * 11)), cr = 0.013 * Math.sin(u * 9 + v * 7) + 0.01 * Math.sin(u * 17 - v * 13), wv = (0.02 + 0.06 * run) * v * Math.sin(time * (3 + 10 * run) - v * 5 + u * 1.7); p.setXYZ(j * (X + 1) + i, u * w, 0.3 - 0.02 * u * u - v * 0.72 * Math.cos(fl * v) + cr * 0.5, 0.055 - 0.1 * u * u * (1 - 0.6 * v) + 0.045 * Math.min(1, v * 5) + v * 0.62 * Math.sin(fl * v * 1.05) + cr * v + wv); } p.needsUpdate = true; };
      k.userData.animate(0, 0); geo.computeVertexNormals(); return k;
    }
  });
  MAKE.boots.bones = ['calfL', 'calfR'];
})(typeof globalThis !== 'undefined' ? globalThis : window);
