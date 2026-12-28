/* «Улёт со старта» — 14 беговых мест, по три старта. Места настоящие, цифры в подписях — из открытых источников (см. CLAUDE.md).
   make(b): b.room(x, y, ширина, высота, материал столбов, материал балки) → верх; b.foe(отмазка, x, y); y — низ предмета, земля — 0.
   Материалы: c картон, w дерево, g стекло или лёд, s камень, m металл. par подбирает бот: tools/fling_tune.js. */
(function (G) {
  'use strict';
  const F = G.DustyFling, L = [], P = [];
  const place = (id, name, note, o) => P.push(Object.assign({ id, name, note, from: L.length + 1 }, o)), add = (name, team, make, o) => L.push(Object.assign({ n: L.length + 1, name, team: team.split(' '), make, place: P.length - 1 }, o));

  place('luzh', 'Лужники', 'Набережная без единой горки. Поэтому Отмазки пришли сюда первыми', { msk: true });
  add('Просто попробовать', 'new new new', (b) => { const t = b.room(10.6, 0, 2.6, 1.9, 'c'); b.foe('pil', 10.6, 0); b.foe('pil', 10.6, t); });
  add('Второй этаж лени', 'new new new new', (b) => { let t = b.room(10.2, 0, 2.4, 1.7, 'w', 'c'); b.foe('pil', 10.2, 0); const u = b.room(10.2, t, 2.4, 1.7, 'c'); b.foe('cal', 10.2, t); b.roof(10.2, u, 2.8, 1.2, 'c'); b.foe('pil', 12.7, 0); });
  add('Раздевалка закрыта', 'new new new new', (b) => { b.blk(8.7, 0, 1, 1, 'c'); b.blk(8.7, 1, 1, 1, 'c'); b.blk(8.7, 2, 1, 1, 'c'); const t = b.room(11.2, 0, 3.2, 1.8, 'w'); b.foe('cal', 10.6, 0); b.foe('pil', 11.9, 0); const u = b.room(11.2, t, 2.2, 1.6, 'c'); b.foe('clock', 11.2, t); b.blk(11.2, u, 1, 1, 'c'); });

  place('bitza', 'Битца', 'Второй по величине парк Москвы. Заблудиться можно даже с часами', { msk: true });
  add('Свернули не туда', 'dash dash new', (b) => { for (const x of [8.6, 9.5]) b.col(x, 0, 3.4, 'w', 0.5); const t = b.room(11.8, 0, 2.6, 2, 'w'); b.foe('pil', 11.8, 0); b.foe('cal', 11.8, t); });
  add('Избушка на пульсе', 'dash new dash new', (b) => { const t = b.room(10.6, 0, 3.4, 1.8, 'w'); b.foe('pil', 9.9, 0); b.foe('pil', 11.3, 0); const u = b.room(10.6, t, 2.6, 1.6, 'w'); b.foe('clock', 10.6, t); b.roof(10.6, u, 3.2, 1.5, 'w'); });
  add('Мостик через овраг', 'dash new dash new', (b) => { b.plat(8.6, 0, 1.6, 2.2, 'dirt'); b.plat(12.6, 0, 1.6, 2.2, 'dirt'); b.beam(10.6, 2.2, 5, 'w', 0.36); b.foe('cal', 10.1, 2.56); b.foe('pil', 11.2, 2.56); b.foe('pil', 10.6, 0); const t = b.room(12.5, 2.56, 1.5, 1.4, 'c'); b.foe('pil', 12.5, t); });

  place('kryl', 'Крылатские холмы', 'Велокольцо к Олимпиаде-80. Горки с тех пор никто не отменил', { msk: true });
  add('Это ещё не горка', 'iron new iron', (b) => { b.ramp([[7.4, 0], [14.6, 0], [14.6, 2.6], [10.6, 2.6]], 'grass'); const t = b.room(12.1, 2.6, 2.4, 1.6, 'w'); b.foe('pil', 12.1, 2.6); b.foe('cal', 12.1, t); });
  add('А вот это горка', 'iron dash iron new', (b) => { b.plat(9, 0, 2.4, 1.6, 'grass'); b.plat(12.3, 0, 3.4, 3.4, 'grass'); b.foe('clock', 9, 1.6); const t = b.room(12.1, 3.4, 2.6, 1.6, 'w'); b.foe('pil', 12.1, 3.4); b.blk(12.1, t, 1.4, 0.8, 's'); b.foe('pil', 12.1, t + 0.8); });
  add('Каменное лицо тренера', 'iron iron dash new', (b) => { const t = b.room(10.7, 0, 3, 1.8, 's', 's'); b.foe('clock', 10.7, 0); b.foe('pil', 10, t); b.foe('pil', 11.4, t); b.col(8.4, 0, 2.6, 'w', 0.5); b.col(13, 0, 2.6, 'w', 0.5); b.blk(13, 2.6, 1, 0.6, 'c'); b.foe('cal', 13, 3.2); });

  place('vdnh', 'ВДНХ', 'Фонтаны, павильоны и ракета. Темп у ракеты лучше', { msk: true });
  add('Колоннада для селфи', 'trio iron trio', (b) => { for (let i = 0; i < 4; i++) b.col(8.6 + i * 1.5, 0, 2.6, 's', 0.46); b.beam(10.85, 2.6, 5.2, 'w'); b.foe('pil', 9.35, 0); b.foe('pil', 12.35, 0); b.foe('cal', 10.85, 3); b.foe('pil', 9.4, 3); });
  add('Дождь по расписанию', 'trio trio new new', (b) => { b.foe('cloud', 8.8, 5.2); b.foe('cloud', 11, 6.6); b.foe('cloud', 13, 4.8); const t = b.room(11, 0, 2.4, 1.8, 'g', 'w'); b.foe('pil', 11, 0); b.blk(11, t, 1, 1, 'c'); });
  add('Павильон «Сериалы»', 'iron trio dash new', (b) => { const t = b.room(10.7, 0, 4, 2, 's', 'w'); b.foe('tv', 10.7, 0); const u = b.room(10.7, t, 2.8, 1.8, 'g', 'w'); b.foe('tv', 10.7, t); b.roof(10.7, u, 3.4, 1.3, 'c'); b.foe('cloud', 13.1, 5.4); });

  place('city', 'Москва-Сити', 'Бегать тут некуда. Только вверх, и там тоже пробка', { msk: true });
  add('Лифт не работает', 'gel trio new', (b) => { let t = 0; for (let i = 0; i < 4; i++) { const u = b.room(10.8, t, 2.2, 1.6, 'g'); if (i % 2 === 0) b.foe(i ? 'cal' : 'pil', 10.8, t); t = u; } b.foe('pil', 10.8, t); });
  add('Две башни дедлайнов', 'trio gel trio new', (b) => { for (const x of [9.4, 12.4]) { let t = 0; for (let i = 0; i < 3; i++) { const u = b.room(x, t, 1.9, 1.7, i ? 'g' : 'm', i ? 'g' : 'm'); b.foe(i === 1 ? 'clock' : i ? 'cal' : 'pil', x, t); t = u; } } });
  add('Диван в пентхаусе', 'gel iron trio', (b) => { let t = 0; for (let i = 0; i < 3; i++) t = b.room(10.9, t, 3.2, 1.7, i ? 'g' : 'm', i === 2 ? 'm' : 'g'); b.foe('sofa', 10.9, t); b.foe('clock', 10.9, 0); });

  place('london', 'Лондон', 'Тауэрский мост почти на середине марафона. Дальше хуже, зато с видом');
  add('Мост опять развели', 'iron dash trio new', (b) => { b.plat(8.4, 0, 1.5, 3, 'stone'); b.plat(12.8, 0, 1.5, 3, 'stone'); b.beam(10.6, 3, 5.7, 'w', 0.36); b.foe('pil', 10.2, 3.36); b.foe('pil', 10.6, 0); const t = b.room(12.8, 3.36, 1.5, 1.4, 'w', 'w'); b.foe('cal', 12.8, t); });
  add('Лондонская погода', 'trio new dash trio', (b) => { b.foe('cloud', 7.9, 4.4); b.foe('cloud', 9.8, 6.4); b.foe('cloud', 11.7, 5.2); b.foe('cloud', 13.2, 7.2); const t = b.room(11, 0, 2.6, 2.1, 's', 'w'); b.foe('clock', 11, 0); b.foe('pil', 11, t); });
  add('Часы, которые всегда правы', 'iron gel dash new', (b) => { let t = 0; for (let i = 0; i < 4; i++) { const u = b.room(11, t, 2, 1.7, 's', i % 2 ? 's' : 'w'); if (i === 3) b.foe('clock', 11, t); if (i === 0) b.foe('pil', 11, 0); t = u; } b.roof(11, t, 2.4, 1.6, 'w'); b.foe('clock', 8.8, 0); b.foe('pil', 13.2, 0); });

  place('berlin', 'Берлин', 'Плоско и быстро. После ворот остаётся только финиш');
  add('Ворота закрываются', 'back dash iron', (b) => { for (let i = 0; i < 4; i++) b.col(8.9 + i * 1.15, 0, 3, 's', 0.44); b.beam(10.63, 3, 4.3, 's', 0.5); b.foe('cal', 9.6, 3.5); b.foe('clock', 11.5, 3.5); b.foe('tv', 13.15, 0); });
  add('Спрятался за стеной', 'back back new', (b) => { b.blk(9, 0, 1, 1.6, 's'); b.blk(9, 1.6, 1, 1.6, 's'); b.blk(9, 3.2, 1, 1.6, 's'); b.foe('pil', 10.6, 0); b.foe('clock', 11.8, 0); const t = b.room(13, 0, 1.4, 1.6, 'w'); b.foe('pil', 13, t); });
  add('Мировой рекорд по лени', 'dash back iron gel', (b) => { const t = b.room(10.4, 0, 4.4, 2, 's', 's'); b.foe('sofa', 10.4, 0); b.foe('tv', 9.4, t); b.foe('clock', 11.4, t); b.blk(10.4, t, 0.8, 1.8, 'w'); b.beam(10.4, t + 1.8, 3, 'w'); b.foe('pil', 10.4, t + 2.2); });

  place('medoc', 'Медок', 'Двадцать две станции с вином. Темп падает вместе с бегунами');
  add('Пункт питания', 'new iron new dash', (b) => { b.ball(9, 0, 0.75, 'w'); b.ball(10.5, 0, 0.75, 'w'); b.ball(12, 0, 0.75, 'w'); b.beam(10.5, 1.5, 4.2, 'w', 0.3); b.ball(9.75, 1.8, 0.7, 'w'); b.ball(11.25, 1.8, 0.7, 'w'); b.foe('pil', 8.56, 1.8); b.foe('pil', 12.44, 1.8); const t = b.beam(10.5, 3.2, 2.6, 'w', 0.3); b.foe('cal', 10.5, t); b.foe('clock', 13.3, 0); });
  add('Дегустация темпа', 'back iron trio new', (b) => { const t = b.room(10.6, 0, 3.8, 1.9, 's', 'w'); b.ball(9.9, 0, 0.7, 'w'); b.foe('pil', 11.4, 0); b.ball(10, t, 0.7, 'w'); b.foe('clock', 11.4, t); b.beam(10.6, t + 1.4, 1.6, 'c'); b.foe('pil', 10.2, t + 1.8); b.foe('pil', 13.4, 0); });
  add('Погреб с Диваном', 'iron gel iron dash', (b) => { b.plat(8.4, 0, 0.8, 1.7, 'stone'); const t = b.room(10.9, 0, 3.4, 1.8, 's', 's'); b.foe('sofa', 10.9, 0); for (const x of [10.1, 11.7]) b.ball(x, t, 0.72, 'w'); b.beam(10.9, t + 1.44, 3.2, 'w', 0.3); b.foe('tv', 10.9, t + 1.74); b.foe('cloud', 13.2, 6.2); });

  place('ny', 'Нью-Йорк', 'Старт на мосту Верразано, потом пять районов. Метро рядом, не смотри');
  add('Пять районов, четыре этажа', 'trio dash gel new', (b) => { let t = 0; for (let i = 0; i < 4; i++) { const u = b.room(11.2, t, 2.5 - i * 0.15, 1.5, i % 2 ? 'g' : 'm', 'g'); b.foe(['pil', 'cal', 'pil', 'pil'][i], 11.2, t); t = u; } b.col(11.2, t, 1.6, 'm', 0.3); });
  add('Пицца по пути', 'dash trio back gel', (b) => { for (let i = 0; i < 6; i++) b.blk(8.7, i * 0.42, 1.5, 0.42, 'c'); b.foe('pil', 8.7, 2.52); const t = b.room(11.6, 0, 3, 2, 'm', 'g'); b.foe('tv', 11.6, 0); const u = b.room(11.6, t, 2.2, 1.7, 'g'); b.foe('cal', 11.6, t); b.foe('clock', 11.6, u); });
  add('Небоскрёб прокрастинации', 'gel dash iron trio new', (b) => { let t = 0; for (let i = 0; i < 5; i++) { const u = b.room(11, t, 2.6, 1.5, i < 2 ? 'm' : 'g', i % 2 ? 'g' : 'm'); if (i === 1) b.foe('tv', 11, t); if (i === 3) b.foe('clock', 11, t); t = u; } b.foe('sofa', 11, t); b.foe('pil', 8.6, 0); b.foe('pil', 13.4, 0); });

  place('tokyo', 'Токио', 'Мировой мейджор. Попасть в слоты сложнее, чем добежать');
  add('Пагода из причин', 'dash trio dash', (b) => { let t = 0; for (let i = 0; i < 3; i++) { const w = 3.9 - i * 0.6, u = b.room(10.8, t, w - 0.8, 1.4, 'w', 'w'); b.foe(i === 1 ? 'cal' : 'pil', 10.8, t); t = b.beam(10.8, u, w + 0.5, 'w', 0.26); } b.roof(10.8, t, 1.8, 1.3, 'w'); });
  add('Поезд ушёл без тебя', 'back iron dash new', (b) => { b.plat(10.9, 0, 5.4, 1.2, 'stone'); b.blk(9.2, 1.2, 1.7, 1.1, 'm'); b.blk(11, 1.2, 1.7, 1.1, 'm'); b.blk(12.8, 1.2, 1.5, 1.1, 'm'); b.foe('clock', 9.2, 2.3); b.foe('tv', 11, 2.3); b.foe('pil', 12.8, 2.3); b.foe('cloud', 11, 6); });
  add('Семь будильников самурая', 'trio dash gel back', (b) => { const t = b.room(9.6, 0, 2, 1.6, 'w'), u = b.room(12.4, 0, 2, 1.6, 'w'); b.foe('clock', 9.6, 0); b.foe('clock', 12.4, 0); b.beam(11, Math.max(t, u), 4.8, 'w', 0.3); const v = Math.max(t, u) + 0.3; const q = b.room(11, v, 2.4, 1.6, 'g', 'w'); b.foe('clock', 11, v); b.foe('clock', 9.2, v); b.foe('clock', 12.8, v); b.foe('clock', 10.4, q); b.foe('clock', 11.6, q); });

  place('wall', 'Великая стена', '5164 ступеньки. Лифта нет, спрашивали');
  add('Первые пять ступенек', 'iron dash iron new', (b) => { for (let i = 0; i < 5; i++) b.plat(8.6 + i * 1.3, 0, 1.3, 0.8 + i * 0.8, 'wall'); b.foe('pil', 8.6, 0.8); b.foe('cal', 11.2, 2.4); b.blk(13.6, 4, 0.9, 0.9, 's'); b.foe('pil', 12.5, 3.2); });
  add('Осталось 5159', 'iron trio gel new', (b) => { for (let i = 0; i < 3; i++) b.plat(8.4 + i * 1.5, 0, 1.5, 1.2 + i * 1.3, 'wall'); b.plat(13.1, 0, 2.2, 3.8, 'wall'); const t = b.room(13.1, 3.8, 2, 1.5, 's', 's'); b.foe('clock', 13.1, 3.8); b.foe('pil', 13.1, t); b.foe('cal', 9.9, 2.5); b.foe('tv', 8.4, 1.2); });
  add('Сторожевая башня «Диван»', 'iron iron gel dash trio', (b) => { b.plat(10.9, 0, 4.2, 2.4, 'wall'); const t = b.room(10.9, 2.4, 3.2, 1.9, 's', 's'); b.foe('sofa', 10.9, 2.4); for (const x of [9.5, 12.3]) b.blk(x, t, 0.6, 0.9, 's'); b.foe('pil', 10.3, t); b.foe('pil', 11.5, t); b.foe('clock', 8, 0); b.foe('cloud', 12.8, 7.4); });

  place('iten', 'Итен', '2400 метров над морем, на въезде арка «Дом чемпионов». Тебя тоже обгонят');
  add('Воздуха нет, причины есть', 'dash dash new new', (b) => { b.col(9.2, 0, 3, 'w', 0.44); b.col(12.6, 0, 3, 'w', 0.44); b.beam(10.9, 3, 4.2, 'c', 0.7); b.foe('cal', 10.9, 3.7); b.foe('pil', 10.2, 0); b.foe('pil', 11.6, 0); });
  add('Красная земля, красный пульс', 'back trio iron new', (b) => { b.plat(9, 0, 1.8, 1.4, 'red'); b.plat(12.6, 0, 2.5, 2.6, 'red'); b.foe('clock', 9, 1.4); b.foe('pil', 10.8, 0); const t = b.room(12.6, 2.6, 2.2, 1.5, 'c', 'w'); b.foe('tv', 12.6, 2.6); b.roof(12.6, t, 2.3, 1, 'w'); });
  add('Дом чемпионов по отговоркам', 'dash iron back gel', (b) => { const t = b.room(10.8, 0, 4.4, 2, 'w', 'w'); b.foe('tv', 9.8, 0); b.foe('clock', 11.8, 0); const u = b.room(10.8, t, 3, 1.7, 'c', 'w'); b.foe('sofa', 10.8, t); b.roof(10.8, u, 3.8, 1.5, 'w'); b.foe('cloud', 8.4, 6.6); });

  place('ice', 'Антарктида', 'Однажды не смогли высадиться и пробежали марафон по палубе: 442 круга');
  add('Лёгкий морозец', 'trio new trio', (b) => { let t = b.room(10.6, 0, 3, 1.7, 'g'); b.foe('pil', 10.6, 0); t = b.room(10.6, t, 2.2, 1.6, 'g'); b.foe('cal', 10.6, 2.1); b.blk(10.6, t, 1, 1, 'g'); b.foe('pil', 10.6, t + 1); });
  add('Скользкая тема', 'iron trio dash new', (b) => { b.ramp([[7.6, 0], [14.6, 0], [14.6, 3], [12, 3]], 'snow'); b.foe('clock', 13.2, 3); b.blk(12.35, 3, 0.6, 1.5, 'g'); b.foe('pil', 13.2, 4.0); b.foe('cloud', 9.4, 5.6); b.foe('cloud', 11.4, 7); });
  add('Иглу с подогревом', 'iron trio gel', (b) => { for (const s of [-1, 1]) { b.blk(10.7 + s * 2, 0, 0.9, 1, 'g'); b.blk(10.7 + s * 1.8, 1, 0.9, 1, 'g'); } b.foe('sofa', 10.7, 0); b.beam(10.7, 2, 4.4, 'g', 0.5); b.blk(10.7, 2.5, 2.2, 0.7, 'g'); b.foe('tv', 10.7, 3.2); b.foe('pil', 9, 2.5); b.foe('pil', 12.4, 2.5); });

  place('athens', 'Афины', 'Из Марафона в Афины, как положено. По легенде первый гонец добежал и умер, так что не жалуйся');
  add('Портик оправданий', 'iron dash back', (b) => { for (let i = 0; i < 4; i++) b.col(8.7 + i * 1.48, 0, 2.6, 's', 0.46); b.beam(10.92, 2.6, 5.1, 's', 0.44); b.roof(10.92, 3.04, 5.1, 1.5, 's'); b.foe('clock', 9.44, 0); b.foe('cal', 10.92, 0); b.foe('clock', 12.4, 0); b.foe('cloud', 8.4, 6); });
  add('Гонец проспал', 'back iron gel trio', (b) => { b.plat(11, 0, 5, 0.9, 'marble'); for (let i = 0; i < 3; i++) b.col(9.2 + i * 1.8, 0.9, 2.2, 's', 0.46); const t = b.beam(11, 3.1, 4.6, 's', 0.4); b.foe('clock', 10.1, 0.9); b.foe('tv', 11.9, 0.9); const u = b.room(11, t, 2.4, 1.6, 's', 'w'); b.foe('clock', 11, t); b.foe('pil', 11, u); });
  add('Последняя отмазка', 'iron trio gel dash back', (b) => { b.plat(10.6, 0, 5.4, 1.2, 'marble'); for (const x of [8.35, 10, 12.7]) b.col(x, 1.2, 2.4, 's', 0.46); const t = b.beam(10.52, 3.6, 5, 's', 0.42); b.foe('tv', 9.17, 1.2); b.foe('sofa', 11.35, 1.2); b.foe('sofa', 10.6, t); b.foe('cal', 8.75, t); b.foe('clock', 12.45, t); b.foe('cloud', 8.6, 7); b.foe('cloud', 12.8, 7.6); });

  F.PLACES = P; F.LEVELS = L; F.PAR = {1: 2, 2: 3, 3: 3, 4: 2, 5: 3, 6: 2, 7: 2, 8: 3, 9: 3, 10: 2, 11: 3, 12: 3, 13: 2, 14: 2, 15: 2, 16: 3, 17: 3, 18: 2, 19: 2, 20: 2, 21: 3, 22: 3, 23: 2, 24: 3, 25: 2, 26: 3, 27: 3, 28: 2, 29: 3, 30: 3, 31: 3, 32: 3, 33: 4, 34: 3, 35: 3, 36: 3, 37: 2, 38: 2, 39: 1, 40: 2, 41: 2, 42: 4}; for (const q of L) if (F.PAR[q.n]) q.par = F.PAR[q.n];
})(typeof globalThis !== 'undefined' ? globalThis : window);
