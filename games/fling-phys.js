/* «Улёт со старта» — физика: круги и выпуклые многоугольники, импульсы с памятью между шагами (чтобы башни стояли), сон для лежащих.
   Своя, без библиотек: игра работает без сети, а бот проверяет уровни в node теми же шагами. y — вверх, единица ≈ размер бегуна. */
(function (G) {
  'use strict';
  const W = (G.DustyPhys = {}), DT = (W.DT = 1 / 120), SLOP = 0.012, BETA = 0.18;
  let uid = 1;
  W.box = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  // тело: { v: вершины против часовой | r: радиус }, x, y, a, dens, fr, re, stat
  W.body = function (o) {
    const b = Object.assign({ id: uid++, x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0, fr: 0.5, re: 0.05, dens: 1, stat: false, still: 0, zz: false, grav: 1, hit: 0 }, o); let m, I;
    if (b.r) { m = Math.PI * b.r * b.r * b.dens; I = m * b.r * b.r / 2; b.rad = b.r; } else {
      let A = 0, cx = 0, cy = 0, J = 0; const v = b.v; for (let i = 0; i < v.length; i++) { const p = v[i], q = v[(i + 1) % v.length], c = p[0] * q[1] - p[1] * q[0]; A += c / 2; cx += (p[0] + q[0]) * c / 6; cy += (p[1] + q[1]) * c / 6; } cx /= A; cy /= A; b.v = v.map((p) => [p[0] - cx, p[1] - cy]); b.off = [cx, cy]; b.x += cx; b.y += cy;
      b.v.forEach((p, i) => { const q = b.v[(i + 1) % b.v.length], c = Math.abs(p[0] * q[1] - p[1] * q[0]); J += c * (p[0] * p[0] + p[0] * q[0] + q[0] * q[0] + p[1] * p[1] + p[1] * q[1] + q[1] * q[1]) / 12; }); m = A * b.dens; I = J * b.dens; b.rad = Math.max(...b.v.map((p) => Math.hypot(...p)));
      b.n = b.v.map((p, i) => { const q = b.v[(i + 1) % b.v.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; }); b.wv = b.v.map(() => [0, 0]); b.wn = b.v.map(() => [0, 0]); }
    b.m = m; b.im = b.stat ? 0 : 1 / m; b.ii = b.stat ? 0 : 1 / I; W.pose(b); return b;
  };
  W.pose = function (b) { if (b.r) { b.x0 = b.x - b.r; b.x1 = b.x + b.r; b.y0 = b.y - b.r; b.y1 = b.y + b.r; return; } const c = Math.cos(b.a), s = Math.sin(b.a); b.x0 = b.y0 = 1e9; b.x1 = b.y1 = -1e9; for (let i = 0; i < b.v.length; i++) { const p = b.v[i], q = b.wv[i], n = b.n[i], u = b.wn[i], x = (q[0] = b.x + p[0] * c - p[1] * s), y = (q[1] = b.y + p[0] * s + p[1] * c); u[0] = n[0] * c - n[1] * s; u[1] = n[0] * s + n[1] * c; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; } };

  /* ---------- касания: нормаль от a к b, до двух точек { x, y, s: глубина < 0, id } ---------- */
  const support = (A, B) => { // самая мелкая грань A против B
    let best = -1e9, k = 0; for (let i = 0; i < A.wv.length; i++) { const n = A.wn[i], p = A.wv[i]; let m = 1e9; for (const q of B.wv) { const d = (q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1]; if (d < m) m = d; } if (m > best) { best = m; k = i; } } return [best, k]; };
  function polyPoly(A, B) {
    const [sa, ia] = support(A, B); if (sa > 0) return null; const [sb, ib] = support(B, A); if (sb > 0) return null; const f = sb > sa + 0.004, R = f ? B : A, I = f ? A : B, k = f ? ib : ia, n = R.wn[k], p1 = R.wv[k], p2 = R.wv[(k + 1) % R.wv.length]; let m = 1e9, j = 0; I.wn.forEach((q, i) => { const d = q[0] * n[0] + q[1] * n[1]; if (d < m) { m = d; j = i; } });
    let pts = [[...I.wv[j], j], [...I.wv[(j + 1) % I.wv.length], (j + 1) % I.wv.length]]; const t = [-n[1], n[0]]; for (const [q, s, tag] of [[p1, 1, 10], [p2, -1, 20]]) { const d = pts.map((p) => ((p[0] - q[0]) * t[0] + (p[1] - q[1]) * t[1]) * s), o = []; for (let i = 0; i < 2; i++) { if (d[i] >= 0) o.push(pts[i]); } if (d[0] * d[1] < 0) { const u = d[0] / (d[0] - d[1]), a = pts[0], b = pts[1]; o.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, tag + j]); } pts = o; if (pts.length < 2) return null; }
    const out = []; for (const p of pts) { const s = (p[0] - p1[0]) * n[0] + (p[1] - p1[1]) * n[1]; if (s <= 0) out.push({ x: p[0], y: p[1], s, id: (f ? 1000 : 0) + k * 100 + p[2] }); } return out.length ? { nx: f ? -n[0] : n[0], ny: f ? -n[1] : n[1], p: out } : null;
  }
  function polyCircle(A, c) {
    let best = -1e9, k = 0; for (let i = 0; i < A.wv.length; i++) { const n = A.wn[i], p = A.wv[i], d = (c.x - p[0]) * n[0] + (c.y - p[1]) * n[1]; if (d > c.r) return null; if (d > best) { best = d; k = i; } } const p = A.wv[k], q = A.wv[(k + 1) % A.wv.length], ex = q[0] - p[0], ey = q[1] - p[1], u = ((c.x - p[0]) * ex + (c.y - p[1]) * ey) / (ex * ex + ey * ey);
    if (best > 0 && (u < 0 || u > 1)) { const v = u < 0 ? p : q, dx = c.x - v[0], dy = c.y - v[1], d = Math.hypot(dx, dy); if (d > c.r || d < 1e-9) return null; return { nx: dx / d, ny: dy / d, p: [{ x: v[0], y: v[1], s: d - c.r, id: 1 }] }; } const n = A.wn[k]; return { nx: n[0], ny: n[1], p: [{ x: c.x - n[0] * c.r, y: c.y - n[1] * c.r, s: best - c.r, id: 1 }] };
  }
  const circles = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d > a.r + b.r || d < 1e-9) return null; return { nx: dx / d, ny: dy / d, p: [{ x: a.x + dx / d * a.r, y: a.y + dy / d * a.r, s: d - a.r - b.r, id: 1 }] }; };
  const touch = (a, b) => { if (a.r && b.r) return circles(a, b); if (b.r) return polyCircle(a, b); if (a.r) { const m = polyCircle(b, a); if (m) { m.nx = -m.nx; m.ny = -m.ny; } return m; } return polyPoly(a, b); };
  W.touch = touch;

  /* ---------- шаг ---------- */
  W.world = (g) => ({ g: g || 14, list: [], mem: new Map(), ct: [], n: 0 });
  W.step = function (w, onHit) {
    const L = w.list, dt = DT; w.n++; const mem = new Map(), ct = (w.ct = []); L.sort((a, b) => a.x0 - b.x0);
    for (let i = 0; i < L.length; i++) { const a = L[i]; for (let j = i + 1; j < L.length && L[j].x0 < a.x1 + 0.02; j++) { const b = L[j]; if (a.y0 > b.y1 || b.y0 > a.y1 || (a.stat && b.stat) || ((a.zz || a.stat) && (b.zz || b.stat)) || (a.mate && a.mate === b.mate)) continue; const A = a.id < b.id ? a : b, B = A === a ? b : a, m = touch(A, B); if (!m) continue; m.a = A; m.b = B; const key = A.id * 100000 + B.id, old = w.mem.get(key); m.first = !old; m.vn = 0; for (const p of m.p) { let o = null; if (old) for (const q of old.p) if (!q.used && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 0.14) { o = q; q.used = true; break; } p.jn = o ? o.jn : 0; p.jt = o ? o.jt : 0; } mem.set(key, m); ct.push(m); } }
    // спящие касания не считаем, но помним, чтобы при пробуждении не дёрнулось
    for (const [k, m] of w.mem) if (!mem.has(k) && m.a.zz && m.b.zz) mem.set(k, m); w.mem = mem;
    for (const m of ct) { for (const [a, b] of [[m.a, m.b], [m.b, m.a]]) if (a.zz && !b.stat && !b.zz && Math.hypot(b.vx, b.vy) + Math.abs(b.w) > 0.25) W.wake(a); }
    for (const b of L) if (!b.stat && !b.zz) b.vy -= w.g * b.grav * dt;
    for (const m of ct) { const a = m.a, b = m.b, fr = Math.sqrt(a.fr * b.fr), re = Math.max(a.re, b.re), tx = -m.ny, ty = m.nx, ia = a.zz ? 0 : a.im, ib = b.zz ? 0 : b.im, ja = a.zz ? 0 : a.ii, jb = b.zz ? 0 : b.ii; m.fr = fr; for (const p of m.p) { p.ax = p.x - a.x; p.ay = p.y - a.y; p.bx = p.x - b.x; p.by = p.y - b.y; const an = p.ax * m.ny - p.ay * m.nx, bn = p.bx * m.ny - p.by * m.nx, at = p.ax * ty - p.ay * tx, bt = p.bx * ty - p.by * tx; p.mn = 1 / (ia + ib + an * an * ja + bn * bn * jb); p.mt = 1 / (ia + ib + at * at * ja + bt * bt * jb); p.bias = BETA / dt * Math.max(0, -p.s - SLOP); if (p.bias > 4) p.bias = 4;
        const vn = (b.vx - b.w * p.by - a.vx + a.w * p.ay) * m.nx + (b.vy + b.w * p.bx - a.vy - a.w * p.ax) * m.ny; p.v0 = vn < -1.6 ? -re * vn : 0; if (-vn > (m.vn || 0)) m.vn = -vn; if (p.v0 > p.bias) p.bias = p.v0; const jx = m.nx * p.jn + tx * p.jt, jy = m.ny * p.jn + ty * p.jt; a.vx -= jx * ia; a.vy -= jy * ia; a.w -= (p.ax * jy - p.ay * jx) * ja; b.vx += jx * ib; b.vy += jy * ib; b.w += (p.bx * jy - p.by * jx) * jb; } }
    for (let it = 0; it < 10; it++) for (const m of ct) { const a = m.a, b = m.b, tx = -m.ny, ty = m.nx, ia = a.zz ? 0 : a.im, ib = b.zz ? 0 : b.im, ja = a.zz ? 0 : a.ii, jb = b.zz ? 0 : b.ii; for (const p of m.p) {
      let dx = b.vx - b.w * p.by - a.vx + a.w * p.ay, dy = b.vy + b.w * p.bx - a.vy - a.w * p.ax, j = p.mt * -(dx * tx + dy * ty), o = p.jt; const mx = m.fr * p.jn; p.jt = Math.max(-mx, Math.min(mx, o + j)); j = p.jt - o; let jx = tx * j, jy = ty * j; a.vx -= jx * ia; a.vy -= jy * ia; a.w -= (p.ax * jy - p.ay * jx) * ja; b.vx += jx * ib; b.vy += jy * ib; b.w += (p.bx * jy - p.by * jx) * jb;
      dx = b.vx - b.w * p.by - a.vx + a.w * p.ay; dy = b.vy + b.w * p.bx - a.vy - a.w * p.ax; j = p.mn * (p.bias - (dx * m.nx + dy * m.ny)); o = p.jn; p.jn = Math.max(0, o + j); j = p.jn - o; jx = m.nx * j; jy = m.ny * j; a.vx -= jx * ia; a.vy -= jy * ia; a.w -= (p.ax * jy - p.ay * jx) * ja; b.vx += jx * ib; b.vy += jy * ib; b.w += (p.bx * jy - p.by * jx) * jb; } }
    if (onHit) for (const m of ct) { let J = 0; for (const p of m.p) J += p.jn; if (J > 0.9) onHit(m, J); }
    for (const b of L) { if (b.stat || b.zz) continue; const s = Math.hypot(b.vx, b.vy); if (s > 40) { b.vx *= 40 / s; b.vy *= 40 / s; } b.w = Math.max(-16, Math.min(16, b.w)) * 0.9992; if (b.roll) b.w *= b.roll; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; W.pose(b); }
    if (w.n % 6 === 0) sleep(w);
  };
  W.wake = (b) => { b.zz = false; b.still = 0; };
  // засыпает только вся куча сразу: иначе верхние повисают в воздухе
  function sleep(w) {
    const par = new Map(), root = (b) => { let r = b; while (par.get(r) && par.get(r) !== r) r = par.get(r); return r; }, ok = new Map(); for (const b of w.list) if (!b.stat && !b.zz) { par.set(b, b); b.still = Math.hypot(b.vx, b.vy) < 0.16 && Math.abs(b.w) < 0.2 ? b.still + 1 : 0; }
    for (const m of w.ct) if (!m.a.stat && !m.b.stat && par.has(m.a) && par.has(m.b)) par.set(root(m.a), root(m.b)); for (const b of par.keys()) { const r = root(b); ok.set(r, (ok.has(r) ? ok.get(r) : true) && b.still >= 8 && b.grav > 0); } for (const b of par.keys()) if (ok.get(root(b))) { b.zz = true; b.vx = b.vy = b.w = 0; }
  }
  W.add = (w, b) => { w.list.push(b); return b; }; W.drop = (w, b) => { const i = w.list.indexOf(b); if (i >= 0) w.list.splice(i, 1); for (const m of w.mem.values()) { const o = m.a === b ? m.b : m.b === b ? m.a : null; if (o && !o.stat) W.wake(o); } for (const o of w.list) if (o.zz && o.x0 < b.x1 + 0.1 && o.x1 > b.x0 - 0.1 && o.y0 < b.y1 + 0.1 && o.y1 > b.y0 - 0.1) W.wake(o); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
