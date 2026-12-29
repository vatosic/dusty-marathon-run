/* «Собери гантель» — короб из розового акрила на дорожке стадиона. Только для запекания (bake_merge_bg.py, trace_kit.js).
   Метры. Плоскость игры — z = 0, x от −0,5 до 0,5; дно короба внутри — y = 0; дорожка — y = −0,02. Камера стоит в метре сорока и смотрит вдоль прямой. */
(function (G) {
  'use strict';
  const D = G.DUSTY, T = G.TK, tg = T.tag, { paint, at, cyl, ball, box, rbox, tube } = D.Kit, PI = Math.PI, PINK = '#ff2e93', V3 = THREE.Vector3, Y = -0.02;
  const r = D.rng(77), R = (a, b) => a + (b - a) * r(), pick = (l) => l[Math.floor(r() * l.length)], pair = (f) => [-1, 1].forEach(f);
  G.mergeScene = () => {
    const s = new THREE.Scene(), all = [], plane = (kind, o, c, x0, x1, z0, z1, y) => { const g = new THREE.PlaneGeometry(x1 - x0, z0 - z1).rotateX(-PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2); s.add(new THREE.Mesh(paint(g, c), T.mat(kind, o))); };
    /* дорожка: восемь полос, разметка, бровка, трава */
    plane('tartan', { p0: 1, rough: 0.9 }, '#a83c28', -4.34, 5.56, 6, -88, Y); plane('grass', { p0: 1 }, '#5c8a34', -90, -4.4, 6, -140, Y - 0.01); plane('paving', { p0: 0.6, rough: 0.85 }, '#9a948c', 5.56, 60, 6, -140, Y - 0.005); plane('grass', { p0: 1 }, '#5c8a34', -90, 90, -88, -260, Y - 0.02);
    for (let i = -4; i <= 4; i++) plane('stone', { p0: 6, rough: 0.8 }, '#efece4', i * 1.22 + 0.585, i * 1.22 + 0.635, 6, -88, Y + 0.0015);
    for (let i = 0; i < 40; i++) all.push(at(rbox(0.05, 0.05, 2.3, 0.02, '#e8e6e0'), -4.37, Y + 0.025, 4 - i * 2.34));
    /* короб: стенки и дно из розового акрила, торцы светятся, задняя стенка дымчатая */
    { const h = 1.17, z0 = 0.03, z1 = -0.29, d = z0 - z1, zc = (z0 + z1) / 2, W = 0.02, gl = { rough: 0, glass: true, noshadow: true, p0: 14 }, edge = (g) => tg(g, 'glow', { p1: 0.62 });
      pair((q) => { all.push(tg(at(rbox(W, h, d, 0.003, '#ff6ab4'), q * (0.5 + W / 2), h / 2 - W / 2, zc), 'plain', gl), edge(at(box(W * 0.8, h - 0.006, 0.0015, PINK), q * (0.5 + W / 2), h / 2 - W / 2, z0 + 0.0012)), edge(at(box(W * 0.8, 0.0015, d - 0.006, PINK), q * (0.5 + W / 2), h - W / 2 + 0.0012, zc))); });
      all.push(tg(at(rbox(1.0, W, d, 0.003, '#ff6ab4'), 0, -W / 2, zc), 'plain', gl), edge(at(box(1.0, W * 0.8, 0.0015, PINK), 0, -W / 2, z0 + 0.0012)), tg(at(rbox(1.0, h, 0.012, 0.003, '#191322'), 0, h / 2 - W / 2, z1 - 0.007), 'plain', { rough: 0.10, clear: 1, op: 0.66 }), edge(at(box(1.0, 0.0015, 0.010, PINK), 0, h - W / 2 + 0.002, z1 - 0.007)));
      pair((q) => [z0 - 0.03, z1 + 0.03].forEach((z) => [0.05, h - 0.06].forEach((y) => all.push(tg(at(cyl(0.009, 0.009, 0.006, 24, '#d8dade').rotateZ(PI / 2), q * (0.5 + W + 0.002), y, z), 'metal', { rough: 0.25, metal: 1 }))))); }
    /* трибуна справа, мачты света, козырёк */
    { const seat = ['#2a5aa8', '#e8e8ea', '#e0267c', '#2a5aa8', '#c8d0d8'], n = 13; for (let i = 0; i < n; i++) { const x = 10 + i * 0.85, y = 0.6 + i * 0.52; all.push(at(box(0.9, y, 74, '#b0aca4'), x, y / 2, -56)); for (let k = 0; k < 20; k++) all.push(at(box(0.42, 0.36, 3.3, pick(seat)), x + 0.1, y + 0.2, -21 - k * 3.7)); for (let k = 0; k < 16; k++) { const c = pick(['#e8e4dc', PINK, '#26324a', '#c8a030', '#8a2a2a', '#4a4a52', '#1a7a8a']), z = R(-90, -20); all.push(at(ball(0.2, 0.34, 0.16, c, null, 12), x - 0.05, y + 0.62, z), tg(at(ball(0.11, 0.13, 0.11, '#d8a888', null, 12), x - 0.05, y + 1.05, z), 'skin', { rough: 0.5 })); } }
      all.push(at(box(13.5, 0.35, 78, '#e4e6ea'), 17, 12.4, -56, 0, 0, 0.10)); for (let k = 0; k < 11; k++) all.push(tg(tube([22.5, 0, -19 - k * 7.4], [22.5, 12.8, -19 - k * 7.4], 0.16, '#c8ccd2'), 'metal', { rough: 0.5, metal: 1 }), tg(tube([22.5, 9, -19 - k * 7.4], [12, 11.9, -19 - k * 7.4], 0.08, '#c8ccd2'), 'metal', { rough: 0.5, metal: 1 }));
      const mast = (x, z, h) => { all.push(tg(tube([x, 0, z], [x, h, z], 0.22, '#b8bcc4'), 'metal', { rough: 0.45, metal: 1 }), at(rbox(4.4, 2.6, 0.3, 0.05, '#4a4e56'), x, h + 1, z)); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) all.push(tg(at(cyl(0.30, 0.30, 0.12, 20, '#fff4dc').rotateX(PI / 2), x - 1.8 + i * 0.72, h + 0.25 + j * 0.76, z + 0.2), 'glow', { p1: 6 })); }; mast(-8.6, -30, 17); mast(-13, -84, 20); mast(9.0, -98, 22); }
    /* вдали — большая арена с белым козырьком, башни города */
    { const cx = -30, cz = -215; for (let i = 0; i < 46; i++) { const a = PI * i / 45, x = cx + Math.cos(a) * 62, z = cz + Math.sin(a) * 34; all.push(at(rbox(1.5, 19, 1.5, 0.1, '#e8dcc4'), x, 9.5, z)); } all.push(at(cyl(60, 60, 19, 60, '#c8b48c').scale(1, 1, 0.54), cx, 9.5, cz), at(cyl(66, 68, 3.4, 90, '#f0eee8').scale(1, 1, 0.56), cx, 20.6, cz), at(ball(58, 9, 32, '#d8dce2', null, 60), cx, 21.5, cz)); [[52, -300, 74, 15], [70, -310, 96, 17], [88, -296, 62, 16], [36, -330, 54, 20]].forEach(([x, z, h, w]) => all.push(tg(at(box(w, h, w, '#8aa4b8'), x, h / 2, z), 'curtain', { p0: 1, p1: 0.02, rough: 0.05 }))); }
    /* деревья за виражом и вдоль поля */
    { const by = {}, put = (k, x, z, h, t) => { const m = new THREE.Matrix4(), q = h / D.Flora.MODEL[k].h; m.makeRotationY(r() * 6.3).scale(new V3(q, q, q)).setPosition(x, Y, z); (by[k] = by[k] || []).push([m, t]); }; for (let i = 0; i < 64; i++) { const x = -78 + i * 2.6 + R(-1, 1), z = R(-104, -96); put(r() < 0.3 ? 'birch' : r() < 0.4 ? 'maple' : 'linden', x, z, R(7, 12), pick(['#f4ffdc', '#ffffff', '#e8f4c8'])); } for (let i = 0; i < 16; i++) put('linden', R(-44, -30), -22 - i * 5, R(7, 11), pick(['#f4ffdc', '#ffffff'])); for (const k in by) T.trees(s, k, by[k], 1.6); }
    /* клуб на разминке */
    [[-1.2, -12, PINK, 'male', 0.2, 0], [1.25, -14.5, '#c8ff1a', 'female', 1.9, 0], [-2.5, -18, '#f0f0f0', 'male', 3.1, 0], [2.5, -21, PINK, 'female', 4.4, 0], [0, -25, '#1fa4ff', 'male', 5.2, 0], [-3.7, -30, PINK, 'male', 0.9, 0]].forEach(([x, z, c, model, ph]) => { const h = T.human(T.look(r, c), (J, C) => C.poseRun(J, ph, 1.1, 0.14), { model, n: 2 }), g = new THREE.Group(); g.add(h); h.rotation.y = PI; g.position.set(x, Y, z); s.add(g); });
    for (let i = 0; i < 5; i++) all.push(at(cyl(0.02, 0.16, 0.32, 20, '#e85a10'), -1.83, Y + 0.16, -5 - i * 3), at(cyl(0.075, 0.10, 0.06, 20, '#f4f0e8'), -1.83, Y + 0.17, -5 - i * 3));
    s.add(T.build(all)); return s;
  };
})(window);
