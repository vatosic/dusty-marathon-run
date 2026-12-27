/* Часть 2 · Технология и логика — ачивки (решение заказчика, 28.12.2026: «игровые призы и ачивки только», «круто, что приз можно
   прям в игре надеть»). Каждая ачивка даёт вещь, вещи лежат в той же копилке, что и призы за места (prizes.js), и носятся вместе.
   Считаются только законченные забеги. Без интернета: счётчики — в dusty_ach на телефоне.
   shelf — полка в шкафу; how — что сделать; hint — вместо how у секретных, пока не выиграны; need — сколько надо;
   run(g) — сколько набрано за забег (видно на бегу), sum — счётчик за все забеги, end(c) — только на финише. */
(function (G) {
  'use strict';
  const D = G.DUSTY, all = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
  D.ACH_SHELVES = [['За дело', 'набегаешь честно'], ['За характер', 'мы видели, во сколько ты бегаешь'], ['За приключения', 'так вышло']];
  const A = (id, shelf, slot, title, name, note, how, o) => Object.assign({ id: 'a-' + id, race: 0, tier: 0, kind: 'wear', look: id, shelf, slot, title, name, note, how, need: 1 }, o);
  D.ACHS = [
    A('gloves', 0, 'hands', 'Ни царапины', 'Белые перчатки', 'Даже не запылил{ся|ась}. Подозрительно', 'Добеги без единого столкновения', { end: (c) => +(!all(c.g.stats.hits) && !c.g.forgiven) }),
    A('boots', 0, 'feet', 'Сухие ноги', 'Резиновые сапоги', 'Теперь можно и по лужам. Раньше надо было', 'Перепрыгни 30 луж, сугробов и куч листьев', { need: 30, sum: 'puddles' }),
    A('spoiler', 0, 'back', 'Всех на обгоне', 'Спойлер', 'Прижимная сила нулевая, зато уважают', 'Обгони 500 человек за все забеги', { need: 500, sum: 'passed' }),
    A('foam', 0, 'hand', 'Дай пять', 'Поролоновая рука', 'Теперь можно болеть за себя сам{ому|ой}', 'Дай пять десяти болельщикам', { need: 10, sum: 'fives' }),
    A('belt', 0, 'waist', 'Вся пятёрка', 'Чемпионский пояс', 'Бляхой назад, чтобы сзади читали', 'Приди в тройке на всех пяти трассах', { need: 5, end: (c) => [1, 2, 3, 4, 5].filter((n) => c.best[n] && c.best[n] <= D.PASS).length }),
    A('foil', 1, 'back', 'Постоянный клиент', 'Фольга финишёра', 'Греет плохо, шуршит отлично', 'Финишируй 10 раз', { need: 10, sum: 'runs' }),
    A('lamp', 1, 'head', 'Ранняя пташка', 'Налобный фонарь', 'Город спит, а ты уже потн{ый|ая}', 'Финишируй до семи утра', { end: (c) => +(c.hour >= 4 && c.hour < 7) }),
    A('slippers', 1, 'feet', 'Ещё один и спать', 'Тапочки', 'Завтра на работу. Мы просто напоминаем', 'Финишируй после одиннадцати вечера', { end: (c) => +(c.hour >= 23 || c.hour < 4) }),
    A('straws', 1, 'head', 'Руки свободны', 'Каска с трубочками', 'Кофеин слева, магний справа, совести нет', 'Выпей шесть шотов за забег', { need: 6, run: (g) => g.stats.shots }),
    A('bananas', 1, 'back', 'Всё включено', 'Рюкзак с бананами', 'На пунктах бесплатно, вот и набрал{а}', 'Съешь 40 угощений за все забеги', { need: 40, sum: 'food' }),
    A('antlers', 2, 'head', 'Лосиная дружба', 'Рога', 'Лось передал. Сказал, тебе нужнее', 'Врежься в лося', { hint: 'В Мещере кто-то большой любит обниматься', run: (g) => (g.route === 'forest' && g.stats.hits.truck) || 0 }),
    A('cast', 2, 'arm', 'Краш-тест', 'Гипс', 'Расписались все, в кого ты врезал{ся|ась}', '20 столкновений за один забег', { need: 20, run: (g) => all(g.stats.hits) }),
    A('cone', 2, 'head', 'Гроза волонтёров', 'Дорожный конус', 'Волонтёры просили обозначать тебя заранее', 'Врежься в десять волонтёров', { hint: 'Те, кто стоит со стаканчиком, уже нервничают', need: 10, sum: 'crew' }),
    A('cane', 2, 'hand', 'Вышел погулять', 'Трость', 'Это был план. Тактический', 'Пройди пешком десять минут марафона за забег', { need: 10, run: (g) => Math.floor(g.stats.walkSec) }),
    A('duck', 2, 'waist', 'Замыкающ{ий|ая}', 'Надувная утка', 'В следующий раз точно всплывёшь', 'Приди последн{им|ей}', { hint: 'Есть место, за которое никто не борется', end: (c) => +(c.g.finalPos === c.g.total) })
  ];
  const by = {}; for (const a of D.ACHS) { by[a.id] = a; D.addPrize(a); }
  D.ACH_SUMS = ['runs', 'puddles', 'passed', 'fives', 'food', 'crew'];
  // сколько этот забег прибавит к счётчикам
  D.achRun = (g) => ({ runs: 1, puddles: (g.stats.jumps || {}).puddle || 0, passed: Math.max(0, g.overtakes || 0), fives: g.stats.items.highfive || 0, food: g.stats.items.food || 0, crew: g.stats.hits.volunteer || 0 });
  // счётчики из хранилища: чего нет или испорчено — ноль
  D.achBook = function (b) { const s = (b && b.sum) || {}, o = {}; for (const k of D.ACH_SUMS) o[k] = Math.max(0, Math.floor(+s[k]) || 0); return { sum: o }; };
  // сколько набрано к ачивке по одним счётчикам — для полосок в шкафу
  D.achHave = (a, book, best) => Math.min(a.need, a.sum ? book.sum[a.sum] : a.id === 'a-belt' ? a.end({ best }) : 0);
  // на бегу: что уже выполнено. Останется добежать
  D.achLive = function (g, book, got) {
    const add = D.achRun(g); // обгоны и финиш считаются только в конце
    return D.ACHS.filter((a) => !got[a.id] && ((a.run && a.run(g) >= a.need) || (a.sum && a.sum !== 'runs' && a.sum !== 'passed' && book.sum[a.sum] + add[a.sum] >= a.need)));
  };
  // финиш: прибавить счётчики, выдать вещи. Надевается сразу, если место свободно. Возвращает новые
  D.giveAchs = function (bag, book, g, c) {
    const add = D.achRun(g); for (const k in add) book.sum[k] += add[k];
    const q = Object.assign({ g }, c), fresh = D.ACHS.filter((a) => !bag.got[a.id] && (a.run ? a.run(g) : a.sum ? book.sum[a.sum] : a.end(q)) >= a.need);
    for (const a of fresh) { bag.got[a.id] = 1; if (!bag.on[a.slot]) bag.on[a.slot] = a.id; }
    return fresh;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
