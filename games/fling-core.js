/* «Улёт со старта» — рогатка: правила без экрана (решение заказчика, 28.12.2026: «типа Angry Birds, беговые места мира и Москвы, много сарказма»).
   Клуб вылетает с резинки между двумя гантелями и выбивает Отмазки, которые заняли все беговые места. Физика — fling-phys.js.
   Экран ширины 12 единиц, земля — y = 0, рогатка слева. Событие = запись в st.ev, экран их забирает (fling-view.js). */
(function (G) {
  'use strict';
  const W = G.DustyPhys, F = (G.DustyFling = {});
  F.WIDE = 12; F.GROUND = 5 * 12 / 14; F.SLING = { x: 1.95, y: 2.3, pull: 2.1, v: 16.3 }; F.G = 14; const SHIFT = -1.75; // уровни записаны в прежней сетке, сдвигаем к рогатке
  // материалы: плотность, трение, прочность, порог удара, очки
  F.MAT = { c: { dens: 0.4, fr: 0.62, hp: 5, thr: 1.6, pts: 50 }, w: { dens: 0.7, fr: 0.58, hp: 14, thr: 2.4, pts: 80 }, g: { dens: 0.75, fr: 0.3, hp: 6.5, thr: 1.9, pts: 60 }, s: { dens: 1.6, fr: 0.7, hp: 42, thr: 4.5, pts: 150 }, m: { dens: 1.15, fr: 0.5, hp: 56, thr: 4, pts: 150 } };
  // команда. good — во сколько раз сильнее бьёт по материалу
  F.TEAM = {
    new: { name: 'Новичок', skill: '', tip: 'Летит как умеет. Зато искренне', r: 0.5, dens: 1.7, good: {} },
    dash: { name: 'Спринтер', skill: 'Тап в полёте: рывок', tip: 'Тормозить не учили', r: 0.46, dens: 1.7, good: { w: 2.2, c: 1.6 } },
    trio: { name: 'Пейсер', skill: 'Тап в полёте: их станет трое', tip: 'Ведёт группу. Группа не просила', r: 0.42, dens: 1.6, good: { g: 2.6, c: 1.6 } },
    iron: { name: 'Силовик', skill: 'Тап в полёте: камнем вниз', tip: 'Кардио по выходным, если дождь', r: 0.64, dens: 2.7, good: { s: 2.4, m: 1.8, w: 1.5 } },
    gel: { name: 'Перебрал гелей', skill: 'Тап: взрыв. Без тапа рванёт сам', tip: 'Шесть гелей натощак', r: 0.5, dens: 1.7, good: {} },
    back: { name: 'Забыл часы', skill: 'Тап в полёте: разворот', tip: 'Без записи пробежки не было', r: 0.46, dens: 1.8, good: { w: 1.6, g: 1.6 } } };
  // отмазки
  F.FOES = {
    pil: { name: 'Лень', r: 0.46, hp: 5.5, thr: 2.2, dens: 0.6, say: ['Ну зачем', 'Полежим?', 'Завтра точно'] },
    cal: { name: 'С понедельника', w: 0.92, h: 0.98, hp: 8, thr: 2.4, dens: 0.6, say: ['С понедельника', 'С первого числа', 'После праздников'] },
    clock: { name: 'Ещё пять минут', r: 0.5, hp: 13, thr: 2.8, dens: 1.1, say: ['Ещё пять минут', 'Рано же', 'Темно ещё'] },
    cloud: { name: 'Там дождь', r: 0.6, hp: 1.4, thr: 0.7, dens: 0.4, grav: 0, say: ['Там дождь', 'Ветер в лицо', 'Обещали ливень'] },
    tv: { name: 'Одна серия', w: 1.15, h: 0.95, hp: 15, thr: 2.8, dens: 1, say: ['Ещё одна серия', 'Досмотрю и побегу', 'Новый сезон'] },
    sofa: { name: 'Диван', w: 2.2, h: 1.15, hp: 60, thr: 3, dens: 0.9, say: ['Я тебя никогда не брошу', 'Колено заныло?', 'Ложись, поговорим'] } };

  /* ---------- сборка уровня ---------- */
  F.create = function (L) {
    const w = W.world(F.G), st = { w, L, n: L.n, team: L.team.slice(), used: 0, fly: [], foes: 0, score: 0, t: 0, calm: 0, over: '', ev: [], n0: L.team.length, wait: 0 };
    const add = (o, q) => { if (o.x !== undefined && !(q && q.k === 'ground')) o.x += SHIFT; const b = W.add(w, W.body(o)); Object.assign(b, q); if (!b.stat) b.zz = true; return b; }, mat = (m, v, x, y, a, shape) => { const M = F.MAT[m]; return add({ v, x, y, a: a || 0, dens: M.dens, fr: M.fr }, { k: 'block', mat: m, hp: M.hp, hp0: M.hp, shape }); };
    add({ v: W.box(90, 8), x: 7, y: -4, stat: true, fr: 0.8 }, { k: 'ground' });
    // y — низ предмета, x — середина
    const b = {
      blk: (x, y, bw, h, m) => { mat(m, W.box(bw, h), x, y + h / 2, 0, ['box', bw, h]); return y + h; }, col: (x, y, h, m, t) => b.blk(x, y, t || 0.42, h, m), beam: (x, y, bw, m, t) => b.blk(x, y, bw, t || 0.4, m),
      roof: (x, y, bw, h, m) => { mat(m, [[-bw / 2, 0], [bw / 2, 0], [0, h]], x, y, 0, ['tri', bw, h]); return y + h; }, ball: (x, y, r, m) => { const M = F.MAT[m]; add({ r, x, y: y + r, dens: M.dens, fr: 0.6 }, { k: 'block', mat: m, hp: M.hp * 1.4, hp0: M.hp * 1.4, shape: ['ball', r], roll: 0.995 }); return y + r * 2; },
      room: (x, y, rw, h, m, m2) => { b.col(x - rw / 2 + 0.21, y, h, m); b.col(x + rw / 2 - 0.21, y, h, m); return b.beam(x, y + h, rw + 0.3, m2 || m); },
      plat: (x, y, pw, h, skin) => { add({ v: W.box(pw, h), x, y: y + h / 2, stat: true, fr: 0.8 }, { k: 'plat', skin: skin || '', shape: ['box', pw, h] }); return y + h; }, ramp: (pts, skin) => { const x = pts.reduce((q, p) => Math.min(q, p[0]), 99); add({ v: pts.map((p) => [p[0] - x, p[1]]), x, y: 0, stat: true, fr: 0.8 }, { k: 'plat', skin: skin || '', pts }); },
      foe: (k, x, y) => { const f = F.FOES[k], h = f.r ? f.r * 2 : f.h, q = { k: 'foe', foe: k, hp: f.hp, hp0: f.hp }; add(f.r ? { r: f.r, x, y: y + f.r, dens: f.dens, fr: 0.7, grav: f.grav === 0 ? 0 : 1 } : { v: W.box(f.w, f.h), x, y: y + f.h / 2, dens: f.dens, fr: 0.7 }, Object.assign(q, { roll: 0.97 })); st.foes++; return y + h; } };
    L.make(b); return st;
  };
  F.clone = function (st) { const map = new Map(), w = W.world(F.G); w.n = st.w.n; for (const b of st.w.list) { const c = Object.assign({}, b); if (b.v) { c.v = b.v; c.n = b.n; c.wv = b.wv.map((p) => p.slice()); c.wn = b.wn.map((p) => p.slice()); } map.set(b, c); w.list.push(c); } return Object.assign({}, st, { w, team: st.team.slice(), fly: st.fly.map((b) => map.get(b)), ev: [], mute: true }); };

  /* ---------- полёт ---------- */
  // имена картинок построек и опор на общем листе (tools/bake_fling.py): камень и лёд у каждого места свои
  F.blockKey = (m, place, t, w, h) => [m, m === 's' ? place : m === 'g' && place === 'ice' ? 'ice' : '', t, +w.toFixed(3), t === 'ball' ? '' : +h.toFixed(3)].join('|'); F.platKey = (b) => b.skin + '|' + b.wv.map((q) => (q[0] - b.x0).toFixed(2) + ',' + (q[1] - b.y0).toFixed(2)).join(' ');
  F.ready = (st) => !st.over && !st.fly.length && st.team.length > 0;
  F.speed = (dx, dy) => { const S = F.SLING, d = Math.hypot(dx, dy), k = Math.min(1, d / S.pull); return d < 1e-6 ? [0, 0] : [-dx / d * k * S.v, -dy / d * k * S.v]; }; // оттяжка → скорость
  const runner = (st, kind, x, y, vx, vy, r) => { const T = F.TEAM[kind], b = W.add(st.w, W.body({ r: r || T.r, x, y, vx, vy, dens: T.dens, fr: 0.6, re: 0.22 })); Object.assign(b, { k: 'run', kind, roll: 0.982, w: -2.4, age: 0, hitT: 0, mate: 'fly' + st.used, skilled: false }); st.fly.push(b); return b; };
  F.launch = function (st, vx, vy) { if (!F.ready(st)) return null; const k = st.team.shift(); st.used++; st.calm = 0; const b = runner(st, k, F.SLING.x, F.SLING.y, vx, vy); st.ev.push({ t: 'launch', b, kind: k }); return b; };
  F.canSkill = (st) => st.fly.some((b) => F.TEAM[b.kind].skill && !b.skilled && (b.kind === 'gel' || !b.hitT));
  F.skill = function (st) {
    let done = false; for (const b of st.fly.slice()) { if (b.skilled || !F.TEAM[b.kind].skill || (b.hitT && b.kind !== 'gel')) continue; b.skilled = true; done = true; const s = Math.hypot(b.vx, b.vy) || 1;
      if (b.kind === 'dash') { const v = Math.max(23, s * 1.7); b.vx = b.vx / s * v; b.vy = b.vy / s * v; } else if (b.kind === 'iron') { b.vx *= 0.12; b.vy = -25; } else if (b.kind === 'back') { b.vx = -Math.max(11, Math.abs(b.vx) * 1.35) * Math.sign(b.vx || 1); b.vy = 2.5; } else if (b.kind === 'gel') { boom(st, b); continue; }
      else if (b.kind === 'trio') for (const q of [-1, 1]) { const c = Math.cos(q * 0.2), d = Math.sin(q * 0.2), o = runner(st, 'trio', b.x - b.vy / s * q * 0.5, b.y + b.vx / s * q * 0.5, b.vx * c - b.vy * d, b.vx * d + b.vy * c); o.skilled = true; o.mate = b.mate; }
      st.ev.push({ t: 'skill', b, kind: b.kind, x: b.x, y: b.y }); }
    return done;
  };
  function boom(st, b) { const R = 3.1; st.ev.push({ t: 'boom', x: b.x, y: b.y, R }); gone(st, b, true); for (const o of st.w.list.slice()) { if (o.stat) continue; const dx = o.x - b.x, dy = o.y - b.y, d = Math.max(0.35, Math.hypot(dx, dy) - o.rad * 0.5); if (d > R) continue; const k = 1 - d / R; W.wake(o); const p = Math.min(15, 21 * k / Math.sqrt(o.m)), l = Math.hypot(dx, dy) || 1; o.vx += dx / l * p; o.vy += dy / l * p + 2 * k; o.w += (dx > 0 ? -1 : 1) * 4 * k; harm(st, o, 26 * k, b); } }
  const gone = (st, b, q) => { const i = st.fly.indexOf(b); if (i >= 0) st.fly.splice(i, 1); W.drop(st.w, b); if (!q) st.ev.push({ t: 'poof', x: b.x, y: b.y, kind: b.kind }); };
  function harm(st, b, d, by) {
    if (!b.hp || d <= 0) return; const half = b.hp > b.hp0 / 2; b.hp -= d; if (b.hp > 0) { if (half && b.hp <= b.hp0 / 2) st.ev.push({ t: 'crack', b }); else if (b.k === 'foe') st.ev.push({ t: 'ouch', b }); return; } b.hp = 0; b.dead = true; const p = b.k === 'foe' ? 1000 * (b.foe === 'sofa' ? 3 : 1) : F.MAT[b.mat].pts; st.score += p; if (b.k === 'foe') st.foes--; st.ev.push({ t: b.k === 'foe' ? 'kill' : 'break', b, pts: p, x: b.x, y: b.y }); void by; }
  F.step = function (st) { // один шаг физики
    st.t += W.DT; const hits = []; W.step(st.w, (m, J) => { if (m.vn > 1.5) hits.push(m, J); });
    for (let i = 0; i < hits.length; i += 2) { const m = hits[i], J = hits[i + 1]; for (const [a, b] of [[m.a, m.b], [m.b, m.a]]) { if (a.k === 'run') { if (!a.hitT) { a.hitT = st.t; st.ev.push({ t: 'bump', b: a, J, on: b.k === 'block' ? b.mat : b.k }); } continue; } if (!a.hp || a.dead) continue; const thr = a.k === 'foe' ? F.FOES[a.foe].thr : F.MAT[a.mat].thr, by = b.k === 'run' ? (a.k === 'foe' ? 2.2 : F.TEAM[b.kind].good[a.mat] || 1) : 1; if (J > thr) harm(st, a, (J - thr) * by, b); if (a.k === 'foe' && a.grav === 0) a.grav = 1; if (J > thr * 0.8 && b.k !== 'run') st.ev.push({ t: 'thud', b: a, J, mat: a.mat || a.foe }); } }
    for (const b of st.w.list.slice()) { if (b.dead) { W.drop(st.w, b); continue; } if (b.stat) continue; if (b.k === 'run') { b.age += W.DT; const slow = Math.hypot(b.vx, b.vy) < 0.55; b.lazy = slow ? (b.lazy || 0) + W.DT : 0; if (b.kind === 'gel' && b.hitT && !b.skilled && st.t - b.hitT > 1.1) { b.skilled = true; boom(st, b); continue; } if (b.x < -2 || b.x > F.WIDE + 3 || b.y < -3 || b.age > 9 || (b.hitT && ((b.lazy > 0.55 && !(b.kind === 'gel' && !b.skilled)) || st.t - b.hitT > 4.2))) gone(st, b); } else if (b.x > F.WIDE + 2.2 || b.x < -3 || b.y < -4) { b.dead = true; if (b.k === 'foe') { st.foes--; st.score += 1000; st.ev.push({ t: 'kill', b, pts: 1000, x: Math.max(0.5, Math.min(F.WIDE - 0.5, b.x)), y: b.y, away: true }); } W.drop(st.w, b); } }
    if (st.over) return; if (st.foes <= 0) { st.wait += W.DT; if (st.wait > 0.9) { st.over = 'win'; st.left = st.team.length; st.score += st.left * 1500; } } else if (!st.team.length && !st.fly.length) { const quiet = st.w.list.every((b) => b.stat || b.zz || Math.hypot(b.vx, b.vy) < 0.3); st.calm += W.DT; if ((quiet && st.calm > 0.8) || st.calm > 6) st.over = 'lose'; }
  };
  F.path = function (vx, vy, n, kind) { const S = F.SLING, o = []; let x = S.x, y = S.y; void kind; for (let i = 0; i < n * 6; i++) { vy -= F.G * W.DT; x += vx * W.DT; y += vy * W.DT; if (i % 6 === 5) o.push([x, y]); if (y < 0.3) break; } return o; };
  // «гантели» за уровень: норма par — сколько бегунов обычно хватает (подбирает бот)
  F.stars = (st) => { const par = st.L.par || Math.max(1, st.n0 - 1); return st.used <= par ? 3 : st.used <= par + 1 ? 2 : 1; };
})(typeof globalThis !== 'undefined' ? globalThis : window);
