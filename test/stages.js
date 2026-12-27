/* Калибровка пяти забегов: node test/stages.js [забегов на бота]. Гоняет ботов разного уровня по каждому забегу, печатает долю
   первых мест и троек по каждому боту и по «клубу» целиком (WEIGHT — сколько каких бегунов в клубе, допущение).
   Результат бота не зависит от времени звёзд и клуба, поэтому подбирать lead / gap / ref в D.STAGES можно по одному прогону. */
const { play, LV, D } = require('./balance.js');
const WEIGHT = { 'новичок': 0.1, 'обычный': 0.3, 'хороший': 0.4, 'лучший': 0.15, 'мастер': 0.05 };
const N = +process.argv[2] || 40, only = process.argv[3] ? process.argv[3].split(',').map(Number) : [1, 2, 3, 4, 5], out = {};
for (const lv of only) {
  process.env.LEVEL = lv; let f = 0, t = 0; const line = [];
  for (const k in WEIGHT) {
    let a = 0, b = 0, h = 0; const res = [];
    for (let s = 1; s <= N; s++) { const g = play(s, LV[k]); a += g.finalPos === 1; b += g.finalPos <= D.PASS; h += Object.values(g.stats.hits).reduce((x, y) => x + y, 0); res.push(Math.round(g.result)); }
    res.sort((x, y) => x - y); (out[lv] = out[lv] || {})[k] = res;
    f += WEIGHT[k] * a / N; t += WEIGHT[k] * b / N;
    line.push(`${k} ${Math.round(a / N * 100)}/${Math.round(b / N * 100)}% уд.${(h / N).toFixed(1)} ${D.fmtTime(res[N >> 1])}`);
  }
  console.log(`${lv}. ${D.STAGES[lv - 1].name}: первых ${(f * 100).toFixed(1)}%, в тройке ${(t * 100).toFixed(1)}% | ` + line.join(' | '));
}
if (process.env.DUMP) require('fs').writeFileSync(process.env.DUMP, JSON.stringify(out));
