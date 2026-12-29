/* «Стартовый пакет» — поле на холсте: фишки, падение, усиления, крошка. Правил здесь нет: проигрывает журнал хода из pack-core.js.
   Координаты фишек — в клетках (x — столбец, y — строка), время — в миллисекундах игры (now). */
(function (G) {
  'use strict';
  const P = G.DustyPack, S = P.S, V = (P.View = {}), INK = '#1e0b2e', PINK = '#ff2e93', LIME = '#c8ff1a', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NAMES = ['shoe', 'gel', 'banana', 'drink', 'bell', 'whistle'], SP = { h: 'dash', v: 'dash', b: 'plate', d: 'disco', q: 'scoot' }, COL = P.KINDS.map((k) => k.col);
  const PAD = 20; // поля картинки-подложки вокруг клеток
  let cv, X, W = 0, H = 0, dpr = 1, cell = 44, ox = 0, oy = 0, st = null, back = null, now = 0, lastT = 0, quake = 0, flash = 0, dirty = true, raf = 0, idleDraw = 0;
  let items = new Map(), lay = null, ev = [], tws = [], bits = [], fxs = [], fly = [], words = [], need = {}, away = {}, sel = -1, hint = null; const img = {}, cache = new Map(); V.busy = false; V.speed = 1;

  /* ---------- картинки ---------- */
  V.load = () => Promise.all(Object.entries(G.PACK_IMG).filter(([k]) => !/^(map|hero)/.test(k)).concat(Object.entries(G.UI_IMG || {})).map(([k, u]) => new Promise((ok) => { const i = new Image(); i.onload = () => { img[k] = i; ok(); }; i.onerror = ok; i.src = u; })));
  const canv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h || w)); return c; };
  // картинка в нужном размере: один раз уменьшили — дальше копируем пиксель в пиксель
  const spr = (n, size) => { const z = Math.round(size * dpr), k = n + z; let c = cache.get(k); if (!c) { c = canv(z); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; if (img[n]) x.drawImage(img[n], 0, 0, z, z); cache.set(k, c); } return c; };
  // мягкая тень: силуэт картинки, дважды уменьшенный и растянутый обратно (ctx.filter в старых WebKit нет)
  const shade = (n, size) => { const z = Math.round(size * dpr), k = 's' + n + z; let c = cache.get(k); if (!c) { const s = Math.max(8, Math.round(z / 4)), a = canv(s + 8), x = a.getContext('2d'); if (img[n]) x.drawImage(img[n], 4, 4, s, s); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#05020a'; x.fillRect(0, 0, s + 8, s + 8); const b = canv((s + 8) / 1.7), y = b.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(a, 0, 0, b.width, b.height); c = canv(s + 8); const q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(b, 0, 0, s + 8, s + 8); c.k = (s + 8) / s; cache.set(k, c); } return c; };
  const rr = (x, a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
  const seed = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // пыль: в картинке четыре разных куска подряд; скотч: одна полоса или крест
  const dustArt = (n, v) => { const k = 'dust' + n + v % 4 + cell, h = cache.get(k); if (h) return h; const z = cell * dpr, c = canv(z), x = c.getContext('2d'), i = img['dust' + n]; x.imageSmoothingQuality = 'high'; if (i) x.drawImage(i, v % 4 * i.height, 0, i.height, i.height, 0, 0, z, z); cache.set(k, c); return c; };
  const tapeArt = (n) => spr('tape' + n, cell);
  // облачко пыли и комочки
  let DUST = null; const cloud = () => { if (DUST) return DUST; const r = seed(77); DUST = ['236,222,198', '206,188,158'].map((c) => { const b = canv(64), x = b.getContext('2d'); for (let i = 0; i < 22; i++) { const a = r() * 6.28, d = r() * 16, q = 7 + r() * 9, X0 = 32 + Math.cos(a) * d, Y0 = 32 + Math.sin(a) * d, g = x.createRadialGradient(X0, Y0, 0, X0, Y0, q); g.addColorStop(0, `rgba(${c},.36)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); } return b; }); return DUST; };
  const crumb = (col) => { const k = 'c' + col; let c = cache.get(k); if (!c) { c = canv(24, 16); const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(1, 1, 22, 14); const g = x.createLinearGradient(0, 0, 8, 16); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); x.fillStyle = g; x.fillRect(1, 1, 22, 14); cache.set(k, c); } return c; };
  // картинка цели для строки сверху: у пыли и скотча своих моделей нет
  V.icon = (k) => { if (k[0] === 'k') return G.PACK_IMG[NAMES[+k[1]]]; if (k === 'box') return G.PACK_IMG.box1; if (k === 'mud' || k === 'medal') return G.PACK_IMG[k]; const o = [cell, dpr]; cell = 60; dpr = 2; const u = (k === 'dust' ? dustArt(1, 3) : tapeArt(2)).toDataURL(); [cell, dpr] = o; return u; };

  /* ---------- размеры и подложка ---------- */
  V.layout = (top, bottom) => {
    if (!st) return; W = innerWidth; H = innerHeight; dpr = Math.min(3, G.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; X.imageSmoothingQuality = 'high';
    const c = Math.floor(Math.min((W - 18) / st.W, (bottom - top) / st.H, 64)); if (c !== cell) { cell = Math.max(24, c); } cache.clear(); ox = Math.round((W - cell * st.W) / 2); oy = Math.round(top + (bottom - top - cell * st.H) / 2);
    // поле — резиновые плитки зала в тёмной металлической раме: тень на фоне, фаска, углубление, тень рамы на плитках
    back = canv((cell * st.W + PAD * 2) * dpr, (cell * st.H + PAD * 2) * dpr); const x = back.getContext('2d'); x.imageSmoothingQuality = 'high'; const cells = [], is = (a, b) => a >= 0 && b >= 0 && a < st.W && b < st.H && !st.hole[b * st.W + a]; for (let i = 0; i < st.n; i++) if (!st.hole[i]) cells.push([i % st.W, Math.floor(i / st.W)]);
    const union = (x, g, q, dx, dy) => { x.beginPath(); for (const [a, b] of cells) { const X0 = a * cell - g + dx, Y0 = b * cell - g + dy, z = cell + g * 2, R = cell * q; x.moveTo(X0 + R, Y0); x.arcTo(X0 + z, Y0, X0 + z, Y0 + z, R); x.arcTo(X0 + z, Y0 + z, X0, Y0 + z, R); x.arcTo(X0, Y0 + z, X0, Y0, R); x.arcTo(X0, Y0, X0 + z, Y0, R); x.closePath(); if (is(a + 1, b)) x.rect((a + 0.5) * cell + dx, Y0, cell, z); if (is(a, b + 1)) x.rect(X0, (b + 0.5) * cell + dy, z, cell); } x.fill('nonzero'); };
    { const s = canv(back.width / dpr / 5, back.height / dpr / 5), q = s.getContext('2d'); q.scale(0.2, 0.2); q.translate(PAD, PAD); q.fillStyle = '#05020a'; union(q, 6, 0.3, 2, 5); x.globalAlpha = 0.7; x.drawImage(s, 0, 0, back.width, back.height); x.globalAlpha = 1; }
    x.scale(dpr, dpr); x.translate(PAD, PAD); x.fillStyle = '#a59db0'; union(x, 8, 0.27, -0.6, -0.8); x.fillStyle = '#0b0710'; union(x, 8, 0.27, 0.6, 0.9); { const g = x.createLinearGradient(0, 0, cell * st.W * 0.35, cell * st.H); g.addColorStop(0, '#5d5568'); g.addColorStop(0.5, '#3a3344'); g.addColorStop(1, '#241e2c'); x.fillStyle = g; union(x, 7.6, 0.27, 0, 0); } x.fillStyle = '#7d7589'; union(x, 2.4, 0.22, 0.7, 0.9); x.fillStyle = '#08050c'; union(x, 2.2, 0.22, 0, 0);
    for (const [a, b] of cells) if (img.cells) x.drawImage(img.cells, (a * 3 + b * 5) % 4 * 192, (a + b) % 2 * 192, 192, 192, a * cell, b * cell, cell, cell);
    const soft = (X0, Y0, w, h, dx, dy, a) => { const g = x.createLinearGradient(X0, Y0, X0 + dx, Y0 + dy); g.addColorStop(0, `rgba(4,2,8,${a})`); g.addColorStop(1, 'rgba(4,2,8,0)'); x.fillStyle = g; x.fillRect(X0, Y0, w, h); };
    for (const [a, b] of cells) { if (!is(a, b - 1)) soft(a * cell - 2, b * cell - 2, cell + 2, cell * 0.3, 0, cell * 0.3, 0.72); if (!is(a - 1, b)) soft(a * cell - 2, b * cell - 2, cell * 0.24, cell + 2, cell * 0.24, 0, 0.6); }
    if (st.total.medal) { x.fillStyle = LIME; for (const i of st.bottom) if (i >= 0) { const a = i % st.W, b = Math.floor(i / st.W) + 1; x.beginPath(); x.moveTo(a * cell + cell * 0.36, b * cell - 5); x.lineTo(a * cell + cell * 0.64, b * cell - 5); x.lineTo(a * cell + cell * 0.5, b * cell + 1); x.fill(); } }
    const pad = V.pad.style; pad.left = ox + 'px'; pad.top = oy + 'px'; pad.width = cell * st.W + 'px'; pad.height = cell * st.H + 'px'; dirty = true;
  };
  V.box = () => ({ ox, oy, cell, w: cell * st.W, h: cell * st.H });

  /* ---------- время ---------- */
  const at = (ms, fn) => { const t = now + ms; let i = ev.length; while (i && ev[i - 1].t > t) i--; ev.splice(i, 0, { t, fn }); }, wait = (ms) => new Promise((ok) => at(ms, ok));
  const E = { out: (k) => 1 - (1 - k) * (1 - k), in: (k) => k * k, io: (k) => k * k * (3 - 2 * k), back: (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2), lin: (k) => k };
  const tw = (o, to, d, e, done) => { const from = {}; for (const k in to) from[k] = o[k]; tws.push({ o, from, to, t: now, d, e: E[e || 'io'], done }); };
  const warp = (t) => 82 * Math.pow(t, 0.82); // падение разгоняется
  function tick(dt) {
    now += dt; while (ev.length && ev[0].t <= now) ev.shift().fn();
    for (let i = tws.length - 1; i >= 0; i--) { const q = tws[i], k = Math.min(1, (now - q.t) / q.d), e = q.e(k); for (const p in q.to) q.o[p] = q.from[p] + (q.to[p] - q.from[p]) * e; if (k >= 1) { tws.splice(i, 1); if (q.done) q.done(); } }
    for (const it of items.values()) if (it.path) { const e = now - it.pt, l = it.path; let j = l.length - 1; while (j > 0 && warp(l[j][0] - 1) > e) j--; if (e >= warp(l[l.length - 1][0])) { const i = l[l.length - 1][1]; it.x = i % st.W; it.y = Math.floor(i / st.W); it.a = 1; it.path = null; it.sq = now; S.land(); } else { const [t1, i1] = l[Math.max(1, j)], i0 = l[Math.max(1, j) - 1][1], k = Math.max(0, Math.min(1, (e - warp(t1 - 1)) / (warp(t1) - warp(t1 - 1)))), x1 = i1 % st.W, y1 = Math.floor(i1 / st.W), x0 = i0 < 0 ? x1 : i0 % st.W, y0 = i0 < 0 ? y1 - 1 : Math.floor(i0 / st.W); it.x = x0 + (x1 - x0) * k; it.y = y0 + (y1 - y0) * k; it.a = i0 < 0 ? k : 1; } }
    const s = dt / 1000; for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += s; if (b.t > b.d) { bits[i] = bits[bits.length - 1]; bits.pop(); continue; } b.x += b.vx * s; b.y += b.vy * s; b.vy += b.g * s; b.vx *= 1 - 1.6 * s; b.r += b.w * s; }
    for (let i = fxs.length - 1; i >= 0; i--) if (now - fxs[i].t > fxs[i].d) fxs.splice(i, 1);
    for (let i = fly.length - 1; i >= 0; i--) { const f = fly[i]; if (now - f.t >= f.d) { fly.splice(i, 1); away[f.k]--; V.onGoal(f.k, need[f.k] + away[f.k]); } }
    for (let i = words.length - 1; i >= 0; i--) if (now - words[i].t > words[i].d) words.splice(i, 1);
    quake = Math.max(0, quake - s * 3.2); flash = Math.max(0, flash - s * 2.4);
  }
  const alive = () => ev.length || tws.length || bits.length || fxs.length || fly.length || words.length || quake || flash || V.busy;
  function loop(t) { raf = requestAnimationFrame(loop); const dt = Math.min(50, t - (lastT || t)); lastT = t; const live = alive(); tick(dt * V.speed); if (live || dirty || hint || (idleDraw = (idleDraw + 1) % 3) === 0) { dirty = false; draw(); } }
  V.start = () => { if (!raf) { lastT = 0; raf = requestAnimationFrame(loop); } }; V.stop = () => { cancelAnimationFrame(raf); raf = 0; };
  V.step = (ms) => { for (let k = ms; k > 0; k -= 16) tick(Math.min(16, k)); draw(); }; // для проверок

  /* ---------- рисование ---------- */
  const put = (n, x, y, size, rot, sx, sy, a) => { const c = spr(n, size), z = c.width / dpr; if (a !== undefined && a < 1) X.globalAlpha = Math.max(0, a); X.save(); X.translate(x, y); if (rot) X.rotate(rot); if (sx !== 1 || sy !== 1) X.scale(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy); X.drawImage(c, -z / 2, -z / 2, z, z); X.restore(); X.globalAlpha = 1; };
  const cast = (n, x, y, size, rot, sx, sy, a, up) => { const c = shade(n, size), z = size * c.k, d = cell * (up ? 0.13 : 0.055); X.save(); X.globalAlpha = (up ? 0.45 : 0.62) * Math.max(0, Math.min(1, a === undefined ? 1 : a)); X.translate(x + d * 0.8, y + d * 1.25); if (rot) X.rotate(rot); X.scale(sx, sy); X.drawImage(c, -z / 2, -z / 2, z, z); X.restore(); };
  const cx = (x) => ox + (x + 0.5) * cell, cy = (y) => oy + (y + 0.5) * cell;
  function piece(it) {
    let sx = it.k2, sy = it.k2, x = cx(it.x), y = cy(it.y), rot = it.r || 0; if (it.sq != null) { const e = (now - it.sq) / 190; if (e >= 1) it.sq = null; else { const q = Math.sin(e * Math.PI) * 0.15 * (1 - e * 0.4); sy *= 1 - q; sx *= 1 + q * 0.7; y += q * cell * 0.42; } }
    if (hint && !V.busy && (it.i === hint[0] || it.i === hint[1])) { const o = it.i === hint[0] ? hint[1] : hint[0], w = Math.max(0, Math.sin((now - hint.t) / 210)); x += (o % st.W - it.x) * w * cell * 0.15; y += (Math.floor(o / st.W) - it.y) * w * cell * 0.15; sx *= 1 + w * 0.06; sy *= 1 + w * 0.06; }
    if (it.i === sel) { const w = 1.08 + 0.04 * Math.sin(now / 120); sx *= w; sy *= w; }
    const both = (n, z, a, b, c) => { cast(n, x, y, z, a, b, c, it.a, it.up || it.path || it.i === sel); put(n, x, y, z, a, b, c, it.a); };
    if (it.m) return both('medal', cell * 1.06, rot + Math.sin(now / 500 + it.x) * 0.05, sx, sy);
    if (it.s) { const w = calm ? 1 : 1 + 0.035 * Math.sin(now / 260 + it.id); return both(SP[it.s], cell * 1.14, rot + (it.s === 'v' ? -Math.PI / 2 : 0), sx * w, sy * w); }
    both(NAMES[it.k], cell * 1.03, rot, sx, sy);
  }
  function draw() {
    X.setTransform(dpr, 0, 0, dpr, 0, 0); X.clearRect(0, 0, W, H); if (!st) return; X.save(); if (quake && !calm) X.translate((Math.random() - 0.5) * quake * 11, (Math.random() - 0.5) * quake * 11);
    X.drawImage(back, ox - PAD, oy - PAD, back.width / dpr, back.height / dpr);
    for (let i = 0; i < st.n; i++) if (lay.dust[i] && !st.hole[i]) X.drawImage(dustArt(lay.dust[i], i % 5), ox + (i % st.W) * cell, oy + Math.floor(i / st.W) * cell, cell, cell);
    if (sel >= 0) { X.save(); X.globalCompositeOperation = 'lighter'; X.strokeStyle = LIME; for (const [w, a] of [[9, 0.16], [5, 0.3], [2, 0.95]]) { X.lineWidth = w; X.globalAlpha = a; rr(X, ox + (sel % st.W) * cell + 2.5, oy + Math.floor(sel / st.W) * cell + 2.5, cell - 5, cell - 5, cell * 0.12); X.stroke(); } X.restore(); }
    if (V.aim) { const r = V.aimRow; X.fillStyle = 'rgba(200,255,26,.2)'; if (V.aim === 'roll' && r >= 0) X.fillRect(ox, oy + Math.floor(r / st.W) * cell, cell * st.W, cell); }
    const top = []; for (const it of items.values()) { if (it.up) top.push(it); else piece(it); }
    for (let i = 0; i < st.n; i++) { const x = cx(i % st.W), y = cy(Math.floor(i / st.W)); if (lay.tape[i]) X.drawImage(tapeArt(lay.tape[i]), x - cell / 2, y - cell / 2, cell, cell); if (lay.mud[i]) { const k = lay.mudT[i] ? Math.min(1, (now - lay.mudT[i]) / 260) : 1; put('mud', x, y, cell * 1.12, 0, E.back(k) * (1 + (calm ? 0 : 0.03 * Math.sin(now / 340 + i))), E.back(k) * (1 + (calm ? 0 : 0.03 * Math.cos(now / 340 + i)))); } if (lay.box[i]) { const k = lay.boxT[i] ? Math.min(1, (now - lay.boxT[i]) / 220) : 1, w = Math.sin(k * Math.PI) * 0.14; cast('box' + lay.box[i], x, y, cell * 1.1, w * 0.7, 1 + w, 1 - w); put('box' + lay.box[i], x, y, cell * 1.1, w * 0.7, 1 + w, 1 - w); } }
    top.forEach(piece); fxs.forEach(effect);
    for (const b of bits) { const k = b.t / b.d; X.globalAlpha = k < 0.55 ? b.a : b.a * (1 - (k - 0.55) / 0.45); X.fillStyle = b.c; const z = b.z * (b.grow ? 0.6 + k * 1.3 : 1 - k * 0.4); if (b.round) X.drawImage(cloud()[b.c === '#e8d4b4' ? 0 : 1], b.x - z * 2, b.y - z * 2, z * 4, z * 4); else { X.save(); X.translate(b.x, b.y); X.rotate(b.r); X.drawImage(crumb(b.c), -z, -z * 0.62, z * 2, z * 1.24); X.restore(); } } X.globalAlpha = 1; X.restore();
    if (flash) { X.fillStyle = 'rgba(255,255,255,' + (calm ? 0.2 : 0.55) * flash + ')'; X.fillRect(0, 0, W, H); }
    for (const f of fly) { const k = E.io(Math.max(0, (now - f.t) / f.d)), a = 1 - k, x = a * a * f.x + 2 * a * k * f.mx + k * k * f.tx, y = a * a * f.y + 2 * a * k * f.my + k * k * f.ty; put(f.n, x, y, cell * 0.98, f.w * k, 1 - k * 0.42, 1 - k * 0.42); }
    X.textAlign = 'center'; X.textBaseline = 'middle'; X.lineJoin = 'round'; for (const w of words) { const k = (now - w.t) / w.d; if (k < 0) continue; const e = Math.min(1, k * 5), z = w.z * (w.dirt ? 1.35 - 0.35 * E.out(e) : 1), y = w.y - (w.dirt ? 0 : k * cell * 0.7); X.globalAlpha = (k > 0.76 ? (1 - k) / 0.24 : 1) * (w.dirt ? e : 1); X.font = (w.dirt ? '400 ' : '900 ') + z + 'px ' + (w.dirt ? '"Rubik Dirt","Rubik",system-ui,sans-serif' : '"Rubik",system-ui,sans-serif');
      if (w.dirt) { X.save(); X.translate(w.x, y); X.rotate(-0.045); strip(X, X.measureText(w.s).width + z * 1.3, z * 1.75); X.fillStyle = w.c === '#fff' ? '#c4125f' : '#2a1838'; X.fillText(w.s, 0, z * 0.05); X.restore(); continue; }
      X.lineWidth = 4; X.strokeStyle = 'rgba(8,4,14,.5)'; X.strokeText(w.s, w.x, y + 1); X.fillStyle = w.c || '#fff'; X.fillText(w.s, w.x, y); } X.globalAlpha = 1;
  }
  // полоска скотча нужной длины: рваные края не тянутся, середина тянется
  const strip = (x, w, h) => { const i = img.strip; if (!i) return; const e = i.width * 0.12, k = h / i.height, a = e * k; x.fillStyle = 'rgba(5,2,10,.34)'; for (const q of [2, 4]) x.fillRect(-w / 2 + a * 0.5 + q * 0.5, -h * 0.40 + q, w - a, h * 0.86); x.drawImage(i, 0, 0, e, i.height, -w / 2, -h / 2, a, h); x.drawImage(i, e, 0, i.width - e * 2, i.height, -w / 2 + a - 0.5, -h / 2, w - a * 2 + 1, h); x.drawImage(i, i.width - e, 0, e, i.height, w / 2 - a, -h / 2, a, h); }; V.strip = strip;
  // световое пятно
  const glow = (x, y, R, c, a) => { const g = X.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); X.globalAlpha = a; X.fillStyle = g; X.fillRect(x - R, y - R, R * 2, R * 2); X.globalAlpha = 1; };
  // волна от удара: светлое кольцо с мягкими краями
  const ring = (x, y, R, w, c, a) => { if (R < 2 || a <= 0) return; const g = X.createRadialGradient(x, y, Math.max(0, R - w), x, y, R); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.72, c); g.addColorStop(1, 'rgba(0,0,0,0)'); X.save(); X.globalCompositeOperation = 'lighter'; X.globalAlpha = a; X.fillStyle = g; X.fillRect(x - R, y - R, R * 2, R * 2); X.restore(); };
  function effect(f) {
    const e = now - f.t; if (e < 0) return; const x = cx(f.i % st.W), y = cy(Math.floor(f.i / st.W));
    if (f.s === 'h' || f.s === 'v') { const v = f.s === 'v', q = e / 30 * cell, a = Math.max(0, 1 - e / f.d); for (const s of [-1, 1]) { X.save(); X.translate(x, y); if (v) X.rotate(Math.PI / 2); X.scale(s, 1); X.globalCompositeOperation = 'lighter'; for (const [w, c0, c1] of [[0.42, '255,120,40', 0.35], [0.24, '255,170,80', 0.6], [0.1, '255,244,220', 1]]) { const g = X.createLinearGradient(0, 0, q, 0); g.addColorStop(0, `rgba(${c0},0)`); g.addColorStop(1, `rgba(${c0},${c1 * a})`); X.fillStyle = g; X.beginPath(); X.moveTo(0, -cell * w * 0.2); X.lineTo(q, -cell * w); X.lineTo(q, cell * w); X.lineTo(0, cell * w * 0.2); X.fill(); } X.restore(); if (q < cell * 9.6) put('dash', x + (v ? 0 : q * s), y + (v ? q * s : 0), cell * 1.2, v ? s * Math.PI / 2 : 0, v ? 1 : s, 1); } }
    else if (f.s === 'b') { const k = e / f.d, R = (f.R + 0.62) * cell; put('plate', x, y, cell * (1.2 + f.R * 0.9), k * 0.9, 1 + E.out(Math.min(1, k * 2)) * 0.6, 1 + E.out(Math.min(1, k * 2)) * 0.6, 1 - k); ring(x, y, R * E.out(k) * 1.4, cell * (0.5 + k * 0.9), 'rgba(255,238,214,.85)', 1 - k); ring(x, y, R * E.out(k) * 1.1, cell * 0.5, 'rgba(255,160,70,.6)', (1 - k) * 0.8); X.save(); X.globalCompositeOperation = 'lighter'; glow(x, y, R * 1.2, 'rgba(255,220,170,.9)', Math.max(0, 1 - k * 2.4)); X.restore(); }
    else if (f.s === 'q') { const k = E.io(Math.min(1, e / f.go)), a = x, b = y, c = cx(f.to % st.W), d = cy(Math.floor(f.to / st.W)), mx = (a + c) / 2 + (d - b) * 0.25, my = Math.min(b, d) - cell * 1.5, u = 1 - k, px = u * u * a + 2 * u * k * mx + k * k * c, py = u * u * b + 2 * u * k * my + k * k * d, z = 1 + Math.sin(k * Math.PI) * 0.5; if (k < 1) { put('scoot', px, py, cell * 1.2, Math.sin(k * 9) * 0.1, (c < a ? -1 : 1) * z, z); if (f.with) put(SP[f.with], px + cell * 0.36, py - cell * 0.4, cell * 0.62, 0, z, z); if (!calm && Math.random() < 0.6) puff(px, py + cell * 0.35, 1); } }
    else if (f.s === 'd') { const k = Math.min(1, e / 200); f.to.forEach((i, n) => { const q = (e - 60 - n * 20) / 190; if (q <= 0 || q > 2.4) return; const a = cx(i % st.W), b = cy(Math.floor(i / st.W)); const al = q < 1 ? 1 : Math.max(0, 1 - (q - 1) / 1.4), c = n % 2 ? COL[f.k] || '#fff' : '#fff', e2 = Math.min(1, q), X1 = x + (a - x) * e2, Y1 = y + (b - y) * e2; X.save(); X.globalCompositeOperation = 'lighter'; X.strokeStyle = c; X.lineCap = 'round'; for (const [w, o] of [[0.22, 0.16], [0.11, 0.34], [0.035, 0.95]]) { X.globalAlpha = al * o; X.lineWidth = cell * w; X.beginPath(); X.moveTo(x, y); X.lineTo(X1, Y1); X.stroke(); } if (q > 0.8) glow(a, b, cell * 0.75, c, al * 0.8); X.restore(); }); X.globalAlpha = 1; put('disco', x, y, cell * 1.5, calm ? 0 : e / 160, 1 + 0.35 * E.out(k), 1 + 0.35 * E.out(k), Math.min(1, (f.d - e) / 160)); }
    else if (f.s === 'all') { const k = e / f.d; for (const [d, c, w] of [[0, 'rgba(255,246,230,.95)', 2.2], [0.1, 'rgba(255,120,190,.7)', 1.6], [0.2, 'rgba(190,255,90,.55)', 1.3]]) { const q = Math.max(0, k - d) / (1 - d); if (q) ring(x, y, q * cell * 11.5, cell * w, c, 1 - q * 0.8); } }
    else if (f.s === 'roll') { const q = e / 48 - 0.6; put('roll', cx(q), y + Math.sin(e / 60) * 2, cell * 1.45, Math.sin(e / 90) * 0.12, 1, 1, Math.min(1, (f.d - e) / 120)); if (!calm) puff(cx(q) - cell * 0.4, y + cell * 0.3, 1); }
    else if (f.s === 'gun') { const k = Math.min(1, e / 110); put('gun', x - cell * (0.85 - 0.1 * Math.sin(e / 9)), y - cell * 0.42, cell * 1.5, 0.12, k, k, Math.min(1, (f.d - e) / 90)); }
  }
  const puff = (x, y, n) => { for (let i = 0; i < n && bits.length < 240; i++) bits.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: -10 - Math.random() * 40, g: 20, r: 0, w: 0, t: 0, d: 0.4 + Math.random() * 0.4, z: cell * (0.06 + Math.random() * 0.09), c: Math.random() < 0.5 ? '#e8d4b4' : '#c9ad86', a: 0.75, round: true, grow: true }); };
  const chips = (x, y, col, n, sp, z) => { if (calm) n = Math.min(n, 3); for (let i = 0; i < n && bits.length < 240; i++) { const a = Math.random() * 6.28, v = sp * (0.4 + Math.random() * 0.8); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 70, g: 620, r: a, w: (Math.random() - 0.5) * 14, t: 0, d: 0.4 + Math.random() * 0.35, z: (z || 0.075) * cell * (0.7 + Math.random() * 0.7), c: i % 3 ? col : '#fff', a: 1 }); } };
  V.confetti = () => { const n = calm ? 14 : 90; for (let i = 0; i < n; i++) bits.push({ x: Math.random() * W, y: -10 - Math.random() * H * 0.4, vx: (Math.random() - 0.5) * 90, vy: 120 + Math.random() * 160, g: 90, r: Math.random() * 6, w: (Math.random() - 0.5) * 12, t: 0, d: 2 + Math.random() * 1.2, z: 4 + Math.random() * 4, c: [PINK, LIME, '#1fa4ff', '#ffc31a', '#fff', '#8a45ff'][i % 6], a: 1 }); };
  V.word = (s, o) => { const w = Object.assign({ s, x: W / 2, y: oy + cell * st.H * 0.42, z: 34, t: now, d: 950, dirt: true, c: LIME }, o); X.font = '400 ' + w.z + 'px "Rubik Dirt","Rubik",system-ui,sans-serif'; if (w.dirt) { const m = X.measureText(s).width; if (m > W - 84) w.z *= (W - 84) / m; words = words.filter((q) => !q.dirt); } words.push(w); };

  /* ---------- журнал хода ---------- */
  const grid = () => { const g = new Array(st.n).fill(null); for (const it of items.values()) g[it.i] = it; return g; };
  const add = (i, p) => { const it = { id: p.id, i, k: p.k, s: p.s || '', m: !!p.m, x: i % st.W, y: Math.floor(i / st.W), k2: 1, a: 1, r: 0, up: false, sq: null, path: null }; items.set(p.id, it); return it; };
  V.set = (state) => { st = state; items = new Map(); ev = []; tws = []; bits = []; fxs = []; fly = []; words = []; sel = -1; hint = null; quake = flash = 0; V.busy = false; V.aim = ''; V.aimRow = -1; V.sync(); dirty = true; };
  V.sync = () => { // что нарисовано = что в правилах
    lay = { box: st.box.slice(), tape: st.tape.slice(), mud: st.mud.slice(), dust: st.dust.slice(), boxT: [], mudT: [] }; need = Object.assign({}, st.goals); if (!fly.length) away = {}; for (const k in need) away[k] = away[k] || 0; const seen = new Set();
    for (let i = 0; i < st.n; i++) { const p = st.pc[i]; if (!p) continue; seen.add(p.id); const it = items.get(p.id) || add(i, p); it.i = i; it.k = p.k; it.s = p.s; it.m = !!p.m; it.x = i % st.W; it.y = Math.floor(i / st.W); it.k2 = 1; it.a = 1; it.r = 0; it.path = null; it.up = false; } for (const id of [...items.keys()]) if (!seen.has(id)) items.delete(id);
  };
  V.drop = async () => { // фишки приходят сверху
    V.busy = true; for (const it of items.values()) { const y = it.y; it.y = y - st.H - 1; it.a = 0; at(it.x * 26 + (st.H - y) * 20, () => { it.a = 1; tw(it, { y }, calm ? 120 : 330, 'in', () => { it.sq = now; S.land(); }); }); } await wait(calm ? 300 : 330 + st.W * 26 + st.H * 20); V.busy = false; };
  const toGoal = (k, i, n) => { if (!(need[k] > 0)) return; need[k]--; const to = V.goalAt(k); if (!to || fly.length > 34) { V.onGoal(k, need[k] + away[k]); return; } away[k]++; const x = cx(i % st.W), y = cy(Math.floor(i / st.W)); fly.push({ k, n, x, y, tx: to[0], ty: to[1], mx: x + (Math.random() - 0.5) * W * 0.6, my: y + cell * (0.4 + Math.random()), t: now + Math.random() * 60, d: 520 + Math.random() * 120, w: (Math.random() - 0.5) * 2 }); };
  function hit(h, n) {
    const x = cx(h.i % st.W), y = cy(Math.floor(h.i / st.W)), it = h.id && items.get(h.id);
    if (h.t === 'pc') { if (!it) return; it.path = null; if (h.into != null && h.into !== h.i) { it.up = true; tw(it, { x: h.into % st.W, y: Math.floor(h.into / st.W), k2: 0.6 }, 130, 'in', () => items.delete(h.id)); } else { it.up = true; tw(it, { k2: 1.22 }, 60, 'out', () => tw(it, { k2: 0 }, 100, 'in', () => items.delete(h.id))); } if (!h.s) { chips(x, y, COL[h.k], 6, 150); if (need['k' + h.k] > 0) toGoal('k' + h.k, h.i, NAMES[h.k]); } S.pop(n); }
    else if (h.t === 'dust') { lay.dust[h.i] = h.left; puff(x, y, calm ? 2 : 7); S.dust(); if (need.dust > 0) { need.dust--; V.onGoal('dust', need.dust); } }
    else if (h.t === 'box') { lay.box[h.i] = h.left; lay.boxT[h.i] = now; chips(x, y, '#d09a5c', h.left ? 7 : 16, 210, 0.11); puff(x, y, 3); S.box(); if (!h.left && need.box > 0) { need.box--; V.onGoal('box', need.box); } }
    else if (h.t === 'tape') { lay.tape[h.i] = h.left; chips(x, y, '#ffd678', 8, 170, 0.1); S.tape(); if (!h.left && need.tape > 0) { need.tape--; V.onGoal('tape', need.tape); } }
    else if (h.t === 'mud') { lay.mud[h.i] = 0; chips(x, y, '#8a5a30', 14, 200, 0.12); S.mud(); if (need.mud > 0) { need.mud--; V.onGoal('mud', need.mud); } }
    else if (h.t === 'turn' && it) { if (need['k' + it.k] > 0 && !it.s) toGoal('k' + it.k, h.i, NAMES[it.k]); it.s = h.s; it.k2 = 0.4; tw(it, { k2: 1 }, 200, 'back'); chips(x, y, '#fff', 4, 120); S.pick(); }
  }
  function fire(f, n) { const e = Object.assign({}, f, { t: now }); if (f.s === 'h' || f.s === 'v') { e.d = 340; S.dash(); quake = Math.max(quake, 0.25); } else if (f.s === 'b') { e.d = 420; S.plate(); quake = Math.max(quake, f.R > 1 ? 1 : 0.6); } else if (f.s === 'q') { e.go = 460; e.d = 470; S.scoot(); } else if (f.s === 'd') { e.d = 420 + f.to.length * (f.turn ? 70 : 20); S.disco(); } else if (f.s === 'all') { e.d = 900; flash = 1; quake = 1.2; S.plate(); S.disco(); } else if (f.s === 'roll') { e.d = 48 * (st.W + 1.6); S.roll(); } fxs.push(e); void n; }
  const PRAISE = ['Темпово', 'Вот это каденс', 'Без допинга?', 'Тренер снимает', 'ПАНО пробито', 'Второе дыхание', 'Легенда чата'];
  async function wave(w, n) {
    let end = 0; for (const f of w.fx) { at(f.d * 10, () => fire(f, n)); } for (const h of w.hits) { at(h.d * 10, () => hit(h, n)); end = Math.max(end, h.d * 10); }
    for (const m of w.made) at(125, () => { const it = add(m.i, m); it.k2 = 0.2; it.up = true; tw(it, { k2: 1 }, 230, 'back', () => { it.up = false; }); chips(cx(it.x), cy(it.y), LIME, 8, 170); S.make(); });
    if (w.score && w.hits.length) { const c = w.hits.reduce((q, h) => [q[0] + h.i % st.W, q[1] + Math.floor(h.i / st.W)], [0, 0]); at(60, () => { words.push({ s: '+' + w.score, x: cx(c[0] / w.hits.length), y: cy(c[1] / w.hits.length), z: Math.min(30, 16 + w.score / 90), t: now, d: 700 }); V.onScore(w.score); }); }
    if (n >= 2 && w.hits.length && !V.quiet) { V.word(PRAISE[Math.min(PRAISE.length - 1, n - 2)]); S.whoop(n); } if (w.hits.length) await wait(end + (w.made.length ? 200 : 125));
    if (w.falls.length) { for (const f of w.falls) { const it = items.get(f.id) || add(f.path[f.path.length - 1][1], f); it.i = f.path[f.path.length - 1][1]; it.s = f.s; it.path = f.path; it.pt = now; it.up = false; it.k2 = 1; if (f.born) it.a = 0; } await wait(warp(w.ticks) + 70); }
    for (const o of w.out) { const it = items.get(o.id); if (!it) continue; it.up = true; S.medal(); chips(cx(it.x), cy(it.y), '#ffd84a', 16, 230); toGoal('medal', o.i, 'medal'); V.onScore(500); tw(it, { k2: 0 }, 140, 'in', () => items.delete(o.id)); } if (w.out.length) await wait(200);
  }
  V.run = async (log) => {
    if (!log) return; V.busy = true; sel = -1; hint = null; const g = grid();
    if (log.swap) { const [a, b] = log.swap, A = g[a], B = g[b]; if (A && B) { const go = (it, i, d) => tw(it, { x: i % st.W, y: Math.floor(i / st.W) }, d); A.up = true; if (log.back) { go(A, b, 110); go(B, a, 110); await wait(115); S.no(); go(A, a, 120); go(B, b, 120); await wait(125); A.up = false; V.busy = false; return; } if (!(A.s && B.s)) { S.swap(); go(A, b, 125); go(B, a, 125); A.i = b; B.i = a; await wait(120); } A.up = false; } }
    if (log.boost === 'gun') { const i = log[0].hits.length ? log[0].hits[0].i : 0; fxs.push({ s: 'gun', i, t: now, d: 300 }); S.gun(); }
    for (let n = 0; n < log.length; n++) await wave(log[n], n);
    const e = log.end || {}; if (e.mud) { const it = items.get(e.mud.id); if (it) tw(it, { k2: 0 }, 160, 'in', () => items.delete(e.mud.id)); lay.mud[e.mud.i] = 1; lay.mudT[e.mud.i] = now; S.mud(); if (need.mud > 0) { need.mud++; V.onGoal('mud', need.mud); } await wait(200); }
    if (e.mix) { if (!log.asked) V.word('Ходов нет, мешаю', { c: '#fff', z: 30, d: 1100 }); for (const m of e.mix) { const it = items.get(m.id); if (it) { it.k = m.k; it.i = m.i; tw(it, { x: m.i % st.W, y: Math.floor(m.i / st.W), r: Math.PI * 2 }, calm ? 200 : 480, 'io', () => { it.r = 0; }); } } S.roll(); await wait(calm ? 220 : 520); }
    V.sync(); V.busy = false; dirty = true;
  };
  V.wait = wait; V.sel = (i) => { if (i !== undefined) { sel = i; dirty = true; } return sel; }; V.hint = (h) => { hint = h ? Object.assign(h.slice(), { t: now }) : null; dirty = true; }; V.touch = () => { dirty = true; };
  V.cell = (x, y) => { const c = Math.floor((x - ox) / cell), r = Math.floor((y - oy) / cell); return c < 0 || r < 0 || c >= st.W || r >= st.H || st.hole[r * st.W + c] ? -1 : r * st.W + c; };
  V.init = (canvas, pad) => { cv = canvas; X = cv.getContext('2d'); V.pad = pad; }; V.onGoal = V.onScore = () => {}; V.goalAt = () => null;
})(typeof globalThis !== 'undefined' ? globalThis : window);
