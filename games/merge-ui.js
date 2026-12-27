/* «Собери гантель» — экран, управление, эффекты, звук */
(function () {
  'use strict';
  const M = window.DustyMerge, A = M.Art, $ = (i) => document.getElementById(i), INK = '#1e0b2e';
  const cv = $('c'), x = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* без сохранения */ } };
  let W, H, dpr, U, X0, Y0, img, bg, g, aim = 50, held = false, bits = [], txt = [], quake = 0, last = 0, t = 0, best = +get('dusty_merge_best') || 0, bestAt = best, shown = -1, sprites = new Map(), saveT = 0;
  try { g = M.create(JSON.parse(get('dusty_merge') || 'null')); } catch (e) { g = M.create(); }
  if (g.over) g = M.create();

  function size() {
    W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2.5); cv.width = W * dpr; cv.height = H * dpr;
    const cs = getComputedStyle(document.documentElement), pr = document.createElement('div'); pr.style.cssText = 'position:fixed;top:0;height:env(safe-area-inset-top,0px);width:env(safe-area-inset-bottom,0px)'; document.body.appendChild(pr);
    const st = pr.offsetHeight, sb = pr.offsetWidth; pr.remove(); void cs;
    const top = st + 74, bot = H - sb - 92; U = Math.min((W - 28) / M.W, (bot - top) / M.H); X0 = (W - M.W * U) / 2; Y0 = bot - M.H * U; if (Y0 - top > 40) Y0 -= (Y0 - top) * 0.35;
    img = A.bake(U * dpr); paintBg(); next();
  }
  // фон: московский день — небо, облака, силуэты, под коробом беговая дорожка
  function paintBg() {
    bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height; const b = bg.getContext('2d'); b.scale(dpr, dpr);
    b.fillStyle = '#39a9f5'; b.fillRect(0, 0, W, H); const base = Y0 + M.H * U;
    b.fillStyle = '#ffe98a'; b.beginPath(); b.arc(W * 0.84, H * 0.2, 34, 0, 7); b.fill();
    b.fillStyle = '#ffffff'; for (const [cx, cy, s] of [[0.16, 0.17, 1], [0.62, 0.13, 0.7], [0.95, 0.33, 0.9]]) { b.beginPath(); for (const [dx, dy, r] of [[-26, 4, 15], [-6, -6, 21], [18, 0, 17], [36, 6, 11]]) { b.moveTo(W * cx + (dx + r) * s, H * cy + dy * s); b.arc(W * cx + dx * s, H * cy + dy * s, r * s, 0, 7); } b.fill(); }
    b.fillStyle = '#7fcbff'; for (let i = 0, px = -10; px < W; i++) { const w = 26 + (i * 37) % 30, h = H * (0.2 + ((i * 53) % 17) / 60); b.fillRect(px, base - h, w, h); if (i % 4 === 2) { b.beginPath(); b.moveTo(px, base - h); b.lineTo(px + w / 2, base - h - 60); b.lineTo(px + w, base - h); b.fill(); } px += w + 5; }
    b.fillStyle = '#58b83e'; for (let i = 0; i < 12; i++) { b.beginPath(); b.arc(i * W / 11, base - 6 - (i * 29) % 20, 34 + (i * 17) % 16, 0, 7); b.fill(); }
    b.fillStyle = '#e8573c'; b.fillRect(0, base - 6, W, H - base + 6); b.fillStyle = '#fff'; const vx = W / 2;
    for (let i = -4; i <= 4; i++) { b.beginPath(); b.moveTo(vx + i * W * 0.16 - 1.5, base - 6); b.lineTo(vx + i * W * 0.16 + 1.5, base - 6); b.lineTo(vx + i * W * 0.3 + 4, H); b.lineTo(vx + i * W * 0.3 - 4, H); b.fill(); }
    b.fillRect(0, base - 8, W, 4);
    // короб
    const p = 9, l = X0 - p, r = X0 + M.W * U + p, tp = Y0 + (M.LINE - 9) * U;
    b.fillStyle = 'rgba(255,247,251,.78)'; b.beginPath(); b.roundRect(l, tp, r - l, base - tp + p, [10, 10, 20, 20]); b.fill();
    b.lineWidth = p; b.lineJoin = 'round'; b.strokeStyle = INK; b.beginPath(); b.moveTo(l + p / 2 - 4, tp); b.lineTo(l + p / 2 - 4, base + p / 2); b.lineTo(r - p / 2 + 4, base + p / 2); b.lineTo(r - p / 2 + 4, tp); b.stroke();
    b.lineWidth = 3.5; b.strokeStyle = '#ff2e93'; b.stroke();
  }
  function icon(c, l, s) { const q = c.getContext('2d'); q.clearRect(0, 0, c.width, c.height); q.save(); q.translate(c.width / 2, c.height / 2); const r = c.width / 2 * (s || 0.62 + M.KINDS[l].r / 40); A.draw(q, l, Math.min(r, c.width / 2 - 2)); q.restore(); }
  function next() { icon($('nx'), g.next[1]); }
  function hud() {
    if (shown === g.score) return; shown = g.score; $('score').textContent = g.score.toLocaleString('ru-RU');
    if (g.score > best) { best = g.score; put('dusty_merge_best', best); } $('best').textContent = best ? 'Рекорд ' + best.toLocaleString('ru-RU') : ''; 
  }
  const shakeUI = () => { $('shake').disabled = g.shakes <= 0; $('shake').querySelector('i').textContent = g.shakes; };

  /* ---------- звук: короткие синтезированные ноты; чем крупнее шарик, тем ниже, комбо — выше ---------- */
  let ac = null, snd = get('dusty_sound') !== '0';
  const wake = () => { if (!snd) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch (e) { ac = null; } };
  function note(f, d, v, type, to, at) { if (!snd || !ac || ac.state !== 'running') return; const s = ac.currentTime + (at || 0), o = ac.createOscillator(), n = ac.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d); n.gain.setValueAtTime(0.0001, s); n.gain.exponentialRampToValueAtTime(v, s + 0.008); n.gain.exponentialRampToValueAtTime(0.0001, s + d); o.connect(n); n.connect(ac.destination); o.start(s); o.stop(s + d + 0.02); }
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const S = { drop: () => note(330, 0.09, 0.12, 'triangle', 220), merge: (l, c) => { const f = 330 * Math.pow(2, (SCALE[l] + (c - 1) * 2) / 12); note(f, 0.16, 0.2, 'triangle'); note(f * 1.5, 0.2, 0.13, 'triangle', 0, 0.06); }, big: () => [523, 659, 784, 1047].forEach((f, i) => note(f, 0.35, 0.16, 'triangle', 0, i * 0.09)), over: () => [392, 330, 262].forEach((f, i) => note(f, 0.4, 0.18, 'triangle', 0, i * 0.16)), shake: () => note(120, 0.4, 0.3, 'sawtooth', 320) };
  const sndUI = () => { $('snd').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/>' + (snd ? '<path d="M17 8.5a5 5 0 010 7"/>' : '<path d="M17 9l5 6M22 9l-5 6"/>') + '</svg>'; $('snd').setAttribute('aria-label', snd ? 'Выключить звук' : 'Включить звук'); };

  /* ---------- события ---------- */
  function pop(px, py, col, n, sp) { if (calm) n = 4; for (let i = 0; i < n && bits.length < 220; i++) { const a = Math.random() * 6.28, s = sp * (0.4 + Math.random() * 0.7); bits.push({ x: px, y: py, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, r: 0.8 + Math.random() * 1.5, c: i % 3 ? col : '#fff', t: 0, d: 0.45 + Math.random() * 0.35 }); } }
  function events() {
    for (const e of g.events) {
      if (e.k === 'drop') { S.drop(); next(); }
      else if (e.k === 'merge') {
        const k = M.KINDS[e.l]; pop(e.x, e.y, k.c, 10 + e.l * 2, 45 + e.l * 9); S.merge(e.l, e.combo); if (e.l >= 6) quake = Math.max(quake, (e.l - 4) * 0.12);
        txt.push({ x: e.x, y: e.y - k.r, s: '+' + e.pts, z: 15 + e.l * 1.6, t: 0 }); if (e.combo > 1) txt.push({ x: 50, y: 34, s: 'СЕРИЯ ×' + Math.min(5, e.combo), z: 25 + e.combo * 2, t: 0, dirt: 1 });
        if (e.rec && e.l >= 5) { txt.push({ x: 50, y: 48, s: k.name + '!', z: 26, t: -0.15, dirt: 1 }); S.big(); } shakeUI();
      } else if (e.k === 'gone') { pop(e.x, e.y, '#ffc21a', 60, 150); quake = 1; txt.push({ x: 50, y: 40, s: 'ДВЕ ГАНТЕЛИ! +' + e.pts, z: 28, t: 0, dirt: 1 }); S.big(); shakeUI(); }
      else if (e.k === 'shake') { quake = 1; S.shake(); shakeUI(); }
      else if (e.k === 'over') over();
    }
    if (g.events.length) store(); g.events.length = 0; hud();
  }
  const store = () => put('dusty_merge', g.over ? null : JSON.stringify(M.save(g)));
  function over() {
    S.over(); quake = 0.7; const rec = g.score > bestAt && g.score > 0; $('eT').textContent = rec ? 'Новый рекорд' : 'Короб полон'; $('eS').textContent = g.score.toLocaleString('ru-RU');
    const l = g.top; $('eP').textContent = 'Самое крупное — ' + M.KINDS[l].name.toLowerCase() + '. ' + (l < 10 ? 'До золотой гантели осталось шагов: ' + (10 - l) + '.' : 'Золотая гантель собрана!'); setTimeout(() => $('end').classList.add('show'), 700);
  }
  function restart() { bestAt = best; g = M.create(); shown = -1; bits = []; txt = []; $('end').classList.remove('show'); next(); shakeUI(); hud(); store(); }

  /* ---------- кадр ---------- */
  function frame(now) {
    const dt = Math.min(0.034, (now - last) / 1000 || 0); last = now; t += dt;
    if (!$('how').classList.contains('show')) { M.step(g, dt); events(); if ((saveT += dt) > 2) { saveT = 0; if (!g.over) store(); } }
    quake = Math.max(0, quake - dt * 2.4); const q = calm ? 0 : quake * quake * 7;
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(bg, 0, 0); x.setTransform(dpr, 0, 0, dpr, Math.sin(t * 71) * q * dpr, Math.cos(t * 57) * q * dpr);
    const PX = (v) => X0 + v * U, PY = (v) => Y0 + v * U;
    // черта: краснеет, когда куча слишком высоко
    x.setLineDash([10, 8]); x.lineWidth = 3; x.strokeStyle = g.danger > 0.1 ? (Math.floor(t * 8) % 2 ? '#ff2e2e' : '#ffd23f') : 'rgba(30,11,46,.3)'; x.beginPath(); x.moveTo(X0, PY(M.LINE)); x.lineTo(PX(M.W), PY(M.LINE)); x.stroke(); x.setLineDash([]);
    if (!g.over) { // шарик в руке и линия прицела
      const l = g.next[0], ax = M.clampX(l, aim), ready = 1 - g.cool / 0.42, s = Math.max(0.01, ready < 1 ? ready * ready * (3 - 2 * ready) : 1);
      if (held) { x.strokeStyle = 'rgba(30,11,46,.35)'; x.lineWidth = 3; x.lineCap = 'round'; x.setLineDash([1, 11]); x.beginPath(); x.moveTo(PX(ax), PY(12)); x.lineTo(PX(ax), PY(M.H)); x.stroke(); x.setLineDash([]); }
      sprite(l, PX(ax), PY(8) + (calm ? 0 : Math.sin(t * 4) * 1.5), Math.sin(t * 2) * 0.12, s, s);
    }
    for (const b of g.balls) {
      let sm = sprites.get(b.id); if (!sm) { sm = { q: b.pop ? 0.4 : 0, v: 0, pv: b.vy }; sprites.set(b.id, sm); }
      const kick = Math.max(0, sm.pv - b.vy); sm.pv = b.vy; if (kick > 40) sm.v -= Math.min(5, kick * 0.03); // удар о кучу — сплющился и пружинит
      sm.v += (-260 * sm.q - 15 * sm.v) * dt; sm.q = Math.max(-0.22, Math.min(0.45, sm.q + sm.v * dt)); const e = calm ? 0 : sm.q; sm.seen = t;
      sprite(b.l, PX(b.x), PY(b.y) - e * b.r * U * (e < 0 ? 0.8 : 0), b.a, 1 - e * (e < 0 ? 0.55 : -0.35), 1 + e * (e < 0 ? 1 : 0.35));
    }
    if (sprites.size > g.balls.length + 30) for (const [k, v] of sprites) if (v.seen !== t) sprites.delete(k);
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; if (b.t > b.d) { bits.splice(i, 1); continue; } b.vy += 190 * dt; b.x += b.vx * dt; b.y += b.vy * dt; x.fillStyle = b.c; x.beginPath(); x.arc(PX(b.x), PY(b.y), b.r * U * (1 - b.t / b.d), 0, 7); x.fill(); }
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    for (let i = txt.length - 1; i >= 0; i--) {
      const p = txt[i]; p.t += dt; if (p.t > 1) { txt.splice(i, 1); continue; } if (p.t < 0) continue; const s = Math.min(1, p.t * 9) * (1 + 0.25 * Math.max(0, 0.2 - p.t) * 5);
      x.save(); x.globalAlpha = Math.min(1, (1 - p.t) * 3); x.translate(Math.max(50, Math.min(W - 50, PX(p.x))), PY(p.y) - p.t * 34); x.scale(s, s); x.font = (p.dirt ? '400 ' : '900 ') + p.z + 'px ' + (p.dirt ? '"Rubik Dirt", ' : '') + 'Rubik, system-ui, sans-serif';
      if (p.dirt) x.translate(W / 2 - Math.max(50, Math.min(W - 50, PX(p.x))), 0); x.lineWidth = 7; x.strokeStyle = INK; x.strokeText(p.s, 0, 0); x.fillStyle = p.dirt ? '#c8ff1a' : '#fff'; x.fillText(p.s, 0, 0); x.restore();
    }
    requestAnimationFrame(frame);
  }
  function sprite(l, px, py, a, sx, sy) { const im = img[l], r = M.KINDS[l].r * U; x.save(); x.translate(px, py); x.scale(sx, sy); x.rotate(a); x.drawImage(im, -im.width / 2 / dpr, -im.height / 2 / dpr, im.width / dpr, im.height / dpr); x.rotate(-a); A.gloss(x, r); x.restore(); }

  /* ---------- управление ---------- */
  const at = (e) => { aim = (e.clientX - X0) / U; };
  cv.addEventListener('pointerdown', (e) => { wake(); held = true; at(e); try { cv.setPointerCapture(e.pointerId); } catch (q) { /* не критично */ } });
  cv.addEventListener('pointermove', (e) => { if (held) at(e); });
  cv.addEventListener('pointerup', (e) => { if (!held) return; at(e); held = false; M.drop(g, aim); });
  cv.addEventListener('pointercancel', () => { held = false; });
  document.addEventListener('touchstart', (e) => { if (e.target === cv && e.cancelable) e.preventDefault(); }, { passive: false }); // жесты Safari у края экрана не должны уводить страницу
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  $('shake').onclick = () => { wake(); M.shake(g); }; $('again').onclick = () => { wake(); restart(); };
  $('snd').onclick = () => { snd = !snd; put('dusty_sound', snd ? '1' : '0'); wake(); sndUI(); if (snd) S.drop(); };
  $('help').onclick = () => $('how').classList.add('show'); $('go').onclick = () => { wake(); put('dusty_merge_seen', '1'); $('how').classList.remove('show'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { store(); if (ac) ac.suspend(); } else wake(); }); addEventListener('pagehide', store); addEventListener('resize', size);
  function chain() { const c = $('chain'), q = c.getContext('2d'); q.clearRect(0, 0, 1000, 330); M.KINDS.forEach((k, l) => { const row = l < 6 ? 0 : 1, i = row ? l - 6 : l, n = row ? 5 : 6, px = 1000 / n * (i + 0.5); q.save(); q.translate(px, row ? 245 : 82); A.draw(q, l, 62 + l * 1.4); A.gloss(q, 62 + l * 1.4); q.restore(); }); }
  function boot() { size(); hud(); shakeUI(); sndUI(); chain(); if (!get('dusty_merge_seen')) $('how').classList.add('show'); last = performance.now(); requestAnimationFrame(frame); }
  if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (a, b, w, h, r) { const q = Array.isArray(r) ? r : [r, r, r, r]; this.moveTo(a + q[0], b); this.arcTo(a + w, b, a + w, b + h, q[1]); this.arcTo(a + w, b + h, a, b + h, q[2]); this.arcTo(a, b + h, a, b, q[3]); this.arcTo(a, b, a + w, b, q[0]); };
  M._game = () => g; let up = false; const once = () => { if (!up) { up = true; boot(); } };
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('900 20px Rubik', 'ГЕЛЬ 42'), document.fonts.load('400 20px "Rubik Dirt"', 'СЕРИЯ')]).then(once, once); setTimeout(once, 900);
})();
