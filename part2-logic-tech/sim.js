/* DUSTY Marathon Run — игровая логика (без DOM; проверяется в Node) */
(function (G) {
  'use strict';
  const D = G.DUSTY;
  const L = D.WORLD_LEN, LANES = D.LANES, TS = D.TIME_SCALE;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  D.clamp = clamp; D.lerp = lerp;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  D.rng = mulberry32;

  // Каденс растёт сам: со старта 160 → 200, после столкновения 120 → 200 за 5 с (rise — в секунду), но только пока есть гель и
  // питьё (заказчик, 27.12.2026; кнопок «+» и «−» больше нет). Каждый пустой запас −10, шот — 5 с на 210.
  // Столкновение с препятствием сбивает выбранный каденс до 120 (hit) — сам он не возвращается, поднимать обратно
  // кнопкой «+» (решение заказчика, 09.12.2026). Скорость растёт со степенью каденса: шаг чаще и длиннее.
  D.CAD = { min: 160, max: 200, start: 160, rise: 16, hit: 120, ref: 180, exp: 1.8, empty: 10, boost: 210, floor: 60 };
  D.BASE_SPEED = 16.2 * L / 2600; // средняя скорость мира на каденсе 180; по ходу забега × D.paceAt(z)
  D.V200 = (z) => L / 133 * D.paceAt(z); // скорость мира на каденсе 200 в этом месте трассы, ед./с
  D.JUMP_V = 9.2; D.GRAVITY = 30; // в воздухе 0,61 с: ряды к финишу идут чаще, прыжок должен успевать

  // Запасы: сколько игровых секунд действует порция (секунда игры = минута марафона: гель — 20 минут бега)
  D.SUPPLY = { gel: 20, drink: 25, food: 30 };
  D.SUPPLY_WARN = 5;   // предупреждение за 5 с до конца запаса
  D.BOOST_T = 5;       // шот: 5 с на каденсе 210
  /* Шоты (кофеин, магний, пуэр) не срабатывают сразу, а ложатся в карман; выпить можно когда угодно — кнопкой внизу или
     свайпом вниз (заказчик, 27.12.2026). start — сколько с собой на старте, pocket — сколько влезает, supply — до скольких
     секунд шот подтягивает кончающиеся запасы, oops — сколько секунд после столкновения есть, чтобы стереть ошибку шотом:
     один раз за забег, и только если до неё забег был чистым. */
  D.SHOT = { start: ['caffeine'], pocket: 2, supply: 6, oops: 3 };
  // Переход на шаг: кончился гель или питьё — через WALK_GRACE секунд герой выдыхается и идёт пешком
  // (каденс шага WALK_CAD, скорость WALK_SPEED), пока не подберёт то, чего не хватает. Еда по-прежнему даёт каденс −10.
  D.WALK = { supplies: ['gel', 'drink'], grace: 1.5, cad: 116, speed: 7.0, accel: 1.2 };
  D.SUPPLY_NAME = { gel: 'гель', drink: 'питьё', food: 'еда' };

  D.ITEMS = {
    gel: { label: 'ГЕЛЬ', supply: 'gel', bonus: 10, color: '#ff2e93', variants: [
      { id: 'sis', name: 'SiS', color: '#1f4fd1' }, { id: 'gel4u', name: 'GEL4U', color: '#ff7a1a' },
      { id: 'gu', name: 'GU', color: '#e8365a' }, { id: 'maurten', name: 'Maurten', color: '#f1f1ec' }] },
    drink: { label: 'ПИТЬЁ', supply: 'drink', bonus: 5, color: '#3fb7ff', variants: [
      { id: 'water', name: 'Вода', color: '#9fdcff' }, { id: 'iso', name: 'Изотоник', color: '#ffb21a' }, { id: 'cola', name: 'Кола', color: '#c8102e' }] },
    food: { label: 'ЕДА', supply: 'food', bonus: 8, color: '#ffd23f', variants: [
      { id: 'banana', name: 'Банан', color: '#ffd23f' }, { id: 'orange', name: 'Апельсин', color: '#ff8c1a' }, { id: 'burger', name: 'Бургер', color: '#c9772e' }] },
    boost: { label: 'ШОТ', bonus: 12, color: '#ff9b2e', variants: [
      { id: 'caffeine', name: 'Кофеин', color: '#8a4f22' }, { id: 'magnesium', name: 'Магний', color: '#39e27a' }, { id: 'puer', name: 'Пуэр', color: '#7a2e1c' }] },
    pacer: { label: 'ПЕЙСЕР', bonus: 5, sub: 'защита от столкновений 8 с', color: '#8b5cff' },
    highfive: { label: 'ДАЙ ПЯТЬ', bonus: 4, sub: 'болельщики заряжают', color: '#c8ff1a' }
  };
  D.variantOf = (o) => (D.ITEMS[o.type].variants || []).find((v) => v.id === o.variant) || null;

  // pen — штраф в секундах; любое столкновение сбивает каденс до D.CAD.hit
  D.OBST = {
    puddle:       { label: 'ЛУЖА', pen: 5, h: 0.14, w: 1.3, jump: true },
    fanbarrier:   { label: 'ФАН-БАРЬЕР', pen: 8, h: 0.62, w: 1.3, jump: true },
    dog:          { label: 'СОБАКА', pen: 6, h: 0.55, w: 0.95, jump: true },
    photographer: { label: 'ФОТОГРАФ', pen: 7, h: 1.8, w: 0.7, jump: false },
    scooter:      { label: 'САМОКАТЧИК', pen: 9, h: 1.7, w: 0.8, jump: false },
    rider:        { label: 'ВСТРЕЧНЫЙ САМОКАТ', pen: 9, h: 1.7, w: 0.8, jump: false },
    truck:        { label: 'ПОЛИВАЛКА', pen: 12, h: 2.9, w: 2.5, jump: false },
    volunteer:    { label: 'ВОЛОНТЁР', pen: 7, h: 1.75, w: 0.75, jump: false },
    runner:       { label: 'БЕГУН', pen: 4, h: 1.7, w: 0.6, jump: false }
  };
  // полоса, которую непрыгаемое препятствие перекрывает в своём ряду
  D.hardLane = (o) => (o.type === 'photographer' || o.type === 'scooter' ? o.target : o.lane);

  // все полосы, которые непрыгаемое препятствие закрывает (поливальная машина — две соседние)
  // (и широкая лужа — тоже две: wide)
  D.hardLanes = (o) => (o.type === 'truck' || o.wide ? [o.lane, o.lane + 1] : [D.hardLane(o)]);
  D.obstW = (o) => (o.wide ? 2.75 : D.OBST[o.type].w);

  // Когда механики становятся доступны (км)
  D.UNLOCK = { volunteer: 2, magnesium: 5, photographer: 4, dog: 4, pacer: 6.5, scooter: 7, highfive: 10, double: 8, triple: 15, combo: 20, sidestep: 18, pack: 26, rider: 12, riders: 28, snake: 20, truck: 15 };

  /* Усложнение (заказчик, 27.12.2026: «все смогли за две-три попытки прийти первыми»). Собака и самокатчик носятся через все
     три полосы туда и обратно; чем дальше, тем быстрее. Смотреть надо не где он сейчас, а где будет, когда добежишь.
     sweep — половина размаха, v — скорость поперёк (ед./с) на старте механики и у финиша. */
  D.SWEEP = { dog: { a: 1.62, v: [2.6, 4.6] }, scooter: { a: 1.75, v: [2.1, 4.2] } };
  // Встречный самокат едет по полосе навстречу, как поезд в Subway Surfers: v — доля скорости героя, far — откуда начинает.
  // Встреча всегда ровно в своём ряду (zr), поэтому свободная полоса в этом ряду есть при любом темпе
  D.RIDER = { v: 0.5, far: 100 };
  /* Поливальная машина (27.12.2026, проба): едет навстречу по двум полосам, за ней на асфальте остаются лужи. len — длина кузова,
     v и far — как у встречного самоката, every — не чаще раза в столько км, w — насколько часто выпадает. */
  D.TRUCK = { v: 0.42, far: 120, len: 6.4, every: 5, w: 1.5 };
  // Промежуток между рядами, секунды бега на каденсе 200: на старте и у финиша (+ случайная добавка)
  D.ROW_T = { from: 1.15, to: 0.54, rnd: 0.16, snake: 0.56, min: 0.44 }; // min — чаще нельзя: не успеть приземлиться
  // Пять забегов — D.STAGES (data.js). Без уровня — самый сложный: так зовут тесты и инструменты, игра уровень передаёт всегда
  D.LEVEL_MAX = D.STAGES.length;
  D.PASS = 3; // место, с которого пускают на следующий забег
  const levelOf = (l) => clamp(Math.round(l) || D.LEVEL_MAX, 1, D.LEVEL_MAX);
  // «Стена» — как в настоящем марафоне после 30 км: запасы тают быстрее
  D.WALL = { from: 30, to: 36, drain: 1.5 };
  // Дорожка соперников — для обгона, а не чтобы прятаться от препятствий: дольше free секунд подряд — штраф pen каждую секунду
  D.LANE_CUT = { free: 3, pen: 5 };

  // Ништяков на трассе вдвое больше, чем нужно на идеальный забег 2:00:00 (120 с игры): гель 6, питьё 5, еда 4
  const IDEAL_T = D.RECORD_SEC / TS;
  D.ITEM_COUNT = {
    gel: 2 * Math.ceil(IDEAL_T / D.SUPPLY.gel), drink: 2 * Math.ceil(IDEAL_T / D.SUPPLY.drink), food: 2 * Math.ceil(IDEAL_T / D.SUPPLY.food),
    boost: 6, pacer: 3, highfive: 7
  };

  /* ---------------- План трассы ---------------- */
  function weighted(r, list) {
    let s = 0; for (const [, w] of list) s += Math.max(0, w);
    let x = r() * s;
    for (const [k, w] of list) { x -= Math.max(0, w); if (x <= 0) return k; }
    return list[list.length - 1][0];
  }
  function shuffle(r, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // Честность: если собирать всё подряд на каденсе 200, запас не должен кончиться ни разу (с учётом «стены») — тогда любой
  // забег можно пробежать чисто, и первое место решает игрок, а не расклад. Возвращает самый маленький остаток, секунды.
  D.supplySlack = function (objs) {
    let min = 1e9;
    for (const type of ['gel', 'drink', 'food']) {
      let from = 0;
      for (const o of objs.concat([{ type, z: L }])) {
        if (o.type !== type) continue;
        min = Math.min(min, D.SUPPLY[type] - (spent(o.z) - spent(from)));
        from = o.z;
      }
    }
    return min;
  };
  D.buildPlan = function (seed, level) {
    const st = D.STAGES[levelOf(level) - 1]; D.RAMP = st.ramp;
    let best = null, bs = -1e9;
    for (let i = 0; i < 40; i++) {
      const p = makePlan(seed + i * 104729, st.hard), s = D.supplySlack(p.objs);
      if (s > bs) { best = p; bs = s; }
      if (s >= 2) break;
    }
    return best;
  };
  // сколько секунд запаса уходит от старта до места z на каденсе 200 (в «стене» — быстрее)
  const spent = (z) => {
    const W = D.WALL, a = D.unwarp(D.kmToZ(W.from)), b = D.unwarp(D.kmToZ(W.to)), s = D.unwarp(z);
    return (s + (W.drain - 1) * clamp(s - a, 0, b - a)) * 133 / L;
  };
  function makePlan(seed, hard) {
    const r = mulberry32(seed);
    const objs = [], rows = [];
    const km = D.zToKm, kz = D.kmToZ;
    const C = D.ITEM_COUNT;

    // 1) Где нужны ништяки: каждая категория равномерно по дистанции со случайным сдвигом
    const want = [];
    const spread = (type, n, from, to, jitter) => {
      // ровно по времени бега, а не по километрам: мир ускоряется, а в «стене» запасы тают быстрее — там ставим чаще
      const c = D.SUPPLY[type] ? (k) => spent(kz(k)) : (k) => D.unwarp(kz(k)), a = c(from), step = (c(to) - a) / n;
      for (let i = 0; i < n; i++) {
        const need = a + step * (i + 0.5) + (r() - 0.5) * step * jitter;
        let lo = from, hi = to; for (let j = 0; j < 24; j++) { const m = (lo + hi) / 2; if (c(m) < need) lo = m; else hi = m; }
        want.push({ type, km: lo });
      }
    };
    spread('gel', C.gel, 1, 40.8, 0.6); spread('drink', C.drink, 1, 40.8, 0.6); spread('food', C.food, 1, 40.8, 0.6);
    spread('boost', C.boost, 2, 40.5, 0.5); spread('pacer', C.pacer, D.UNLOCK.pacer, 40, 0.5); spread('highfive', C.highfive, D.UNLOCK.highfive + 0.4, 41, 0.5);
    want.sort((a, b) => a.km - b.km);
    let lastItemLane = -1;
    const variant = (type, k) => {
      let vs = D.ITEMS[type].variants;
      if (type === 'boost' && k < D.UNLOCK.magnesium) vs = vs.filter((v) => v.id !== 'magnesium');
      return vs[Math.floor(r() * vs.length)].id;
    };

    // путь поперёк трассы: phase — 0…4 (4 — полный проход туда и обратно), omega — фаз в секунду
    const sweep = (type, d) => { const w = D.SWEEP[type]; return { phase: r() * 4, omega: lerp(w.v[0], w.v[1], d) * (1 + 0.03 * hard) * (0.9 + 0.2 * r()) / w.a, dir: 1 }; };

    // 2) Ряды препятствий: реже и проще в начале, чаще и сложнее к финишу
    let z = kz(0.6), reserve = null, snake = [], truck = null, truckKm = -99, last = '', lastSoft = '';
    while (z < L - kz(0.5)) {
      const k = km(z), lv = hard * clamp(k / 8, 0.15, 1), d = clamp(k / 42 + 0.06 * lv, 0, 1); // первые 8 км — разминка
      const held = reserve && z < reserve.until ? reserve.lane : -1; // по этой полосе едет встречный — неподвижное в неё не ставим
      const row = { z, objs: [], block: [false, false, false] };
      const add = (type, lane, extra) => {
        const isItem = !!D.ITEMS[type];
        const o = Object.assign({ type, lane, x: LANES[lane], z, kind: isItem ? 'item' : 'obs', taken: false, hit: false }, extra || {});
        if (!isItem) {
          if (type === 'dog' || type === 'scooter') row.block.fill(true); // мечутся через всю дорогу — ништяк в такой ряд не ставим
          else for (const l of D.hardLanes(o)) row.block[l] = true;
        }
        row.objs.push(o); objs.push(o);
        return o;
      };
      const pickLane = () => { const ls = [0, 1, 2].filter((l) => l !== held); return ls[Math.floor(r() * ls.length)]; };
      // две преграды рядом — всегда разные: двое одинаковых волонтёров плечом к плечу смотрятся плохо (заказчик, 27.12.2026).
      // Волонтёр (с вероятностью pv) + барьер или лужа; без волонтёра — барьер + лужа
      const pair = (lanes, pv) => {
        const soft = lastSoft === 'puddle' || (lastSoft !== 'fanbarrier' && r() < 0.6) ? 'fanbarrier' : 'puddle', two = r() < pv ? ['volunteer', soft] : ['fanbarrier', 'puddle'];
        lastSoft = soft; if (r() < 0.5) two.reverse();
        lanes.forEach((l, i) => add(two[i], l));
      };
      const wide = (lane, extra) => add('puddle', lane, Object.assign({ wide: true, x: (LANES[lane] + LANES[lane + 1]) / 2 }, extra)); // одна большая лужа вместо двух рядом
      const djCalm = k >= 23.2 && k <= 24.9;
      const due = want.find((w) => w.type !== 'boost'), overdue = due && k - due.km > 0.8; // ништяк опаздывает — ряд без препятствий
      const wet = truck && z < truck.until ? truck : null;
      const shotDue = want.find((w) => w.type === 'boost' && w.km <= k);
      let t = '';
      // один и тот же ряд два раза подряд не ставим — пробуем другой
      for (let n = 0; n < 4 && (!n || (t === last && t !== 'empty' && t !== 'wet' && t !== 'snake')); n++) t = wet ? 'wet' : snake.length ? 'snake' : overdue ? 'empty' : shotDue && held < 0 ? 'shot' : djCalm ? weighted(r, [['empty', 2], ['puddle', 0.4], ['fanbarrier', 0.4]]) : weighted(r, [
        ['empty', 0.1 + 1.1 * (1 - d) * (1 - d)],
        ['puddle', 2.2 - 0.6 * d],
        ['fanbarrier', 1.6],
        ['volunteer', k >= D.UNLOCK.volunteer ? 1.2 : 0],
        ['dog', k >= D.UNLOCK.dog && held < 0 ? 0.9 + 1.2 * d : 0],
        ['pack', k >= D.UNLOCK.pack && held < 0 ? 0.9 : 0],
        ['rider', k >= D.UNLOCK.rider && held < 0 ? 1.1 + 2.2 * d : 0],
        ['truck', k >= D.UNLOCK.truck && held < 0 && k - truckKm > D.TRUCK.every && k < 40 ? D.TRUCK.w : 0],
        ['snake', k >= D.UNLOCK.snake && held < 0 ? 0.5 + 0.9 * d : 0],
        ['photo', k >= D.UNLOCK.photographer ? 0.8 + 0.9 * d : 0],
        ['scooter', k >= D.UNLOCK.scooter && held < 0 ? 0.9 + 1.6 * d : 0],
        ['double', k >= D.UNLOCK.double ? 0.6 + 1.8 * d : 0],
        ['triple', k >= D.UNLOCK.triple && held < 0 ? 0.3 + 1.0 * d : 0],
        ['combo', k >= D.UNLOCK.combo ? 0.4 + 1.2 * d : 0]
      ]);
      last = t;
      if (t === 'volunteer') {
        // «коварный» волонтёр: в последний момент шагает со стаканом в соседнюю полосу
        const lane = pickLane(), side = lane === 1 ? (r() < 0.5 ? -1 : 1) : 1 - lane;
        const o = add('volunteer', lane);
        if (k >= D.UNLOCK.sidestep && lane + side !== held && r() < 0.35 + 0.4 * d) { o.step = side; row.block[lane + side] = true; }
      } else if (t === 'puddle' || t === 'fanbarrier') add(t, t === 'puddle' ? Math.floor(r() * 3) : pickLane());
      else if (t === 'dog') add('dog', 1, sweep('dog', d));
      else if (t === 'pack') { const s = sweep('dog', d); add('dog', 1, s); add('dog', 1, Object.assign({}, s, { phase: s.phase + 2, alt: true })); } // две собаки навстречу друг другу
      else if (t === 'photo') { const target = held === 1 ? 2 : held === 2 ? 1 : 1 + Math.floor(r() * 2); add('photographer', target, { target, x: 3.3 }); }
      else if (t === 'scooter') { const target = Math.floor(r() * 3); add('scooter', target, Object.assign({ target }, sweep('scooter', d), { x: 5.2, dir: -1 })); }
      else if (t === 'rider') {
        // встречный самокат; дальше — вторая полоса занята барьером или волонтёром, с 28 км бывают двое сразу
        const lane = Math.floor(r() * 3), others = shuffle(r, [0, 1, 2].filter((i) => i !== lane));
        // второй — другой человек на другом самокате и чуть позади, а не близнец плечом к плечу
        const ride = (l, alt) => add('rider', l, { zr: z + (alt ? 5 : 0), dir: -1, turn: 0, alt: !!alt });
        ride(lane);
        if (k >= D.UNLOCK.riders && r() < 0.3 + 0.2 * d) ride(others[0], true);
        else if (r() < 0.2 + 0.6 * d) add(r() < 0.5 ? 'volunteer' : 'fanbarrier', others[0]);
        row.held = lane; reserve = { lane, until: z + D.RIDER.v * D.RIDER.far * 0.8 };
      } else if (t === 'shot') {
        // шот висит над барьером: взять можно только в прыжке; дальше по трассе соседнюю полосу ещё и сторожат
        const ls = shuffle(r, [0, 1, 2].filter((l) => l !== lastItemLane)), l = ls[0];
        add('fanbarrier', l);
        add('boost', l, { variant: variant('boost', k), high: true }); lastItemLane = l; want.splice(want.indexOf(shotDue), 1);
        if (r() < 0.25 + 0.6 * d) add(r() < 0.6 ? 'volunteer' : 'puddle', [0, 1, 2].filter((i) => i !== l)[Math.floor(r() * 2)]);
      } else if (t === 'truck') {
        // свободна только крайняя полоса
        const lane = r() < 0.5 ? 0 : 1;
        const o = add('truck', lane, { x: (LANES[lane] + LANES[lane + 1]) / 2, zr: z });
        truck = { o, lane, free: lane ? 0 : 2, n: 0, until: z + D.TRUCK.v * D.TRUCK.far + D.TRUCK.len }; truckKm = k;
        const w = want.find((q) => q.type === 'boost' && q.km <= k + 3); // иногда на узкой свободной полосе лежит шот
        if (w && truck.free !== lastItemLane && r() < 0.6) { add('boost', truck.free, { variant: variant('boost', k) }); lastItemLane = truck.free; want.splice(want.indexOf(w), 1); }
      } else if (t === 'wet') {
        // мокрый след: лужи там, где проехала машина. В первом ряду свободная полоса занята — через лужу придётся прыгать
        const n = truck.n++, one = Math.floor(r() * 2);
        if (n % 2 === 0) wide(truck.lane, { by: truck.o }); else add('puddle', truck.lane + one, { by: truck.o });
        last = 'puddle';
        if (n % 2 === 0) add(r() < 0.6 ? 'volunteer' : 'fanbarrier', truck.free);
      } else if (t === 'snake') {
        // «змейка»: три ряда подряд, свободная полоса каждый раз другая — перестроился, перестроился, перестроился
        if (!snake.length) { let p = Math.floor(r() * 3); for (let i = 0; i < 3; i++) { snake.push(p); p = r() < 0.35 + 0.4 * d && p !== 1 ? 2 - p : p === 1 ? (r() < 0.5 ? 0 : 2) : 1; } }
        const free = snake.shift();
        pair([0, 1, 2].filter((i) => i !== free), 1);
      } else if (t === 'double') {
        const free = held >= 0 ? held : Math.floor(r() * 3);
        pair([0, 1, 2].filter((i) => i !== free), 0.75);
      } else if (t === 'triple') {
        // дорога перекрыта целиком, только прыжком: широкая лужа на две полосы и барьер
        const l = r() < 0.5 ? 0 : 1; wide(l); add('fanbarrier', l ? 0 : 2);
      } else if (t === 'combo') {
        // свободна одна полоса; в соседней — прыгаемое (лужа или фан-барьер), в третьей — непрыгаемое
        const free = held >= 0 ? held : Math.floor(r() * 3), others = [0, 1, 2].filter((i) => i !== free);
        if (r() < 0.5) others.reverse();
        add(r() < 0.5 ? 'fanbarrier' : 'puddle', others[0]);
        add(r() < 0.7 ? 'volunteer' : row.objs[0].type === 'puddle' ? 'fanbarrier' : 'puddle', others[1]);
      }

      // 3) Ништяк из очереди: один на ряд (не поперёк) и не в той же полосе, что предыдущий (не вдоль)
      for (let j = 0; j < want.length && want[j].km <= k; j++) {
        const w = want[j];
        // «дай пять» — болельщик у правого края, а не предмет на полосе: правило линии на него не действует
        const hf = w.type === 'highfive';
        if (row.objs.some((o) => o.kind === 'item')) break;
        if (w.type === 'boost' && t !== 'truck') continue; // шоты — только над барьером или на узкой полосе рядом с поливалкой
        const lanes = (hf ? [2] : shuffle(r, [0, 1, 2])).filter((l) => !row.block[l] && (hf || l !== lastItemLane));
        if (!lanes.length) continue;
        const l = lanes[0];
        if (hf) add('highfive', 2, { x: 2.65 });
        else { add(w.type, l, D.ITEMS[w.type].variants ? { variant: variant(w.type, k) } : null); lastItemLane = l; }
        want.splice(j, 1);
        break;
      }
      rows.push(row);
      const T = D.ROW_T;
      z += D.V200(z) * (Math.max(T.min, (snake.length ? T.snake : lerp(T.from, T.to, Math.pow(d, 0.85)) + r() * T.rnd) * (1 - 0.03 * lv)) + (djCalm ? 0.3 : 0));
    }
    // не успевшие встать ништяки (редко, у финиша) — в ряды без ништяков с конца, по тем же правилам
    for (const w of want) {
      for (let i = rows.length - 2; i > 0; i--) {
        const row = rows[i];
        if (row.objs.some((o) => o.kind === 'item')) continue;
        const itemIn = (rw) => rw.objs.find((o) => o.kind === 'item' && o.type !== 'highfive');
        const near = [rows.slice(0, i).reverse().find(itemIn), rows.slice(i + 1).find(itemIn)].map((rw) => rw && itemIn(rw));
        const l = (w.type === 'highfive' ? [2] : [0, 1, 2]).find((ln) => !row.block[ln] && (w.type === 'highfive' || !near.some((o) => o && o.lane === ln)));
        if (l == null) continue;
        const o = { type: w.type, lane: l, x: w.type === 'highfive' ? 2.65 : LANES[l], z: row.z, kind: 'item', taken: false, hit: false };
        if (D.ITEMS[w.type].variants) o.variant = variant(w.type, km(row.z));
        row.objs.push(o); objs.push(o);
        break;
      }
    }
    objs.sort((a, b) => a.z - b.z);
    return { objs, rows };
  }

  // Проход поперёк трассы: ровная скорость, у краёв — быстрый разворот (сглаженный треугольник). turn −1…1 — куда смотрит
  D.sweepAt = function (o, t) {
    const A = (D.SWEEP[o.type] || D.SWEEP.dog).a, u = (((o.phase + t * o.omega) % 4) + 4) % 4, v = u < 2 ? u - 1 : 3 - u; // −1…1
    const dir = u < 2 ? 1 : -1, fromEdge = Math.min(u % 2, 2 - (u % 2)), q = Math.max(0, Math.abs(v) - 0.84), k = Math.abs(v) - 2.5 * q * q; // перед разворотом притормаживает
    return { x: A * Math.sign(v) * k, dir, turn: dir * Math.min(1, fromEdge / 0.16) };
  };

  // Позиция подвижных препятствий (расстояния растут вместе со скоростью мира: на реакцию — одинаковое время) — единый источник для отрисовки и столкновений
  D.updateDynamic = function (o, t, pz) {
    const q = D.V200(o.zr || o.z) / 19.55, dz = (o.z - pz) / q;
    if (o.type === 'dog') {
      const w = D.sweepAt(o, t); o.x = w.x; o.dir = w.dir; o.turn = w.turn;
    } else if (o.type === 'photographer') {
      const p = clamp((40 - dz) / 16, 0, 1);
      const e = p * p * (3 - 2 * p);
      o.x = lerp(3.3, LANES[o.target], e);
      o.walking = p > 0 && p < 1;
    } else if (o.type === 'scooter') {
      // выезжает с набережной справа и дальше петляет через все три полосы туда и обратно
      const w = D.sweepAt(o, t), p = clamp((52 - dz) / 14, 0, 1), e = p * p * (3 - 2 * p);
      o.x = lerp(5.2, w.x, e); o.dir = e < 0.9 ? -1 : w.dir; o.turn = e < 0.9 ? -1 : w.turn; o.moving = p > 0;
    } else if (o.type === 'volunteer' && o.step) {
      const p = clamp((21 - dz) / 9, 0, 1), e = p * p * (3 - 2 * p); // шагает, когда герой в ~секунде от него
      o.x = lerp(LANES[o.lane], LANES[o.lane + o.step], e); o.walking = p > 0 && p < 1;
    } else if (o.type === 'rider') {
      o.z = o.zr + D.RIDER.v * clamp(o.zr - pz, -60, D.RIDER.far); // едет навстречу и встречается с героем точно в своём ряду
      o.moving = o.zr - pz < D.RIDER.far;
    } else if (o.type === 'truck') {
      o.z = o.zr + D.TRUCK.v * clamp(o.zr - pz, -60, D.TRUCK.far); o.moving = o.zr - pz < D.TRUCK.far;
    }
  };

  /* ---------------- Декорации ---------------- */
  // Трассы без набережной: городской застройки, реки и моста с опорами нет, остальное строит свой строитель мира.
  // Здесь — только те, кого слышно и видно правилам: болельщики, точки Дасти
  function quietScenery(seed) {
    const r = mulberry32(seed ^ 0x9e3779b9), kz = D.kmToZ;
    const sc = { buildings: [], trees: [], lamps: [], fans: [], boats: [], bridges: [], landmarks: [], walkers: [], towers: [], posts: [], stages: [], zone: null };
    const poses = ['wave', 'cheer', 'clap', 'jump', 'stand'];
    for (let z = 10; z < L + 40; z += 4.2) {
      const k = D.zToKm(z), d = D.DISTRICTS[D.findDistrict(Math.min(k, 42.19))];
      if (r() < 0.05 + 0.12 * clamp(k / 30, 0, 1) + (k < 2 ? 0.3 : 0) + (k > 38 ? 0.45 : 0) + (d.lamps ? 0.08 : 0)) {
        const q = r();
        sc.fans.push({ z, x: 3.7 + r() * 1.6, look: D.randomLook(r, false), pose: poses[Math.floor(r() * poses.length)], phase: r() * 6.28, sign: q < 0.24 ? D.SIGNS[Math.floor(r() * D.SIGNS.length)] : null, flag: q > 0.92 });
      }
    }
    sc.dj = { z: kz(D.DJ_KM), x: 4.7 };
    sc.raves = D.RAVE_KM.map((k) => ({ z: kz(k), main: false }));
    for (const rv of sc.raves) for (let i = 0; i < 14; i++) sc.fans.push({ z: rv.z - 6 + r() * 16, x: 3.4 + r() * 2.2, look: D.randomLook(r, false), pose: 'dance', phase: r() * 6.28, sign: null, flag: i % 5 === 0 });
    sc.fans.sort((a, b) => a.z - b.z);
    return sc;
  }

  D.buildScenery = function (seed, opts) {
    if (D.R.world !== 'river') return quietScenery(seed);
    const rivalLane = !(opts && opts.rivalLane === false); // слева от дороги — дорожка соперников: деревья и фонари отходят
    const r = mulberry32(seed ^ 0x9e3779b9);
    const kz = D.kmToZ, km = D.zToKm;
    const sc = { buildings: [], trees: [], lamps: [], fans: [], boats: [], bridges: [], landmarks: [], walkers: [], towers: [], posts: [] };
    const lmZ = D.LANDMARKS.map((l) => kz(l.km));
    const kremlinZ = kz(39.3);

    for (let z = -40; z < L + 160;) {
      const k = km(Math.max(0, z));
      const di = D.findDistrict(Math.min(k, 42.19));
      const dist = D.DISTRICTS[di];
      const len = 10 + r() * 18;
      if (z >= kremlinZ - 10) {
        sc.buildings.push({ z, len: 30, xf: -9, depth: 6, h: 7, color: '#b23a2c', kremlin: true });
        z += 30; continue;
      }
      const clearOf = (zz, ln) => !lmZ.some((lz) => zz < lz + 40 && zz + ln > lz - 40); // дом не должен заслонять ориентир
      const nearLm = !clearOf(z, len);
      const house = (style, zz, ln, xf, depth, hMul, back) => {
        const st = D.STYLES[style], h = lerp(st.h[0], st.h[1], r()) * hMul;
        sc.buildings.push({ z: zz, len: ln, xf, depth, h, style, back,
          color: st.pal[Math.floor(r() * st.pal.length)], floors: Math.min(15, Math.round(h / 3.4)),
          cols: Math.max(2, Math.round(ln / 3.2)), roof: style === 'merchant' || style === 'brick',
          tower: style === 'stalin' && ln > 16 && r() < 0.45, portico: !back && style === 'classic' && ln > 13 && r() < 0.65, chimney: style === 'brick' && r() < 0.7 });
      };
      if (!nearLm && r() > dist.gap) {
        const style = weighted(r, dist.styles), xf = -8 - r() * 2, depth = 10 + r() * 10;
        house(style, z, len, xf, depth, 1, false);
        // вторая линия застройки — выше и глубже (только в 3D)
        if (r() < 0.65) {
          const st2 = weighted(r, dist.styles), bz = z + r() * 4, bl = len * (0.7 + r() * 0.5), bx = xf - depth - 4 - r() * 6, bd = 10 + r() * 6, hm = 1.15 + r() * 0.5;
          if (clearOf(bz, bl)) house(st2, bz, bl, bx, bd, hm, true);
        }
      }
      z += len + 0.8 + r() * 2.5;
    }
    for (let z = -20; z < L + 160; z += 7 + r() * 7) {
      const k = km(Math.max(0, z));
      const dist = D.DISTRICTS[D.findDistrict(Math.min(k, 42.19))];
      if (r() < dist.trees) sc.trees.push({ z, x: rivalLane ? -4.9 - r() * 1.2 : -4.4 - r() * 1.4, kind: r() < 0.25 ? 'poplar' : 'round', h: 4.5 + r() * 3, tone: r() });
    }
    for (let z = 4; z < L + 160; z += 22) {
      sc.lamps.push({ z, x: 5.95, side: 1 });
      if ((z / 22) % 2 < 1) sc.lamps.push({ z: z + 11, x: rivalLane ? -4.6 : -3.3, side: -1 });
    }
    for (let z = 0; z < L + 160; z += 9) sc.posts.push({ z });

    // Болельщики у реки: плотность растёт по дистанции, Лужники и финиш — максимум
    const djZ = kz(D.DJ_KM);
    for (let z = 10; z < L + 40; z += 4.2) {
      const k = km(z);
      let dens = 0.12 + 0.35 * clamp((k - 6) / 30, 0, 1);
      if (k > 22 && k < 29) dens += 0.25;
      if (Math.abs(z - djZ) < 70) dens += 0.5;
      if (k > 38) dens += 0.35;
      if (r() < dens) {
        const poseR = r();
        const pose = poseR < 0.3 ? 'wave' : poseR < 0.5 ? 'cheer' : poseR < 0.68 ? 'clap' : poseR < 0.8 ? 'jump' : 'stand';
        const signR = r();
        sc.fans.push({ z, x: 3.6 + r() * 1.9, look: D.randomLook(r, false), pose, phase: r() * 6.28,
          sign: signR < 0.22 ? D.SIGNS[Math.floor(r() * D.SIGNS.length)] : null,
          flag: signR > 0.92 });
      }
    }
    // Любители бега на набережной (бегут навстречу и попутно по прогулочной части)
    for (let z = 60; z < L; z += 70 + r() * 90) {
      sc.walkers.push({ z0: z, x: 4.1 + r() * 1.4, v: (r() < 0.5 ? -1 : 1) * (2.5 + r() * 2), kind: 'jogger', look: D.randomLook(r, false), phase: r() * 6 });
    }
    // Лужники: точка Дасти, диджей, танцпол; ещё две точки поддержки поменьше — тоже рейв
    sc.dj = { z: djZ, x: 4.7 };
    sc.raves = D.RAVE_KM.map((k) => ({ z: kz(k), main: k === D.DJ_KM }));
    for (const rv of sc.raves) {
      const n = rv.main ? 26 : 12, spread = rv.main ? 30 : 16;
      for (let i = 0; i < n; i++) {
        sc.fans.push({ z: rv.z - spread * 0.4 + r() * spread, x: 3.4 + r() * 2.4, look: D.randomLook(r, false), pose: 'dance', phase: r() * 6.28, sign: null,
          flag: !rv.main && i % 5 === 0 });
      }
    }
    // Вся правая сторона Лужников — зона поддержки Дасти: сцены с диджеями на понтонах у парапета,
    // светомузыка вдоль набережной и танцпол на всю длину (у главной сцены DJ KIM — свой танцпол)
    sc.zone = { z0: kz(D.TRACK_KM[0]) + 4, z1: kz(D.TRACK_KM[1]) - 4 };
    sc.stages = [];
    for (let z = sc.zone.z0 + 16; z < sc.zone.z1 - 8; z += 44) if (Math.abs(z - djZ) > 34) sc.stages.push({ z, x: 9.2 });
    for (let z = sc.zone.z0; z < sc.zone.z1; z += 2 + r()) {
      if (Math.abs(z - djZ) < 16) continue;
      for (let row = 0; row < 2; row++) {
        sc.fans.push({ z: z + r() * 0.8, x: 3.3 + row * 1.25 + r() * 0.5, look: D.randomLook(r, false), pose: r() < 0.12 ? 'jump' : 'dance',
          phase: r() * 6.28, sign: null, flag: r() < 0.1, zone: true });
      }
    }
    for (let i = 0; i < 8; i++) {
      const pair = i % 2;
      sc.walkers.push({ z0: djZ - 140 + Math.floor(i / 2) * 75 + pair * 1.1, x: 4.0 + pair * 0.75, v: (Math.floor(i / 2) % 2 ? -1 : 1) * 0.9,
        kind: 'swim', look: D.randomLook(r, true), phase: r() * 6, chat: true, range: 60 });
    }
    sc.fans.sort((a, b) => a.z - b.z);

    for (const bk of D.BRIDGES) sc.bridges.push({ z: kz(bk), variant: Math.floor(r() * 3) });
    for (const lm of D.LANDMARKS) sc.landmarks.push({ z: kz(lm.km), x: lm.x, kind: lm.kind });
    for (let z = 30; z < L + 200; z += 160 + r() * 160) {
      sc.boats.push({ z0: z, x: 16 + r() * 26, v: (r() < 0.5 ? -1 : 1) * (1 + r() * 1.5), kind: Math.floor(r() * 3) });
    }
    for (let z = kremlinZ + 10; z < L + 200; z += 55 + r() * 25) sc.towers.push({ z, x: -9.5, tall: r() < 0.35 });
    return sc;
  };

  const SKIN = ['#e3b18c', '#d49a72', '#b97f58', '#ecc3a0', '#93603f'];
  const HAIR = ['#2b1d16', '#5a3a22', '#c99a52', '#1c1c1c', '#8a5a33', '#d8c08a'];
  const SHIRTS = ['#ff2e93', '#6c2bd9', '#c8ff1a', '#1e1e28', '#ffffff', '#ff7a1a', '#21c6c6', '#ffd23f', '#3a7bff', '#e8365a'];
  const SWIM = ['#ff2e93', '#21c6c6', '#ffd23f', '#6c2bd9', '#ff7a1a', '#1e1e28'];
  D.randomLook = function (r, swim) {
    const pickA = (a) => a[Math.floor(r() * a.length)];
    const longHair = swim ? true : r() < 0.4;
    return {
      skin: pickA(SKIN), hair: pickA(HAIR), longHair, female: !!swim || longHair,
      shirt: swim ? pickA(SWIM) : pickA(SHIRTS), shorts: swim ? null : pickA(['#1e1e28', '#2f3a55', '#555', '#6c2bd9', '#1e1e28']),
      cap: r() < 0.35 ? pickA(['#ff2e93', '#ffffff', '#1e1e28', '#c8ff1a']) : null,
      shoes: pickA(['#ffffff', '#c8ff1a', '#ff2e93', '#3a7bff', '#222']), swim: !!swim,
      sport: swim ? (r() < 0.5 ? 'two' : 'one') : null, glasses: r() < 0.2
    };
  };

  /* ---------------- Соперники ---------------- */
  // место соперника на своей дорожке: постоянный сдвиг, чтобы шли не гуськом, а по двое
  const laneX = (r) => D.RIVAL_LANE.x + (r() - 0.5) * D.RIVAL_LANE.spread;
  const RL_MIN = D.RIVAL_LANE.left + 0.15, RL_MAX = D.RIVAL_LANE.left + 1.35; // центры бегунов на дорожке соперников
  // Звёзды — лидеры: стартуют колонной перед игроком, бегут идеально, 2:10–2:13 (D.STARS_T), и входят в место.
  // Клуб растянут по всей трассе (D.CLUB_PACE, D.CLUB_REF_T — решение заказчика, 10.12.2026): у каждого свой темп и своя
  // фора, игрок догоняет участников по одному от старта до финиша — сперва новичков, под конец сильнейших.
  // С дорожкой соперников все бегут только по ней (решение заказчика, 09.12.2026), три полосы игрока свободны.
  const starLook = (r, st) => ({ skin: st.skin || SKIN[Math.floor(r() * SKIN.length)], hair: st.hair || HAIR[Math.floor(r() * HAIR.length)], longHair: st.female, female: st.female,
    shirt: '#ffffff', shorts: '#1e3a8a', stripe: '#ffd23f', cap: null, shoes: '#ffd23f', swim: false, sport: null, glasses: false });
  D.initRivals = function (participants, seed, rivalLane, level) {
    const stage = D.STAGES[levelOf(level) - 1]; D.RAMP = stage.ramp;
    const r = mulberry32(seed ^ 0x51ed27);
    // равномерно по слоям: у каждого свой слой [a + k·w, a + (k+1)·w), внутри — случайно
    const strat = (n, ab) => shuffle(r, [...Array(n).keys()]).map((k) => ab[0] + (ab[1] - ab[0]) * (k + r()) / n);
    const starLb = D.surnameLabels(D.STARS.map((st) => st.name));
    // на забеге — часть звёзд, случайные; Кипчоге — только там, где бегут все
    const all = shuffle(r, D.STARS.map((st, i) => Object.assign({ label: starLb[i] }, st))).filter((st) => stage.stars >= D.STARS.length || !/Кипчоге/.test(st.name));
    const stars = all.slice(0, stage.stars).map((st, k) => ({ id: 'star-' + (k + 1), name: st.name, label: st.label, tag: st.tag, star: true, look: starLook(r, st) }));
    // каждый старт — заново: кто из звёзд в каком темпе и на каком месте в колонне, решает случай (не «быстрые спереди»)
    // первая звезда — ровно lead, вторая и третья — сразу за ней, остальные — в пределах gap
    stars.forEach((st, i) => { st.T = (stage.lead + D.STAR_BONUS + (i ? stage.gap * (0.12 + 0.88 * (i - 1 + r()) / Math.max(1, stars.length - 1)) : 0)) / TS; });
    // звёзды — колонна по трое перед игроком на дорожке соперников (без неё — на полосах игрока, его место свободно)
    const cols = rivalLane ? [D.RIVAL_LANE.x - 0.45, D.RIVAL_LANE.x, D.RIVAL_LANE.x + 0.45] : LANES;
    const gap = rivalLane ? 0.9 : 1.25, front = D.START_Z - 1.5, slots = [];
    for (let k = 0; slots.length < stars.length; k++) {
      const z = front - k * gap;
      cols.forEach((x, l) => { if (rivalLane || x !== LANES[1] || Math.abs(z) > 0.01) slots.push({ z, x, lane: l }); });
    }
    shuffle(r, slots);
    stars.forEach((rv, i) => {
      const sl = slots[i], z0 = D.unwarp(sl.z + (r() - 0.5) * 0.3), lx = rivalLane ? sl.x + (r() - 0.5) * 0.2 : laneX(r);
      Object.assign(rv, { z0, v: (L - z0) / (rv.T - TAU), lane: rivalLane ? Math.floor(r() * 3) : sl.lane, laneX: lx, x0: sl.x, fd: 0.1 + r() * 0.6, fdur: 0.6 + Math.abs(lx - sl.x) * 0.35 });
    });
    // клуб: каждый старт — заново. Кто на каком месте — случайно; и сами промежутки случайные: где-то бегут парой или
    // тройкой, где-то разрыв (промежуток — от 0,3 до ~4 средних). k-й по счёту бежит в темпе p от опорного игрока и получает
    // фору, с которой опорный игрок догонит его на доле f дистанции: z0 = f·L·(1 − p). Новички — в начале, сильнейшие — у
    // финиша, но соседи по темпу перемешаны
    // если в списке людей больше, чем мест на трассе, — на этот старт выходят случайные D.CLUB_FIELD из всего списка
    const club = shuffle(r, participants.slice()).slice(0, D.CLUB_FIELD).map((p) => ({ id: p.id, name: p.name, label: p.label || p.name, look: D.randomLook(r, false) }));
    const n = club.length, vRef = L / stage.ref, zMin = D.unwarp(D.START_Z + 3);
    const gaps = club.map(() => 0.3 - 0.7 * Math.log(1 - r() * 0.985)), fs = []; let acc = 0;
    for (const gp of gaps) { acc += gp; fs.push(acc); }
    club.forEach((rv, k) => {
      const f = 0.004 + 0.97 * fs[k] / (acc + gaps[0] * 0.5), p = D.CLUB_PACE[0] + (D.CLUB_PACE[1] - D.CLUB_PACE[0]) * clamp((k + 0.5 + (r() - 0.5) * 14) / n, 0, 1);
      const z0 = Math.max(zMin + k * 0.9, f * L * (1 - p)), v = p * vRef, // самые первые — сразу за стартовой аркой, не ближе
        lx = rivalLane ? clamp(laneX(r), RL_MIN, RL_MAX) : LANES[Math.floor(r() * 3)];
      Object.assign(rv, { z0, v, T: (L - z0) / v, run: true, lane: rivalLane ? Math.floor(r() * 3) : LANES.indexOf(lx), laneX: lx, x0: lx, fd: 0, fdur: 0.01 });
    });
    return stars.concat(club.sort((a, b) => a.T - b.T)).map((rv) => Object.assign(rv, { y: 0, x: rv.x0, z: D.rivalZ(rv, 0), ahead: rv.z0 > 0, passed: false, phase: r() * 6.28, dodge: 0 }));
  };
  // звёзды разгоняются со старта, как игрок (за ~1/3 с); клуб уже на трассе и бежит ровно (run). Каждый финиширует ровно через T
  const TAU = 1 / 3;
  D.rivalZ = (rv, t) => Math.min(L, D.warp(rv.z0 + rv.v * (rv.run ? t : t - TAU + TAU * Math.exp(-t / TAU))));

  /* ---------------- Выкрики болельщиков ---------------- */
  // Заказчик, 11.12.2026: настоящие выкрики, когда герой пробегает мимо болельщиков, — на забег случайные 15–25 фраз
  // из всех (D.SHOUTS, shouts.js), по всей дистанции. Каждая фраза за забег звучит один раз. Кричит конкретный
  // болельщик у дороги (sc.fans); там, где играет техно Дасти (Лужники и точки поддержки), выкриков нет — не слышно.
  D.SHOUT_RUN = [15, 25];
  D.planShouts = function (sc, seed) {
    const all = D.SHOUTS || [];
    if (!all.length) return [];
    const r = mulberry32(seed ^ 0x5a0b17), L = D.WORLD_LEN, kz = D.kmToZ;
    const n = Math.min(all.length, D.SHOUT_RUN[0] + Math.floor(r() * (D.SHOUT_RUN[1] - D.SHOUT_RUN[0] + 1)));
    const ids = all.map((_, i) => i);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    const loud = (z) => (z > kz(D.TRACK_KM[0]) - 90 && z < kz(D.TRACK_KM[1]) + 90) || D.RAVE_KM.some((k) => Math.abs(z - kz(k)) < 130);
    const z0 = 25, z1 = L - 15;
    const fans = sc.fans.filter((f) => !f.zone && f.pose !== 'dance' && f.z > z0 && f.z < z1 && !loud(f.z));
    const picked = [];
    let gap = 40;
    const free = (f) => picked.every((q) => Math.abs(q.z - f.z) >= gap);
    // по одному на каждый из n равных отрезков дистанции — выкрики идут от старта до финиша, а не кучей
    const slot = (z1 - z0) / n;
    for (let i = 0; i < n; i++) {
      const target = z0 + (i + 0.15 + 0.7 * r()) * slot;
      let best = null;
      for (const f of fans) if (Math.abs(f.z - target) < slot / 2 && free(f) && (!best || Math.abs(f.z - target) < Math.abs(best.z - target))) best = f;
      if (best) picked.push(best);
    }
    // отрезки, попавшие в музыку, добираем болельщиками из тихих мест
    for (let tries = 0; picked.length < n && fans.length > picked.length && tries < 6000; tries++) {
      const f = fans[Math.floor(r() * fans.length)];
      if (!picked.includes(f) && free(f)) picked.push(f);
      if (tries % 600 === 599) gap *= 0.75;
    }
    picked.sort((a, b) => a.z - b.z);
    // фразы: случайные из всех, без повторов. У некоторых есть свои километры (km: «Финиш уже близко!» — только под
    // конец): такая встаёт на подходящее место, а если его в этом забеге нет — вместо неё берётся запасная
    const chosen = ids.slice(0, picked.length), spare = ids.slice(picked.length).filter((id) => !all[id].km);
    const at = new Array(picked.length).fill(-1), fits = (id, f) => { const k = D.zToKm(f.z); return k >= all[id].km[0] && k <= all[id].km[1]; };
    const rest = [];
    for (const id of chosen) {
      if (!all[id].km) { rest.push(id); continue; }
      const places = picked.map((f, i) => i).filter((i) => at[i] < 0 && fits(id, picked[i]));
      if (places.length) at[places[Math.floor(r() * places.length)]] = id;
      else if (spare.length) rest.push(spare.pop());
    }
    for (let i = 0; i < at.length; i++) if (at[i] < 0 && rest.length) at[i] = rest.shift();
    return picked.map((f, i) => ({ z: f.z, x: f.x, id: at[i], text: at[i] < 0 ? '' : all[at[i]].text, kind: at[i] < 0 ? '' : all[at[i]].kind })).filter((sh) => sh.id >= 0);
  };

  /* ---------------- Состояние забега ---------------- */
  // соперники бегут по своей дорожке слева (игрок может на неё заходить); opts.rivalLane = false — прежний режим,
  // где соперники бегут по полосам игрока
  D.newGame = function (participants, seed, opts) {
    const rivalLane = !(opts && opts.rivalLane === false);
    seed = seed >>> 0;
    const level = levelOf(opts && opts.level), route = D.setRoute(opts && opts.route);
    const plan = D.buildPlan(seed, level), rivals = D.initRivals(participants, seed, rivalLane, level), scenery = D.buildScenery(seed, { rivalLane });
    return {
      seed, level, route, plan, scenery, rivals, rivalLane, shouts: D.planShouts(scenery, seed), shoutIdx: 0,
      t: 0, pz: 0, px: 0, lane: 1, vx: 0, y: 0, vy: 0, speed: 0, pace: D.paceAt(0),
      cad: D.CAD.start, cadEff: D.CAD.start, gel: D.SUPPLY.gel, drink: D.SUPPLY.drink, food: D.SUPPLY.food, hr: 92,
      walking: false, walkT: 0, walkGraceT: 0, walkFrac: 0, bonus: 0, penalty: 0, boostT: 0, boostKind: '', pacerT: 0, invulnT: 0, knock: false,
      flashT: 0, hitT: 0, pickT: 0, pickColor: '#fff', cutT: 0, pocket: D.SHOT.start.slice(), shotT: 0, oopsT: 0, forgiven: '',
      objIdx: 0, overtakes: 0, position: 1 + rivals.filter((rv) => rv.z0 > 0).length, total: rivals.length + 1,
      district: 0, unlocked: {}, warn: { gel: false, drink: false, food: false }, splits: [],
      finished: false, finishT: 0, result: 0, finalPos: 0, phase: 0,
      starsOn: D.STARS.length > 0, stats: { items: {}, hits: {}, shield: 0, bonusSec: 0, penaltySec: 0, stars: 0, walkSec: 0, walks: 0, empties: 0, cuts: 0, shots: 0 },
      events: []
    };
  };

  /* ---------------- Сохранение забега ----------------
     iPhone иногда перезагружает страницу посреди забега (см. «Вылеты на iPhone» в CLAUDE.md). Раз в секунду main.js пишет
     снимок, после перезагрузки забег собирается заново из того же сида и продолжается с того же места. В снимке только то,
     что не восстановить из сида: состояние героя, счётчики и какие ништяки и препятствия уже пройдены. */
  const SAVE_NUM = ['t', 'pz', 'px', 'lane', 'speed', 'cad', 'cadEff', 'gel', 'drink', 'food', 'hr', 'walkT', 'walkGraceT', 'walkFrac', 'bonus', 'penalty',
    'boostT', 'pacerT', 'objIdx', 'shoutIdx', 'district', 'phase', 'position', 'overtakes', 'oopsT'];
  D.saveGame = function (g) {
    if (!g || g.finished) return null;
    const s = { v: 5, pocket: g.pocket, forgiven: g.forgiven, seed: g.seed, level: g.level, route: g.route, rivalLane: g.rivalLane, objs: g.plan.objs.length, riv: g.rivals.length };
    for (const k of SAVE_NUM) s[k] = Math.round(g[k] * 1e4) / 1e4;
    s.walking = g.walking; s.knock = g.knock; s.boostKind = g.boostKind; s.unlocked = Object.keys(g.unlocked); s.splits = g.splits; s.stats = g.stats;
    s.taken = []; s.hit = [];
    g.plan.objs.forEach((o, i) => { if (o.taken) s.taken.push(i); if (o.hit) s.hit.push(i); });
    return s;
  };
  // null — снимок не подходит (другая версия трассы или другой список соперников): тогда просто меню
  D.loadGame = function (participants, s) {
    if (!s || s.v !== 5 || !(s.pz >= 0 && s.pz < L)) return null;
    for (const k of SAVE_NUM) if (typeof s[k] !== 'number' || !isFinite(s[k])) return null;
    const g = D.newGame(participants, s.seed, { rivalLane: s.rivalLane, level: s.level, route: s.route });
    if (g.plan.objs.length !== s.objs || g.rivals.length !== s.riv) return null;
    for (const k of SAVE_NUM) g[k] = s[k];
    g.pocket = (s.pocket || []).slice(0, D.SHOT.pocket); g.forgiven = s.forgiven || '';
    g.pace = D.paceAt(g.pz); g.walking = !!s.walking; g.knock = !!s.knock; g.boostKind = s.boostKind || '';
    (s.unlocked || []).forEach((k) => { g.unlocked[k] = true; });
    g.splits = s.splits || []; g.stats = Object.assign(g.stats, s.stats);
    (s.taken || []).forEach((i) => { g.plan.objs[i].taken = true; }); (s.hit || []).forEach((i) => { g.plan.objs[i].hit = true; });
    for (const k of ['gel', 'drink', 'food']) g.warn[k] = g[k] <= D.SUPPLY_WARN;
    for (const rv of g.rivals) { rv.z = D.rivalZ(rv, g.t); rv.ahead = rv.z > g.pz; if (g.t > 4) rv.x = rv.laneX; rv.passed = !!rv.star && !rv.ahead && rv.z < L; }
    g.invulnT = 1.5; // секунда-полторы, чтобы сориентироваться
    return g;
  };

  D.raceTime = (g) => Math.max(0, g.t * TS + g.penalty - g.bonus);
  D.fmtTime = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  D.finalTime = (raw) => Math.max(D.RECORD_SEC, raw);

  D.act = function (g, a) {
    if (g.finished) return;
    if (a === 'left') g.lane = Math.max(g.rivalLane ? -1 : 0, g.lane - 1); // −1 — дорожка соперников
    else if (a === 'right') g.lane = Math.min(2, g.lane + 1);
    else if (a === 'jump') { if (g.y <= 0.001) { g.vy = D.JUMP_V; g.events.push({ kind: 'jump' }); } }
    else if (a === 'shot') {
      const id = g.pocket.shift();
      if (!id) { g.events.push({ kind: 'shotNo', title: 'КАРМАН ПУСТ', sub: D.R.shotHint || 'шоты висят над барьерами — хватай в прыжке' }); return; }
      const v = D.ITEMS.boost.variants.find((x) => x.id === id), oops = g.oopsT > 0 && Object.keys(g.stats.hits)[0];
      g.stats.shots++; g.cad = D.CAD.max; g.knock = false; g.oopsT = 0;
      g.boostT += D.BOOST_T; g.boostKind = id; g.shotT = 0.6;
      // тянет ещё несколько секунд, если запасы на исходе; с шага — сразу на бег
      for (const k of ['gel', 'drink', 'food']) g[k] = Math.max(g[k], D.SHOT.supply);
      g.walking = false; g.walkGraceT = 0;
      g.speed = Math.max(g.speed, D.BASE_SPEED * Math.pow(D.CAD.max / D.CAD.ref, D.CAD.exp) * g.pace * 0.95); // рывок: скорость сразу, без разгона
      if (oops) {
        g.forgiven = oops; g.penalty -= D.OBST[oops].pen; g.stats.penaltySec -= D.OBST[oops].pen; delete g.stats.hits[oops];
        g.events.push({ kind: 'forgive', title: 'ОШИБКА СТЁРТА', sub: 'забег снова чистый. Второй раз не простится' });
      } else g.events.push({ kind: 'shot', title: v.name.toUpperCase() + '-ШОТ!', sub: 'каденс ' + D.CAD.boost + ' на ' + D.BOOST_T + ' секунд' });
    }
  };

  // Фактический каденс: бустер — 210; иначе выбранный (после столкновения он сбит до 120) минус 10 за каждый пустой запас
  D.speedFactors = function (g) {
    const empty = (g.gel <= 0) + (g.drink <= 0) + (g.food <= 0);
    if (g.walking) return { cad: D.WALK.cad, empty, walk: true, cadF: Math.pow(D.WALK.cad / D.CAD.ref, D.CAD.exp) };
    const cad = g.boostT > 0 ? D.CAD.boost : Math.max(D.CAD.floor, g.cad - D.CAD.empty * empty);
    return { cad, empty, cadF: Math.pow(cad / D.CAD.ref, D.CAD.exp) };
  };

  function collect(g, o) {
    const def = D.ITEMS[o.type], v = D.variantOf(o);
    o.taken = true;
    g.bonus += def.bonus; g.stats.bonusSec += def.bonus;
    g.stats.items[o.type] = (g.stats.items[o.type] || 0) + 1;
    let title = (v ? v.name.toUpperCase() : def.label) + ' −' + def.bonus + ' сек', sub = def.sub;
    if (def.supply) {
      const k = def.supply, wasEmpty = g[k] <= 0;
      g[k] = D.SUPPLY[k];
      if (g.walking && !D.WALK.supplies.some((s) => g[s] <= 0)) {
        g.walking = false; g.walkGraceT = 0; g.events.push({ kind: 'run', title: 'СНОВА БЕГОМ', sub: 'подобран ' + D.SUPPLY_NAME[k] });
      }
      if (o.type === 'gel') title = 'ГЕЛЬ ' + v.name + ' −' + def.bonus + ' сек';
      sub = D.SUPPLY_NAME[k] + ' на ' + D.SUPPLY[k] + ' с' + (wasEmpty ? ' · каденс +' + D.CAD.empty : '');
    } else if (o.type === 'boost') {
      const full = g.pocket.length >= D.SHOT.pocket;
      if (!full) g.pocket.push(v.id);
      title = full ? 'КАРМАН ПОЛОН' : v.name.toUpperCase() + '-ШОТ В КАРМАНЕ';
      sub = full ? 'больше двух шотов не влезает — пей' : g.stats.shots ? '' : 'кнопка внизу или смахни вниз';
    } else if (o.type === 'pacer') g.pacerT = 8;
    g.pickT = 0.5; g.pickColor = v ? v.color : def.color;
    g.events.push({ kind: 'item', type: o.type, variant: o.variant, title, sub, good: true });
  }

  // как препятствие называется на этой трассе
  const nameOf = (type) => (D.R.label && D.R.label[type]) || D.OBST[type].label;

  // можно ли стереть ошибку шотом: одно столкновение за забег, шот в кармане, больше замедлений не было
  D.canForgive = (g) => g.pocket.length > 0 && !g.forgiven && !g.stats.walks && !g.stats.empties && Object.values(g.stats.hits).reduce((a, b) => a + b, 0) === 1;

  function hit(g, o) {
    const def = D.OBST[o.type];
    // неуязвимость после столкновения 1 с; лужа в следующем ряду (через 0,4 с) уже засчитывается
    if (g.invulnT > (o.type === 'puddle' ? 0.6 : 0)) return;
    if (g.pacerT > 0) {
      o.hit = true; g.invulnT = 0.6; g.stats.shield++;
      g.events.push({ kind: 'shield', type: o.type, title: 'ПЕЙСЕР ЗАЩИТИЛ', sub: nameOf(o.type).toLowerCase() + ' без штрафа', good: true });
      return;
    }
    o.hit = true;
    g.penalty += def.pen; g.stats.penaltySec += def.pen;
    g.stats.hits[o.type] = (g.stats.hits[o.type] || 0) + 1;
    // выбранный каденс сбит до 120 и сам не вернётся — игрок разгоняется кнопкой «+»
    g.cad = D.CAD.hit; g.knock = true;
    const parts = ['каденс ' + D.CAD.hit + (g.pocket.length ? ' — выпей шот, и сразу 200' : ' — разгоняется сам')];
    if (g.boostT > 0) { g.boostT = 0; parts.push('шот прерван'); }
    g.oopsT = D.canForgive(g) ? D.SHOT.oops : 0;
    if (g.oopsT) { parts.length = 0; parts.push('выпей шот за ' + D.SHOT.oops + ' секунды — ошибка сотрётся'); }
    if (o.type === 'photographer') g.flashT = 0.4;
    g.invulnT = 1.0; g.hitT = 0.45;
    g.events.push({ kind: 'hit', type: o.type, title: nameOf(o.type) + ' +' + def.pen + ' сек', sub: parts.join(', '), good: false });
  }

  // Итог забега для экрана финиша: тройка лидеров и строка игрока. Порядок — тот же, по которому считается место
  // (итоговое время; при замедлениях все звёзды выше игрока). Время отдаём только игрока: за реальных людей — звёзд и
  // участников клуба — результатов не показываем, только кто на каком месте.
  D.podium = function (g) {
    const list = g.rivals.map((rv) => ({ name: rv.name, star: !!rv.star, r: rv.T * TS - (rv.star ? D.STAR_BONUS : 0) })).sort((a, b) => a.r - b.r);
    list.splice(Math.min(list.length, Math.max(0, g.finalPos - 1)), 0, { me: true, r: g.result });
    return { top: list.slice(0, 3).map((e, i) => ({ pos: i + 1, name: e.name, star: !!e.star, me: !!e.me })), me: { pos: g.finalPos, time: g.result }, total: g.total };
  };

  /* Очки за забег: место × множитель забега, чистый забег — ещё +25 %. В зачёт недели идут WEEK_BEST лучших забегов
     (понедельник — воскресенье), чтобы побеждал тот, кто бежал лучше, а не тот, кто бежал чаще. */
  D.WEEK_BEST = 5;
  D.points = function (g) {
    const p = g.finalPos, top = [100, 80, 65, 55, 50, 46, 43, 40, 38, 36];
    const base = p <= 10 ? top[p - 1] : p <= 22 ? 36 - (p - 10) : Math.max(5, 24 - (p - 22) * 0.2);
    return Math.round(base * D.STAGES[g.level - 1].mult * (g.clean ? 1.25 : 1));
  };
  D.weekKey = function (ms) { // дата понедельника, по местному времени: 2026-12-21
    const d = new Date(ms); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  D.weekSum = (list) => list.slice().sort((a, b) => b - a).slice(0, D.WEEK_BEST).reduce((a, b) => a + b, 0);

  // Чистый забег: ни одного столкновения, ни шага, ни разу не кончался запас (гель, питьё, еда)
  D.isClean = (g) => !Object.keys(g.stats.hits).length && !g.stats.walks && !g.stats.empties;

  // длинный кадр делим: на полном разгоне за 1/30 с герой пролетает метр и мог бы проскочить препятствие насквозь
  D.update = function (g, dt) {
    const n = Math.max(1, Math.ceil(dt / 0.0175));
    for (let i = 0; i < n && !g.finished; i++) step(g, dt / n);
  };
  function step(g, dt) {
    g.t += dt;
    const km = D.zToKm(g.pz);

    // таймеры эффектов идут в реальном времени симуляции
    g.pacerT = Math.max(0, g.pacerT - dt); g.invulnT = Math.max(0, g.invulnT - dt); g.flashT = Math.max(0, g.flashT - dt);
    g.hitT = Math.max(0, g.hitT - dt); g.shotT = Math.max(0, g.shotT - dt); g.oopsT = Math.max(0, g.oopsT - dt); g.pickT = Math.max(0, g.pickT - dt);
    if (g.boostT > 0) { g.boostT = Math.max(0, g.boostT - dt); if (g.boostT === 0) g.events.push({ kind: 'boostEnd' }); }

    // запасы тают по секундам игры; за 5 с до конца — предупреждение, на нуле — каденс −10
    const drain = km >= D.WALL.from && km < D.WALL.to ? D.WALL.drain : 1;
    for (const k of ['gel', 'drink', 'food']) {
      const was = g[k];
      g[k] = Math.max(0, g[k] - dt * drain);
      if (was > D.SUPPLY_WARN && g[k] <= D.SUPPLY_WARN) g.events.push({ kind: 'warn', res: k });
      if (was > 0 && g[k] <= 0) { g.stats.empties++; g.events.push({ kind: 'empty', res: k }); }
      g.warn[k] = g[k] <= D.SUPPLY_WARN;
    }

    // кончился гель или питьё: через WALK.grace секунд — переход на шаг, пока не подобран недостающий запас
    const dry = D.WALK.supplies.filter((k) => g[k] <= 0);
    if (!g.walking && dry.length) {
      g.walkGraceT += dt;
      if (g.walkGraceT >= D.WALK.grace) {
        g.walking = true; g.walkT = 0; g.stats.walks++; g.boostT = 0;
        g.events.push({ kind: 'walk', res: dry[0], title: 'ПЕРЕХОД НА ШАГ', sub: 'нет: ' + dry.map((k) => D.SUPPLY_NAME[k]).join(' и ') + ' — найди на трассе' });
      }
    } else if (!dry.length) g.walkGraceT = 0;
    if (g.walking) { g.walkT += dt; g.stats.walkSec += dt; }

    // каденс поднимается сам, пока есть гель и питьё
    if (!g.walking && g.gel > 0 && g.drink > 0 && g.cad < D.CAD.max) g.cad = Math.min(D.CAD.max, g.cad + D.CAD.rise * dt);
    if (g.cad >= D.CAD.max) g.knock = false;

    const f = D.speedFactors(g);
    g.cadEff = f.cad;
    // пульс следует за фактическим каденсом (индикатор нагрузки)
    g.hr += clamp(95 + (f.cad - 150) * 1.6 - g.hr, -4.5 * dt, 6 * dt);
    const pace = D.paceAt(g.pz), sp = (f.walk ? D.WALK.speed * L / 2600 : D.BASE_SPEED * f.cadF) * pace;
    g.speed *= pace / g.pace; g.pace = pace; // мир ускоряется вместе с героем, без отставания
    // на шаг переходит постепенно (выдыхается), обратно на бег разгоняется как обычно
    g.speed += (sp - g.speed) * Math.min(1, dt * (f.walk ? D.WALK.accel : 3));
    // доля «шага» для анимации и звука: 0 — бег, 1 — шаг
    g.walkFrac = D.clamp(g.walking ? (g.walkFrac + dt / 1.2) : (g.walkFrac - dt / 0.6), 0, 1);
    g.pz += g.speed * dt;
    g.phase += dt * (f.cad / 60) * Math.PI; // один цикл = два шага

    // засиделся на дорожке соперников — штраф каждую секунду, пока не вернёшься
    if (g.rivalLane && g.lane < 0 && g.px < LANES[0] - 0.8) {
      const was = g.cutT; g.cutT += dt;
      if (was < D.LANE_CUT.free - 1.5 && g.cutT >= D.LANE_CUT.free - 1.5) g.events.push({ kind: 'cutWarn', title: 'ЧУЖАЯ ДОРОЖКА', sub: 'вернись на трассу, сейчас пойдёт штраф' });
      if (g.cutT >= D.LANE_CUT.free && Math.floor(g.cutT) > Math.floor(Math.max(was, D.LANE_CUT.free - 0.001))) {
        g.penalty += D.LANE_CUT.pen; g.stats.penaltySec += D.LANE_CUT.pen; g.stats.cuts++;
        g.events.push({ kind: 'cut', title: 'СРЕЗАЕШЬ +' + D.LANE_CUT.pen + ' сек', sub: 'дорожка соперников — только для обгона' });
      }
    } else g.cutT = 0;

    // перестроение
    const tx = g.lane < 0 ? D.RIVAL_LANE.x : LANES[g.lane];
    const dx = clamp(tx - g.px, -11 * dt, 11 * dt);
    g.vx = dt > 0 ? dx / dt : 0;
    g.px += dx;

    // прыжок
    if (g.y > 0 || g.vy > 0) {
      g.vy -= D.GRAVITY * dt; g.y += g.vy * dt;
      if (g.y <= 0) { g.y = 0; g.vy = 0; }
    }

    // подвижные объекты и столкновения
    const objs = g.plan.objs;
    while (g.objIdx < objs.length && objs[g.objIdx].z < g.pz - 15) g.objIdx++;
    for (let i = g.objIdx; i < objs.length; i++) {
      const o = objs[i];
      if (o.z > g.pz + 280) break;
      if (o.type === 'dog' || o.type === 'photographer' || o.type === 'scooter' || o.type === 'rider' || o.type === 'truck' || o.step) D.updateDynamic(o, g.t, g.pz);
      if (o.type === 'truck' && o.moving && !o.honk && o.zr - g.pz < D.TRUCK.far * 0.8) { o.honk = true; if (o.z > g.pz) g.events.push({ kind: 'honk' }); }
      // лужа от поливалки появляется, когда машина её проехала
      if (o.by) { o.off = o.by.z + D.TRUCK.len > o.z; if (o.off) continue; }
      if (o.taken || o.hit) continue;
      if (o.type === 'truck') { // длинный кузов: можно задеть и боком, если сунуться в его полосу раньше времени
        if (o.z - g.pz < 0.5 && o.z + D.TRUCK.len > g.pz && Math.abs(o.x - g.px) < D.OBST.truck.w / 2 + 0.25) hit(g, o);
        continue;
      }
      const dz = o.z - g.pz;
      if (dz < -1.2 || dz > 1.2) continue;
      if (o.kind === 'item') {
        if (Math.abs(dz) < 0.9) {
          const ok = o.type === 'highfive' ? g.px > 0.8 : (Math.abs(o.x - g.px) < 0.8 && g.y < 1.5 && (!o.high || g.y > 0.35));
          if (ok) collect(g, o);
        }
      } else {
        const def = D.OBST[o.type];
        if (Math.abs(dz) < (o.type === 'dog' ? 0.6 : 0.5) && Math.abs(o.x - g.px) < D.obstW(o) / 2 + 0.3 && g.y < def.h) hit(g, o);
      }
    }

    // соперники
    let ahead = 0;
    const rows = g.plan.rows;
    for (const rv of g.rivals) {
      rv.z = D.rivalZ(rv, g.t); rv.vw = rv.v * pace; // vw — его скорость в мире здесь и сейчас
      const isAhead = rv.z > g.pz;
      rv.ahead = isAhead;
      if (rv.star) {
        // финишировавшая раньше игрока звезда (z = L) не обогнана; обогнала снова — обгон не считается
        if (!isAhead && !rv.passed && rv.z < L) { rv.passed = true; g.stats.stars++; g.events.push({ kind: 'star', title: rv.name + ' позади', sub: rv.tag }); }
        else if (isAhead && rv.passed) { rv.passed = false; g.stats.stars--; }
      }
      if (isAhead) ahead++; // в место входят все: и клуб, и звёзды
      const dz = rv.z - g.pz;
      if (g.rivalLane) {
        // со старта и до финиша — только по своей дорожке (звёзды первые доли секунды расходятся из колонны по местам);
        // если игрок на их дорожке, догоняющий сзади обходит его у края дорожки
        const k = clamp((g.t - rv.fd) / rv.fdur, 0, 1); // чем дальше бежать вбок, тем дольше
        if (k < 1) rv.x = rv.x0 + (rv.laneX - rv.x0) * k * k * (3 - 2 * k);
        else {
          let tx = rv.laneX;
          if (dz < 1.5 && dz > -2.6 && rv.vw > g.speed && Math.abs(tx - g.px) < 0.6) tx = g.px - 0.6 >= RL_MIN ? g.px - 0.6 : g.px + 0.6;
          rv.x += clamp(clamp(tx, RL_MIN, RL_MAX) - rv.x, -3 * dt, 3 * dt);
        }
        if (dz > -12 && dz < 160) rv.phase += dt * (2.4 + rv.v * 0.06) * Math.PI;
        continue;
      }
      if (dz > -12 && dz < 160) {
        rv.phase += dt * (2.4 + rv.v * 0.06) * Math.PI;
        // весь забег — в своей полосе. Мимо препятствия и мимо игрока — только сдвиг к краю своей полосы,
        // через фан-барьер и собаку — прыжок, по луже — насквозь
        const base = LANES[rv.lane];
        let off = 0, y = 0;
        const row = D.rowNear(rows, rv.z, -1.1, 3);
        if (row && row.block[rv.lane]) {
          const ob = row.objs.find((o) => o.kind === 'obs' && (o.type === 'dog' ? rv.lane - o.a === 0 || rv.lane - o.a === 1 : D.hardLane(o) === rv.lane));
          const u = (row.z - rv.z) / 1.1;
          if (ob && (ob.type === 'fanbarrier' || ob.type === 'dog')) { if (Math.abs(u) < 1) y = 0.5 * (1 - u * u); }
          else if (ob && ob.type !== 'puddle' && row.z - rv.z > -0.8) off = rv.lane === 0 ? -0.5 : rv.lane === 2 ? 0.5 : (rv.laneX > D.RIVAL_LANE.x ? 0.5 : -0.5);
        }
        // догоняющий сзади обходит игрока у края своей полосы
        if (dz < 1.5 && dz > -2.6 && rv.vw > g.speed && Math.abs(base - g.px) < 0.9) off = base >= g.px ? 0.5 : -0.5;
        rv.y = y;
        rv.x += clamp(base + off - rv.x, -3 * dt, 3 * dt);
      }
    }
    // догнал бегуна в своей полосе и не обошёл — столкновение
    if (g.invulnT <= 0) {
      for (const rv of g.rivals) {
        const dz = rv.z - g.pz;
        if (g.rivalLane && g.t < rv.fd + rv.fdur) continue; // на старте, пока сбегают на свою дорожку, не сталкиваемся
        if (dz > 0 && dz < 0.55 && Math.abs(rv.x - g.px) < 0.6 && g.y < 0.6 && g.speed > rv.vw) {
          hit(g, { type: 'runner', hit: false });
          break;
        }
      }
    }
    g.position = 1 + ahead;
    g.overtakes = g.total - g.position; // обогнанные — все, кто позади

    // болельщик, мимо которого пробегает герой, кричит свою фразу (чуть заранее — герой слышит её, пока бежит мимо)
    while (g.shoutIdx < g.shouts.length && g.pz >= g.shouts[g.shoutIdx].z - 6) {
      const sh = g.shouts[g.shoutIdx++];
      g.events.push({ kind: 'shout', id: sh.id, text: sh.text });
    }

    // район и новые механики
    const di = D.findDistrict(Math.min(km, 42.19));
    if (di !== g.district) { g.district = di; g.events.push({ kind: 'district', title: D.DISTRICTS[di].name, sub: '' }); }
    const unlockMsgs = [
      ...(g.level === 1 ? [[0.6, 'shot', 'ШОТ В КАРМАНЕ', 'кнопка внизу: сразу каденс 200 и рывок']] : []),
      [D.UNLOCK.volunteer, 'u2', 'НОВОЕ НА ТРАССЕ', 'волонтёры — их не перепрыгнуть'],
      [5, 'u5', 'НОВОЕ НА ТРАССЕ', 'собаки носятся через всю дорогу'],
      [D.UNLOCK.scooter, 'u8', 'ОСТОРОЖНО', 'самокатчики петляют по всем полосам'],
      [D.UNLOCK.rider, 'u12', 'ВСТРЕЧНОЕ ДВИЖЕНИЕ', 'самокаты летят прямо на тебя'],
      [D.UNLOCK.truck, 'u15', 'ДАСТИ ПОЛИВАЕТ', 'машина займёт две полосы и оставит лужи'],
      [D.UNLOCK.sidestep, 'u18', 'ВНИМАНИЕ', 'волонтёры шагают в соседнюю полосу'],
      [D.UNLOCK.pack + 0.6, 'u26', 'ОСТОРОЖНО', 'собаки теперь бегают парами'],
      [D.WALL.from, 'wall', 'СТЕНА · 30 КМ', 'до ' + D.WALL.to + '-го запасы тают в полтора раза быстрее'],
      [D.WALL.to, 'wall2', 'СТЕНА ПРОЙДЕНА', 'теперь терпеть до Кремля'],
      [10, 'u10', 'БОЛЕЛЬЩИКИ РЯДОМ', 'правая полоса — «дай пять»'],
      [D.RAVE_KM[0] - 0.5, 'r0', 'ДАСТИ НА ТРАССЕ', 'рейв поддержки — слышишь бит?'],
      [D.TRACK_KM[0] - 0.4, 'u22', 'ЛУЖНИКИ', 'впереди беговое покрытие и точка Дасти'],
      [D.DJ_KM - 0.6, 'u23', 'ТОЧКА ДАСТИ', 'за пультом DJ KIM'],
      [D.RAVE_KM[2] - 0.5, 'r2', 'ДАСТИ НА ТРАССЕ', 'ещё один рейв поддержки'],
      [39.2, 'u39', 'КРЕМЛЬ ВПЕРЕДИ', 'финиш близко']
    ];
    for (const [k, id, title, sub] of unlockMsgs) if (km >= k && !g.unlocked[id]) {
      g.unlocked[id] = true;
      const own = D.R.unlock ? D.R.unlock[id] : undefined; // своя подпись трассы; null — такой новости здесь нет
      if (own !== null) g.events.push({ kind: 'info', title: own ? own[0] : title, sub: own ? own[1] : sub });
    }
    // отметки каждых 5 км со сплитом
    const mark = Math.floor(km / 5) * 5;
    if (mark >= 5 && mark < 42 && g.splits.length < mark / 5) {
      while (g.splits.length < mark / 5) g.splits.push(D.raceTime(g));
      g.events.push({ kind: 'km', km: mark, title: mark + ' КМ', sub: 'сплит ' + D.fmtTime(D.raceTime(g)) });
    }

    // финиш
    if (g.pz >= L) {
      const over = (g.pz - L) / Math.max(1, g.speed);
      g.finishT = Math.max(0, g.t - over);
      g.rawResult = Math.max(0, g.finishT * TS + g.penalty - g.bonus);
      g.result = D.finalTime(g.rawResult);
      g.recordCapped = g.rawResult < D.RECORD_SEC;
      // Место — только по итоговому времени, у всех одинаково (27.12.2026: раньше любая ошибка ставила всех звёзд выше)
      g.clean = D.isClean(g);
      g.starsAhead = g.rivals.filter((rv) => rv.star && rv.T * TS - D.STAR_BONUS < g.result).length;
      g.finalPos = 1 + g.starsAhead + g.rivals.filter((rv) => !rv.star && rv.T * TS < g.result).length;
      g.overtakes = g.total - g.finalPos;
      g.finished = true;
      g.events.push({ kind: 'finish' });
    }
  }

  // ближайший ряд по курсу (z+from … z+to)
  D.rowNear = function (rows, z, from, to) {
    let lo = 0, hi = rows.length - 1, idx = rows.length;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (rows[mid].z >= z + from) { idx = mid; hi = mid - 1; } else lo = mid + 1; }
    const row = rows[idx];
    return row && row.z <= z + to ? row : null;
  };
  D.setRoute('moscow');
})(typeof globalThis !== 'undefined' ? globalThis : window);
