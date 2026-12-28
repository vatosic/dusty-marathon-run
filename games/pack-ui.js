/* «Стартовый пакет» — карта, окна, касания, сохранение. Правила — pack-core.js, поле — pack-view.js, уровни — pack-levels.js.
   Адрес: ?all=1 — открыть все уровни (проба, ничего не записывает), ?level=12 — сразу уровень. */
(function (G) {
  'use strict';
  const P = G.DustyPack, V = P.View, S = P.S, $ = (i) => document.getElementById(i), I = G.PACK_IMG, Q = new URLSearchParams(location.search), TRY = Q.has('all') || Q.has('level'), LAST = P.LEVELS.length;
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* хранилище недоступно */ } };
  let sv = { v: 1, st: {}, best: {}, help: { gun: 2, roll: 1, mix: 1 }, fail: {}, gift: {} }; if (!TRY) try { const j = JSON.parse(get('dusty_pack')); if (j && j.v === 1) sv = Object.assign(sv, j); } catch (e) { /* запись испорчена — с начала */ } else sv.help = { gun: 9, roll: 9, mix: 9 };
  const store = () => { if (!TRY) put('dusty_pack', JSON.stringify(sv)); };
  const sexQ = (Q.get('sex') || '').toLowerCase(); if (sexQ === 'f' || sexQ === 'm') put('dusty_sex_profile', sexQ); const sex = get('dusty_sex') || (sexQ === 'f' || sexQ === 'm' ? sexQ : get('dusty_sex_profile')) || 'm', hero = (p) => I['hero-' + (sex === 'f' ? 'f' : 'm') + '-' + p], say = (t) => t.replace(/\{([^|}]*)\|?([^}]*)\}/g, (_, a, b) => (/\|/.test(_) ? (sex === 'f' ? b : a) : sex === 'f' ? a : ''));
  const open = () => { let n = 1; while (sv.st[n] && n < LAST) n++; return n; }, can = (n) => TRY || n <= open(), plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c), num = (n) => n.toLocaleString('ru-RU'), pickOf = (l) => l[Math.floor(Math.random() * l.length)];
  const kmOf = (n) => (n === LAST ? '42 км 195 м' : n + ' км');
  const T = {
    win: ['Тренер сказал «нормально». Это максимум', 'Фото с финиша уже в чате. Моргнул{и все|и все}, кроме тебя', 'Можно рассказывать об этом неделю', 'Кто-то скажет «всего километр». Не дружи с ним', 'Пульс пришёл в норму. Самооценка нет', 'Коленям ничего не говори', 'Записал{|а} в часы как восстановление', 'Беги дальше, пока никто не попросил растяжку', 'Соседи по кластеру завидуют', 'Не остановил{|а} часы. Теперь километр длиной в сутки'],
    three: ['Чисто. Даже подозрительно', 'Тренер снял тёмные очки', 'Допинг-контроль уже едет', 'Так бегают только в чужих сторис'],
    lose: ['Виноваты кроссовки. Всегда виноваты кроссовки', 'Скажем всем, что это была разминка', 'Ноги пришли. Голова ещё в кафе', 'В протоколе напишут «погода»', 'Бывает и с теми, кто в карбоне', 'Сход по техническим причинам. Причина: лень', 'Ты не проиграл{|а}, ты бежал{|а} восстановительный'],
    zone: ['Мещера пройдена. Лось плачет и машет', 'Набережные позади. Селфи с Кремлём не считается', 'Садовое пройдено быстрее, чем на такси', 'Воробьёвы взяты. Колени остались там'],
  };
  const GIFT = ['gun', 'roll', 'mix'];

  /* ---------- окна ---------- */
  const show = (html) => { $('win').innerHTML = '<div class="card' + (/class="him"/.test(html) ? ' himy' : '') + '">' + html + '</div>'; $('win').hidden = false; const h = $('win').querySelector('h2'); if (h) for (let z = 32; z > 20 && h.scrollWidth > h.clientWidth; z--) h.style.fontSize = z + 'px'; }, close = () => { $('win').hidden = true; $('win').innerHTML = ''; };
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = () => { S.wake(); S.pick(); fn(); }; };
  const NAME = (k) => (k[0] === 'k' ? P.KINDS[+k[1]].many : P.WHAT[k]);
  const needs = (goals) => '<div class="need">' + Object.keys(goals).filter((k) => goals[k] > 0).map((k) => '<span><img alt="' + NAME(k) + '" src="' + V.icon(k) + '">' + goals[k] + '</span>').join('') + '</div>';
  const trio = (n, slam) => Array.from({ length: 3 }, (_, i) => '<img alt="" src="' + I.star + '" class="' + (i < n ? (slam ? 'in' : '') : 'no') + '"' + (i < n && slam ? ' style="animation-delay:' + (0.25 + i * 0.28) + 's"' : '') + '>').join('');
  const sndUI = () => document.querySelectorAll('[data-snd]').forEach((b) => { b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/>' + (S.on() ? '<path d="M17 8.5a5 5 0 010 7"/>' : '<path d="M17 9l5 6M22 9l-5 6"/>') + '</svg>'; b.setAttribute('aria-label', S.on() ? 'Выключить звук' : 'Включить звук'); b.onclick = () => { S.toggle(); sndUI(); }; });

  /* ---------- карта ---------- */
  let mapW = 0; const U = () => mapW / P.MAP.W, posOf = (t) => { const q = P.spot(t); return [q.x * mapW, (P.MAP.H - q.y) * U()]; };
  function buildMap() {
    const road = $('road'); for (let i = P.MAP.TILES - 1; i >= 0; i--) { const im = new Image(); im.alt = ''; im.width = 860; im.height = 1256; im.src = I['map' + i]; road.insertBefore(im, $('me')); }
    for (const L of P.LEVELS) { const b = document.createElement('button'); b.className = 'node'; b.dataset.n = L.n; b.onclick = () => { S.wake(); if (can(L.n)) { S.pick(); card(L.n); } else { S.no(); toast('Сначала добеги сюда'); } }; road.appendChild(b); } sizeMap();
  }
  function sizeMap() { mapW = $('road').clientWidth; document.querySelectorAll('.node').forEach((b) => { const [x, y] = posOf(+b.dataset.n); b.style.left = x + 'px'; b.style.top = y + 'px'; }); place(open()); }
  const place = (t) => { const [x, y] = posOf(t); $('me').style.left = x + 'px'; $('me').style.top = y + 'px'; return y; };
  function drawMap() {
    const now = open(), all = Object.values(sv.st).reduce((a, b) => a + b, 0); $('sum').innerHTML = '<img alt="Золотые гантели" src="' + I.star + '">' + all + '<small>/ ' + LAST * 3 + '</small>';
    document.querySelectorAll('.node').forEach((b) => { const n = +b.dataset.n, s = sv.st[n] || 0, ok = can(n); b.className = 'node' + (s ? ' ok' : n === now ? ' now' : TRY ? ' ok' : '') + (n === LAST ? ' big' : ''); b.setAttribute('aria-disabled', !ok); b.setAttribute('aria-label', kmOf(n) + (ok ? '' : ', закрыт')); b.innerHTML = (n === LAST ? '<span style="font-size:17px">+195</span>' : n) + (s ? '<div class="st">' + [0, 1, 2].map((i) => '<img alt="" src="' + I.star + '"' + (i < s ? '' : ' class="no"') + '>').join('') + '</div>' : ''); });
  }
  const look = (t, soft) => { const y = posOf(t)[1]; $('map').scrollTo({ top: y - innerHeight * 0.56, behavior: soft ? 'smooth' : 'auto' }); };
  function toMap(from) { // from — уровень, который только что пройден: бегун бежит к следующему
    close(); V.stop(); document.body.classList.remove('playing'); $('play').hidden = true; $('map').hidden = $('mtop').hidden = false; cur = null; drawMap(); $('meI').src = hero('run'); const to = open(); if (!from || from >= to || sv.st[from + 1]) { place(to); look(to); return; }
    place(from); look(from); $('me').classList.add('run'); const t0 = performance.now(), D = 1000; let foot = 0; const go = (t) => { const k = Math.min(1, (t - t0) / D), e = k * k * (3 - 2 * k), y = place(from + (to - from) * e); $('map').scrollTop = y - innerHeight * 0.56; if (t - foot > 150) { foot = t; S.step(); } if (k < 1) requestAnimationFrame(go); else { $('me').classList.remove('run'); if (!$('play').hidden || !$('win').hidden) return; card(to); } }; requestAnimationFrame(go);
  }
  let toastT = 0; const toast = (t) => { let e = $('toast'); if (!e) { e = document.createElement('div'); e.id = 'toast'; e.style.cssText = 'position:fixed;z-index:8;left:50%;bottom:calc(var(--b) + 28px);transform:translateX(-50%);background:var(--ink);color:var(--paper);font-weight:700;font-size:17px;padding:12px 18px;border-radius:15px;white-space:nowrap'; document.body.appendChild(e); } e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 1500); };
  function card(n) {
    const L = P.LEVELS[n - 1], q = P.create(Object.assign({}, L), 1), s = sv.st[n] || 0;
    show('<img class="him" alt="" src="' + hero('run') + '"><div class="km">' + kmOf(n) + ', ' + P.ZONES[P.zone(n)].name + '</div><h2>' + L.name + '</h2><p>' + L.note + '</p>' + needs(q.total) + '<div class="row"><button class="pill alt thin" id="x" aria-label="Закрыть"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button><button class="pill" id="go">' + (s ? 'Ещё раз' : 'Побежали') + '</button></div>'); on('x', close); on('go', () => begin(n));
  }

  /* ---------- уровень ---------- */
  let cur = null, st = null, aim = '', idle = 0, few = false;
  function goalsUI() { $('goals').innerHTML = Object.keys(st.total).map((k) => '<div class="goal" data-k="' + k + '"><img alt="' + NAME(k) + '" src="' + V.icon(k) + '"><span>' + st.total[k] + '</span></div>').join(''); }
  const gEl = (k) => $('goals').querySelector('[data-k="' + k + '"]');
  V.goalAt = (k) => { const e = gEl(k); if (!e) return null; const r = e.firstChild.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  V.onGoal = (k, left) => { const e = gEl(k); if (!e) return; const t = e.lastChild, v = left > 0 ? String(left) : ''; if (left > 0) t.textContent = v; else if (!e.classList.contains('ok')) { e.classList.add('ok'); t.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13l5 5L20 6"/></svg>'; S.done(); } e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); S.goal(); };
  let pts = 0; V.onScore = (n) => { pts += n; $('pts').textContent = num(pts); };
  const movesUI = () => { $('mvN').textContent = st.moves; $('mvW').textContent = plural(st.moves, 'ход', 'хода', 'ходов'); const f = st.moves <= 5 && !st.over; $('mv').classList.toggle('few', f); if (f && !few) S.few(); few = f; };
  const helpUI = () => { $('bot').innerHTML = GIFT.map((k) => '<button class="help' + (sv.help[k] ? '' : ' none') + (aim === k ? ' on' : '') + '" data-h="' + k + '" aria-label="' + P.BOOST[k] + '"><img alt="" src="' + I[k] + '"><i>' + sv.help[k] + '</i></button>').join(''); $('bot').querySelectorAll('button').forEach((b) => { b.onclick = () => help(b.dataset.h); }); };
  let sayT = 0; const tell = (t, ms) => { $('say').textContent = t; $('say').classList.add('show'); clearTimeout(sayT); if (ms) sayT = setTimeout(() => $('say').classList.remove('show'), ms); }, hush = () => { clearTimeout(sayT); $('say').classList.remove('show'); };
  function layout() { if (!st) return; const a = $('top').getBoundingClientRect(), b = $('bot').getBoundingClientRect(); V.layout(a.bottom + 36, b.top - 22); }
  // фон — тот же кусок карты, где стоит уровень
  function backdrop(n) { const w = innerWidth, k = 1.8, u = w * k / P.MAP.W, q = P.spot(n), h = P.MAP.H / P.MAP.TILES, half = (innerHeight / 2 + 30) / u, mid = Math.max(half, Math.min(P.MAP.H - half, q.y)), left = Math.min(0, Math.max(-(w * (k - 1) - 48), w / 2 - q.x * w * k)); let t = ''; for (let i = 0; i < P.MAP.TILES; i++) { const top = innerHeight / 2 + 24 - ((i + 1) * h - mid) * u; if (top < innerHeight + 60 && top + h * u > -60) t += '<i style="left:' + left + 'px;width:' + w * k + 'px;top:' + top + 'px;height:' + (h * u + 1) + 'px;background-image:url(' + I['map' + i] + ')"></i>'; } $('bg').innerHTML = t; }
  async function begin(n, seed) {
    close(); cur = P.LEVELS[n - 1]; st = P.create(cur, seed); aim = ''; few = false; pts = 0; document.body.classList.add('playing'); $('map').hidden = $('mtop').hidden = true; $('play').hidden = false; $('ttl').textContent = n === LAST ? kmOf(n) : kmOf(n) + '. ' + cur.name; $('pts').textContent = '0'; backdrop(n); goalsUI(); movesUI(); helpUI(); V.set(st); layout(); V.start(); hush(); idle = 0; const me = st; await V.drop(); if (st === me && n <= 9) tell(cur.note, 4200);
  }
  async function act(log) { // ход сделан — показать и подвести итог
    if (!log) return; const me = st; idle = 0; hush(); movesUI(); await V.run(log); if (st !== me) return; movesUI(); const nx = queue; queue = null; if (st.over === 'win') return won(); if (st.over === 'lose') return lost(); if (nx) swap(...nx);
  }
  let queue = null; const swap = (a, b) => { if (!st || st.over) return; if (V.busy) { queue = [a, b]; return; } act(P.swap(st, a, b)); };
  function help(k) {
    S.wake(); if (V.busy || !st || st.over) return; V.sel(-1); if (!sv.help[k]) { S.no(); tell('Кончилось. Дают за каждые три километра', 2200); return; }
    if (k === 'mix') { sv.help.mix--; store(); aim = ''; V.aim = ''; helpUI(); const log = P.boost(st, 'mix'); log.asked = true; act(log); return; }
    aim = aim === k ? '' : k; V.aim = aim; V.aimRow = -1; S.pick(); helpUI(); if (aim) tell(k === 'gun' ? 'Покажи, где болит: разобьёт одну клетку' : 'Выбери ряд, ролл проедет по нему целиком'); else hush(); V.touch();
  }

  /* касания: потянуть к соседу или тапнуть две клетки; усиление — тапнуть ещё раз */
  let dn = null; const pad = $('pad');
  pad.addEventListener('pointerdown', (e) => { S.wake(); if (!st || st.over || dn) return; const i = V.cell(e.clientX, e.clientY); idle = 0; V.hint(null); if (i < 0) return; if (aim) { V.aimRow = i; V.touch(); dn = { id: e.pointerId, aim: true, i }; return; } dn = { id: e.pointerId, i, x: e.clientX, y: e.clientY, was: V.sel() }; try { pad.setPointerCapture(e.pointerId); } catch (er) { /* указатель уже отпущен */ } });
  pad.addEventListener('pointermove', (e) => { if (!dn || dn.id !== e.pointerId) return; if (dn.aim) { const i = V.cell(e.clientX, e.clientY); if (i >= 0) { dn.i = i; V.aimRow = i; V.touch(); } return; } const dx = e.clientX - dn.x, dy = e.clientY - dn.y, z = V.box().cell * 0.42; if (Math.max(Math.abs(dx), Math.abs(dy)) < z) return; const h = Math.abs(dx) > Math.abs(dy), c = dn.i % st.W, r = Math.floor(dn.i / st.W), c2 = c + (h ? Math.sign(dx) : 0), r2 = r + (h ? 0 : Math.sign(dy)), a = dn.i; dn = null; V.sel(-1); if (c2 < 0 || r2 < 0 || c2 >= st.W || r2 >= st.H) return; swap(a, r2 * st.W + c2); });
  const upFn = (e) => { if (!dn || dn.id !== e.pointerId) return; const d = dn; dn = null; if (e.type === 'pointercancel') { V.sel(-1); return; } if (d.aim) { const k = aim; if (V.busy) return; const log = P.boost(st, k, d.i); V.aimRow = -1; if (!log) { S.no(); return; } sv.help[k]--; store(); aim = V.aim = ''; helpUI(); act(log); return; }
    if (V.busy) return; const p = st.pc[d.i], ok = p && !st.tape[d.i]; if (d.was === d.i) { V.sel(-1); if (ok && p.s) act(P.tap(st, d.i)); return; } if (d.was >= 0) { const a = d.was, b = d.i, near = Math.abs(a - b) === st.W || (Math.abs(a - b) === 1 && Math.floor(a / st.W) === Math.floor(b / st.W)); if (near) { V.sel(-1); swap(a, b); return; } } if (ok) { V.sel(d.i); S.pick(); if (p.s) tell('Тапни ещё раз, и рванёт', 1800); } else V.sel(-1); };
  pad.addEventListener('pointerup', upFn); pad.addEventListener('pointercancel', upFn); document.addEventListener('touchmove', (e) => { if (!$('play').hidden) e.preventDefault(); }, { passive: false });
  // подсказка, если задумался
  setInterval(() => { if (!st || $('play').hidden || !$('win').hidden || V.busy || st.over || aim || document.hidden) { idle = 0; return; } if (++idle === (cur.n <= 2 ? 3 : 8)) { const m = P.best(st); if (m) V.hint(m); } }, 1000);

  async function won() {
    const n = cur.n, me = st, left = st.moves, s = P.stars(st, left), first = !sv.st[n], more = !first && s > sv.st[n]; V.busy = true; if (left > 0) { V.word('Финишный рывок', { d: 1200, c: '#fff' }); S.whoop(4); await V.wait(750); V.quiet = true; const c = setInterval(() => { if (st !== me) return clearInterval(c); const k = Math.max(0, +$('mvN').textContent - 1); $('mvN').textContent = k; if (!k) clearInterval(c); }, 75); V.onScore(left * 100); await V.run(P.sprint(st)); clearInterval(c); $('mvN').textContent = 0; V.quiet = false; V.busy = true; } if (st !== me) return; await V.wait(420); if (st !== me) return;
    const best = st.score > (sv.best[n] || 0); sv.st[n] = Math.max(s, sv.st[n] || 0); if (best) sv.best[n] = st.score; delete sv.fail[n]; let gift = ''; const zend = first && P.ZONES.some((z) => z.from === n + 1);
    if (first && zend) { GIFT.forEach((k) => sv.help[k]++); gift = '<div class="gift"><img alt="" src="' + I.gun + '"><img alt="" src="' + I.roll + '"><img alt="" src="' + I.mix + '">Весь набор за пройденный район</div>'; } else if (first && n % 3 === 0) { const k = GIFT[(n / 3 - 1) % 3]; sv.help[k]++; gift = '<div class="gift"><img alt="" src="' + I[k] + '">' + P.BOOST[k] + ' в запас</div>'; } store(); V.confetti(); S.win();
    const end = n === LAST, line = end ? (first ? 'Марафон закрыт. Теперь придётся говорить об этом всегда' : 'Ещё один марафон. Кто-нибудь, остановите') : zend ? T.zone[P.zone(n)] : say(pickOf(s === 3 ? T.three : T.win));
    show((end ? '<img class="him" alt="" src="' + hero('win') + '"><div class="km">42 км 195 м</div><h2>Финишёр</h2>' : '<img class="him" alt="" src="' + hero('win') + '"><div class="km">' + kmOf(n) + '</div><h2>' + (s === 3 ? 'Чисто' : s === 2 ? 'Бодро' : 'Доплёлся') .replace('Доплёлся', say('Доплёл{ся|ась}')) + '</h2>') + '<div class="trio">' + trio(s, true) + '</div><div class="big">' + num(st.score) + '</div><p class="mid">' + line + (best && !first ? '. Личник!' : more ? '. Уже лучше' : '') + '</p>' + gift + '<div class="row"><button class="pill alt" id="again">Ещё раз</button><button class="pill" id="next">' + (end ? 'На карту' : 'Дальше') + '</button></div>');
    for (let i = 0; i < s; i++) setTimeout(() => S.star(i), 380 + i * 280); on('again', () => begin(n)); on('next', () => { if (sv.st[n + 1] || end) { toMap(); if (!end) card(n + 1); } else toMap(n); });
  }
  function lost() {
    const n = cur.n; sv.fail[n] = (sv.fail[n] || 0) + 1; store(); S.lose(); const plus = sv.fail[n] >= 2 && !st.plus;
    show('<img class="him" alt="" src="' + hero('out') + '"><div class="km">' + kmOf(n) + '</div><h2>Ходы кончились</h2><p>' + say(pickOf(T.lose)) + '. Осталось:</p>' + needs(st.goals) + (plus ? '<button class="pill hot" id="plus">Тренер сжалился: +5 ходов</button>' : '') + '<div class="row"><button class="pill alt" id="tomap">На карту</button><button class="pill" id="again">Ещё раз</button></div>');
    on('again', () => begin(n)); on('tomap', () => toMap()); on('plus', () => { close(); st.over = ''; st.moves += 5; st.start += 5; st.plus = true; V.busy = false; movesUI(); if (!P.moves(st).length) act(P.boost(st, 'mix')); });
  }
  $('pause').onclick = () => { if (!st || st.over) return; S.wake(); S.pick(); show('<h2>Пауза</h2><p>Часы остановлены. Никто не видел</p><button class="pill" id="res">Дальше</button><div class="row"><button class="pill alt" id="tomap">На карту</button><button class="pill alt" id="again">Заново</button><button class="pill alt thin" data-snd></button></div>'); sndUI(); on('res', close); on('tomap', () => { st = null; toMap(); }); on('again', () => begin(cur.n)); };

  /* ---------- пуск ---------- */
  document.addEventListener('visibilitychange', () => { if (!document.hidden) S.wake(); }); addEventListener('resize', () => { sizeMap(); if (cur) { backdrop(cur.n); layout(); } });
  // в приложении справа сверху крестик «закрыть»: на карте уступаем ему место, а на уровне он прячется по классу playing
  try { if (Q.has('app') || G.webkit.messageHandlers.dusty) document.body.classList.add('app'); } catch (e) { /* открыто не в приложении */ }
  V.init($('c'), pad); sndUI(); buildMap(); toMap(); V.load().then(() => { if (st) V.touch(); if (Q.get('level')) begin(Math.max(1, Math.min(LAST, +Q.get('level') || 1)), +Q.get('seed') || undefined); });
  P.UI = { begin, swap, help, state: () => st, save: () => sv, toMap, card, act };
})(typeof globalThis !== 'undefined' ? globalThis : window);
