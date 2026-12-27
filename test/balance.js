/* Баланс: модель живого игрока — видит ряд за ~2 с, решает с задержкой, ошибается в глазомере и в моменте прыжка, иногда
   зевает. Меряем, как часто приходят первыми: node test/balance.js [забегов] [новичок|обычный|хороший|лучший|мастер]
   LEVEL=5 — уровень игры; HIDE=1 — игрок прячется от препятствий на дорожке соперников; RULES=/путь/ — другая версия правил, чтобы сравнить.
   Это модель, а не люди: сравнивать версии игры между собой, живых игроков она не заменяет. */
const DIR = process.env.RULES || '../part2-logic-tech/'; require(DIR + 'data.js');
for (const f of ['prizes','achievements','club','shouts','sim'].filter((f) => !/prizes|achiev/.test(f) || !process.env.RULES)) require(DIR+f+'.js');
const D0 = globalThis.DUSTY; D0.buildScenery = () => ({ fans: [], buildings: [], trees: [], walkers: [] }); D0.planShouts = () => [];
const D = D0, LANES = D.LANES;
const gauss = (r) => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) / 0.707; };
function see(o, g, tt, row, P) { // где препятствие будет, когда добегу: чем дальше и быстрее, тем грубее глаз
  if (o.step) { const dz = o.z - g.pz; return dz < 21 * (D.V200 ? D.V200(o.z) / 19.55 : 1) - g.speed * P.react * (0.6 + 0.5 * row.trick) ? LANES[o.lane + o.step] : LANES[o.lane]; }
  if (D.sweepAt && (o.type === 'dog' || o.type === 'scooter')) return D.sweepAt(o, g.t + tt).x + row.err * P.aim * (0.35 + 1.3 * tt) * o.omega;
  return o.type === 'scooter' ? LANES[o.target] : o.x;
}
function play(seed, P) {
  const r = D.rng(seed * 31 + 7), g = D.newGame(D.clubParticipants(), seed * 7919, { rivalLane: true, level: +process.env.LEVEL || 1, route: process.env.ROUTE || (D.STAGES && D.STAGES[(+process.env.LEVEL || 1) - 1] || {}).route });
  let next = 0, plan = null, seenRow = null, blunder = 0, jumpErr = 0, n = 0; const dt = 1 / 60, hits = {};
  while (!g.finished && n++ < 60 * 600) {
    if (g.t >= next) {
      next = g.t + 0.05;
      const row = D.rowNear(g.plan.rows, g.pz, 0.4, Math.max(12, g.speed * 1.55));
      if (row !== seenRow) { seenRow = row; if (row) { jumpErr = gauss(r) * P.jit; row.react = g.t + P.react * (0.7 + 0.6 * r()); const i = g.plan.rows.indexOf(row), gap = i ? (row.z - g.plan.rows[i - 1].z) / Math.max(8, g.speed) : 2; row.miss = r() < P.miss * Math.max(1, Math.pow(1 / gap, 3)); /* чаще секунды на решение — ошибок больше (допущение) */ row.err = gauss(r); row.trick = r(); } }
      const mine = Math.max(0, g.lane);
      if (row && g.t >= row.react && !row.miss) {
        const tt = (row.z - g.pz) / Math.max(8, g.speed); // время до ряда
        const val = (k) => 6 + 45 * Math.max(0, 1 - g[k] / D.SUPPLY[k] - 0.1);
        let best = g.lane, bs = -1e9;
        for (let l = process.env.HIDE ? -1 : 0; l < 3; l++) { // HIDE=1 — хитрит: пересиживает препятствия на дорожке соперников
          let s = -Math.abs(l - g.lane) * 3;
          if (l < 0) { if (g.rivals.some((rv) => rv.z > g.pz && rv.z - g.pz < 16 && Math.abs(rv.x - D.RIVAL_LANE.x) < 0.62 && rv.vw < g.speed)) s -= 90; if (s > bs) { bs = s; best = l; } continue; }
          for (const o of row.objs) {
            if (o.kind === 'item') { if (!o.taken && o.lane === l) s += { gel: val('gel'), drink: val('drink'), food: val('food'), boost: !D.SHOT ? 14 : g.pocket.length < D.SHOT.pocket ? 30 : 0, pacer: 12 }[o.type] || 0; continue; }
            const def = D.OBST[o.type]; let x = o.x;
            if (o.type === 'photographer') x = LANES[o.target];
            else x = see(o, g, tt, row, P);
            const near = Math.abs(x - LANES[l]) < (D.obstW ? D.obstW(o) : def.w) / 2 + 0.42;
            if (near) s -= def.jump ? 16 : 90;
          }
          if (s > bs) { bs = s; best = l; }
        }
        if (best !== g.lane) { D.act(g, best < g.lane ? 'left' : 'right'); next = g.t + P.tap; }
        for (const o of row.objs) if (o.kind === 'obs' && D.OBST[o.type].jump) {
          if (g.lane < 0) continue; const x = see(o, g, tt, row, P); if (Math.abs(x - LANES[mine]) > (D.obstW ? D.obstW(o) : D.OBST[o.type].w) / 2 + 0.42) continue;
          if (tt < 0.3 + jumpErr && tt > 0.02) D.act(g, 'jump');
        }
      }
      if (!D.SHOT) { if (g.cad < (g.knock ? 200 : P.cad)) D.act(g, 'cadUp'); }
      // шот: после удара — как только сообразит (0,5–1,5 с), перед концом запаса, при полном кармане и на последних километрах
      else if (g.pocket.length && g.boostT <= 0 && r() < 0.06 && (g.knock || g.walking || Math.min(g.gel, g.drink) < 1.5 || g.pocket.length === D.SHOT.pocket || D.zToKm(g.pz) > 36)) D.act(g, 'shot');
    }
    D.update(g, dt); g.events.length = 0;
  }
  return g;
}
// ошибок в столкновениях/шаге — 0 → чистый забег. Попыток до первой победы ≈ 1/доля
const LV = { 'новичок': { react: .42, jit: .085, miss: .05, aim: .35, tap: .22, cad: 184 }, 'обычный': { react: .32, jit: .058, miss: .018, aim: .24, tap: .17, cad: 196 }, 'хороший': { react: .25, jit: .04, miss: .006, aim: .16, tap: .13, cad: 200 }, 'лучший': { react: .2, jit: .028, miss: .003, aim: .1, tap: .11, cad: 200 }, 'мастер': { react: .16, jit: .018, miss: .002, aim: .05, tap: .08, cad: 200 } };
module.exports = { play, LV, D };
if (require.main === module) { const N = +process.argv[2] || 150; for (const k in LV) { if (process.argv[3] && k !== process.argv[3]) continue; let win = 0, clean = 0, h = 0, res = [], pos = [], raw = [], em = 0; const types = {}; for (let s = 1; s <= N; s++) { const g = play(s, LV[k]); if (g.finalPos === 1) win++; if (g.clean) { clean++; res.push(g.result); } em += g.stats.empties; for (const t in g.stats.hits) { types[t] = (types[t] || 0) + g.stats.hits[t]; h += g.stats.hits[t]; } raw.push(g.result); pos.push(g.finalPos); }
  pos.sort((a, b) => a - b); raw.sort((a, b) => a - b); res.sort((a, b) => a - b);
  console.log(k.padEnd(9), 'первый', (win / N * 100).toFixed(1) + '%', '| чисто', (clean / N * 100).toFixed(1) + '%', '| столкн.', (h / N).toFixed(1), '| пусто', (em / N).toFixed(1), '| место мед.', pos[N >> 1], '| время мед.', D.fmtTime(raw[N >> 1]), '| чистое мед.', res.length ? D.fmtTime(res[res.length >> 1]) : '—', JSON.stringify(Object.fromEntries(Object.entries(types).map(([t, v]) => [t, +(v / N).toFixed(2)])))); } }
