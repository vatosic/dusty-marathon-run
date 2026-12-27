/* «Собери гантель» — правила и физика (без DOM, проверяется в Node: test/merge.js).
   Шарики падают в короб, два одинаковых соединяются в следующий по цепочке; последний — золотая гантель. */
(function (G) {
  'use strict';
  const M = (G.DustyMerge = {});
  M.W = 100; M.H = 128; M.LINE = 20; // поле в условных единицах; выше LINE — перебор
  M.KINDS = [
    { id: 'water', name: 'Вода', r: 4.6, c: '#29b6f6' }, { id: 'magnesium', name: 'Магний', r: 6, c: '#2fd06f' }, { id: 'gel', name: 'Гель', r: 7.6, c: '#ff2e93' },
    { id: 'banana', name: 'Банан', r: 9.2, c: '#ffd23f' }, { id: 'orange', name: 'Апельсин', r: 11, c: '#ff8a1f' }, { id: 'puer', name: 'Пуэр', r: 12.9, c: '#8c4a2f' },
    { id: 'burger', name: 'Бургер', r: 14.9, c: '#e0483a' }, { id: 'shoe', name: 'Кроссовок', r: 17.1, c: '#c8ff1a' }, { id: 'medal', name: 'Медаль', r: 19.6, c: '#6c2bd9' },
    { id: 'plate', name: 'Блин', r: 22.4, c: '#33304a' }, { id: 'dumbbell', name: 'Золотая гантель', r: 25.6, c: '#ffc21a' }];
  const K = M.KINDS, LAST = K.length - 1, GRAV = 300, SUB = 5;
  M.points = (l) => (l + 1) * (l + 2) / 2;

  M.create = function (save) {
    const g = { balls: [], score: 0, best: 0, top: 0, next: [0, 1], combo: 0, comboT: 0, cool: 0, shakes: 2, over: false, drops: 0, uid: 1, events: [] };
    if (save) for (const k of ['score', 'top', 'next', 'shakes', 'drops', 'uid', 'over']) if (save[k] != null) g[k] = save[k];
    if (save && Array.isArray(save.balls)) save.balls.forEach((b) => { if (K[b[0]] && isFinite(b[1]) && isFinite(b[2])) g.balls.push(ball(g, b[0], b[1], b[2], b[3] || 0, 1)); });
    else g.next = [pick(g), pick(g)];
    return g;
  };
  M.save = (g) => ({ score: g.score, top: g.top, next: g.next, shakes: g.shakes, drops: g.drops, uid: g.uid, over: g.over, balls: g.balls.map((b) => [b.l, +b.x.toFixed(2), +b.y.toFixed(2), +b.a.toFixed(2)]) });
  function ball(g, l, x, y, a, age) { return { id: g.uid++, l, r: K[l].r, x, y, vx: 0, vy: 0, a: a || 0, w: 0, age: age || 0, high: 0, pop: 0, dead: false }; }
  function pick(g) { // в начале — самая мелочь, дальше первые пять видов
    const w = g.drops < 6 ? [5, 4, 2, 0, 0] : [5, 5, 4, 2.4, 1.2]; let s = 0; for (const q of w) s += q;
    let x = Math.random() * s; for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return i; } return 0;
  }
  M.clampX = (l, x) => Math.max(K[l].r + 0.2, Math.min(M.W - K[l].r - 0.2, x));
  M.drop = function (g, x) {
    if (g.over || g.cool > 0) return false;
    const l = g.next[0], b = ball(g, l, M.clampX(l, x) + (Math.random() - 0.5) * 0.02, 9, 0, 0);
    b.vy = 60; g.balls.push(b); g.drops++; g.next = [g.next[1], pick(g)]; g.cool = 0.42; g.events.push({ k: 'drop', l, x: b.x });
    return true;
  };
  // «Встряска»: короб подбрасывает — застрявшие пары находят друг друга
  M.shake = function (g) {
    if (g.over || g.shakes <= 0 || !g.balls.length) return false;
    g.shakes--; for (const b of g.balls) { b.vx += (Math.random() - 0.5) * 150; b.vy -= 50 + Math.random() * 60; b.high = 0; } g.events.push({ k: 'shake' }); return true;
  };
  M.step = function (g, dt) {
    g.cool = Math.max(0, g.cool - dt);
    if (g.comboT > 0) { g.comboT -= dt; if (g.comboT <= 0) g.combo = 0; }
    const h = dt / SUB, B = g.balls;
    for (let s = 0; s < SUB; s++) {
      for (const b of B) { b.vy += GRAV * h; b.ox = b.x; b.oy = b.y; b.x += b.vx * h; b.y += b.vy * h; }
      for (let it = 0; it < 4; it++) {
        for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
          const a = B[i], b = B[j]; if (a.dead || b.dead) continue;
          const dx = b.x - a.x, dy = b.y - a.y, R = a.r + b.r, d2 = dx * dx + dy * dy;
          if (d2 >= R * R) continue;
          if (a.l === b.l) { merge(g, a, b); continue; }
          const d = Math.sqrt(d2) || 1e-4, nx = d2 ? dx / d : 1, ny = d2 ? dy / d : 0, ma = 1 / (a.r * a.r), mb = 1 / (b.r * b.r), q = (R - d) / (ma + mb) * 0.9;
          a.x -= nx * q * ma; a.y -= ny * q * ma; b.x += nx * q * mb; b.y += ny * q * mb;
          if (!it) { // трение: касательная скорость гасится и закручивает
            const tx = -ny, ty = nx, vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty + b.w * b.r + a.w * a.r, f = vt * 0.05, sm = ma + mb;
            a.vx += tx * f * ma / sm; a.vy += ty * f * ma / sm; b.vx -= tx * f * mb / sm; b.vy -= ty * f * mb / sm;
            a.w -= f / a.r * 0.8; b.w -= f / b.r * 0.8;
            a.ox -= tx * f * ma / sm * h; a.oy -= ty * f * ma / sm * h; b.ox += tx * f * mb / sm * h; b.oy += ty * f * mb / sm * h;
          }
        }
        for (const b of B) {
          if (b.x < b.r) b.x = b.r; else if (b.x > M.W - b.r) b.x = M.W - b.r;
          if (b.y > M.H - b.r) { b.y = M.H - b.r; if (!it) { const v = b.vx / b.r; b.w += (v - b.w) * 0.3; b.ox += b.vx * h * 0.02; } }
        }
      }
      for (const b of B) {
        b.vx = (b.x - b.ox) / h * 0.998; b.vy = (b.y - b.oy) / h * 0.998; const v = Math.hypot(b.vx, b.vy); if (v > 260) { b.vx *= 260 / v; b.vy *= 260 / v; }
        b.a += b.w * h; b.w *= 0.995;
      }
      if (B.some((b) => b.dead)) { for (let i = B.length - 1; i >= 0; i--) if (B[i].dead) B.splice(i, 1); }
    }
    if (g.over) return;
    g.danger = 0;
    for (const b of B) {
      b.age += dt; b.pop = Math.max(0, b.pop - dt * 3.2);
      if (b.age > 0.9 && b.y - b.r < M.LINE) { b.high += dt; g.danger = Math.max(g.danger, b.high / 2.2); if (b.high > 2.2) { g.over = true; g.events.push({ k: 'over' }); return; } } else b.high = Math.max(0, b.high - dt * 2);
    }
  };
  function merge(g, a, b) {
    a.dead = b.dead = true; if (g.over) return;
    g.combo = Math.min(9, g.combo + 1); g.comboT = 1.1;
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, l = a.l + 1, mult = Math.min(5, g.combo);
    if (a.l === LAST) { g.score += 1000 * mult; g.shakes++; g.events.push({ k: 'gone', x, y, pts: 1000 * mult }); return; }
    const n = ball(g, l, M.clampX(l, x), Math.min(y, M.H - K[l].r), (a.a + b.a) / 2, 0.3);
    n.vx = (a.vx + b.vx) * 0.25; n.vy = Math.min(0, (a.vy + b.vy) * 0.2) - 14; n.pop = 1; n.ox = n.x; n.oy = n.y; g.balls.push(n);
    const pts = M.points(l) * mult; g.score += pts;
    const rec = l > g.top; if (rec) g.top = l;
    if (l === 8 || l === LAST) g.shakes++; // медаль и гантель дают ещё одну встряску
    g.events.push({ k: 'merge', l, x, y, pts, combo: g.combo, rec });
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
