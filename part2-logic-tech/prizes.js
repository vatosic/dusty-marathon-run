/* Часть 2 · Технология и логика — призы (решение заказчика, 27.12.2026: «призы за каждое место в каждом забеге»).
   Первое место забирает вещь на героя, а заодно шлейф и звание; второе — шлейф и звание; третье — звание;
   4–10 — деревянная медаль с номером места; остальные — справка, что бежал. Медаль и справку победителю не дают.
   Здесь только правила и тексты; как вещи выглядят — part1-design-graphics/prizes3d.js, картинки — prizes/*.webp. */
(function (G) {
  'use strict';
  const D = (G.DUSTY = G.DUSTY || {});
  // Тексты говорят с тем, кто бежит: {ый|ая} — парню первое, девушке второе; {а} — только девушке (решение заказчика, 28.12.2026)
  D.sex = 'm';
  D.say = (t) => String(t).replace(/\{([^{}|]*)(?:\|([^{}]*))?\}/g, (_, a, b) => (b == null ? (D.sex === 'f' ? a : '') : D.sex === 'f' ? b : a));
  // kind: wear — надевается (slot: head, back, feet — вещи из разных мест носятся вместе), trail — шлейф, title — звание
  const set = (n, wear, trail, title, medal, paper) => [
    Object.assign({ id: n + '-1', race: n, tier: 1, kind: 'wear' }, wear),
    Object.assign({ id: n + '-2', race: n, tier: 2, kind: 'trail' }, trail),
    Object.assign({ id: n + '-3', race: n, tier: 3, kind: 'title' }, title),
    Object.assign({ id: n + '-4', race: n, tier: 4, kind: 'medal' }, medal),
    Object.assign({ id: n + '-5', race: n, tier: 5, kind: 'paper' }, paper)
  ];
  D.PRIZES = [].concat(
    set(1, { look: 'ushanka', slot: 'head', name: 'Ушанка лидера', note: 'Уши болтаются в такт. Пульса под ней не слышно', hint: 'Греет уши и самолюбие' },
      { look: 'snow', name: 'Снежная пыль', note: 'Заметает следы. Второе место не заметает' },
      { name: 'Почётный ходок', note: 'Трет{ий|ья} в лесу. Лось подтвердит' },
      { look: 'ski', name: 'Деревянная лыжа', note: 'Одна. За вторую надо было бежать быстрее' },
      { name: 'Справка из леса', note: 'Гулял{а} на свежем воздухе. К врачу не обращал{ся|ась}' }),
    set(2, { look: 'goldshoes', slot: 'feet', name: 'Золотые кроссовки', note: 'Быстрее не станут. Зато все увидят, что ты был{а} перв{ым|ой}', hint: 'Блестит. Бежать не помогает' },
      { look: 'smoke', name: 'Розовый дым', note: 'Дымишь на темпе, как теплоход' },
      { name: 'Трет{ий|ья}, но красив{ый|ая}', note: 'Набережная любит глазами' },
      { look: 'anchor', name: 'Деревянный якорь', note: 'Наконец понятно, что держало' },
      { name: 'Билет на теплоход', note: 'Следующий раз можно так' }),
    set(3, { look: 'beacon', slot: 'head', name: 'Мигалка', note: 'По Садовому перв{ым|ой} иначе не приехать', hint: 'Мигает. Инспектор в курсе' },
      { look: 'neon', name: 'Неоновый выхлоп', note: 'Эко-класс так себе, зато красиво' },
      { name: 'Бронза по плану', note: 'Тренер так и написал: трет{ий|ья}' },
      { look: 'whistle', name: 'Деревянный свисток', note: 'Не свистит. Тренер тоже уже устал' },
      { name: 'Пробка, десять баллов', note: 'Ты стоял{а}. Навигатор свидетель' }),
    set(4, { look: 'wings', slot: 'back', name: 'Осенние крылья', note: 'Не летают. В гору всё равно сам{ому|ой}', hint: 'Осеннее, шуршит и машет' },
      { look: 'leaves', name: 'Личный листопад', note: 'Дворники в курсе и не рады' },
      { name: 'Бронза в гору', note: 'С горы было бы нечестно' },
      { look: 'acorn', name: 'Деревянный жёлудь', note: 'Белка просит вернуть' },
      { name: 'Зачётка', note: 'Бег: удовлетворительно. Пересдача в воскресенье' }),
    set(5, { look: 'laurel', slot: 'head', name: 'Лавровый венок', note: 'Золотой, настоящий. В суп не класть', hint: 'Золотое. И ещё кое-что, но об этом ни слова' },
      { look: 'gold', name: 'Золотая пыль', note: 'Та самая, из-под гантелей' },
      { name: 'Полубог{|иня}', note: 'Вторая половина финишировала раньше' },
      { look: 'lobster', name: 'Деревянный омар', note: 'Местный деликатес. Грызть можно, толку мало' },
      { name: 'Справка с Олимпа', note: 'Видел{а} богов со спины. Недолго' }),
    // шестой забег — секретный (D.SECRET): открывается первым местом в Бостоне
    set(6, { look: 'helmet', slot: 'head', name: 'Шлем перв{ого|ой}', note: 'Дышать в нём можно. Зачем на Земле, непонятно', hint: 'Герметичное' },
      { look: 'moon', name: 'Лунная пыль', note: 'Не отстирывается. Проверено экипажем' },
      { name: 'Трет{ий|ья} на Луне', note: 'На Земле столько же, но тут просторнее' },
      { look: 'cheese', name: 'Медаль из сыра', note: 'Луна всё-таки сырная. Дырки считаем заслуженными' },
      { name: 'Командировка на Луну', note: 'Суточные не положены: сутки там длинные' }));
  const by = {}; for (const p of D.PRIZES) by[p.id] = p;
  D.prize = (id) => by[id] || null;
  D.addPrize = (p) => { by[p.id] = p; }; // вещи за ачивки (achievements.js) живут в той же копилке
  D.prizeTier = (place) => (place <= 3 ? Math.max(1, place) : place <= 10 ? 4 : 5);
  // что даёт место: первый в списке — главный приз этого места
  D.prizesFor = function (race, place) {
    const t = D.prizeTier(place); if (t > 3) return [by[race + '-' + t]];
    return [1, 2, 3].filter((k) => k >= t).map((k) => by[race + '-' + k]);
  };
  // надето что из призов: слоты head, back, feet, trail, title → id. Новая вещь занимает свой слот
  D.prizeSlot = (p) => (p.kind === 'wear' ? p.slot : p.kind === 'trail' || p.kind === 'title' ? p.kind : null);
  // выдать призы за забег. bag: { got: {id: лучшее место}, on: {слот: id} }. Возвращает { main, extra, fresh }: fresh — новые id
  D.givePrizes = function (bag, race, place) {
    const list = D.prizesFor(race, place), fresh = [];
    for (const p of list) {
      if (!bag.got[p.id]) { bag.got[p.id] = place; fresh.push(p.id); const s = D.prizeSlot(p); if (s) bag.on[s] = p.id; }
      else if (place < bag.got[p.id]) bag.got[p.id] = place;
    }
    return { main: list[0], extra: list.slice(1), fresh };
  };
  // испорченное или чужое хранилище — к виду, с которым можно работать
  D.prizeBag = function (b) {
    const got = {}, on = {}; b = b && typeof b === 'object' ? b : {};
    for (const id in b.got || {}) if (by[id]) got[id] = Math.max(1, Math.round(+b.got[id]) || 1);
    for (const s in b.on || {}) { const p = by[b.on[s]]; if (p && got[p.id] && D.prizeSlot(p) === s) on[s] = p.id; }
    return { got, on };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
