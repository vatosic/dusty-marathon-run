// Проверка «Собери гантель»: физика не разваливается, пары соединяются, партия конечна, сохранение открывается
require('../games/merge-core.js');
const M = globalThis.DustyMerge; let ok = 0, bad = 0; const t = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const run = (smart) => {
  const g = M.create(); let n = 0, deep = 0, calm = 0; // calm — когда было последнее соединение: секунду после него куча расталкивается
  while (!g.over && n++ < 60 * 1500) {
    if (g.cool <= 0 && n % 40 === 0) { let x = Math.random() * 100; if (smart) { const same = g.balls.filter((b) => b.l === g.next[0]).sort((a, b) => a.y - b.y)[0]; if (same) x = same.x; else x = g.next[0] > 2 ? 12 : 70 + Math.random() * 25; } M.drop(g, x); }
    M.step(g, 1 / 60); if (g.events.some((e) => e.k === 'merge')) calm = n; g.events.length = 0;
    if (n % 30 === 0) for (const b of g.balls) {
      t(isFinite(b.x + b.y + b.a) && b.x >= b.r - 0.5 && b.x <= 100.5 - b.r && b.y <= M.H - b.r + 0.5, 'шарик в коробе');
      for (const c of g.balls) if (c !== b && n - calm > 60 && b.age > 0.8 && c.age > 0.8) deep = Math.max(deep, (b.r + c.r - Math.hypot(b.x - c.x, b.y - c.y)) / Math.min(b.r, c.r));
    }
  }
  return { over: g.over, score: g.score, drops: g.drops, top: M.KINDS[g.top].name, sec: Math.round(n / 60), deep: +deep.toFixed(2), g };
};
for (const s of [false, true]) for (let i = 0; i < 6; i++) { const r = run(s); t(r.over, 'партия заканчивается'); t(r.score > 50, 'очки идут'); t(r.deep < 0.6, 'шарики не проваливаются друг в друга ' + r.deep); console.log(s ? 'с умом ' : 'наугад ', r.score, 'очков,', r.drops, 'бросков,', r.sec, 'с,', r.top, 'наложение', r.deep); }
{ const g = M.create(); for (let i = 0; i < 20; i++) { M.drop(g, 10 + i * 4); for (let k = 0; k < 40; k++) M.step(g, 1 / 60); } const s = JSON.parse(JSON.stringify(M.save(g))), b = M.create(s); t(b.balls.length === g.balls.length && b.score === g.score, 'сохранение');
  let v = 0, still = 0, k = 0; while (still < 240 && k++ < 6000) { M.step(b, 1 / 60); still = b.events.some((e) => e.k === 'merge') ? 0 : still + 1; b.events.length = 0; } // 4 с без новых соединений
  for (const q of b.balls) v = Math.max(v, Math.hypot(q.vx, q.vy)); console.log('скорость покоя', v.toFixed(2)); t(v < 6, 'куча успокаивается: ' + v); }
console.log(ok + ' проверок пройдено, ' + bad + ' не пройдено'); process.exit(bad ? 1 : 0);
