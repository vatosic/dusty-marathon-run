/* DUSTY Marathon Run — данные маршрута, константы, импорт участников */
(function (G) {
  'use strict';
  const D = G.DUSTY || (G.DUSTY = {});

  D.KM_TOTAL = 42.195;
  D.WORLD_LEN = 3300;          // длина трассы в игровых метрах
  D.TIME_SCALE = 60;           // 1 секунда игры = 1 минута марафона (4:04 игры → 4:04:00)
  D.RECORD_SEC = 2 * 3600;     // предел: быстрее 2:00:00 финишировать нельзя (рекорд-лимит)
  D.LANES = [-1.45, 0, 1.45];
  // Тестовый режим: соперники бегут по отдельной четвёртой дорожке слева (−3,95…−2,45), не заходя в полосы игрока
  D.RIVAL_LANE = { x: -3.2, left: -3.95, spread: 0.8 };
  D.START_Z = 14; // стартовая арка; масс-старт — все в коридоре перед ней
  D.kmToZ = (km) => (km / D.KM_TOTAL) * D.WORLD_LEN;
  D.zToKm = (z) => (z / D.WORLD_LEN) * D.KM_TOTAL;
  /* Разгон мира (27.12.2026, как в Subway Surfers: чем дальше, тем быстрее всё летит навстречу). Время забега от этого не
     меняется: мир на старте идёт медленнее (×RAMP), к Кремлю — быстрее (×(2 − RAMP)), в среднем ×1.
     s — «ровная» дистанция (по ней идут часы, темп соперников и запасы), z — место в мире: z = warp(s). */
  D.RAMP = 0.72;
  D.warp = (s) => { const x = s / D.WORLD_LEN; return D.WORLD_LEN * (D.RAMP * x + (x > 0 ? (1 - D.RAMP) * x * x : 0)); };
  D.paceAt = (z) => Math.sqrt(D.RAMP * D.RAMP + 4 * (1 - D.RAMP) * Math.min(1, Math.max(0, z / D.WORLD_LEN))); // во сколько раз мир быстрее среднего
  D.unwarp = (z) => (z <= 0 ? z / D.RAMP : D.WORLD_LEN * (D.paceAt(z) - D.RAMP) / (2 * (1 - D.RAMP)));

  // Художественная адаптация маршрута: последовательность и характер районов, не GPS-копия.
  D.DISTRICTS = [
    { id: 'krasnopresnenskaya', styles: [['modern', 4], ['stalin', 3], ['panel', 3]], name: 'Краснопресненская набережная', from: 0, to: 7,
      palette: ['#8fa9c4', '#b9c6d2', '#6f8ba6', '#d6dde4', '#a2b6ca', '#5d7690'], hMin: 18, hMax: 40, trees: 0.55, ground: '#7fae62', gap: 0.12 },
    { id: 'smolenskaya', styles: [['stalin', 7], ['classic', 3]], name: 'Смоленская набережная', from: 7, to: 10,
      palette: ['#d8c3a0', '#cdb48c', '#e3d2b4', '#bfa27a', '#c9b08f'], hMin: 20, hMax: 34, trees: 0.6, ground: '#83ad60', gap: 0.08 },
    { id: 'rostovskaya', styles: [['merchant', 8], ['classic', 2]], name: 'Ростовская набережная', from: 10, to: 12,
      palette: ['#f0d58a', '#e8b7a0', '#cfe0c8', '#f3e6c8', '#e6a77f', '#f5c9c9'], hMin: 10, hMax: 18, trees: 0.7, ground: '#7cb05c', gap: 0.06 },
    { id: 'savvinskaya', styles: [['brick', 5], ['merchant', 2.5], ['stalin', 2.5]], name: 'Саввинская набережная', from: 12, to: 18,
      palette: ['#b5523b', '#c96a4f', '#e2d6c2', '#8e3d2c', '#d7c3a8', '#a9b6c0'], hMin: 12, hMax: 26, trees: 0.6, ground: '#80ab60', gap: 0.1 },
    { id: 'novodevichya', styles: [['merchant', 5], ['classic', 5]], name: 'Новодевичья набережная', from: 18, to: 22,
      palette: ['#e8e2d0', '#c9b99b', '#e6d4c3'], hMin: 7, hMax: 13, trees: 1, ground: '#5f8a4e', gap: 0.45 },
    { id: 'luzhnetskaya', styles: [['sport', 6], ['panel', 4]], name: 'Лужнецкая набережная · Лужники', from: 22, to: 29,
      palette: ['#e9eef2', '#cfd8dc', '#d4e3d0'], hMin: 6, hMax: 11, trees: 0.95, ground: '#5d8f4c', gap: 0.5 },
    { id: 'frunzenskaya', styles: [['stalin', 8], ['classic', 2]], name: 'Фрунзенская набережная', from: 29, to: 35,
      palette: ['#d9c9a3', '#c2b08a', '#e6d8b6', '#a99a7c', '#d8bfa0'], hMin: 18, hMax: 30, trees: 0.75, ground: '#7aac5c', gap: 0.06 },
    { id: 'prechistenskaya', styles: [['classic', 6], ['merchant', 4]], name: 'Пречистенская набережная', from: 35, to: 39,
      palette: ['#f2e2c4', '#e9cfa5', '#f4f0e6', '#d7b98e', '#f0d2cf'], hMin: 10, hMax: 20, trees: 0.6, ground: '#7dab60', gap: 0.08 },
    { id: 'kremlevskaya', styles: [['classic', 1]], name: 'Кремлёвская набережная', from: 39, to: 42.195,
      palette: ['#b23a2c'], hMin: 7, hMax: 7, trees: 0.5, ground: '#6f8a5a', gap: 0 }
  ];

  // Архитектурные стили набережных: высоты и палитры (стиль района задаёт styles в D.DISTRICTS)
  D.STYLES = {
    stalin: { h: [18, 32], pal: ['#d8c3a0', '#cdb48c', '#e3d2b4', '#c9b08f', '#d9c9a3', '#e6d8b6', '#bfa27a'] },
    classic: { h: [10, 18], pal: ['#f2e2c4', '#efe2b8', '#f4f0e6', '#e9cfa5', '#f0d2cf', '#d7e3ea'] },
    merchant: { h: [8, 14], pal: ['#f0d58a', '#e8b7a0', '#cfe0c8', '#f3e6c8', '#e6a77f', '#f5c9c9', '#c9d9e6'] },
    brick: { h: [10, 20], pal: ['#a9452f', '#b5523b', '#8e3d2c', '#c96a4f', '#9c4a36'] },
    modern: { h: [26, 46], pal: ['#8fa9c4', '#7d9bb8', '#a2b6ca', '#6f8ba6', '#b9c6d2'] },
    panel: { h: [16, 30], pal: ['#e3e1dc', '#d6d9dc', '#e9e4d8', '#cfd6dc'] },
    sport: { h: [7, 12], pal: ['#e9eef2', '#f4f6f6', '#dfe8e4'] }
  };

  D.findDistrict = function (km) {
    for (let i = D.DISTRICTS.length - 1; i >= 0; i--) if (km >= D.DISTRICTS[i].from) return i;
    return 0;
  };

  D.LANDMARKS = [
    { km: 2.6, kind: 'wtc', x: -55 },
    { km: 5.3, kind: 'whitehouse', x: -50 },
    { km: 8.6, kind: 'mid', x: -64 },
    { km: 10.9, kind: 'rostov', x: -42 },
    { km: 14.6, kind: 'silk', x: -50 },
    { km: 20.0, kind: 'novodevichy', x: -68 },
    { km: 25.6, kind: 'luzhniki', x: -78 },
    { km: 32.8, kind: 'mod', x: -47 },
    { km: 37.4, kind: 'hhs', x: -45 },
    { km: 41.0, kind: 'palace', x: -66 }
  ];
  // Ориентиры на том берегу и на реке (только в 3D)
  D.LANDMARKS_FAR = [
    { km: 6.0, kind: 'ukraina', x: 104 },
    { km: 36.4, kind: 'petr', x: 58 },
    { km: 38.2, kind: 'krasny', x: 96 },
    { km: 40.6, kind: 'domnab', x: 98 }
  ];
  D.BRIDGES = [1.4, 7.4, 11.8, 17.2, 22.6, 27.0, 30.6, 34.6, 38.6, 41.7];
  D.DJ_KM = 24;
  D.BPM = 132; // техно-сет DJ KIM и светомузыка идут в одном темпе
  // Точки поддержки Дасти — рейв со светомузыкой; на главной (24 км, Лужники) играет DJ KIM
  D.RAVE_KM = [11, 24, 33.5];
  D.TRACK_KM = [22.6, 27.0]; // Лужники: беговое покрытие вместо асфальта (между мостами)
  D.KM_MARKS = [5, 10, 15, 20, 25, 30, 35, 40];

  D.SIGNS = ['ДАВАЙ, ДАСТИ!', 'ПЫЛЬНЫЕ ГАНТЕЛИ', 'DUSTY', 'ТЫ УЖЕ КРАСАВЧИК', 'ГЕЛЬ СЪЕЛ?', 'БЕГИ, МЫ В ТЕБЯ ВЕРИМ', 'DUSTY DUMBBELLS', 'ЕЩЁ ЧУТЬ-ЧУТЬ'];

  /* ---------------- Трассы ----------------
     Все данные маршрута выше — московские набережные. D.setRoute(id) подменяет их на данные другой трассы перед забегом, D.R —
     текущая трасса: world — каким строителем рисуется мир (river — world3d.js, forest — world-forest.js), label / many — как
     называются препятствия (сами правила у них общие: тип, размер, прыгается или нет), unlock — подписи «новое на трассе»
     (null — не показывать), truckLen — длина того, кто занимает две полосы. */
  const ROUTE_KEYS = ['DISTRICTS', 'LANDMARKS', 'LANDMARKS_FAR', 'BRIDGES', 'RAVE_KM', 'DJ_KM', 'TRACK_KM'];
  const NOWHERE = [99, 99]; // участка с беговым покрытием нет
  const wood = (id, name, from, to, trees) => Object.assign({ id, name, from, to, styles: [], palette: ['#6b8f4a'], hMin: 0, hMax: 0, trees: 0, ground: '#f0f5fc', gap: 1 }, trees);
  D.ROUTES = {
    moscow: { name: 'Набережные', finish: 'Финиш у Кремля', world: 'river', to: 'до Кремля', truckLen: 6.4 },
    forest: {
      name: 'Зимняя Мещера', place: 'Мещерский парк', finish: 'Финиш у самовара', world: 'forest', to: 'до самовара', truckLen: 3.4, honk: 'moose', snow: true, sway: 1.35, fog: ['#dfebf8', 45, 235], late: '#ffd9d2', sky: ['#4f8fd8', '#a6cdf0', '#f3e9ee'], dusk: ['#6f7fdc', '#f6b9cf', '#ffe2d2'], light: [0.62, 0.7, '#d6e4ff', '#b2bcdc'],
      // доли пород: pine — сосна, birch — берёза, spruce — ель; near — насколько тесно подступает лес
      DISTRICTS: [
        wood('gate', 'Аллея с фонарями', 0, 5, { pine: 0.5, birch: 0.35, spruce: 0.15, near: 0.45, lamps: true }),
        wood('bor', 'Сосновый бор', 5, 12, { pine: 0.88, birch: 0.04, spruce: 0.08, near: 0.8 }),
        wood('birch', 'Берёзы в инее', 12, 17, { pine: 0.06, birch: 0.9, spruce: 0.04, near: 0.85, ground: '#f3f1fd' }),
        wood('pond', 'Каток на пруду', 17, 22, { pine: 0.45, birch: 0.45, spruce: 0.1, near: 0.6, pond: true }),
        wood('ropes', 'Верёвочный парк', 22, 27, { pine: 0.9, birch: 0.05, spruce: 0.05, near: 0.65, ropes: true }),
        wood('ravine', 'Еловый овраг', 27, 33, { pine: 0.12, birch: 0.05, spruce: 0.83, near: 1, ground: '#dde8f6' }),
        wood('dacha', 'Тропа к Переделкину', 33, 38, { pine: 0.6, birch: 0.35, spruce: 0.05, near: 0.6, dacha: true }),
        wood('glade', 'Поляна с самоваром', 38, 42.195, { pine: 0.35, birch: 0.6, spruce: 0.05, near: 0.4, ground: '#fbf7f8', picnic: true })
      ],
      LANDMARKS: [], LANDMARKS_FAR: [], BRIDGES: [9, 19.4, 29.5], RAVE_KM: [11, 24.5, 36], DJ_KM: 24.5, TRACK_KM: NOWHERE,
      label: { puddle: 'СУГРОБ', fanbarrier: 'БРЁВНА', dog: 'ЛИСА', photographer: 'СКАНДИНАВСКАЯ ХОДЬБА', scooter: 'ЛЫЖНИК', rider: 'ВСТРЕЧНЫЙ ЛЫЖНИК', truck: 'ЛОСЬ', volunteer: 'РЫБАК' },
      many: { puddle: 'сугробы', fanbarrier: 'брёвна', dog: 'лисы', photographer: 'ходоки с палками', scooter: 'лыжники', rider: 'встречные лыжники', truck: 'лось', volunteer: 'рыбаки' },
      unlock: {
        u2: ['НОВОЕ НА ТРОПЕ', 'рыбаки с бурами — их не перепрыгнуть'], u5: ['НОВОЕ НА ТРОПЕ', 'лисы носятся через всю тропу'], u8: ['ЛЫЖНЮ!', 'лыжники петляют по всем полосам'],
        u12: ['ВСТРЕЧНАЯ ЛЫЖНЯ', 'лыжники летят прямо на тебя'], u15: ['ТИХО, ЛОСЬ', 'он с лосёнком и займёт две полосы'], u18: ['ВНИМАНИЕ', 'рыбаки шагают вбок — ищут, где клюёт'],
        u26: ['ОСТОРОЖНО', 'лисы теперь бегают парами'], wall2: ['СТЕНА ПРОЙДЕНА', 'теперь терпеть до самовара'], r0: ['ДАСТИ НА ТРОПЕ', 'рейв в лесу — слышишь бит?'], u22: null,
        u23: ['ТОЧКА ДАСТИ', 'танцуем между соснами'], u39: ['ПАХНЕТ САМОВАРОМ', 'финиш близко']
      },
      shotHint: 'шоты висят над брёвнами — хватай в прыжке',
      text: {
        orbit: 'Мещерский → Каток → Еловый овраг → Самовар → 42,195 км →',
        goal: 'Марафон по зимнему лесу Мещерского парка. Все на лыжах, ты в шортах. Обгоняй своих, вовремя ешь гели и пей, и финишируй у самовара с лучшим временем.',
        jump: 'тап в любом месте экрана — через сугробы, брёвна и лис. Рыбака, лыжника и ходока с палками — только обежать',
        runT: 'Лисы и лыжники', run: 'носятся через всю тропу туда и обратно. Уходи туда, откуда они уже ушли. С 12 км лыжники летят и навстречу. Лось с лосёнком занимает две полосы. После 18 км рыбак может шагнуть вбок',
        speed: 'чем ближе к самовару, тем быстрее всё летит навстречу и тем чаще препятствия'
      }
    }
  };
  // Бостон: настоящие города трассы по порядку (километры переведены из миль, источник — путеводитель организаторов); вид — художественный.
  // homes — доли домов: col — белый дощатый, vict — с террасой, deck — трёхэтажный с балконами, shop — кирпич с витриной, brown — рядовой с эркером
  const town = (id, name, from, to, o) => Object.assign({ id, name, from, to, styles: [], palette: ['#7da453'], hMin: 0, hMax: 0, trees: 0, ground: '#86b558', gap: 1, homes: { col: 1 }, tree: 1, bloom: 0.1 }, o);
  D.ROUTES.boston = {
    name: 'Бостон', place: 'Хопкинтон — Бойлстон-стрит', finish: 'Финиш на Бойлстон', world: 'boston', to: 'до Бойлстон-стрит', truckLen: 6.4, honk: 'honk', sway: 1.1,
    fog: ['#dcecf8', 70, 270], late: '#ffd9c0', sky: ['#2f86e6', '#8cc8f4', '#e4f2fb'], dusk: ['#5a6fe0', '#ffb3b8', '#ffe0c0'],
    DISTRICTS: [
      town('hopkinton', 'Хопкинтон', 0, 3, { homes: { col: 0.8, vict: 0.2 }, tree: 1.2, stone: true, church: 1.1 }),
      town('ashland', 'Эшленд', 3, 7.7, { homes: { col: 0.55, vict: 0.45 }, tree: 1.6, ground: '#7eae52', poles: true, rail: true, clock: 5.4 }),
      town('framingham', 'Фрамингем', 7.7, 11.7, { homes: { deck: 0.4, shop: 0.45, vict: 0.15 }, tree: 0.6, ground: '#94b06a', poles: true, rail: true, station: 9.6 }),
      town('natick', 'Нейтик', 11.7, 18.5, { homes: { col: 0.35, vict: 0.3, shop: 0.35 }, tree: 1.1, lake: [13.2, 16.4], santa: 14.4 }),
      town('wellesley', 'Уэллсли', 18.5, 25.5, { homes: { col: 0.5, vict: 0.5 }, tree: 1.5, bloom: 0.3, ground: '#7fb556', scream: [19.6, 21.4], college: 20.2 }),
      town('newton', 'Ньютонские холмы', 25.5, 34.5, { homes: { col: 0.4, vict: 0.6 }, tree: 1.4, bloom: 0.25, ground: '#84b45a', fire: 27.3, statue: 30.9, heart: [32.2, 33.7], tower: 34.1 }),
      town('brookline', 'Бруклайн', 34.5, 39.7, { homes: { brown: 0.75, shop: 0.25 }, tree: 0.7, bloom: 0.35, ground: '#b9b3ab', paved: true, tram: true, corner: 38.4 }),
      town('boston', 'Бостон, последняя миля', 39.7, 42.195, { homes: { brown: 0.55, shop: 0.45 }, tree: 0.6, bloom: 0.6, ground: '#bcb4ac', paved: true, city: true, sign: 40.5, under: 41.2 })
    ],
    LANDMARKS: [], LANDMARKS_FAR: [], BRIDGES: [], RAVE_KM: [8.8, 24.2, 36.4], DJ_KM: 24.2, TRACK_KM: NOWHERE,
    label: { puddle: 'ЯМА', fanbarrier: 'БАРЬЕР', dog: 'ИНДЕЙКА', photographer: 'ПОЦЕЛУЙ', scooter: 'МОТОЦИКЛИСТ', rider: 'ПОЛИЦИЯ НА МОТО', truck: 'АМФИБИЯ', volunteer: 'ПОЛИЦЕЙСКИЙ' },
    many: { puddle: 'ямы', fanbarrier: 'барьеры', dog: 'индейки', photographer: 'поцелуи', scooter: 'мотоциклисты', rider: 'полиция на мотоциклах', truck: 'амфибия', volunteer: 'полицейские' },
    unlock: {
      u2: ['НОВОЕ НА ТРАССЕ', 'полицейские с пончиком. Не перепрыгнуть'], u5: ['ДИКИЕ ИНДЕЙКИ', 'они тут правда ходят по улицам'], u8: ['РЁВ МОТОРОВ', 'мотоциклисты петляют по всем полосам'],
      u12: ['ПОЛИЦИЯ ВСТРЕЧНЫМ КУРСОМ', 'мигалки летят прямо на тебя'], u15: ['ТУРИСТЫ ПРИЕХАЛИ', 'амфибия займёт две полосы и оставит лужи'], u18: ['ВНИМАНИЕ', 'полицейские шагают вбок, за пончиком'],
      u26: ['ОСТОРОЖНО', 'индейки теперь ходят парами'], wall2: ['СЕРДЦЕ ЦЕЛО', 'холмы позади, дальше вниз'], r0: ['ДАСТИ В АМЕРИКЕ', 'рейв у вокзала, виза не нужна'], u22: null,
      u23: ['ТОЧКА ДАСТИ', 'Уэллсли такого не слышал'], u39: ['ОДНА МИЛЯ', 'вывеска врёт: ещё не финиш']
    },
    shotHint: 'шоты висят над барьерами, хватай в прыжке',
    text: {
      orbit: 'Хопкинтон → Уэллсли → Ньютон → Бойлстон → 42,195 км →',
      goal: 'Из Хопкинтона в Бостон, через коридор криков и холм разбитых сердец. Квалификация не нужна, холмы бесплатно. Обгоняй своих, вовремя ешь гели и пей.',
      jump: 'тап в любом месте экрана — через ямы, барьеры и индеек. Полицейского, мотоциклиста и девушку с поцелуем — только обежать',
      runT: 'Индейки и мотоциклисты', run: 'носятся через всю дорогу туда и обратно. Уходи туда, откуда они уже ушли. С 12 км полиция летит и навстречу. Амфибия занимает две полосы. После 18 км полицейский может шагнуть вбок',
      speed: 'чем ближе к Бойлстон-стрит, тем быстрее всё летит навстречу и тем чаще препятствия'
    }
  };
  // Садовое кольцо ночью: по часовой стрелке от Маяковской, дорога всё время уходит вправо, рядом вечная пробка.
  // homes — доли домов: stal — сталинский, doh — доходный с эркером, osob — особняк с колоннами, glass — стеклянный офис
  const ring = (id, name, from, to, o) => Object.assign({ id, name, from, to, styles: [], palette: ['#5a4a7a'], hMin: 0, hMax: 0, trees: 0, ground: '#6c6e78', gap: 1, lamps: true, homes: { stal: 0.6, doh: 0.4 } }, o);
  D.ROUTES.sadovoe = {
    name: 'Садовое кольцо', place: 'ночная Москва', finish: 'Финиш на Маяковской', world: 'sadovoe', to: 'обратно на Маяковскую', truckLen: 6.4, honk: 'honk', sway: 0.45, curve: 0.75,
    fog: ['#3f5486', 60, 270], late: '#22305c', sky: ['#0f1d52', '#2f5494', '#f2a070'], dusk: ['#060b22', '#101c44', '#33487c'], sun: '#ffe2bc', light: [0.62, 0.74, '#c6d2ee', '#a08674'],
    signs: ['ПЕРЕКРЫЛИ ГОРОД РАДИ ЭТОГО?', 'Я ИЗ-ЗА ВАС ОПОЗДАЛ', 'НА МЕТРО БЫСТРЕЕ', 'DUSTY', 'ДАВАЙ, ДАСТИ!', 'ЭТО КРУГ. ТЫ В КУРСЕ?', 'МАШИНУ ПЕРЕСТАВЬ', 'ПЫЛЬНЫЕ ГАНТЕЛИ'],
    DISTRICTS: [
      ring('triumf', 'Маяковская', 0, 4, { homes: { stal: 0.75, doh: 0.25 }, garland: true }),
      ring('samoteka', 'Садовая-Самотёчная', 4, 9, { homes: { doh: 0.6, stal: 0.4 }, clock: 6.4, over: 8.4 }),
      ring('sukharevka', 'Сухаревская', 9, 14, { homes: { doh: 0.5, osob: 0.3, stal: 0.2 }, hospital: 11.6, garland: true }),
      ring('gates', 'Красные Ворота', 14, 18.5, { homes: { stal: 0.7, doh: 0.3 }, tower: 17, shell: 15.6 }),
      ring('kursk', 'Земляной Вал', 18.5, 23.5, { homes: { stal: 0.5, glass: 0.25, doh: 0.25 }, station: 20.8 }),
      ring('krasnohol', 'Краснохолмский мост', 23.5, 28, { homes: { doh: 0.6, stal: 0.4 }, bridge: [24.8, 27.2] }),
      ring('paveletskaya', 'Павелецкая', 28, 32.5, { homes: { glass: 0.65, stal: 0.35 }, vokzal: 30.2 }),
      ring('krymsky', 'Крымский мост', 32.5, 36.5, { homes: { stal: 1 }, bridge: [33.3, 36], chains: true }),
      ring('smolenskaya', 'Смоленская', 36.5, 39.6, { homes: { stal: 0.65, glass: 0.35 }, tower: 37.9, tunnel: 39.3, garland: true }),
      ring('finish', 'Триумфальная площадь', 39.6, 42.195, { homes: { stal: 0.7, osob: 0.3 }, dome: 40.3, tower: 41, garland: true })
    ],
    LANDMARKS: [], LANDMARKS_FAR: [], BRIDGES: [], RAVE_KM: [9.8, 23, 38.6], DJ_KM: 23, TRACK_KM: NOWHERE,
    label: { puddle: 'РАСКОПКИ', fanbarrier: 'ПЛИТКА', dog: 'ГОЛУБИ', photographer: 'ЛИСТОВКА', scooter: 'КУРЬЕР', rider: 'МОНОКОЛЕСО', truck: 'ЭВАКУАТОР', volunteer: 'МУЖИК В ТЕЛЕФОНЕ' },
    many: { puddle: 'раскопки', fanbarrier: 'плитка', dog: 'голуби', photographer: 'листовки', scooter: 'курьеры', rider: 'моноколёса', truck: 'эвакуатор', volunteer: 'мужики в телефоне' },
    unlock: {
      u2: ['НОВОЕ НА КОЛЬЦЕ', 'мужик в телефоне. Он тебя не видит'], u5: ['ГОЛУБИ', 'центр города принадлежит им'], u8: ['ВАШ ЗАКАЗ В ПУТИ', 'курьеры петляют по всем полосам'],
      u12: ['МОНОКОЛЁСА', 'летят навстречу и гордятся этим'], u15: ['ЭВАКУАТОР', 'забирает всё, что стоит. Не стой'], u18: ['ВНИМАНИЕ', 'мужик в телефоне пошёл. Куда, сам не знает'],
      u26: ['ОСТОРОЖНО', 'голуби теперь ходят стаями'], wall2: ['СТЕНА ПРОЙДЕНА', 'зато без пробок'], r0: ['ДАСТИ НА КОЛЬЦЕ', 'рейв у Самотёки, соседи против'], u22: null,
      u23: ['ТОЧКА ДАСТИ', 'таксисты тоже танцуют'], u39: ['ПОЧТИ КРУГ', 'сейчас прибежишь туда, где стартовал']
    },
    shotHint: 'шоты висят над плиткой, хватай в прыжке',
    text: {
      orbit: 'Маяковская → Курский → Крымский мост → Маяковская → 42,195 км →',
      goal: '42 километра, чтобы вернуться туда, откуда начал. Ночь, огни и пробка десять баллов: ты единственный, кто едет. Обгоняй своих, вовремя ешь гели и пей.',
      jump: 'тап в любом месте экрана — через раскопки, плитку и голубей. Мужика в телефоне, курьера и шаурму с листовками — только обежать',
      runT: 'Голуби и курьеры', run: 'носятся через всю дорогу туда и обратно. Уходи туда, откуда они уже ушли. С 12 км моноколёса летят и навстречу. Эвакуатор занимает две полосы. После 18 км мужик в телефоне может шагнуть вбок',
      speed: 'чем ближе к Маяковской, тем быстрее всё летит навстречу и тем чаще препятствия'
    }
  };
  // Воробьёвы горы: осенний ясный день (решение заказчика, 27.12.2026). Бежим вверх по реке: река справа, парк слева, в конце подъём и МГУ.
  const bank = (id, name, from, to, o) => Object.assign({ id, name, from, to, styles: [], palette: ['#d8a03a'], hMin: 0, hMax: 0, trees: 0, ground: '#a9b04e', gap: 1, river: true, wood: 0.5, hill: 0 }, o);
  D.ROUTES.gory = {
    name: 'Воробьёвы горы', place: 'Храм Христа Спасителя — МГУ', finish: 'Финиш у МГУ', world: 'gory', to: 'до МГУ, всё в гору', truckLen: 6.4, honk: 'honk', sway: 1,
    fog: ['#d3e8f8', 80, 290], late: '#f4e6cc', sky: ['#1668dc', '#62b2f2', '#d6ecfb'], dusk: ['#2a72dc', '#8cc4f0', '#ffe8c0'], sun: '#fff0cc', light: [0.95, 0.64, '#dcebff', '#a89a92'],
    signs: ['ГОРЬКО!', 'НА ГОРУ? САМ ВИНОВАТ', 'КАНАТКА ДЛЯ СЛАБАКОВ', 'DUSTY', 'ДЫШИ, ТУТ КРАСИВО', 'Я ПРОСТО ГУЛЯЛА', 'ДАВАЙ, ДАСТИ!', 'ПЫЛЬНЫЕ ГАНТЕЛИ'],
    DISTRICTS: [
      bank('khram', 'Храм Христа Спасителя', 0, 3.5, { wood: 0.3, khram: 1.75, patr: 2.95 }),
      bank('krymskaya', 'Крымская набережная', 3.5, 8, { wood: 0.35, waves: true, krym: 7.6 }),
      bank('gorky', 'Парк Горького', 8, 15, { wood: 0.5, arch: 9.3, pond: [11.4, 13.4], park: true }),
      bank('neskuchny', 'Нескучный сад', 15, 20, { wood: 1.25, hill: 0.16, glass: 16, rotunda: 17.8, ground: '#b89a40' }),
      bank('andreevskaya', 'Андреевская набережная', 20, 24, { wood: 0.8, hill: 0.22, ttk: 20.7, monastery: 22.2, brains: 23.2 }),
      bank('gory', 'Воробьёвы горы', 24, 31, { wood: 1.2, hill: 0.5, metro: 25.9, cable: 27.9, jump: 29.4, ground: '#b89640' }),
      bank('climb', 'Подъём к смотровой', 31, 35, { river: false, wood: 1.35, hill: 0.4, ground: '#b08c3c' }),
      bank('view', 'Смотровая площадка', 35, 38, { river: false, view: true, wood: 0.5, stalls: true, ground: '#b4a45a' }),
      bank('mgu', 'Аллея МГУ', 38, 42.195, { river: false, wood: 0.35, alley: true, ground: '#8fb04e' })
    ],
    LANDMARKS: [], LANDMARKS_FAR: [], BRIDGES: [], RAVE_KM: [10.4, 24.7, 33.2], DJ_KM: 24.7, TRACK_KM: NOWHERE,
    label: { puddle: 'КУЧА ЛИСТЬЕВ', fanbarrier: 'САМОКАТЫ НАВАЛОМ', dog: 'КОРГИ', photographer: 'НЕВЕСТА', scooter: 'РОЛЛЕР', rider: 'ВЕЛОСИПЕДИСТ', truck: 'ПАРОВОЗИК', volunteer: 'ТАНЦОР' },
    many: { puddle: 'кучи листьев', fanbarrier: 'самокаты', dog: 'корги', photographer: 'невесты', scooter: 'роллеры', rider: 'велосипедисты', truck: 'паровозик', volunteer: 'танцоры' },
    unlock: {
      u2: ['НОВОЕ НА НАБЕРЕЖНОЙ', 'танцоры. Их не перепрыгнуть, но можно позавидовать'], u5: ['КОРГИ', 'поводок длинный, хозяин в телефоне'], u8: ['РОЛЛЕРЫ', 'катаются по всем полосам, тормозить не умеют'],
      u12: ['ВЕЛОСИПЕДИСТЫ', 'летят навстречу, у них сегментик'], u15: ['ПАРОВОЗИК', 'экскурсия займёт две полосы'], u18: ['ВНИМАНИЕ', 'танцоры шагают вбок, это такая связка'],
      u26: ['ОСТОРОЖНО', 'корги теперь ходят парами'], wall2: ['СТЕНА ПРОЙДЕНА', 'теперь просто в гору'], r0: ['ДАСТИ В ПАРКЕ', 'рейв у фонтана, лебеди не против'], u22: null,
      u23: ['ТОЧКА ДАСТИ', 'танцуем под Андреевским мостом'], u39: ['УЖЕ ВИДНО МГУ', 'оно не приближается, это нормально']
    },
    shotHint: 'шоты висят над самокатами, хватай в прыжке',
    text: {
      orbit: 'Храм → Парк Горького → Нескучный → Воробьёвы → МГУ → 42,195 км →',
      goal: 'От Храма Христа Спасителя до МГУ вдоль реки. Осень, солнце, красота, а в конце гора. Обгоняй своих, вовремя ешь гели и пей.',
      jump: 'тап в любом месте экрана — через листья, самокаты и корги. Танцора, роллера и невесту — только обежать',
      runT: 'Корги и роллеры', run: 'носятся через всю набережную туда и обратно. Уходи туда, откуда они уже ушли. С 12 км велосипедисты летят и навстречу. Паровозик занимает две полосы. После 18 км танцор может шагнуть вбок',
      speed: 'чем ближе к МГУ, тем быстрее всё летит навстречу и тем чаще препятствия'
    }
  };
  // Луна: секретный шестой забег (пасхалка за первое место в Бостоне, 27.12.2026). Притяжение слабее: прыжок выше и вдвое дольше,
  // поэтому ряды реже (rowT), а перепрыгнуть можно и того, кого на Земле только обежать. Всё вымышленное, названия морей — почти настоящие
  const sea = (id, name, from, to, o) => Object.assign({ id, name, from, to, styles: [], palette: ['#b8b2c4'], hMin: 0, hMax: 0, trees: 0, ground: '#a9a7a6', gap: 1, rocks: 0.5, craters: 0.6 }, o);
  D.ROUTES.moon = {
    name: 'Луна', place: 'Море Спокойствия — База Дасти', finish: 'Финиш на базе Дасти', world: 'moon', to: 'до базы', truckLen: 5.6, honk: 'honk', sway: 1.1,
    jumpV: 9.4, gravity: 16, reach: 3.2, rowT: 1.45, moon: true,
    fog: ['#0e1119', 70, 300], late: '#141826', sky: ['#030408', '#070912', '#151a26'], dusk: ['#030408', '#080a14', '#1c2438'], sun: '#fff8ea', light: [1.16, 0.46, '#c2cee4', '#625e64'],
    signs: ['ЗЕМЛЯНЕ, ДЫШИТЕ', 'А ДОМА ДОЖДЬ', 'DUSTY', 'НИКАКОГО ВЕТРА', 'СЫР ПОСЛЕ ФИНИША', 'ТЯНИ НОСОК, ТУТ ЛЕГКО', 'ПЫЛЬНЫЕ ГАНТЕЛИ', 'МАМА, Я НА ЛУНЕ'],
    DISTRICTS: [
      sea('calm', 'Море Спокойствия', 0, 6, { rocks: 0.35, craters: 0.5, lander: 2.2 }),
      sea('breath', 'Кратер Одышки', 6, 12, { rocks: 0.9, craters: 1, big: 8.4, ground: '#98969a' }),
      sea('dacha', 'Дачи селенитов', 12, 18, { rocks: 0.25, craters: 0.3, dacha: true, ground: '#b4b0aa' }),
      sea('park', 'Парковка луноходов', 18, 23, { rocks: 0.2, craters: 0.35, rovers: true, ground: '#a8a7ac' }),
      sea('dark', 'Обратная сторона', 23, 29.5, { rocks: 0.6, craters: 0.5, glow: true, ground: '#6c7290' }),
      sea('cheese', 'Сырный карьер', 29.5, 35, { rocks: 0.15, craters: 0.2, cheese: true, ground: '#e0b858' }),
      sea('storm', 'Океан Жалоб', 35, 39, { rocks: 1, craters: 0.9, ground: '#918f98' }),
      sea('base', 'База Дасти', 39, 42.195, { rocks: 0.1, craters: 0.15, base: true, ground: '#b6b4b6' })
    ],
    LANDMARKS: [], LANDMARKS_FAR: [], BRIDGES: [], RAVE_KM: [10, 25.4, 40.4], DJ_KM: 25.4, TRACK_KM: NOWHERE,
    label: { puddle: 'КРАТЕР', fanbarrier: 'КАМЕНЬ', dog: 'СТРЕЛКА', photographer: 'ТУРИСТ С ЗЕМЛИ', scooter: 'СЕЛЕНИТ НА ТАРЕЛКЕ', rider: 'ЛУНОХОД', truck: 'СЫРОВОЗ', volunteer: 'КОСМОНАВТ' },
    many: { puddle: 'кратеры', fanbarrier: 'камни', dog: 'Стрелки', photographer: 'туристы', scooter: 'тарелки', rider: 'луноходы', truck: 'сыровоз', volunteer: 'космонавты' },
    unlock: {
      u2: ['ПРЫГАЙ СМЕЛЕЕ', 'тут всё легче в шесть раз, даже ты'], u5: ['СТРЕЛКА', 'в шлеме и без поводка'], u8: ['СЕЛЕНИТЫ', 'катаются на тарелках, прав ни у кого нет'],
      u12: ['ЛУНОХОДЫ', 'едут навстречу, управляют ими с Земли'], u15: ['СЫРОВОЗ', 'займёт две полосы, пахнет ужином'], u18: ['ВНИМАНИЕ', 'космонавты шагают вбок, это у них флаг улетает'],
      u26: ['БЕЛКА И СТРЕЛКА', 'теперь бегают вдвоём'], wall2: ['СТЕНА ПРОЙДЕНА', 'на Луне она ниже'], r0: ['ДАСТИ В КРАТЕРЕ', 'музыки не слышно, вакуум. Но мы играем'], u22: null,
      u23: ['ОБРАТНАЯ СТОРОНА', 'с Земли тебя теперь не видно'], u39: ['ВИДНО БАЗУ', 'там купол, воздух и сыр']
    },
    shotHint: 'шоты висят над камнями, хватай в прыжке',
    text: {
      orbit: 'Море Спокойствия → Обратная сторона → База Дасти → 42,195 км →',
      goal: 'Марафон по Луне. Прыжки высокие, болельщики зелёные, Земля наверху. Обгоняй своих, ешь гели и пей.',
      jump: 'тап в любом месте экрана. На Луне прыжок такой, что перелетишь и космонавта, и луноход. Сыровоз только обежать',
      runT: 'Стрелка и селениты', run: 'носятся через всю дорогу туда и обратно. С 12 км луноходы едут и навстречу. Сыровоз занимает две полосы. После 18 км космонавт может шагнуть вбок',
      speed: 'чем ближе к базе, тем быстрее всё летит навстречу'
    }
  };
  for (const k of ROUTE_KEYS) D.ROUTES.moscow[k] = D[k];
  D.setRoute = function (id) {
    const R = D.ROUTES[id] || D.ROUTES.moscow; D.R = R; R.id = D.ROUTES[id] ? id : 'moscow';
    for (const k of ROUTE_KEYS) D[k] = R[k];
    if (D.TRUCK) D.TRUCK.len = R.truckLen;
    return R.id;
  };
  D.setRoute('moscow');

  /* ---------------- Участники ---------------- */

  // Демонстрационный список: вымышленные прозвища, НЕ реальные пользователи и НЕ рейтинг.
  D.demoParticipants = function () {
    const adj = ['Бодрый', 'Быстрый', 'Лёгкий', 'Упрямый', 'Утренний', 'Ночной', 'Пыльный', 'Розовый', 'Салатовый', 'Весёлый', 'Тихий', 'Звонкий'];
    const noun = ['Кроссовок', 'Гель', 'Лонг', 'Темп', 'Пейсер', 'Финишер', 'Каденс', 'Банан', 'Шнурок', 'Километр'];
    const out = [];
    for (let i = 0; i < 100; i++) {
      const a = adj[(i * 7) % adj.length];
      const n = noun[(i * 3 + Math.floor(i / adj.length)) % noun.length];
      out.push({ id: 'demo-' + String(i + 1).padStart(3, '0'), name: a + ' ' + n, count: null });
    }
    // уникальность имён
    const seen = new Map();
    out.forEach((p) => {
      const k = p.name; const c = (seen.get(k) || 0) + 1; seen.set(k, c);
      if (c > 1) p.name = p.name + ' ' + c;
    });
    return out;
  };

  /* Звёзды бега — известные бегуны России по открытым источникам (новости ВФЛА-стартов, Казанский и Московский марафоны,
     чемпионат России 2026). Подписи — только подтверждённые факты. kind: sprint / mid / long.
     Решение заказчика (09.12.2026): звёзды — лидеры забега, бегут идеально и входят в место. Их время игра по-прежнему
     нигде не показывает (результатов за реальных людей не придумываем) — только кто впереди, кто позади. */
  // секунды игры до финиша (× 60 = время марафона). Идеальный герой — каденс 200 без единого замедления и все бустеры —
  // бежит ~2:09:30…2:10; тот же чистый бег на 200 без бустеров — 2:13:06. Звёзды идут в этом коридоре: 2:10:00–2:13:00,
  // то есть герой видит их рядом, только пока бежит без ошибок. В итоговом зачёте у звёзд, как у идеального героя,
  // учтены и бонусы за ништяки (STAR_BONUS, секунды марафона): их итог — 2:04:47–2:07:47. С 27.12.2026 чистого забега для первого места
  // мало (заказчик: «все за две-три попытки приходят первыми»): чистый бег даёт 2:04:40–2:06:00, и лидера обходит тот, кто
  // ещё и хватал шоты над барьерами, вовремя их пил и собирал ништяки. Замер — `node test/balance.js`.
  D.STARS_T = [130, 133];
  /* Пять забегов (заказчик, 27.12.2026): от простого, где первыми приходят 90 %, до самого сложного, где первым станет 1 %.
     Дальше пускает тройка лидеров. hard — «градус» трассы (частота рядов, скорость собак и самокатов), ramp — насколько мир
     медленнее на старте и быстрее у финиша, ref — опорное время клуба (секунды игры: сильнейший клубный ≈ на этом темпе),
     stars — сколько звёзд бежит, lead и gap — итог первой звезды и разброс остальных (секунды марафона), mult — множитель очков.
     Кипчоге выходит только на пятый. Подбор — `node test/stages.js`. */
  // route — трасса забега: от лёгкой к сложной (решение заказчика, 28.12.2026)
  D.STAGES = [
    { name: 'Ходоки', route: 'forest', sub: 'первый марафон', hard: -6, ramp: 0.92, ref: 130, stars: 0, lead: 0, gap: 0, mult: 1 },
    { name: 'Доронин стайл', route: 'moscow', sub: 'уже бежим, а не идём', hard: -2, ramp: 0.86, ref: 139, stars: 3, lead: 7600, gap: 240, mult: 2 },
    { name: 'Занимаюсь с тренером', route: 'sadovoe', sub: 'план, гели, темп', hard: 1, ramp: 0.8, ref: 139, stars: 8, lead: 7570, gap: 240, mult: 3 },
    { name: 'Марафон из трёх — легко', route: 'gory', sub: 'на старте звёзды бега', hard: 3.5, ramp: 0.75, ref: 139, stars: 15, lead: 7525, gap: 200, mult: 5 },
    { name: 'Беговые боги', route: 'boston', sub: 'все звёзды и Кипчоге', hard: 6, ramp: 0.7, ref: 139, stars: 21, lead: 7498, gap: 180, mult: 8 }
  ];
  // Секретный шестой: открывается первым местом в Бостоне (пасхалка, 27.12.2026). Нигде в игре заранее не упоминается.
  // Очков не даёт (mult 0): в недельной таблице все в равных условиях
  D.SECRET = { name: 'Дасти на Луне', route: 'moon', sub: 'секретный забег', hard: 3, ramp: 0.88, ref: 124, stars: 0, lead: 0, gap: 0, mult: 0, secret: true };
  D.stageOf = (level) => (level === D.STAGES.length + 1 ? D.SECRET : D.STAGES[level - 1]);
  D.STAR_BONUS = 313;
  /* Клуб растянут по всей трассе — от новичков до почти звёзд (решение заказчика, 10.12.2026: «скучно, когда всех
     обогнал в начале и бежишь один»). У каждого свой темп — доля CLUB_PACE от темпа «опорного» игрока, который бежит
     трассу за CLUB_REF_T секунд игры (2:19 — хороший забег с парой ошибок), — и своя фора: она подобрана так, что опорный
     игрок догоняет участников по одному через всю дистанцию — сперва новичков, под самый финиш сильнейших. Кто бежит
     быстрее опорного, расправляется с клубом раньше и дальше гонится за звёздами; кто медленнее — сильнейших не достанет.
     Время участника в зачёте — когда он сам пересёк финиш: от ~2:19 у сильнейших до ~4:50 у новичков.
     Темпы намеренно заметно ниже опорного (48–76 %): так в кадре одновременно два-три десятка человек, а не вся сотня,
     и обгоны растянуты по дистанции у игроков любого уровня (проверено расчётом для 2:10…3:10). */
  D.CLUB_REF_T = 139;
  // На трассу выходит не весь список: если участников больше, каждый старт — случайные CLUB_FIELD из всех
  // (решение заказчика, 10.12.2026: 120 из ~150 — в каждом забеге новый состав)
  D.CLUB_FIELD = 120;
  D.CLUB_PACE = [0.48, 0.76];
  D.STARS = [
    { name: 'Николай Грудковский', female: false, kind: 'sprint', tag: 'чемпион России на 100 м, 2026' },
    { name: 'Юлия Караваева', female: true, kind: 'sprint', tag: 'чемпионка России на 100 м, 2026' },
    { name: 'Вера Филатова', female: true, kind: 'sprint', tag: 'чемпионка России на 200 м, 2026' },
    { name: 'Константин Крылов', female: false, kind: 'sprint', tag: 'один из сильнейших спринтеров России' },
    { name: 'Виктория Максимова', female: true, kind: 'sprint', tag: 'призёр чемпионата России на 100 и 200 м, 2026' },
    { name: 'Дарья Осипова', female: true, kind: 'sprint', tag: 'бронза чемпионата России на 100 м, 2026' },
    { name: 'Алексей Данилов', female: false, kind: 'sprint', tag: 'чемпион России на 400 м, 2026' },
    { name: 'Кирилл Анисимов', female: false, kind: 'mid', tag: 'чемпион России на 800 м, 2026' },
    { name: 'Егор Лимонов', female: false, kind: 'mid', tag: 'чемпион России на 1500 м, 2026' },
    { name: 'Сергей Дубровский', female: false, kind: 'mid', tag: 'призёр чемпионата России на 800 и 1500 м, 2026' },
    { name: 'Лилия Мендаева', female: true, kind: 'mid', tag: 'чемпионка России в помещении на 1500 и 3000 м' },
    { name: 'Ольга Вовк', female: true, kind: 'mid', tag: 'стайер, 5000 м' },
    { name: 'Светлана Аплачкина', female: true, kind: 'mid', tag: 'рекорд России на 10 км по шоссе' },
    { name: 'Сергей Шаров', female: false, kind: 'mid', tag: 'победитель Казанского марафона на 10 км' },
    { name: 'Луиза Дмитриева', female: true, kind: 'long', tag: 'победительница Московского марафона 2023' },
    { name: 'Искандер Ядгаров', female: false, kind: 'long', tag: 'победитель Московского марафона' },
    { name: 'Степан Киселёв', female: false, kind: 'long', tag: 'победитель Московского и Казанского марафонов' },
    { name: 'Ринас Ахмадеев', female: false, kind: 'long', tag: 'призёр Московского полумарафона 2026' },
    { name: 'Дмитрий Неделин', female: false, kind: 'long', tag: 'чемпион России по марафону 2025' },
    { name: 'Владимир Никитин', female: false, kind: 'long', tag: 'рекордсмен России в марафоне' },
    // добавлен по просьбе заказчика (10.12.2026); skin, hair — внешность звезды, если случайная не подходит
    { name: 'Элиуд Кипчоге', female: false, kind: 'long', tag: 'двукратный олимпийский чемпион в марафоне', skin: '#70482f', hair: '#1c1c1c' }
  ];

  /* Подпись над бегуном — только фамилия (решение заказчика, 10.12.2026): короче, не закрывает дорогу. Имя в списке —
     «Имя Фамилия», фамилия — последнее слово. Однофамильцам добавляем инициал («Д. Ковальчук»), а если и он совпал или
     фамилия короче трёх букв («Леонид Ш.»), — имя целиком. Полное имя остаётся в итогах и сообщениях. */
  D.surnameLabels = function (names) {
    const sur = names.map((n) => { const w = String(n).trim().split(/\s+/), s = w[w.length - 1]; return w.length > 1 && s.replace(/[^A-Za-zА-Яа-яЁё]/g, '').length >= 3 ? s : null; });
    const count = (arr) => arr.reduce((q, s) => { if (s) q[s] = (q[s] || 0) + 1; return q; }, {});
    const c1 = count(sur), ini = names.map((n, i) => (sur[i] && c1[sur[i]] > 1 ? String(n).trim()[0] + '. ' + sur[i] : sur[i])), c2 = count(ini);
    return names.map((n, i) => (!ini[i] || c2[ini[i]] > 1 ? String(n).trim() : ini[i]));
  };

  const normClub = (s) => String(s == null ? '' : s)
    .toLowerCase().replace(/ё/g, 'е').replace(/[«»"'“”„]/g, ' ')
    .replace(/[\s\u00a0]+/g, ' ').trim();
  // Согласованные варианты: «Пыльные Гантели», «Dusty Dumbbells», «Dusty Dumbbells Anonymous Running Club» в любом регистре и с лишними пробелами.
  D.isDustyClub = function (club) {
    const c = normClub(club);
    return c.includes('пыльные гантели') || c.includes('dusty dumbbells');
  };

  const TRUE_SET = new Set(['1', 'true', 'yes', 'y', 'да', '+', 'attended', 'посетил', 'посетила', 'был', 'была', 'пришел', 'пришла']);
  const isTrue = (v) => v === true || v === 1 || TRUE_SET.has(String(v == null ? '' : v).trim().toLowerCase().replace(/ё/g, 'е'));

  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, '');
    const firstLine = text.split(/\r?\n/)[0] || '';
    const counts = { ',': 0, ';': 0, '\t': 0 };
    for (const ch of firstLine) if (ch in counts) counts[ch]++;
    const sep = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    const rows = []; let row = []; let cell = ''; let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some((c) => c.trim() !== '')) rows.push(row);
        row = [];
      } else cell += ch;
    }
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
    if (!rows.length) return [];
    const head = rows[0].map((h) => h.trim().toLowerCase());
    return rows.slice(1).map((r) => { const o = {}; head.forEach((h, i) => { o[h] = r[i] != null ? r[i].trim() : ''; }); return o; });
  }

  const pick = (o, keys) => { for (const k of keys) if (o[k] != null && String(o[k]).trim() !== '') return o[k]; return null; };
  const KEY = {
    id: ['id', 'user_id', 'userid', 'uid', 'участник_id'],
    name: ['name', 'display_name', 'имя', 'nickname', 'ник'],
    club: ['club', 'клуб', 'club_name'],
    count: ['long_runs_attended', 'longs_attended', 'attended_count', 'long_runs', 'посещения'],
    event: ['event_id', 'eventid', 'run_id', 'long_id'],
    attended: ['attended', 'is_attended', 'посетил', 'status']
  };

  const cleanName = (s, id) => {
    const n = String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim();
    const v = n || ('Участник #' + id);
    return v.length > 24 ? v.slice(0, 23) + '…' : v;
  };
  const cmpId = (a, b) => {
    const na = Number(a), nb = Number(b);
    if (String(a).trim() !== '' && String(b).trim() !== '' && Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
  };

  /**
   * Импорт CSV/JSON → топ-N участников клуба «Пыльные Гантели» по числу посещённых лонгов.
   * Возвращает { participants:[{id,name,count}], stats }. Лишние поля (телефон, почта и т. п.) отбрасываются.
   */
  D.importParticipants = function (text, filename, limit) {
    limit = limit || 100;
    let records;
    const t = String(text || '').trim();
    const isJson = /\.json$/i.test(filename || '') || t.startsWith('[') || t.startsWith('{');
    if (isJson) {
      let data;
      try { data = JSON.parse(t); } catch (e) { throw new Error('Файл не похож на корректный JSON: ' + e.message); }
      records = Array.isArray(data) ? data : (data.participants || data.records || data.users || data.data);
      if (!Array.isArray(records)) throw new Error('В JSON нет массива записей (ожидается массив или поле participants/records).');
      records = records.map((r) => { const o = {}; for (const k in r) o[String(k).trim().toLowerCase()] = r[k]; return o; });
    } else {
      records = parseCSV(t);
    }
    if (!records.length) throw new Error('В файле нет строк с данными.');

    const sample = records[0];
    const hasEvents = KEY.event.some((k) => k in sample);
    const hasCount = KEY.count.some((k) => k in sample);
    if (!hasEvents && !hasCount) throw new Error('Нужна колонка long_runs_attended или пара user_id + event_id.');
    const attendedKnown = hasEvents && KEY.attended.some((k) => k in sample);

    const stats = { rows: records.length, clubRows: 0, skippedNoId: 0, duplicates: 0, unique: 0,
      mode: hasEvents ? 'events' : 'aggregate', attendedKnown, selected: 0 };
    const people = new Map();

    for (const r of records) {
      if (!D.isDustyClub(pick(r, KEY.club))) continue;
      stats.clubRows++;
      const idRaw = pick(r, KEY.id);
      if (idRaw == null) { stats.skippedNoId++; continue; }
      const id = String(idRaw).trim();
      let p = people.get(id);
      if (!p) { p = { id, name: cleanName(pick(r, KEY.name), id), count: 0, events: new Set(), rows: 0 }; people.set(id, p); }
      p.rows++;
      if (p.name.startsWith('Участник #') && pick(r, KEY.name)) p.name = cleanName(pick(r, KEY.name), id);
      if (hasEvents) {
        const ev = pick(r, KEY.event);
        if (ev == null) continue;
        if (attendedKnown && !isTrue(pick(r, KEY.attended))) continue;
        p.events.add(String(ev).trim());
      } else {
        const c = Math.max(0, Math.floor(Number(String(pick(r, KEY.count) || '0').replace(',', '.')) || 0));
        if (p.rows > 1) stats.duplicates++;
        p.count = Math.max(p.count, c); // повтор строки одного ID не удваивает посещения
      }
    }
    const list = [...people.values()].map((p) => ({ id: p.id, name: p.name, count: hasEvents ? p.events.size : p.count }));
    stats.unique = list.length;
    list.sort((a, b) => (b.count - a.count) || cmpId(a.id, b.id));
    const top = list.slice(0, limit);
    stats.selected = top.length;
    return { participants: top, stats };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
