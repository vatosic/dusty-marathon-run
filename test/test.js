/* Проверка игровых правил: node test/test.js */
require('../part2-logic-tech/data.js');
require('../part2-logic-tech/prizes.js');
require('../part2-logic-tech/achievements.js');
require('../part2-logic-tech/club.js');
require('../part2-logic-tech/shouts.js');
require('../part2-logic-tech/sim.js');
const D = globalThis.DUSTY;
let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) passes++; else { fails++; console.log('FAIL:', msg); } };
const L = D.WORLD_LEN, LANES = D.LANES;

// 1. План трассы: проходимость, ништяки по правилам, открытие механик, рост сложности
for (let seed = 1; seed <= 40; seed++) {
  const { rows, objs } = D.buildPlan(seed * 7919);
  let prevItemLane = -1;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const blockedHard = new Set(row.objs.filter((o) => o.kind === 'obs' && !D.OBST[o.type].jump).flatMap(D.hardLanes));
    ok(blockedHard.size <= 2, `seed ${seed} row ${i}: все три полосы закрыты непрыгаемыми`);
    if (i > 0) ok((row.z - rows[i - 1].z) / D.V200(rows[i - 1].z) >= D.ROW_T.min - 1e-6, `seed ${seed} row ${i}: ряды слишком близко`);
    const items = row.objs.filter((o) => o.kind === 'item');
    ok(items.length <= 1, `seed ${seed} row ${i}: ништяки поперёк трассы`);
    const it = items.find((o) => o.type !== 'highfive');
    if (it) {
      ok(it.lane !== prevItemLane, `seed ${seed} row ${i}: ништяки вдоль одной полосы`);
      ok(!row.block[it.lane] || (it.high && row.objs.some((o) => o.kind === 'obs' && o.lane === it.lane && o.type === 'fanbarrier')), `seed ${seed} row ${i}: ништяк в полосе с препятствием`);
      ok(!it.high || it.type === 'boost', 'на высоте висят только шоты');
      prevItemLane = it.lane;
    }
  }
  ok(D.supplySlack(objs) >= 1.5, `seed ${seed}: чистый забег возможен — запасов хватает и в «стене» (${D.supplySlack(objs).toFixed(1)} с)`);
  const count = {}, at = { gel: [], drink: [], food: [] };
  for (const o of objs) {
    const km = D.zToKm(o.z);
    if (o.kind === 'item') { count[o.type] = (count[o.type] || 0) + 1; if (at[o.type]) at[o.type].push(km); }
    if (['photographer', 'dog'].includes(o.type)) ok(km >= D.UNLOCK[o.type], `${o.type} до ${D.UNLOCK[o.type]} км (${km.toFixed(1)})`);
    if (o.variant === 'magnesium') ok(km >= 5, `магний до 5 км (${km.toFixed(1)})`);
    if (o.type === 'scooter') ok(km >= D.UNLOCK.scooter, 'самокатчик раньше 8 км');
    if (o.type === 'volunteer') ok(km >= D.UNLOCK.volunteer, 'волонтёр раньше 2,5 км');
    if (o.type === 'highfive') ok(km >= 10, '«дай пять» до 10 км');
    if (o.kind === 'item' && D.ITEMS[o.type].variants) ok(!!D.variantOf(o), 'у ништяка есть вид: ' + o.type);
    ok(o.z < L, 'объект за финишем');
  }
  const idealSpeed = 42.195 / (D.RECORD_SEC / D.TIME_SCALE); // км за секунду игры на идеальном темпе
  for (const k of ['gel', 'drink', 'food']) {
    ok(count[k] === 2 * Math.ceil(D.RECORD_SEC / D.TIME_SCALE / D.SUPPLY[k]), `${k}: вдвое больше нужного на идеальные 2:00 (${count[k]})`);
    // соседние порции ближе, чем запас успевает кончиться на идеальном темпе
    for (let i = 1; i < at[k].length; i++) ok(at[k][i] - at[k][i - 1] < D.SUPPLY[k] * idealSpeed, `${k}: разрыв ${(at[k][i] - at[k][i - 1]).toFixed(1)} км`);
  }
  ok(count.boost === D.ITEM_COUNT.boost && count.pacer === D.ITEM_COUNT.pacer && count.highfive === D.ITEM_COUNT.highfive, 'бустеры, пейсеры и «дай пять» на месте');
  // сложность растёт: на последних 15 км препятствий заметно больше, чем на первых 15
  const obsIn = (a2, b2) => objs.filter((o) => o.kind === 'obs' && D.zToKm(o.z) >= a2 && D.zToKm(o.z) < b2).length;
  ok(obsIn(27, 42.2) > obsIn(0, 15) * 1.25, `seed ${seed}: сложность растёт к финишу (${obsIn(0, 15)} → ${obsIn(27, 42.2)})`);
}

// 2. Порядок районов
const names = D.DISTRICTS.map((d) => d.name.split(' ')[0]);
ok(names.join(',') === 'Краснопресненская,Смоленская,Ростовская,Саввинская,Новодевичья,Лужнецкая,Фрунзенская,Пречистенская,Кремлёвская', 'порядок районов');
ok(D.findDistrict(6.9) === 0 && D.findDistrict(7) === 1 && D.findDistrict(24) === 5 && D.findDistrict(42) === 8, 'границы районов');

// 3. Импорт участников
{
  const csv = 'id;name;club;long_runs_attended;email\n' +
    '5;Анна;  пыльные   ГАНТЕЛИ ;12;a@x.ru\n' +
    '3;Борис;Dusty Dumbbells;12;\n' +
    '9;Вера;Другой клуб;50;\n' +
    '4;"Глеб, мл.";Пыльные Гантели;7;\n' +
    '4;Глеб;Пыльные Гантели;7;\n' +
    ';Без ID;Пыльные Гантели;99;\n';
  const { participants: p, stats } = D.importParticipants(csv, 'x.csv');
  ok(p.length === 3, 'CSV: три участника клуба');
  ok(p[0].id === '3' && p[1].id === '5', 'CSV: равенство решается по ID');
  ok(p[2].name === 'Глеб, мл.' && p[2].count === 7, 'CSV: кавычки и дубли не удваивают');
  ok(!('email' in p[0]), 'CSV: лишние поля не сохраняются');
  ok(stats.skippedNoId === 1, 'CSV: строка без ID пропущена');

  const ev = [
    { user_id: 1, name: 'А', club: 'Пыльные Гантели', event_id: 'L1', attended: true },
    { user_id: 1, name: 'А', club: 'Пыльные Гантели', event_id: 'L2', attended: 'да' },
    { user_id: 1, name: 'А', club: 'Пыльные Гантели', event_id: 'L2', attended: 1 },
    { user_id: 2, name: 'Б', club: 'пыльные гантели', event_id: 'L1', attended: false },
    { user_id: 2, name: 'Б', club: 'пыльные гантели', event_id: 'L3', attended: 1 },
    { user_id: 3, name: 'В', club: 'Run Club', event_id: 'L1', attended: 1 }
  ];
  const r2 = D.importParticipants(JSON.stringify(ev), 'x.json');
  ok(r2.participants.length === 2 && r2.participants[0].count === 2 && r2.participants[1].count === 1, 'JSON-события: только посещения, уникальные');
  ok(r2.stats.attendedKnown, 'JSON: посещения отделены от регистраций');

  const big = ['id,name,club,long_runs_attended'];
  for (let i = 1; i <= 150; i++) big.push(`${i},U${i},Пыльные Гантели,${i % 37}`);
  const r3 = D.importParticipants(big.join('\n'), 'b.csv');
  ok(r3.participants.length === 100, 'топ-100');
  let sorted = true;
  for (let i = 1; i < 100; i++) {
    const a = r3.participants[i - 1], b = r3.participants[i];
    if (a.count < b.count || (a.count === b.count && Number(a.id) > Number(b.id))) sorted = false;
  }
  ok(sorted, 'сортировка по посещениям и ID');
  let threw = false; try { D.importParticipants('a,b\n1,2', 'x.csv'); } catch (e) { threw = true; }
  ok(threw, 'понятная ошибка без нужных колонок');
  ok(D.demoParticipants().length === 100 && new Set(D.demoParticipants().map((p) => p.name)).size === 100, 'демо: 100 уникальных');
}

// 3b. Встроенный список клуба и звёзды бега
{
  const club = D.clubParticipants();
  ok(club.length === 149 && new Set(club.map((p) => p.name)).size === 149 && club.length > D.CLUB_FIELD, 'клуб: 149 уникальных имён — больше, чем мест на трассе');
  ok(club.every((p) => p.count === null && /^club-\d{3}$/.test(p.id) && p.name.length <= 24 && !/[@\d]/.test(p.name)), 'клуб: без ID сайта, счётчиков и контактов');
  ok(!club.some((p) => /EVENT/i.test(p.name)), 'клуб: служебный аккаунт исключён');
  ok(D.STARS.length === 21 && new Set(D.STARS.map((st) => st.name)).size === 21 && D.STARS.some((st) => st.name === 'Элиуд Кипчоге') && D.STARS.every((st) => st.tag && ['sprint', 'mid', 'long'].includes(st.kind)), 'звёзды: 21 с подписями, среди них Элиуд Кипчоге');
  // каждый старт — заново: порядок клуба на трассе и звёзд в колонне случайный, при том же сиде — тот же
  {
    const order = (seed) => { const rv = D.initRivals(club, seed, true); return [rv.filter((x) => !x.star).sort((a, b) => a.z0 - b.z0).map((x) => x.name).join('|'), rv.filter((x) => x.star).sort((a, b) => b.z0 - a.z0).map((x) => x.name).join('|'), rv.filter((x) => x.star).sort((a, b) => a.T - b.T).map((x) => x.name).join('|')]; };
    const a = order(101), b = order(102), a2 = order(101);
    ok(a[0] !== b[0] && a[1] !== b[1] && a[2] !== b[2], 'новый старт — другой порядок клуба на трассе, другие места и темпы у звёзд');
    ok(a[0] === a2[0] && a[1] === a2[1] && a[2] === a2[2], 'тот же сид — та же расстановка');
    const front = {}, lead = {}, first = {};
    for (let sd = 1; sd <= 400; sd++) {
      const rv = D.initRivals(club, sd * 7919, true), st = rv.filter((x) => x.star), cl = rv.filter((x) => !x.star);
      const f = st.reduce((q, x) => (x.z0 > q.z0 ? x : q)).name, l = st.reduce((q, x) => (x.T < q.T ? x : q)).name, c = cl.reduce((q, x) => (x.z0 < q.z0 ? x : q)).name;
      front[f] = 1; lead[l] = 1; first[c] = 1;
    }
    ok(Object.keys(front).length === D.STARS.length && Object.keys(lead).length === D.STARS.length && Object.keys(first).length >= 120, `за 400 стартов впереди колонны и лидером побывала каждая звезда, первым на трассе — ${Object.keys(first).length} из ${club.length} участников`);
    // на каждый старт — случайные 120 из всего списка; короткий список выходит целиком
    const field = (seed) => D.initRivals(club, seed, true).filter((x) => !x.star).map((x) => x.name);
    const f1 = field(201), f2 = field(202), seen = new Set();
    for (let sd = 1; sd <= 120; sd++) for (const nm of field(sd * 104729)) seen.add(nm);
    ok(f1.length === D.CLUB_FIELD && new Set(f1).size === D.CLUB_FIELD && f1.some((nm) => !f2.includes(nm)), 'на старт выходят 120 из 149, состав от старта к старту разный');
    ok(seen.size === club.length, 'за 120 стартов на трассе побывал каждый из списка');
    ok(D.initRivals(club.slice(0, 40), 7, true).filter((x) => !x.star).length === 40, 'список короче 120 выходит на трассу целиком');
    // над бегуном — только фамилия; однофамильцам — инициал; полное имя остаётся для итогов
    const lb = D.surnameLabels(['Иван Петров', 'Anna Назарян', 'Дарья Ковальчук', 'Михаил Ковальчук', 'Леонид Ш.', 'Марк Ли', 'Мария Ли', 'Быстрый', 'Алексей Иванов', 'Александр Иванов']);
    ok(lb.join('|') === 'Петров|Назарян|Д. Ковальчук|М. Ковальчук|Леонид Ш.|Марк Ли|Мария Ли|Быстрый|Алексей Иванов|Александр Иванов', 'подписи: фамилия, инициал однофамильцам, короткая фамилия — имя целиком: ' + lb.join(', '));
    const all = D.initRivals(club, 9, true);
    ok(all.every((x) => x.label && x.name.includes(x.label.replace(/^.\. /, ''))) && new Set(club.map((p) => p.label)).size === club.length, 'у каждого соперника есть подпись, в клубе подписи не повторяются');
    ok(all.find((x) => x.name === 'Элиуд Кипчоге').label === 'Кипчоге' && all.filter((x) => !x.star && x.label === x.name).length <= 3, 'на трассе: «Кипчоге», у клуба — фамилии');
  }
  // старт: звёзды — колонной перед игроком; клуб растянут по всей трассе, от новичков до сильнейших
  for (const [seed, lane] of [[3, true], [4, true], [5, false]]) {
    const rv = D.initRivals(club, seed, lane), cl = rv.filter((x) => !x.star), st = rv.filter((x) => x.star);
    const L = D.WORLD_LEN, tag = `(сид ${seed}${lane ? ', своя дорожка' : ''})`, vRef = L / D.CLUB_REF_T;
    ok(cl.length === D.CLUB_FIELD && st.length === D.STARS.length, 'на трассе 120 участников и все звёзды ' + tag);
    ok(st.every((x) => x.z < D.START_Z && x.z > 0 && !x.run), 'звёзды — в стартовом коридоре перед игроком ' + tag);
    ok(cl.every((x) => x.run && x.z > D.START_Z && x.z0 < L * 0.3), 'клуб уже на трассе: у каждого своя фора ' + tag);
    ok(cl.every((x) => x.v / vRef >= D.CLUB_PACE[0] - 1e-9 && x.v / vRef <= D.CLUB_PACE[1] + 1e-9), 'темп клуба — в коридоре CLUB_PACE ' + tag);
    { const sg = D.STAGES[4], lo = (sg.lead + D.STAR_BONUS) / 60, hi = lo + sg.gap / 60 * 1.06; ok(st.every((x) => x.T >= lo - 1e-9 && x.T <= hi) && cl.every((x) => x.T > hi && x.T < 310), 'звёзды финишируют раньше клуба; клуб — 2:19…~4:50 ' + tag); }
    // опорный игрок (2:19 на трассе) догоняет участников по одному через всю дистанцию
    const km = cl.map((x) => ({ km: vRef * x.z0 / (vRef - x.v) / L * 42.195, pace: x.v / vRef })).sort((a, b) => a.km - b.km);
    const buckets = [0, 0, 0, 0, 0, 0];
    for (const x of km) buckets[Math.min(5, Math.floor(x.km / 7.04))]++;
    ok(buckets.every((b) => b >= 11 && b <= 31), `обгоны клуба — по всей дистанции, без пустых участков (по 7 км): ${buckets} ` + tag);
    const gapsKm = km.slice(1).map((x, i) => x.km - km[i].km);
    ok(Math.max(...gapsKm) < 2.6 && gapsKm.filter((d) => d < 0.17).length >= 8 && gapsKm.filter((d) => d > 0.6).length >= 8, `промежутки случайные: есть и группы, и разрывы, но не длиннее 2,6 км (макс ${Math.max(...gapsKm).toFixed(2)}) ` + tag);
    const last = km[km.length - 1].km;
    ok(km[0].km < 1.5 && last > 40 && last < 42.195, `первого догоняет сразу (${km[0].km.toFixed(1)} км), последнего — у финиша (${last.toFixed(1)} км) ` + tag);
    const avg = (a) => a.reduce((q, x) => q + x.pace, 0) / a.length;
    const q = Math.floor(km.length / 5);
    ok(avg(km.slice(0, q)) < avg(km.slice(2 * q, 3 * q)) && avg(km.slice(2 * q, 3 * q)) < avg(km.slice(4 * q)), 'сначала новички, под конец сильнейшие ' + tag);
    ok(rv.every((x) => Math.abs(D.rivalZ(x, x.T) - L) < 1e-6 && D.rivalZ(x, x.T * 0.99) < L), 'каждый финиширует ровно в своё время ' + tag);
    ok(!rv.some((x) => Math.abs(x.z0) < (lane ? 2.4 : 0.8) && Math.abs(x.x) < 0.6), 'место игрока на старте свободно ' + tag);
    if (lane) ok(rv.every((x) => x.x0 >= D.RIVAL_LANE.left && x.x0 <= -2.45 && x.laneX >= D.RIVAL_LANE.left && x.laneX <= -2.45), 'все соперники с самого старта на своей дорожке слева, полосы игрока свободны ' + tag);
  }
}

// 3c. Застройка: у каждого дома стиль района, ориентиры ничем не заслонены
for (const seed of [5, 77, 1234]) {
  const sc = D.buildScenery(seed);
  const lmZ = D.LANDMARKS.map((l) => D.kmToZ(l.km));
  for (const b of sc.buildings) {
    if (b.kremlin) continue;
    const dist = D.DISTRICTS[D.findDistrict(Math.min(42.19, Math.max(0, D.zToKm(b.z))))];
    ok(!!D.STYLES[b.style] && (b.back || dist.styles.some(([st]) => st === b.style)), `дом стиля ${b.style} в районе ${dist.id}`);
    ok(!lmZ.some((lz) => b.z < lz + 40 && b.z + b.len > lz - 40), 'дом заслоняет ориентир');
  }
  ok(sc.buildings.filter((b) => !b.kremlin && !b.back).length > 40, 'набережные застроены');
}

// 4. Позиция при разном числе соперников
for (const n of [0, 1, 5, 100]) {
  const g = D.newGame(D.demoParticipants().slice(0, n), 42);
  D.update(g, 0.016);
  const ahead = g.rivals.filter((rv) => rv.z > g.pz).length, clubAhead = g.rivals.filter((rv) => !rv.star && rv.z > g.pz).length, tot = n + D.STARS.length + 1;
  ok(g.position === ahead + 1 && g.total === tot && clubAhead === n, `на старте ${ahead + 1} из ${tot}: все впереди — и звёзды, и растянутый по трассе клуб`);
}

// 5. Запасы, каденс, столкновения, прыжок, пейсер, бустеры
function rigged(objs) {
  const g = D.newGame([], 1);
  g.plan = { objs, rows: [] };
  g.scenery = null;
  g.rivals = []; // правила проверяем без соперников (звёзды стартуют со всеми)
  return g;
}
const mk = (type, z, lane, extra) => Object.assign({ type, lane, x: LANES[lane], z, kind: D.ITEMS[type] ? 'item' : 'obs', taken: false, hit: false }, extra || {});
const run = (g, sec, fn) => { const dt = 1 / 60; for (let t = 0; t < sec - 1e-9; t += dt) { if (fn) fn(g); D.update(g, dt); } };
const until = (g, cond, max) => { const dt = 1 / 60; for (let t = 0; t < (max || 10) && !cond(g); t += dt) D.update(g, dt); };
const cadOf = (g) => D.speedFactors(g).cad;
{
  // запасы: гель 20 с, питьё 25 с, еда 30 с; пустой запас −10 каденса; предупреждение за 5 с
  // (правило −10 проверяем с выключенным переходом на шаг — шаг проверяется отдельно ниже)
  const walkSupplies = D.WALK.supplies; D.WALK.supplies = [];
  let g = rigged([]); g.cad = D.CAD.max;
  const ev = [];
  const runE = (sec) => run(g, sec, (gg) => { for (const e of gg.events) ev.push([e.kind, e.res, gg.t]); gg.events.length = 0; });
  ok(D.CAD.start === 160 && D.CAD.min === 160 && D.CAD.max === 200 && D.CAD.hit === 120, 'каденс 160…200, старт 160, после столкновения 120');
  ok(cadOf(g) === 200, 'при полных запасах можно бежать на 200');
  runE(16);
  ok(ev.some((e) => e[0] === 'warn' && e[1] === 'gel' && Math.abs(e[2] - 15) < 0.05) && g.warn.gel && !g.warn.drink, 'предупреждение за 5 с до конца геля');
  ok(cadOf(g) === 200, 'пока гель есть — каденс не снижен');
  runE(4.5);
  ok(g.gel === 0 && cadOf(g) === 190 && ev.some((e) => e[0] === 'empty' && e[1] === 'gel'), 'гель кончился через 20 с — каденс −10');
  runE(5);
  ok(g.drink === 0 && cadOf(g) === 180, 'питьё кончилось через 25 с — ещё −10');
  runE(5);
  ok(g.food === 0 && cadOf(g) === 170 && g.cad === 200, 'еда кончилась через 30 с — всего −30, выбранный каденс цел');
  g.cad = D.CAD.min; ok(cadOf(g) === 130, 'от минимальных 160 пустые запасы снимают до 130');
  g.plan.objs.push(mk('gel', g.pz + 14, 1, { variant: 'gu' }));
  until(g, (gg) => gg.gel > 0, 3);
  ok(g.gel > 19.9 && cadOf(g) === 140, 'гель пополнен — каденс сразу +10');
  D.WALK.supplies = walkSupplies;

  // переход на шаг: кончился гель или питьё — через 1,5 с шаг, пока не подобран недостающий запас
  {
    const W = D.WALK;
    let w = rigged([]); w.cad = 200; w.drink = 99; w.food = 99; // в этой проверке кончается только гель
    const evs = [];
    const runW = (sec) => run(w, sec, (q) => { for (const e of q.events) evs.push(e.kind); q.events.length = 0; });
    runW(19.9); ok(!w.walking && cadOf(w) === 200, 'пока гель есть — бег');
    runW(0.2 + W.grace * 0.5); ok(w.gel === 0 && !w.walking, 'гель кончился — пару секунд ещё бежит');
    runW(W.grace); ok(w.walking && cadOf(w) === W.cad && evs.includes('walk'), 'нет геля — переход на шаг');
    runW(3); ok(Math.abs(w.speed - W.speed) < 0.6, 'на шаге скорость шага (' + w.speed.toFixed(1) + ')');
    ok(w.walkFrac === 1, 'анимация шага включилась полностью');
    w.pocket = []; w.plan.objs.push(mk('boost', w.pz + 4, 1, { variant: 'caffeine' })); runW(1.5);
    ok(w.walking && cadOf(w) === W.cad && w.pocket.join() === 'caffeine', 'шот подобран в карман, а шаг продолжается: каденс сам без геля не растёт');
    { const z = rigged([]); z.gel = 0; z.drink = 9; run(z, W.grace + 0.5); D.act(z, 'shot'); ok(!z.walking && z.gel === D.SHOT.supply && cadOf(z) === 210, 'выпитый шот с шага поднимает на бег и даёт дотянуть'); run(z, D.SHOT.supply + W.grace + 0.3); ok(z.walking, 'но без геля потом снова шаг'); }
    w.plan.objs.push(mk('gel', w.pz + 4, 1, { variant: 'gu' })); runW(1.5);
    ok(!w.walking && evs.includes('run') && cadOf(w) > W.cad, 'подобрал гель — снова бегом');
    runW(2); ok(w.walkFrac === 0 && w.speed > W.speed * 1.5, 'разогнался обратно на бег');
    ok(w.stats.walks === 1 && w.stats.walkSec > 4, 'шаг учтён в статистике');
    // питьё: то же правило; два пустых запаса — нужны оба
    w = rigged([]); w.gel = 0; w.drink = 0; run(w, W.grace + 0.1);
    ok(w.walking, 'нет геля и питья — шаг');
    w.plan.objs.push(mk('gel', w.pz + 3, 1, { variant: 'gu' })); run(w, 1.5);
    ok(w.walking, 'взял только гель — шаг продолжается, пока нет питья');
    w.plan.objs.push(mk('drink', w.pz + 3, 1, { variant: 'water' })); run(w, 1.5);
    ok(!w.walking, 'взял и питьё — бегом');
    // еда на шаг не переводит — только каденс −10
    w = rigged([]); w.food = 0; w.cad = 200; run(w, 3);
    ok(!w.walking && cadOf(w) === 190, 'без еды — бег с каденсом −10, не шаг');
    // успел подобрать в запасе времени — шага нет
    w = rigged([]); w.gel = 0.2; run(w, 0.5);
    w.plan.objs.push(mk('gel', w.pz + 5, 1, { variant: 'sis' })); run(w, 1.2);
    ok(!w.walking && w.stats.walks === 0, 'успел взять гель за 1,5 с — без шага');
  }
  // скорость растёт с каденсом
  const v = (c) => D.speedFactors(Object.assign(rigged([]), { cad: c })).cadF;
  ok(v(200) > v(180) * 1.12 && v(180) > v(160) * 1.12, 'выше каденс — быстрее бег');

  const jumpRun = (gg, z) => { let jumped = false; run(gg, 4, (q) => { if (!jumped && z - q.pz < q.speed * 0.3 + 0.3) { D.act(q, 'jump'); jumped = true; } }); };
  // каденс растёт сам: со старта до 200, после столкновения — со 120 за пять секунд; без геля или питья не растёт
  g = rigged([]); run(g, 2.6); ok(g.cad === 200 && !g.knock, 'со старта каденс сам дорастает до 200');
  g = rigged([mk('puddle', 12, 1)]); g.cad = 200; g.pocket = []; until(g, (gg) => gg.knock, 4);
  ok(Math.abs(g.cad - 120) < 1 && g.penalty === 5, 'лужа: каденс сбит с 200 до 120 и +5 с');
  run(g, 2.5); ok(g.knock && Math.abs(g.cad - 160) < 1.5, 'через 2,5 с — на полпути'); run(g, 2.6); ok(!g.knock && g.cad === 200, 'через 5 с — снова 200');
  for (const k of ['gel', 'drink']) { g = rigged([]); g.cad = 120; g.knock = true; g[k] = 0; run(g, 1.2); ok(g.cad === 120 && g.knock, 'нет запаса «' + D.SUPPLY_NAME[k] + '» — каденс не растёт'); }
  for (const t of ['fanbarrier', 'volunteer']) {
    g = rigged([mk(t, 12, 1)]); g.cad = 180; until(g, (gg) => gg.knock, 4);
    ok(Math.abs(g.cad - 120) < 1 && g.stats.hits[t] === 1, t + ': каденс сбит до 120');
  }
  g = rigged([mk('photographer', 40, 1, { target: 1, x: 3.3 })]); run(g, 5);
  ok(g.stats.hits.photographer === 1 && g.flashT >= 0, 'фотограф выходит в полосу');
  g = rigged([mk('photographer', 40, 1, { target: 1, x: 3.3 })]); D.act(g, 'left'); run(g, 5);
  ok(!g.stats.hits.photographer, 'перестроение спасает от фотографа');
  // собака и самокатчик пересекают все три полосы туда и обратно; одна полоса всегда свободна
  for (const t of ['dog', 'scooter']) for (const om of [1.2, 2.6]) {
    const o = mk(t, 0, 1, { phase: 0.3, omega: om, target: 1 }), seen = new Set(); let turns = 0, dir = 0, free = true, jumpX = 0, px = null;
    for (let i = 0; i < 60 * 8; i++) {
      const w = D.sweepAt(o, i / 60);
      LANES.forEach((x, l) => { if (Math.abs(x - w.x) < 0.3) seen.add(l); });
      if (dir && w.dir !== dir) turns++; dir = w.dir;
      if (px !== null) jumpX = Math.max(jumpX, Math.abs(w.x - px)); px = w.x;
      if (!LANES.some((x) => Math.abs(w.x - x) >= D.OBST[t].w / 2 + 0.3)) free = false;
    }
    ok(seen.size === 3 && turns >= 3, `${t}: проходит все три полосы туда и обратно (${turns} разворотов)`);
    ok(free, `${t}: в любой момент есть свободная полоса`);
    ok(jumpX < 0.12, `${t}: движется без рывков`);
  }
  // стоит в полосе, где самокатчик окажется в момент встречи, — столкновение; в самой дальней от него — нет
  {
    let hit = 0, clear = 0;
    for (let i = 0; i < 12; i++) for (const mode of ['in', 'out']) {
      const s = { target: 1, x: 5.2, dir: -1, phase: i / 3, omega: 1.8 };
      const probe = rigged([]); until(probe, (gg) => gg.pz >= 60, 12);
      const x = D.sweepAt(mk('scooter', 60, 1, s), probe.t).x, order = [0, 1, 2].sort((a, b) => Math.abs(LANES[a] - x) - Math.abs(LANES[b] - x));
      const lane = mode === 'in' ? order[0] : order[2];
      g = rigged([mk('scooter', 60, 1, s)]); if (lane === 0) D.act(g, 'left'); if (lane === 2) D.act(g, 'right');
      until(g, (gg) => gg.pz > 64, 12); if (mode === 'in') hit += g.stats.hits.scooter || 0; else clear += g.stats.hits.scooter ? 0 : 1;
    }
    ok(hit === 12, 'самокатчик сбивает того, кто стоит на его пути (' + hit + '/12)');
    ok(clear === 12, 'в дальней от самокатчика полосе — чисто (' + clear + '/12)');
  }
  // встречный самокат: при любом темпе встречается с героем ровно в своём ряду; сбивает только в своей полосе — и на 30 кадрах/с
  for (const cad of [160, 200]) for (const fps of [60, 30]) for (const km0 of [13, 41]) for (const lane of [1, 2]) {
    const z = D.kmToZ(km0) + 60, o = mk('rider', z, 1, { zr: z }), q = rigged([o]); q.pz = D.kmToZ(km0); q.pace = D.paceAt(q.pz); q.speed = D.V200(q.pz); q.cad = cad; q.gel = q.drink = q.food = 99;
    if (lane === 2) D.act(q, 'right');
    let far = 0, n = 0; while (q.pz < z + 4 && n++ < 600) { far = Math.max(far, o.z - z); D.update(q, 1 / fps); }
    ok((q.stats.hits.rider || 0) === (lane === 1 ? 1 : 0), `встречный самокат: полоса ${lane}, каденс ${cad}, ${fps} к/с, ${km0} км — ${lane === 1 ? 'столкновение' : 'мимо'}`);
    ok(far > 15, 'встречный самокат едет издалека');
  }
  // поливальная машина: закрывает две полосы, третья свободна при любом темпе; лужи — только после её проезда
  {
    let trucks = 0, wetRows = 0;
    for (let sd = 1; sd <= 40; sd++) {
      const p = D.buildPlan(sd * 211, 5);
      p.rows.forEach((w, i) => {
        const o = w.objs.find((q) => q.type === 'truck'); if (!o) return; trucks++;
        ok(D.zToKm(w.z) >= D.UNLOCK.truck && w.objs.filter((q) => q.kind === 'obs').length === 1, 'поливалка: с 15 км и одна в своём ряду');
        const next = p.rows.slice(i + 1).filter((q) => q.z < w.z + D.TRUCK.v * D.TRUCK.far); wetRows += next.length;
        ok(next.every((q) => q.objs.every((u) => u.kind !== 'obs' || u.by === o || !D.hardLanes(o).includes(u.lane))), 'поливалка не едет сквозь людей и барьеры');
      });
    }
    ok(trucks > 60 && wetRows > trucks, `поливалка встречается (${(trucks / 40).toFixed(1)} за забег), за ней — мокрые ряды`);
    for (const fps of [60, 30]) for (const cad of [160, 200]) for (const lane of [0, 1, 2]) {
      const z = D.kmToZ(30) + 70, o = mk('truck', z, 0, { x: (LANES[0] + LANES[1]) / 2, zr: z }), pd = mk('puddle', z + 12, 2, { by: o }), q = rigged([o, pd]);
      q.pz = D.kmToZ(30); q.pace = D.paceAt(q.pz); q.speed = D.V200(q.pz); q.cad = cad; q.gel = q.drink = q.food = 99; q.lane = lane; q.px = LANES[lane];
      let early = false, n = 0; while (q.pz < z + 8 && n++ < 600) { D.update(q, 1 / fps); if (!pd.off && o.z + D.TRUCK.len > pd.z) early = true; }
      ok((q.stats.hits.truck || 0) === (lane === 2 ? 0 : 1), `поливалка: полоса ${lane}, каденс ${cad}, ${fps} к/с`);
      ok(!early && !pd.off, 'лужа появляется после проезда машины');
    }
  }
  // мир ускоряется к финишу, а время забега от этого не меняется
  {
    const q = rigged([]); q.cad = 200; q.pocket = []; let v1 = 0, v2 = 0;
    while (!q.finished && q.t < 300) { q.gel = q.drink = q.food = 30; D.update(q, 1 / 60); q.events.length = 0; if (q.t < 6) v1 = q.speed; else v2 = q.speed; }
    ok(v2 > v1 * 1.6, `к Кремлю всё летит заметно быстрее (${v1.toFixed(0)} → ${v2.toFixed(0)})`);
    ok(Math.abs(q.finishT - 133) < 2, `чистые 200 без бустеров — те же ~2:13 (${q.finishT.toFixed(1)})`);
  }
  // уровни: выше — плотнее; план честный на любом; на полосе встречного нет неподвижных препятствий
  {
    const rowsAt = (l) => [1, 2, 3, 4, 5, 6].reduce((s, x) => s + D.buildPlan(x * 31, l).rows.length, 0);
    ok([1, 2, 3, 4].every((l) => rowsAt(l + 1) > rowsAt(l)), `забег сложнее — рядов больше (${[1, 2, 3, 4, 5].map(rowsAt).join(' → ')})`);
    for (const l of [1, 2, 3, 4, 5]) for (let sd = 1; sd <= 25; sd++) {
      const p = D.buildPlan(sd * 613, l);
      ok(D.supplySlack(p.objs) >= 1.5, `уровень ${l}: запасов хватает на чистый забег`);
      ok(p.rows.every((w, i) => !i || (w.z - p.rows[i - 1].z) / D.V200(p.rows[i - 1].z) >= D.ROW_T.min - 1e-6), `уровень ${l}: между рядами успеваешь приземлиться`);
      ok(p.rows.every((w) => new Set(w.objs.filter((o) => o.kind === 'obs' && !D.OBST[o.type].jump).flatMap(D.hardLanes)).size <= 2), `уровень ${l}: в каждом ряду есть проход`);
      ok(p.rows.every((w) => { const kinds = w.objs.filter((o) => o.kind === 'obs').map((o) => o.type + (o.alt ? '-другой' : '')); return new Set(kinds).size === kinds.length; }), `уровень ${l}: в одном ряду нет двух одинаковых предметов`);
      for (const w of p.rows) { const rd = w.objs.find((o) => o.type === 'rider'); if (rd) ok(!p.rows.some((q) => q.z > w.z && q.z < w.z + 38 && q.objs.some((o) => o.lane === w.held && o.kind === 'obs' && ['volunteer', 'fanbarrier'].includes(o.type))), 'встречный не едет сквозь людей и барьеры'); }
    }
    const a = D.newGame(D.clubParticipants(), 5, { level: 3 }); D.update(a, 0.5);
    const b = D.loadGame(D.clubParticipants(), D.saveGame(a));
    ok(b && b.level === 3 && b.plan.rows.length === a.plan.rows.length, 'сохранённый забег продолжается на своём уровне');
    ok(D.newGame([], 1, { level: 1 }).level === 1 && D.newGame([], 1, { level: 99 }).level === 5, 'забегов пять');
    // состав: на «Ходоках» звёзд нет, дальше больше; Кипчоге — только на последнем
    const field = (l) => D.newGame(D.clubParticipants(), 40 + l, { level: l }).rivals.filter((x) => x.star);
    ok([1, 2, 3, 4, 5].every((l) => field(l).length === D.STAGES[l - 1].stars), 'звёзд на старте: ' + D.STAGES.map((x) => x.stars).join(', '));
    let kip = [0, 0]; for (let i = 1; i <= 60; i++) { for (const l of [2, 3, 4]) kip[0] += D.newGame(D.clubParticipants(), i * 97, { level: l }).rivals.some((x) => /Кипчоге/.test(x.name)); kip[1] += D.newGame(D.clubParticipants(), i * 97, { level: 5 }).rivals.some((x) => /Кипчоге/.test(x.name)); }
    ok(kip[0] === 0 && kip[1] === 60, 'Кипчоге бежит только с «Беговыми богами»');
  }
  // «коварный» волонтёр шагает в соседнюю полосу: там, где стоял, — свободно
  g = rigged([mk('volunteer', 60, 1, { step: 1 })]); until(g, (gg) => gg.pz > 64, 12);
  ok(!g.stats.hits.volunteer, 'волонтёр ушёл — его прежняя полоса свободна');
  g = rigged([mk('volunteer', 60, 1, { step: 1 })]); D.act(g, 'right'); until(g, (gg) => gg.pz > 64, 12);
  ok(g.stats.hits.volunteer === 1, 'волонтёр шагнул в соседнюю полосу — там столкновение');
  // «стена» 30–36 км: запасы тают быстрее
  {
    const spent = (k) => { const q = rigged([]); q.pz = D.kmToZ(k); q.gel = 15; run(q, 1); return 15 - q.gel; };
    ok(Math.abs(spent(20) - 1) < 0.05 && Math.abs(spent(32) - D.WALL.drain) < 0.05 && Math.abs(spent(38) - 1) < 0.05, 'стена: с 30 до 36 км запасы тают быстрее');
  }
  // дорожка соперников: сколько ни беги, штрафа нет (решение заказчика, 27.12.2026)
  {
    const q = rigged([]); q.rivalLane = true; D.act(q, 'left'); D.act(q, 'left'); let cut = 0; run(q, 12, (w) => { w.gel = w.drink = 15; w.rivals.length = 0; cut += w.events.filter((e) => /^cut/.test(e.kind)).length; w.events.length = 0; });
    ok(q.lane === -1 && q.penalty === 0 && !cut, 'двенадцать секунд по чужой дорожке — без штрафа и предупреждений');
  }
  // прыжки
  // широкая лужа: закрывает две полосы, третья свободна, прыжком берётся
  for (const lane of [0, 1, 2]) for (const jump of [false, true]) {
    const q = rigged([mk('puddle', 30, 0, { wide: true, x: (LANES[0] + LANES[1]) / 2 })]); q.lane = lane; q.px = LANES[lane];
    if (jump) jumpRun(q, 30); else run(q, 4);
    ok((q.stats.hits.puddle || 0) === (lane < 2 && !jump ? 1 : 0), `широкая лужа: полоса ${lane}, ${jump ? 'с прыжком' : 'без прыжка'}`);
  }
  g = rigged([mk('fanbarrier', 30, 1)]); jumpRun(g, 30);
  ok(!g.stats.hits.fanbarrier, 'прыжок через фан-барьер');
  g = rigged([mk('volunteer', 30, 1)]); jumpRun(g, 30);
  ok(g.stats.hits.volunteer === 1, 'волонтёра не перепрыгнуть');
  g = rigged([mk('volunteer', 30, 1)]); D.act(g, 'left'); run(g, 4);
  ok(!g.stats.hits.volunteer, 'перестроение спасает');
  // неуязвимость: две лужи подряд
  g = rigged([mk('puddle', 30, 1), mk('puddle', 31.2, 1)]); run(g, 5);
  ok(g.stats.hits.puddle === 1, 'короткая неуязвимость после столкновения');
  g = rigged([mk('puddle', 30, 1), mk('puddle', 47, 1)]); g.cad = 200; run(g, 6);
  ok(g.stats.hits.puddle === 2, 'лужа в следующем ряду засчитывается и сразу после столкновения');
  // пейсер
  g = rigged([mk('pacer', 20, 1), mk('volunteer', 60, 1)]); run(g, 7);
  ok(g.stats.shield === 1 && !g.stats.hits.volunteer && g.penalty === 0 && !g.knock && g.cad === D.CAD.max, 'пейсер поглощает столкновение');
  g = rigged([mk('pacer', 20, 1), mk('volunteer', 220, 1)]); run(g, 22);
  ok(g.stats.hits.volunteer === 1, 'защита пейсера заканчивается через 8 сек');
  // шоты: ложатся в карман (влезает два), пьются когда надо — 5 с на каденсе 210
  for (const id of ['caffeine', 'magnesium', 'puer']) {
    g = rigged([mk('boost', 15, 1, { variant: id })]); g.pocket = []; until(g, (gg) => gg.stats.items.boost, 4);
    ok(g.pocket.join() === id && g.boostT === 0, id + ': лёг в карман и сам не сработал');
    g.cad = 160; D.act(g, 'shot');
    ok(!g.pocket.length && cadOf(g) === 210 && g.cad === 200 && g.boostKind === id && g.boostT === 5 && g.stats.shots === 1, id + ': выпил — сразу 200 и 5 с на 210');
    run(g, 4.9); ok(cadOf(g) === 210, id + ': держится почти 5 с');
    run(g, 0.2); ok(g.boostT === 0 && cadOf(g) === 200, id + ': потом — 200');
  }
  ok(D.newGame([], 1).pocket.length === 1, 'один шот с собой на старте');
  g = rigged([mk('boost', 15, 1, { variant: 'puer' }), mk('boost', 29, 1, { variant: 'magnesium' })]); until(g, (gg) => gg.stats.items.boost === 2, 6);
  ok(g.pocket.join() === 'caffeine,puer' && g.bonus === 2 * D.ITEMS.boost.bonus, 'в карман влезает два: третий даёт только секунды');
  g = rigged([]); g.pocket = []; D.act(g, 'shot'); ok(g.boostT === 0 && g.stats.shots === 0 && g.events.some((e) => e.kind === 'shotNo'), 'карман пуст — ничего не происходит');
  // шот над барьером берётся только в прыжке
  g = rigged([mk('fanbarrier', 30, 1), mk('boost', 30, 1, { variant: 'puer', high: true })]); g.pocket = []; jumpRun(g, 30); ok(g.pocket.length === 1 && !g.stats.hits.fanbarrier, 'шот над барьером: перепрыгнул — взял');
  g = rigged([mk('boost', 30, 1, { variant: 'puer', high: true })]); g.pocket = []; run(g, 4); ok(!g.pocket.length, 'без прыжка шот над барьером не достать');
  // одна ошибка за забег стирается шотом, если выпить его за 3 секунды
  g = rigged([mk('puddle', 15, 1)]); until(g, (gg) => gg.knock, 4); ok(g.oopsT > 2.9 && !D.isClean(g), 'после первого удара есть 3 секунды');
  run(g, 2); D.act(g, 'shot'); ok(D.isClean(g) && g.penalty === 0 && g.forgiven === 'puddle', 'выпил вовремя — забег снова чистый');
  g.plan.objs.push(mk('puddle', g.pz + 14, 1)); g.pocket = ['puer']; until(g, (gg) => gg.knock, 4); ok(g.oopsT === 0, 'вторая ошибка не прощается'); D.act(g, 'shot'); ok(!D.isClean(g) && cadOf(g) === 210, 'но каденс шот вернёт');
  g = rigged([mk('puddle', 15, 1)]); until(g, (gg) => gg.knock, 4); run(g, 3.1); D.act(g, 'shot'); ok(!D.isClean(g), 'опоздал — ошибка остаётся');
  g = rigged([mk('puddle', 15, 1)]); g.pocket = []; until(g, (gg) => gg.knock, 4); ok(g.oopsT === 0, 'без шота в кармане прощать нечем');
  g = rigged([mk('puddle', 40, 1)]); D.act(g, 'shot'); until(g, (gg) => gg.knock, 5); ok(g.boostT === 0, 'столкновение прерывает шот');
  { const q = D.newGame(D.clubParticipants(), 5); q.pocket = ['puer', 'magnesium']; q.forgiven = 'dog'; const w = D.loadGame(D.clubParticipants(), JSON.parse(JSON.stringify(D.saveGame(q)))); ok(w.pocket.join() === 'puer,magnesium' && w.forgiven === 'dog', 'карман и стёртая ошибка переживают обрыв забега'); }
  // каждый ништяк и бонус
  for (const t of Object.keys(D.ITEMS)) {
    const variant = D.ITEMS[t].variants ? D.ITEMS[t].variants[0].id : undefined;
    g = rigged([t === 'highfive' ? mk(t, 20, 2, { x: 2.65 }) : mk(t, 20, 1, { variant })]);
    if (t === 'highfive') D.act(g, 'right');
    run(g, 3);
    ok(g.stats.items[t] === 1 && g.bonus === D.ITEMS[t].bonus, 'подбор: ' + t);
  }
  for (const t of ['gel', 'drink', 'food']) for (const vv of D.ITEMS[t].variants) {
    const k = D.ITEMS[t].supply;
    g = rigged([mk(t, 20, 1, { variant: vv.id })]); g[k] = 1; until(g, (gg) => gg.stats.items[t], 4);
    ok(g[k] > D.SUPPLY[k] - 0.05, `${vv.name}: запас «${D.SUPPLY_NAME[k]}» на ${D.SUPPLY[k]} с`);
  }
  // бонус не двигает мир
  g = rigged([mk('gel', 20, 1, { variant: 'sis' })]); run(g, 2.5);
  const g2 = rigged([]); run(g2, 2.5);
  ok(Math.abs(g.pz - g2.pz) < 1e-6 && Math.abs(g.t - g2.t) < 1e-9, 'бонус меняет только результат, не мир');
  ok(Math.abs(D.raceTime(g) - (g2.t * 60 - 10)) < 1e-6, 'время = t×60 − бонусы');
  // время не отрицательное
  g = rigged([]); g.bonus = 99999; ok(D.raceTime(g) === 0, 'время не отрицательное');
  // собака: зона столкновения = видимое положение
  g = rigged([mk('dog', 40, 0, { a: 0, phase: 0, omega: 2.2, dir: 1 })]);
  let hitX = null;
  run(g, 5, (gg) => { const o = gg.plan.objs[0]; if (o.hit && hitX === null) hitX = o.x; });
  const dog = g.plan.objs[0];
  ok(dog.x !== LANES[0] || dog.hit, 'собака двигается');
  if (dog.hit) ok(Math.abs(hitX - g.px) < D.OBST.dog.w / 2 + 0.3, 'столкновение с собакой там, где она видна');
  // отметки каждых 5 км
  g = rigged([]); g.pz = D.kmToZ(4.99); g.speed = 15; const kmEv = [];
  run(g, 0.3, (gg) => { for (const e of gg.events) if (e.kind === 'km') kmEv.push(e.km); gg.events.length = 0; });
  ok(kmEv.join() === '5' && g.splits.length === 1, 'отметка 5 км со сплитом');
}

// 6. Полные забеги ботами
function bot(g, mode) {
  if (mode === 'passive') return;
  const perfect = mode === 'perfect';
  const row = D.rowNear(g.plan.rows, g.pz, 0.5, 34);
  // бегуны впереди в полосах
  const runnerBlock = [false, false, false];
  for (const rv of g.rivals) { const dz = rv.z - g.pz; if (dz > 0 && dz < (perfect ? 14 : 6) && rv.v < g.speed) { for (let l = 0; l < 3; l++) if (Math.abs(LANES[l] - rv.x) < 0.75) runnerBlock[l] = true; } }
  // ништяк тем ценнее, чем меньше запас; средний бот берёт только когда почти пусто
  const need = (k) => { const left = g[k] / D.SUPPLY[k]; return left < (perfect ? 0.55 : 0.3) ? 40 * (1 - left) : 0; };
  const val = { gel: need('gel'), drink: need('drink'), food: need('food'), boost: g.pocket.length < D.SHOT.pocket ? (perfect ? 45 : 20) : 0, pacer: perfect ? 14 : 4, highfive: 6 };
  let best = g.lane, bestScore = -1e9;
  for (let l = 0; l < 3; l++) {
    let s = -Math.abs(l - g.lane) * 2 - (runnerBlock[l] ? 30 : 0);
    if (row) {
      if (row.objs.some((o) => o.kind === 'obs' && !D.OBST[o.type].jump && !D.SWEEP[o.type] && D.hardLanes(o).includes(l))) continue;
      // собака и самокатчик: где они будут, когда добегу до ряда (средний бот смотрит, где они сейчас)
      const at = (o) => (D.SWEEP[o.type] ? (perfect ? D.sweepAt(o, g.t + (row.z - g.pz) / Math.max(8, g.speed)).x : o.x) : null);
      const mov = row.objs.filter((o) => D.SWEEP[o.type]);
      if (mov.length) { for (const o of mov) { const gap = Math.abs(at(o) - LANES[l]); if (gap < D.OBST[o.type].w / 2 + 0.45) s -= D.OBST[o.type].jump ? 25 : 80; else s += Math.min(gap, 2) * 3; } }
      else if (row.block[l]) s -= perfect ? 25 : 15;
      for (const o of row.objs) if (o.kind === 'item' && !o.taken && (o.lane === l || (o.type === 'highfive' && l === 2))) s += val[o.type] || 0;
    }
    if (s > bestScore) { bestScore = s; best = l; }
  }
  g.lane = best;
  if (row) for (const o of row.objs) if (o.kind === 'obs' && D.OBST[o.type].jump && Math.abs(o.x - g.px) < 1.1) {
    const d = o.z - g.pz, lead = g.speed * 0.3;
    if (d < lead + 0.6 && d > lead - 1.5) D.act(g, 'jump');
  }
  // шот: стереть ошибку, вытащить с шага, не держать полный карман, допить к финишу
  if (g.pocket.length && g.boostT <= 0 && (g.oopsT > 0 || g.walking || g.knock || (perfect && (g.pocket.length === D.SHOT.pocket || D.zToKm(g.pz) > 37)))) D.act(g, 'shot');
}
for (const mode of ['perfect', 'smart', 'passive']) {
  const res = [];
  for (let s = 1; s <= 8; s++) {
    const g = D.newGame(D.demoParticipants(), s * 1013);
    let emptyT = 0;
    const dt = 1 / 60; let steps = 0;
    while (!g.finished && steps < 60 * 900) {
      bot(g, mode); D.update(g, dt); steps++;
      if (g.gel <= 0 || g.drink <= 0 || g.food <= 0) emptyT += dt;
      g.events.length = 0;
    }
    ok(g.finished, 'забег завершён');
    ok(g.result >= D.RECORD_SEC, 'не быстрее рекорд-лимита');
    if (mode === 'passive') ok(g.result > 4 * 3600, 'без управления — дольше 4:00:00');
    const it = g.stats.items;
    res.push({ game: fmtMS(g.finishT), raw: fmt(g.rawResult), result: fmt(g.result), pos: g.finalPos,
      'гель/питьё/еда': (it.gel || 0) + '/' + (it.drink || 0) + '/' + (it.food || 0), boost: it.boost || 0, 'пусто, с': emptyT | 0,
      hits: JSON.stringify(g.stats.hits).replace(/[{}"]/g, ''), stars: g.stats.stars });
  }
  console.log({ perfect: 'Идеальный бот:', smart: 'Средний бот:', passive: 'Пассивный (без управления):' }[mode]);
  console.table(res);
}
// место — только по итоговому времени: на максимуме — первое, замедлился — ушли те, кто быстрее
{
  const fin = (mut) => { const g = D.newGame(D.clubParticipants(), 7); g.pz = D.WORLD_LEN - 0.05; g.t = 128; g.bonus = 360; g.speed = 19; if (mut) mut(g); D.update(g, 1 / 60); return g; };
  const nSt = D.STARS.length;
  let g = fin();
  ok(g.finished && g.clean && g.finalPos === 1 && g.starsAhead === 0, 'чистый забег на максимуме (итог ' + fmt(g.result) + ') — первое место, звёзды позади');
  let pd = D.podium(g);
  ok(pd.top.length === 3 && pd.top[0].me && pd.top[1].star && pd.top[2].star && pd.me.pos === 1 && pd.me.time === g.result, 'тройка лидеров: чистый забег — игрок первый, за ним две звезды');
  g = fin((x) => { x.stats.hits.puddle = 1; }); ok(!g.clean && g.finalPos === 1, 'ошибся, но время лучшее — всё равно первый');
  g = fin((x) => { x.t = 135; x.stats.hits.puddle = 1; }); ok(g.starsAhead === nSt && g.finalPos === nSt + 1, 'потерял время — все звёзды выше, место ' + (nSt + 1));
  pd = D.podium(g);
  ok(pd.top.every((e) => e.star && !e.me && e.name) && pd.me.pos === nSt + 1 && pd.total === g.total, 'тройка лидеров: отстал — три звезды, игрок 22-й');
  ok(pd.top.every((e) => !('r' in e) && !('time' in e)), 'время в тройке лидеров есть только у игрока');
  // очки: место × множитель забега, чистый — +25 %; неделя с понедельника, в зачёт — пять лучших
  g = fin((x) => { x.level = 1; }); ok(D.points(g) === 125, 'первое место чисто на «Ходоках» — 125 очков');
  g = fin((x) => { x.level = 5; x.stats.hits.dog = 1; }); ok(D.points(g) === 800, 'первое место с ошибкой на «Беговых богах» — 800');
  { let ok1 = true, last = 1e9; for (let p = 1; p <= 142; p++) { const v = D.points({ finalPos: p, level: 2, clean: false }); if (v > last || v <= 0) ok1 = false; last = v; } ok(ok1, 'место ниже — очков не больше, но всегда больше нуля'); }
  ok(D.weekKey(new Date(2026, 11, 27, 23, 50).getTime()) === '2026-12-21' && D.weekKey(new Date(2026, 11, 28, 0, 5).getTime()) === '2026-12-28', 'неделя: с понедельника по воскресенье');
  ok(D.weekSum([10, 50, 20, 30, 40, 60, 5]) === 200, 'в зачёт недели — пять лучших забегов');
  g = fin((x) => { x.t = 150; x.bonus = 0; }); ok(g.clean && g.starsAhead === nSt && g.finalPos > nSt, 'чистый, но медленный забег — звёзды всё равно быстрее');
  const w = D.newGame(D.clubParticipants(), 7); w.drink = 99; w.food = 99; w.gel = 0.05; D.update(w, 0.1);
  ok(w.stats.empties === 1 && !D.isClean(w), 'кончившийся запас считается замедлением');
}
// сид, на котором идеальный бот обгоняет хотя бы четыре звезды: план трассы меняется от правки к правке, поэтому ищем, а не записываем
function cleanSeed() {
  for (let sd = 780; sd < 830; sd++) { const q = D.newGame(D.clubParticipants(), sd); let n = 0; while (!q.finished && n++ < 60 * 200 && q.penalty < 25) { bot(q, 'perfect'); D.update(q, 1 / 60); q.events.length = 0; } if (q.finished && q.stats.stars >= 4) return sd; }
  return 780;
}
// звёзды бега: стартуют со всеми, обгоны засчитываются (обогнала снова — не в счёт), входят в место
for (const mode of ['perfect', 'smart', 'passive']) {
  // сид идеального бота — тот, где он бежит чисто (на части сидов бот сам цепляет препятствия и звёзд не догоняет:
  // проверяем подсчёт обгонов, а не бота)
  const g = D.newGame(D.clubParticipants(), mode === 'smart' ? 777 : mode === 'perfect' ? cleanSeed() : 778);
  let starEvents = 0, steps = 0;
  ok(g.rivals.filter((rv) => rv.star).length === D.STARS.length && g.rivals.every((rv) => !rv.star || rv.z > 0), `звёзды на масс-старте впереди (${mode})`);
  while (!g.finished && steps < 60 * 900) {
    bot(g, mode); D.update(g, 1 / 60); steps++;
    for (const e of g.events) if (e.kind === 'star') starEvents++;
    g.events.length = 0;
  }
  const behind = g.rivals.filter((rv) => rv.star && rv.z < D.WORLD_LEN).length;
  ok(starEvents >= g.stats.stars && Math.abs(g.stats.stars - behind) <= 1 && (mode !== 'perfect' || behind >= 4), `обгоны звёзд засчитаны (${mode}: ${g.stats.stars}, позади ${behind}, событий ${starEvents})`);
  const nSt = D.STARS.length, clubFaster = g.rivals.filter((rv) => !rv.star && rv.T * D.TIME_SCALE < g.result).length;
  ok(g.total === D.CLUB_FIELD + 1 + nSt && g.finalPos === 1 + g.starsAhead + clubFaster, `звёзды входят в место (${mode}: ${g.finalPos} из ${g.total})`);
  ok(D.isClean(g) === g.clean && g.starsAhead === g.rivals.filter((rv) => rv.star && rv.T * D.TIME_SCALE - D.STAR_BONUS < g.result).length, `звёзды впереди — те, у кого время лучше (${mode}: ${g.starsAhead})`);
}

// соперники весь забег в своей полосе: сдвиг не дальше края полосы, полосу не меняют
for (const mode of ['perfect', 'smart']) {
  const g = D.newGame(D.clubParticipants(), mode === 'smart' ? 515 : 516, { rivalLane: false });
  const lane0 = new Map(g.rivals.map((rv) => [rv.id, rv.lane]));
  let worst = 0, hops = 0, steps = 0;
  while (!g.finished && steps < 60 * 900) {
    bot(g, mode); D.update(g, 1 / 60); steps++; g.events.length = 0;
    for (const rv of g.rivals) { worst = Math.max(worst, Math.abs(rv.x - LANES[rv.lane])); if (rv.y > 0.3) hops++; }
  }
  ok(g.rivals.every((rv) => rv.lane === lane0.get(rv.id)) && worst <= 0.5 + 1e-9, `соперники не меняют полосу (${mode}: отклонение ${worst.toFixed(2)})`);
  ok(hops > 0, `соперники перепрыгивают барьеры и собак (${mode})`);
}

// тестовый режим: соперники на своей дорожке слева — не заходят в полосы игрока и не сталкиваются с ним
{
  const lo = D.RIVAL_LANE.left, hi = -2.45;
  const sc = D.buildScenery(5, { rivalLane: true });
  ok(sc.lamps.filter((l) => l.side < 0).every((l) => l.x < lo - 0.3) && sc.trees.every((t) => t.x < lo - 0.3), 'дорожка соперников: фонари и деревья на тротуаре');
  for (const mode of ['smart', 'passive']) {
    const g = D.newGame(D.clubParticipants(), mode === 'smart' ? 991 : 992, { rivalLane: true });
    let outside = 0, steps = 0;
    while (!g.finished && steps < 60 * 900) {
      bot(g, mode); D.update(g, 1 / 60); steps++; g.events.length = 0;
      if (steps % 30 === 0 || g.t < 3) for (const rv of g.rivals) { const dz = rv.z - g.pz; if (dz > -40 && dz < 170 && (rv.x < lo || rv.x > hi)) outside++; } // с самого старта, не только после разбега
    }
    ok(outside === 0, `дорожка соперников: никто не выбегает в полосы игрока (${mode})`);
    ok(!g.stats.hits.runner, `дорожка соперников: столкновений с бегунами нет (${mode})`);
    ok(g.rivals.filter((rv) => rv.star).length === D.STARS.length, `дорожка соперников: звёзды тоже на ней (${mode})`);
  }
  // игрок на дорожке соперников: туда можно уйти, соперники с неё не сходят и обходят игрока у края
  {
    const g = D.newGame(D.clubParticipants(), 4242);
    D.act(g, 'left'); D.act(g, 'left'); D.act(g, 'left');
    let steps = 0, outside = 0, overlap = 0;
    while (!g.finished && steps < 60 * 120) {
      D.update(g, 1 / 60); steps++; g.events.length = 0;
      if (g.t > 3) for (const rv of g.rivals) {
        if (rv.x < lo - 1e-9 || rv.x > hi + 1e-9) outside++;
        // наложение считаем только с догоняющим сзади; секунда после собственного столкновения игрока с бегуном — не в счёт
        if (Math.abs(rv.z - g.pz) < 0.3 && Math.abs(rv.x - g.px) < 0.45 && rv.v > g.speed && !(g.invulnT > 0)) overlap++;
      }
    }
    ok(g.lane === -1 && Math.abs(g.px - D.RIVAL_LANE.x) < 1e-6, 'игрок может бежать по дорожке соперников');
    ok(outside === 0 && overlap === 0, `соперники с дорожки не сходят и обходят игрока (${outside}/${overlap})`);
  }
  {
    const g = D.newGame([], 1, { rivalLane: false }); D.act(g, 'left'); D.act(g, 'left');
    ok(g.lane === 0, 'в прежнем режиме левее полосы 0 не уйти');
  }
  for (let s = 1; s <= 20; s++) {
    const g = D.newGame(D.demoParticipants(), s * 1013, { rivalLane: true });
    let steps = 0;
    while (!g.finished && steps < 60 * 900) { D.update(g, 1 / 60); steps++; g.events.length = 0; }
    ok(g.result > 4 * 3600, `дорожка соперников: без управления дольше 4:00:00 (seed ${s}: ${fmt(g.result || 0)})`);
  }
}

// без управления марафон всегда дольше 4:00:00 — проверяем шире, чем в таблице
for (let s = 9; s <= 40; s++) {
  const g = D.newGame(D.demoParticipants(), s * 1013);
  let steps = 0;
  while (!g.finished && steps < 60 * 900) { D.update(g, 1 / 60); steps++; g.events.length = 0; }
  ok(g.finished && g.result > 4 * 3600, `без управления дольше 4:00:00 (seed ${s}: ${fmt(g.result || 0)})`);
}
// Выкрики болельщиков: 20–40 фраз всего, на забег — случайные 15–25 без повторов, по всей дистанции, каждый звучит один раз
{
  const all = D.SHOUTS;
  ok(all.length >= 20 && all.length <= 60, 'фраз болельщиков 20–60: ' + all.length);
  ok(new Set(all.map((s) => s.text)).size === all.length, 'фразы не повторяются');
  ok(all.every((s) => s.text && (s.kind === 'support' || s.kind === 'irony') && typeof s.a === 'string' && s.a.length > 2000), 'у каждой фразы есть текст, тон и запись');
  ok(all.filter((s) => s.kind === 'irony').length >= 8 && all.filter((s) => s.kind === 'support').length >= 12, 'есть и поддержка, и ирония');
  ok(typeof D.INTRO_CROWD === 'string' && D.INTRO_CROWD.length > 50000 && D.INTRO_CROWD_LOOP[1] - D.INTRO_CROWD_LOOP[0] > 8, 'запись толпы для заставки на месте');
  ok(!/https?:\/\//.test(require('fs').readFileSync(__dirname + '/../part2-logic-tech/shouts.js', 'utf8')), 'в записях нет ссылок наружу');
  const sizes = new Set(), sets = new Set(), P = D.clubParticipants(), kz = D.kmToZ;
  for (let s = 1; s <= 60; s++) {
    const g = D.newGame(P, s * 6151), sh = g.shouts;
    sizes.add(sh.length); sets.add(sh.map((x) => x.id).join(','));
    ok(sh.length >= 15 && sh.length <= 25, `seed ${s}: выкриков на забег 15–25 (${sh.length})`);
    ok(new Set(sh.map((x) => x.id)).size === sh.length, `seed ${s}: фраза за забег звучит один раз`);
    ok(sh.every((x, i) => !i || x.z - sh[i - 1].z >= 20), `seed ${s}: выкрики не слипаются`);
    ok(sh[0].z < L * 0.2 && sh[sh.length - 1].z > L * 0.8, `seed ${s}: выкрики идут от старта до финиша`);
    for (let q = 0; q < 4; q++) ok(sh.some((x) => x.z >= L * q / 4 && x.z < L * (q + 1) / 4), `seed ${s}: в четверти ${q + 1} дистанции есть выкрик`);
    ok(sh.every((x) => g.scenery.fans.some((f) => f.z === x.z && !f.zone && f.pose !== 'dance')), `seed ${s}: кричит болельщик у дороги`);
    ok(sh.every((x) => !(x.z > kz(D.TRACK_KM[0]) && x.z < kz(D.TRACK_KM[1])) && D.RAVE_KM.every((k) => Math.abs(x.z - kz(k)) >= 130)), `seed ${s}: под техно Дасти не кричат`);
    ok(sh.every((x) => { const km = all[x.id].km, k = D.zToKm(x.z); return !km || (k >= km[0] && k <= km[1]); }), `seed ${s}: фразы с километрами — на своих местах`);
  }
  ok(sizes.size >= 8, 'число выкриков от забега к забегу разное: ' + [...sizes].sort((a, b) => a - b).join(','));
  ok(sets.size === 60, 'набор фраз в каждом забеге свой');
  // в забеге: события приходят по одному на каждый выкрик, в момент, когда герой рядом с болельщиком
  const g = D.newGame(P, 4242), got = [];
  let n = 0;
  while (!g.finished && n++ < 60 * 900) {
    D.update(g, 1 / 60);
    for (const e of g.events) if (e.kind === 'shout') got.push({ id: e.id, pz: g.pz });
    g.events.length = 0;
  }
  ok(g.finished && got.length === g.shouts.length, `за забег прозвучали все выкрики: ${got.length} из ${g.shouts.length}`);
  ok(got.every((e, i) => e.id === g.shouts[i].id && e.pz >= g.shouts[i].z - 6 && e.pz < g.shouts[i].z + 2), 'выкрик — когда герой пробегает мимо болельщика');
  const same = D.newGame(P, 4242);
  ok(same.shouts.map((x) => x.id + '@' + x.z).join() === g.shouts.map((x) => x.id + '@' + x.z).join(), 'один сид — те же выкрики');
}
/* ---------- сохранение и продолжение забега после перезагрузки страницы ---------- */
{
  const P = D.clubParticipants();
  for (const at of [5, 40, 90, 130]) {
    const a = D.newGame(P, 777 + at);
    const drive = (g) => { if (Math.floor(g.t * 60) % 45 === 0) D.act(g, ['left', 'right', 'jump', 'shot'][Math.floor(g.t * 60 / 45) % 4]); D.update(g, 1 / 60); g.events.length = 0; };
    while (a.t < at) drive(a);
    a.invulnT = 0;
    const b = D.loadGame(P, JSON.parse(JSON.stringify(D.saveGame(a))));
    ok(!!b, `сохранение на ${at} с открывается`);
    ok(Math.abs(b.pz - a.pz) < 0.001 && b.cad === a.cad && Math.abs(b.gel - a.gel) < 0.001 && b.penalty === a.penalty && b.bonus === a.bonus, `на ${at} с: место, каденс, запасы и время те же`);
    ok(b.plan.objs.every((o, i) => o.taken === a.plan.objs[i].taken && o.hit === a.plan.objs[i].hit), `на ${at} с: подобранное и сбитое не возвращается`);
    ok(b.rivals.every((r, i) => r.id === a.rivals[i].id && Math.abs(r.z - a.rivals[i].z) < 0.05), `на ${at} с: соперники на своих местах`);
    let n = 0; while (!b.finished && n++ < 60 * 900) drive(b);
    ok(b.finished && b.finalPos >= 1 && b.finalPos <= b.total, `после продолжения с ${at} с забег доходит до финиша`);
  }
  ok(D.loadGame(P, null) === null && D.loadGame(P, { v: 1, seed: 1, pz: NaN }) === null, 'испорченное сохранение не ломает игру');
  ok(D.loadGame(P.slice(0, 30), D.saveGame(D.newGame(P, 5))) === null, 'сохранение с другим списком соперников не подходит');
}
/* ---------- трассы: у каждой свои районы, свои препятствия и подписи, а правила общие ---------- */
{
  const P = D.clubParticipants(), KIND = ['puddle', 'fanbarrier', 'dog', 'photographer', 'scooter', 'rider', 'truck', 'volunteer'], base = D.ROUTES.moscow;
  for (const id in D.ROUTES) {
    if (id === 'moscow') continue;
    ok(D.setRoute(id) === id && D.R.id === id, `трасса «${id}» включается`);
    const R = D.R, d = R.DISTRICTS;
    ok(d[0].from === 0 && d[d.length - 1].to === 42.195 && d.every((x, i) => !i || x.from === d[i - 1].to), `${id}: районы закрывают всю дистанцию без дыр`);
    ok(new Set(d.map((x) => x.name)).size === d.length && d.every((x) => !base.DISTRICTS.some((y) => y.name === x.name)), `${id}: названия районов свои и не повторяются`);
    ok(KIND.every((k) => R.label[k] && R.many[k]) && new Set(KIND.map((k) => R.label[k])).size === KIND.length, `${id}: у каждого препятствия своё имя`);
    ok(['orbit', 'goal', 'jump', 'runT', 'run', 'speed'].every((k) => R.text && R.text[k]) && R.finish && R.to && R.name, `${id}: тексты заставки и правил на месте`);
    for (let sd = 1; sd <= 12; sd++) {
      const g = D.newGame(P, sd * 991, { level: sd % 5, route: id }), mode = sd % 3 ? 'perfect' : 'passive'; let n = 0;
      ok(g.route === id && g.plan.objs.length > (id === 'moon' ? 85 : 120) && g.plan.rows.every((w) => { const k = w.objs.filter((o) => o.kind === 'obs').map((o) => o.type + !!o.alt); return new Set(k).size === k.length; }), `${id} ${sd}: план построен, в ряду нет двух одинаковых (${g.plan.objs.length})`);
      while (!g.finished && n++ < 60 * 900) { bot(g, mode); D.update(g, 1 / 60); g.events.length = 0; }
      ok(g.finished && g.finalPos >= 1 && g.finalPos <= g.total, `${id} ${sd}: забег (${mode}) доходит до финиша`);
    }
    const a = D.newGame(P, 55, { route: id }); run(a, 30, (g) => { g.events.length = 0; });
    const b = D.loadGame(P, JSON.parse(JSON.stringify(D.saveGame(a))));
    ok(b && b.route === id && Math.abs(b.pz - a.pz) < 0.001, `${id}: после перезагрузки забег продолжается на той же трассе`);
  }
  // у каждого из пяти забегов своя трасса, от лёгкой к сложной (решение заказчика, 28.12.2026)
  ok(D.STAGES.map((s) => s.route).join() === 'forest,moscow,sadovoe,gory,boston', 'трассы забегов: Мещера, набережные, Садовое, Воробьёвы, Бостон');
  for (const s of D.STAGES) ok(D.ROUTES[s.route] && require('fs').existsSync(__dirname + '/../part1-design-graphics/tracks/' + s.route + '.jpg'), `${s.name}: у трассы есть данные и картинка`);
  for (let sd = 1; sd <= 40; sd++) ok(D.newGame(P, sd, { route: 'boston' }).shouts.every((x) => !/Кремл/.test(x.text || (D.SHOUTS[x.id] || {}).text)), 'в Бостоне не зовут к Кремлю');
  ok(D.setRoute('moscow') === 'moscow' && D.DISTRICTS === base.DISTRICTS && D.setRoute('нет такой') === 'moscow', 'неизвестная трасса — набережные');
}
function fmtMS(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0'); }
function fmt(s) { s = Math.round(s); return Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }

/* ---------- призы и секретный забег ---------- */
{
  const races = [1, 2, 3, 4, 5, 6]; ok(D.PRIZES.length === 30 && races.every((n) => [1, 2, 3, 4, 5].every((t) => D.prize(n + '-' + t))), 'на каждый забег пять призов');
  ok(new Set(D.PRIZES.map((p) => p.name)).size === 30 && D.PRIZES.every((p) => p.name && p.note && !/[.]$/.test(p.note)), 'у призов разные названия, у каждого есть подпись');
  const fs = require('fs'), dir = __dirname + '/../part1-design-graphics/prizes/'; for (const p of D.PRIZES) if (p.look) ok(fs.existsSync(dir + (p.kind === 'trail' ? 't_' : '') + p.look + '.webp'), 'картинка приза ' + p.name);
  for (let n = 1; n <= 6; n++) for (let place = 1; place <= 142; place++) { const l = D.prizesFor(n, place); ok(l.length === (place <= 3 ? 4 - place : 1) && l.every((p) => p && p.race === n), `приз за ${place} место в забеге ${n}`); }
  // кто бежит: тексты согласованы для обоих, скобок не остаётся
  for (const sex of ['m', 'f']) { D.sex = sex; for (const p of D.PRIZES) ok(!/[{}|]/.test(D.say(p.name) + D.say(p.note)), `${sex}: ${D.say(p.name)}`); }
  ok(D.say('Гулял{а}, обращал{ся|ась}, полубог{|иня}') === 'Гуляла, обращалась, полубогиня', 'женский род'); D.sex = 'm'; ok(D.say('Гулял{а}, обращал{ся|ась}, полубог{|иня}') === 'Гулял, обращался, полубог', 'мужской род');
  const b = D.prizeBag(null); let r = D.givePrizes(b, 1, 1); ok(r.main.id === '1-1' && r.extra.length === 2 && r.fresh.length === 3 && b.on.head === '1-1' && b.on.trail === '1-2' && b.on.title === '1-3', 'первое место: вещь, шлейф и звание, сразу надеты');
  r = D.givePrizes(b, 1, 1); ok(!r.fresh.length && b.on.head === '1-1', 'второй раз тот же приз не новый'); delete b.on.head; D.givePrizes(b, 1, 1); ok(!b.on.head, 'снятое само не надевается');
  D.givePrizes(b, 4, 1); D.givePrizes(b, 2, 1); ok(b.on.back === '4-1' && b.on.feet === '2-1', 'вещи с разных мест носятся вместе'); D.givePrizes(b, 5, 1); D.givePrizes(b, 3, 1); ok(b.on.head === '3-1', 'на голове одна вещь');
  r = D.givePrizes(b, 2, 9); ok(r.main.id === '2-4' && b.got['2-4'] === 9 && D.givePrizes(b, 2, 5) && b.got['2-4'] === 5 && D.givePrizes(b, 2, 8) && b.got['2-4'] === 5, 'на медали лучшее место');
  const bad = D.prizeBag({ got: { '1-1': 1, 'x': 3, '9-9': 1, '2-4': 'ой' }, on: { head: '5-1', back: '1-1', feet: null, trail: '1-1' } }); ok(Object.keys(bad.got).length === 2 && bad.got['2-4'] === 1 && !Object.keys(bad.on).length, 'испорченная копилка чинится, чужое не надевается');
  // Луна: только шестой уровень, очков не даёт, притяжение слабее, прыжок выше препятствий, кроме сыровоза
  ok(D.LEVEL_MAX === 5 && D.stageOf(6) === D.SECRET && !D.STAGES.includes(D.SECRET), 'секретный забег не числится среди пяти');
  const g = D.newGame(D.clubParticipants(), 5, { level: 6, route: 'moon' }); ok(g.level === 6 && g.route === 'moon' && D.R.gravity < D.GRAVITY, 'Луна запускается'); g.finalPos = 1; g.clean = true; ok(D.points(g) === 0, 'за Луну очков нет');
  const peak = D.R.jumpV * D.R.jumpV / 2 / D.R.gravity; ok(peak > D.OBST.photographer.h && peak < D.OBST.truck.h, 'на Луне перепрыгнешь всех, кроме сыровоза: ' + peak.toFixed(2));
  D.setRoute('moscow'); ok(!D.R.gravity && !D.R.rowT, 'на Земле притяжение прежнее');
}

/* ---------- ачивки ---------- */
{
  const fs = require('fs'), dir = __dirname + '/../part1-design-graphics/prizes/', gear = fs.readFileSync(__dirname + '/../part1-design-graphics/gear3d.js', 'utf8');
  ok(D.ACHS.length === 15 && new Set(D.ACHS.map((a) => a.id)).size === 15 && [0, 1, 2].every((i) => D.ACHS.filter((a) => a.shelf === i).length === 5), 'пятнадцать ачивок, три полки по пять');
  for (const a of D.ACHS) { ok(fs.existsSync(dir + a.look + '.webp') && new RegExp('^    ' + a.look + '\\(', 'm').test(gear), a.id + ': есть картинка и модель'); ok(D.prize(a.id) === a && D.prizeSlot(a) === a.slot && a.note && a.how && !/[.]$/.test(a.note + a.how), a.id + ': вещь в общей копилке, тексты на месте'); for (const x of ['m', 'f']) { D.sex = x; ok(!/[{}|]/.test(D.say(a.name) + D.say(a.note) + D.say(a.title) + D.say(a.how)), a.id + ' ' + x + ': без скобок'); } D.sex = 'm'; }
  const run = (o) => Object.assign({ route: 'moscow', finalPos: 30, total: 142, overtakes: 112, forgiven: null }, o, { stats: Object.assign({ hits: { puddle: 1 }, items: {}, jumps: {}, shots: 0, walkSec: 0 }, (o || {}).stats) });
  const give = (o, c, bk, b) => D.giveAchs(b || D.prizeBag(null), bk || D.achBook(null), run(o), Object.assign({ best: {}, hour: 14 }, c)).map((a) => a.look).join();
  ok(give() === '', 'обычный забег днём ачивок не даёт'); ok(give({ stats: { hits: {} } }) === 'gloves' && give({ forgiven: 'dog', stats: { hits: {} } }) === '', 'перчатки — без столкновений, стёртое шотом не в счёт');
  ok(give({ route: 'forest', stats: { hits: { truck: 1 } } }) === 'antlers' && give({ stats: { hits: { truck: 1 } } }) === '', 'рога — только за лося'); ok(give({ stats: { hits: { dog: 12, puddle: 8 } } }) === 'cast' && give({ stats: { hits: { dog: 19 } } }) === '', 'гипс — ровно за двадцать');
  ok(give({ stats: { shots: 6 } }) === 'straws' && give({ stats: { walkSec: 10.2 } }) === 'cane' && give({ stats: { walkSec: 9.9 } }) === '', 'каска и трость'); ok(give({ finalPos: 142 }) === 'duck', 'утка — последнему');
  ok(give(0, { hour: 6 }) === 'lamp' && give(0, { hour: 7 }) === '' && give(0, { hour: 23 }) === 'slippers' && give(0, { hour: 2 }) === 'slippers' && give(0, { hour: 4 }) === 'lamp', 'утро и ночь'); ok(give(0, { best: { 1: 1, 2: 3, 3: 2, 4: 3, 5: 3 } }) === 'belt' && give(0, { best: { 1: 1, 2: 3, 3: 2, 4: 4, 5: 3 } }) === '', 'пояс — пять троек');
  const bk = D.achBook({ sum: { runs: 'x', food: -5, passed: 390, crew: 3.7 } }), b = D.prizeBag(null); ok(bk.sum.runs === 0 && bk.sum.food === 0 && bk.sum.crew === 3, 'испорченные счётчики чинятся');
  ok(give({ stats: { items: { highfive: 7 } } }, 0, bk, b) === 'spoiler' && b.on.back === 'a-spoiler', 'спойлер — за пятьсот обгонов, сразу на спине'); for (let i = 0; i < 9; i++) give({ overtakes: 0, stats: { items: { food: 5, highfive: i ? 0 : 3 }, jumps: { puddle: 4 } } }, 0, bk, b);
  ok(['a-foil', 'a-foam', 'a-boots', 'a-bananas'].every((id) => b.got[id]) && b.on.back === 'a-spoiler' && b.on.hand === 'a-foam', 'счётчики копятся; занятое место новая вещь не отбирает'); ok(!b.got['a-cone'], 'чего не заработал, того нет');
  const g = D.newGame(D.clubParticipants(), 11, { level: 1, route: 'forest' }); ok(!D.achLive(g, D.achBook(null), {}).length, 'на старте ничего не выполнено'); g.stats.shots = 6; g.stats.hits.truck = 1; ok(D.achLive(g, D.achBook(null), {}).map((a) => a.look).join() === 'straws,antlers' && !D.achLive(g, D.achBook(null), { 'a-straws': 1, 'a-antlers': 1 }).length, 'на бегу видно выполненное, один раз');
  // прыжок через лужу засчитывается один раз, наезд — нет
  for (const jump of [true, false]) { const q = D.newGame([], 5, { level: 1, route: 'moscow' }), o = { type: 'puddle', lane: 1, x: 0, z: 0, kind: 'obs' }; q.pz = 60; q.t = 5; q.speed = 15; q.gel = q.drink = q.food = 20; o.z = q.pz + 4; q.plan.objs.length = 0; q.plan.objs.push(o); q.plan.rows.length = 0; q.objIdx = 0; q.lane = 1; q.px = 0; for (let i = 0; i < 70; i++) { if (jump && !o._u && o.z - q.pz < 2.4) { o._u = 1; D.act(q, 'jump'); } D.update(q, 1 / 60); } ok(((q.stats.jumps || {}).puddle || 0) === (jump ? 1 : 0) && !!o.hit === !jump, jump ? 'лужа перепрыгнута' : 'лужа по самому центру'); }
}

console.log(`\n${passes} проверок пройдено, ${fails} не пройдено`);
process.exit(fails ? 1 : 0);
