/* Подбор ходов: бот играет каждый уровень без ограничения и считает, за сколько ходов доходит до цели.
   Ходов даём столько, чтобы бот с человеческими промахами успевал в нужной доле партий (кривая want).
   node games/tools/pack_tune.js [партий] [с уровня] [по уровень] → печатает таблицу; ключ --write вписывает её в pack-levels.js */
require('../pack-core.js'); require('../pack-levels.js'); const P = DustyPack, fs = require('fs'), a = process.argv.slice(2).filter((x) => x[0] !== '-'), N = +a[0] || 40, A = +a[1] || 1, B = +a[2] || 43;
// доля побед бота по уровням (решение заказчика, 28.12.2026: «легко первые прошёл»): разминка — только 1 и 2, дальше надо думать,
// каждый седьмой злой, после него передышка, последние три — раз из четырёх
const want = (n) => (n === 1 ? 1 : n === 2 ? 0.97 : n > 40 ? 0.27 : Math.max(0.42, 0.84 - (n - 3) * 0.012) - (n % 7 === 0 ? 0.16 : 0) + (n % 7 === 1 && n > 7 ? 0.08 : 0)), out = {};
for (const L of P.LEVELS) { if (L.n < A || L.n > B) continue; const t0 = Date.now(), need = []; for (let s = 1; s <= N; s++) { const st = P.create(Object.assign({}, L, { moves: 90 }), s * 977 + L.n); while (!st.over) { const m = P.best(st, 5); if (!m) break; P.swap(st, ...m); } need.push(st.over === 'win' ? 90 - st.moves : 999); }
  need.sort((x, y) => x - y); const w = want(L.n), m = Math.max(5, need[Math.min(N - 1, Math.ceil(N * w) - 1)] + (L.n <= 2 ? 3 : 0)); out[L.n] = m; console.log(String(L.n).padStart(2), L.name.padEnd(32), 'ходов', String(m).padStart(3), ' доля', w.toFixed(2), ' медиана', need[N >> 1], ' худший', need[N - 1], ' мс', Date.now() - t0); }
if (process.argv.includes('--write')) { const f = __dirname + '/../pack-levels.js', s = fs.readFileSync(f, 'utf8'), all = Object.assign({}, P.TUNED, out); fs.writeFileSync(f, s.replace(/P\.TUNED = \{[^}]*\}/, 'P.TUNED = ' + JSON.stringify(all).replace(/"/g, '').replace(/,/g, ', ').replace(/:/g, ': '))); console.log('записано'); }
