/* DUSTY Marathon Run — интерфейс, управление, игровой цикл */
(function (G) {
  'use strict';
  const D = G.DUSTY, A = D.Audio;
  let R = null, gfx3d = false; // выбирается при запуске: 3D (WebGL) или упрощённая 2D
  const $ = (id) => document.getElementById(id);
  const STORE = 'dusty.participants.v1';

  const ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 9a4 4 0 010 6M18.5 6.5a7.5 7.5 0 010 11"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';

  let g = null, state = 'menu', paused = false, last = 0, hudT = 0, finishDelay = 0, countT = 0, countShown = -1;
  // соперники: club — встроенный список клуба (по умолчанию), demo — вымышленные прозвища, file — загруженная выгрузка
  const clubRoster = () => ({ participants: D.clubParticipants(), mode: 'club', stats: null, file: '' });
  const demoRoster = () => ({ participants: D.demoParticipants(), mode: 'demo', stats: null, file: '' });
  let roster = clubRoster();
  // соперники бегут по своей дорожке слева; ?lane=3 в адресе — прежний режим, где они бегут по полосам игрока
  const rivalLane = !/[?&]lane=3(&|$)/.test(G.location.search);
  // ?try=truck — проба поливальной машины: выезжает почти сразу и часто, уровни такие забеги не открывают
  // ?show=duck — финиш Бостона с первым местом и сценкой, ?show=moon — сразу Луна, ?show=prizes — шкаф со всеми призами.
  // Всё это пробы: места, очки и призы не записываются
  const showMe = (/[?&]show=(\w+)/.exec(G.location.search) || [])[1];
  const trial = !!showMe || /[?&]try=truck(&|$)/.test(G.location.search);
  if (trial && !showMe) { D.UNLOCK.truck = 1.2; D.TRUCK.every = 2.5; D.TRUCK.w = 9; }
  // у каждого забега своя трасса (D.STAGES[i].route); ?route=forest в адресе — любой забег на этой трассе, для проверки
  const routeFixed = (/[?&]route=(\w+)/.exec(G.location.search) || [])[1];
  const routeOf = (level) => (D.ROUTES[routeFixed] ? routeFixed : D.stageOf(level).route);
  const reduceMQ = G.matchMedia ? G.matchMedia('(prefers-reduced-motion: reduce)') : null;

  /* ---------- участники ---------- */
  function loadRoster() {
    try {
      const raw = G.localStorage.getItem(STORE);
      if (raw) {
        const v = JSON.parse(raw);
        if (v && v.mode === 'demo') roster = demoRoster();
        else if (v && Array.isArray(v.participants)) roster = { participants: v.participants.slice(0, 100).map((p) => ({ id: String(p.id), name: String(p.name).slice(0, 24), count: p.count | 0 })), mode: 'file', stats: v.stats, file: v.file || '' };
      }
    } catch (e) { /* хранилище недоступно — остаётся список клуба */ }
  }
  function saveRoster() {
    try {
      if (roster.mode === 'club') G.localStorage.removeItem(STORE);
      else if (roster.mode === 'demo') G.localStorage.setItem(STORE, JSON.stringify({ mode: 'demo' }));
      else G.localStorage.setItem(STORE, JSON.stringify({ participants: roster.participants, stats: roster.stats, file: roster.file }));
    } catch (e) { /* без сохранения */ }
  }
  function renderRoster() {
    const n = roster.participants.length;
    $('partSummary').innerHTML = roster.mode === 'demo' ? 'Соперники: <span class="mode-tag">демо-режим</span>'
      : roster.mode === 'club' ? 'Соперники: <span class="mode-tag real">клуб, ' + Math.min(n, D.CLUB_FIELD) + '</span>'
      : 'Соперники: <span class="mode-tag real">загружено ' + n + '</span>';
    const st = roster.stats;
    $('partStatus').textContent = roster.mode === 'demo'
      ? 'Сейчас на трассе 100 вымышленных бегунов с шуточными прозвищами. Это не настоящие участники и не рейтинг клуба.'
      : roster.mode === 'club'
      ? 'В списке ' + n + ' участников клуба «Пыльные Гантели» — первые по числу заказов на лонги DDLONG (выгрузка ' + D.CLUB_ROSTER_DATE + '; заказ — это регистрация, а не подтверждённое посещение). ' + (n > D.CLUB_FIELD ? 'На каждый старт выходят случайные ' + D.CLUB_FIELD + ' из них; ' : 'На трассу выходят все; ') + 'место на трассе и темп в каждом забеге тоже случайные. Впереди всех — звёзды бега.'
      : 'Из файла «' + roster.file + '»: строк ' + (st ? st.rows : '?') + ', записей клуба ' + (st ? st.clubRows : '?') + ', уникальных участников ' + (st ? st.unique : '?') + '. В забеге — первые ' + n + ' по числу посещённых лонгов.' +
        (st && st.mode === 'events' && !st.attendedKnown ? ' В файле нет колонки attended, поэтому посещения не отделены от регистраций.' : '') +
        (st && st.skippedNoId ? ' Пропущено строк без ID: ' + st.skippedNoId + '.' : '');
    const ol = $('partList'); ol.textContent = '';
    if (roster.mode !== 'demo') {
      roster.participants.forEach((p) => { const li = document.createElement('li'); li.textContent = p.name + (roster.mode === 'file' ? ' — ' + p.count : ''); ol.appendChild(li); });
    }
    ol.style.display = roster.mode === 'demo' ? 'none' : '';
  }
  $('fileInput').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    $('partError').textContent = '';
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const res = D.importParticipants(String(fr.result), file.name, 100);
        if (!res.participants.length) throw new Error('В файле не нашлось участников клуба «Пыльные Гантели» с ID.');
        roster = { participants: res.participants, mode: 'file', stats: res.stats, file: file.name.slice(0, 60) };
        saveRoster(); renderRoster();
      } catch (err) { $('partError').textContent = err.message; }
      e.target.value = '';
    };
    fr.onerror = () => { $('partError').textContent = 'Не удалось прочитать файл.'; };
    fr.readAsText(file, 'utf-8');
  });
  $('btnDemo').addEventListener('click', () => { roster = demoRoster(); saveRoster(); renderRoster(); $('partError').textContent = ''; });
  $('btnClub').addEventListener('click', () => { roster = clubRoster(); saveRoster(); renderRoster(); $('partError').textContent = ''; });

  /* ---------- звук ---------- */
  function soundUI() {
    const on = A.isEnabled();
    $('btnSound').innerHTML = on ? ICON_ON : ICON_OFF;
    $('btnSound').setAttribute('aria-label', on ? 'Выключить звук' : 'Включить звук');
    for (const id of ['btnSoundStart', 'btnSoundPause']) {
      $(id).innerHTML = (on ? ICON_ON : ICON_OFF) + (on ? 'Звук включён' : 'Звук выключен');
      $(id).setAttribute('aria-pressed', String(on));
    }
  }
  // Звук включён по умолчанию (решение заказчика, 11.12.2026); выключил — запоминаем до следующего запуска
  const SOUND_KEY = 'dusty_sound';
  function soundPref() { try { return G.localStorage.getItem(SOUND_KEY) !== '0'; } catch (e) { return true; } }
  function toggleSound() {
    if (!A.supported()) { soundUI(); return; }
    A.setEnabled(!A.isEnabled());
    try { G.localStorage.setItem(SOUND_KEY, A.isEnabled() ? '1' : '0'); } catch (e) { /* хранилище недоступно */ }
    if (paused && A.isEnabled()) A.setPaused(true);
    soundUI();
    if (A.isEnabled()) A.play('click');
  }
  ['btnSound', 'btnSoundStart', 'btnSoundPause'].forEach((id) => $(id).addEventListener('click', toggleSound));
  // браузер и iOS разрешают звуку начаться только после касания: первое же касание где угодно его запускает
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, () => A.unlock(), { capture: true, passive: true });

  /* ---------- экраны ---------- */
  function show(id) { for (const s of ['start', 'pause', 'finish']) $(s).classList.toggle('show', s === id); }

  // Пять забегов (D.STAGES): тройка лидеров открывает следующий. Что открыто, что выбрано, лучшее место — в dusty_stage;
  // очки недели — в dusty_week. Хранилища нет — до перезагрузки страницы помним и так
  const mem = {};
  const load = (k, d) => { if (mem[k]) return mem[k]; let v = null; try { v = JSON.parse(G.localStorage.getItem(k) || 'null'); } catch (e) { v = null; } return (mem[k] = v && typeof v === 'object' ? v : d); };
  const save = (k) => { try { G.localStorage.setItem(k, JSON.stringify(mem[k])); } catch (e) { /* хранилище недоступно */ } };
  const prog = () => { const p = load('dusty_stage', { open: 1, sel: 1, best: {} }); p.open = D.clamp(p.open | 0, 1, D.LEVEL_MAX); p.sel = p.moon && p.sel === MOON ? MOON : D.clamp(p.sel | 0, 1, p.open); p.best = p.best || {}; return p; };
  // шестой забег — секретный: появляется в списке только после первого места в Бостоне (p.moon)
  const MOON = D.LEVEL_MAX + 1;
  // копилка призов (prizes.js): что выиграно и что надето
  const bag = () => { const b = load('dusty_prizes', { got: {}, on: {} }); if (!b.ok) { mem.dusty_prizes = D.prizeBag(b); Object.defineProperty(mem.dusty_prizes, 'ok', { value: true }); } return mem.dusty_prizes; };
  const dress = () => { if (R.wear) R.wear(bag().on); };
  const week = () => { const key = D.weekKey(Date.now()); let w = load('dusty_week', { key, runs: [] }); if (w.key !== key || !Array.isArray(w.runs)) w = mem.dusty_week = { key, runs: [] }; return w; };
  const pts = (n) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'очко' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'очка' : 'очков');
  const LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  const trackImg = (n) => (G.DUSTY_TRACKS || {})[routeOf(n)] || '', trackName = (n) => D.ROUTES[routeOf(n)].name;
  // тексты заставки и правил — от трассы выбранного забега; у набережных они прямо в разметке
  const plain = new Map();
  function trackTexts(id) {
    const r = D.ROUTES[id];
    for (const el of document.querySelectorAll('[data-r]')) { if (!plain.has(el)) plain.set(el, el.textContent); const k = el.dataset.r, v = k === 'to' ? r.to : (r.text || {})[k]; el.textContent = v || plain.get(el); }
  }
  function showStages() {
    const p = prog(), st = D.stageOf(p.sel), sum = D.weekSum(week().runs);
    $('stageNum').textContent = p.sel === MOON ? 'Секретный забег' : 'Забег ' + p.sel + ' из ' + D.LEVEL_MAX + ', ' + trackName(p.sel); $('stageName').textContent = st.name; $('stageName').className = st.name.length > 21 ? 'long xl' : st.name.length > 14 ? 'long' : st.name.length > 9 ? 'mid' : ''; trackTexts(routeOf(p.sel));
    $('stageList').innerHTML = D.STAGES.concat(p.moon ? [D.SECRET] : []).map((q, i) => { const n = i + 1, shut = n !== MOON && n > p.open, b = p.best[n];
      return '<li><button type="button" data-stage="' + n + '"' + (shut ? ' disabled' : '') + ' class="' + (n === p.sel ? 'on' : '') + '"><span class="pic"><img alt="" src="' + trackImg(n) + '"><i>' + (n === MOON ? '★' : n) + '</i>' + (shut ? LOCK : '') + '</span><span><b>' + q.name + '</b><strong>' + trackName(n) + '</strong><small>' +
        (shut ? 'нужна тройка в забеге ' + (n - 1) : (b ? 'лучшее место: ' + b : q.sub) + (q.mult ? ', очки ×' + q.mult : ', вне зачёта')) + '</small></span></button></li>'; }).join('');
    $('weekSum').textContent = sum ? 'Твои очки за неделю: ' + sum + '. В зачёт идут ' + D.WEEK_BEST + ' лучших забегов.' : 'За каждый забег дают очки. В зачёт недели идут ' + D.WEEK_BEST + ' лучших.';
  }
  $('stageList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-stage]'); if (!b || b.disabled) return;
    prog().sel = +b.dataset.stage; save('dusty_stage'); showStages(); $('stageSheet').hidden = true;
  });
  // итог забега: место, очки, что открылось
  function countRun() {
    const p = prog(), n = g.level, pass = g.finalPos <= D.PASS, got = trial ? 0 : D.points(g), w = week();
    const prize = D.givePrizes(trial ? D.prizeBag(bag()) : bag(), n, g.finalPos), moon = n === D.LEVEL_MAX && g.finalPos === 1;
    const fresh = pass && !trial && n === p.open && n < D.LEVEL_MAX;
    let achs = [];
    if (!trial) {
      if (!p.best[n] || g.finalPos < p.best[n]) p.best[n] = g.finalPos;
      if (fresh) p.open = n + 1;
      if (pass && n < D.LEVEL_MAX) p.sel = n + 1; // дальше — следующий забег
      if (moon) { p.moon = 1; p.sel = MOON; }
      if (got) { w.runs.push(got); w.runs = w.runs.sort((a, b) => b - a).slice(0, D.WEEK_BEST); save('dusty_week'); }
      achs = D.giveAchs(bag(), book(), g, { best: p.best, hour: new Date().getHours() }); if (achs.length) { tab = 'ach'; for (const a of achs) picked['a' + a.shelf] = a.id; } else tab = 'race'; save('dusty_ach');
      save('dusty_stage'); save('dusty_prizes');
    }
    showStages(); showPrizes(); dress();
    return { pass, fresh, got, moon, prize, achs, sum: D.weekSum(w.runs), next: moon ? D.SECRET : n < D.LEVEL_MAX ? D.STAGES[n] : null };
  }

  /* ---------- призы: шкаф и карточка на финише ---------- */
  const PIC = G.DUSTY_PRIZES || {}, TIER = ['', '1 место', '2 место', '3 место', '4–10 места', 'остальным'], KIND = { wear: 'надеть', trail: 'включить', title: 'носить' };
  const h = (t) => D.say(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const pic = (k) => (D.sex === 'f' && PIC['f_' + k]) || PIC[k] || ''; // вещи на девушке сняты отдельно
  // картинка приза: вещи, шлейфы и медали запечены (prizes/*.webp), звание — табличка, справка — бумага с печатью
  const prizePic = (p, place) => (p.kind === 'title' ? '<span class="pz-plate">' + h(p.name) + '</span>'
    : p.kind === 'paper' ? '<span class="pz-paper"><b>Справка</b><i></i><i></i><i></i><u>Dusty</u></span>'
    : '<img alt="" src="' + pic((p.kind === 'trail' ? 't_' : '') + p.look) + '">' + (p.kind === 'medal' && place ? '<em>' + place + '</em>' : ''));
  let picked = {}; // что рассматривают в каждом ряду шкафа
  let tab = 'race'; // какая половина шкафа открыта: призы за места или ачивки
  const book = () => { const b = load('dusty_ach', {}); if (!b.ok) { mem.dusty_ach = D.achBook(b); Object.defineProperty(mem.dusty_ach, 'ok', { value: true }); } return mem.dusty_ach; };
  // полка: ряд вещей и строка про выбранную. tell(q, есть ли) → [заголовок, текст, полоска 0…1 или null]
  function shelf(key, title, sub, row, b, tell) {
    const cur = row.find((q) => q.id === picked[key]) || row.find((q) => b.got[q.id]) || row[0], got = b.got[cur.id], slot = D.prizeSlot(cur), on = slot && b.on[slot] === cur.id, [name, text, bar] = tell(cur, got);
    return '<li><h3>' + h(title) + '<span>' + h(sub) + '</span></h3><div class="pz-row">' + row.map((q) => { const w = D.prizeSlot(q); return '<button type="button" data-prize="' + q.id + '" data-shelf="' + key + '" class="' + (b.got[q.id] ? '' : 'no ') + (q === cur ? 'cur ' : '') + (w && b.on[w] === q.id ? 'on' : '') + '" aria-label="' + h(b.got[q.id] ? q.name : 'Ещё нет: ' + tell(q)[0]) + '">' + prizePic(q, b.got[q.id]) + '</button>'; }).join('') + '</div>' +
      '<div class="pz-info"><p><b>' + h(name) + '</b><span>' + h(text) + '</span>' + (bar == null ? '' : '<i class="pz-bar"><u style="width:' + Math.round(bar * 100) + '%"></u></i>') + '</p>' + (got && slot ? '<button type="button" class="pz-on" data-wear="' + cur.id + '">' + (on ? 'Снять' : KIND[cur.kind][0].toUpperCase() + KIND[cur.kind].slice(1)) + '</button>' : '') + '</div></li>';
  }
  const LOCKED = ['', null, 'Шлейф. Останется за тобой в любом забеге.', 'Звание. Подпись под твоим именем.', 'Деревянная медаль. Первой тройке не дают, как ни проси.', 'Просто добеги. Не очень быстро.'];
  function showPrizes() {
    const p = prog(), moon = p.moon || showMe, all = D.PRIZES.filter((q) => q.race <= D.LEVEL_MAX || moon), full = all.concat(D.ACHS), b = showMe === 'prizes' ? full.reduce((q, r) => { q.got[r.id] = [1, 1, 2, 3, 7, 41][r.tier]; return q; }, { got: {}, on: bag().on }) : bag();
    const n = (l) => l.filter((q) => b.got[q.id]).length, have = n(full), best = p.best, bk = book();
    $('prizeCount').textContent = have + ' из ' + full.length; $('prizeBtn').querySelector('img').src = pic((D.prize(b.on.head) || D.prize(b.on.back) || D.prize(b.on.waist) || {}).look || 'ushanka'); $('prizeBtn').classList.toggle('none', !have);
    const t = D.prize(b.on.title); $('myTitle').textContent = t ? D.say(t.name) : ''; $('myTitle').hidden = !t;
    for (const [id, k, l, name] of [['tabRace', 'race', all, 'За места'], ['tabAch', 'ach', D.ACHS, 'Ачивки']]) { $(id).setAttribute('aria-pressed', tab === k); $(id).innerHTML = name + ' <small>' + n(l) + ' из ' + l.length + '</small>'; }
    $('prizeGoal').textContent = tab === 'ach' ? 'Каждая ачивка даёт вещь. Некоторые секретные: сделай что-нибудь странное и узнаешь.' : 'Приз дают за любое место, даже за сороковое. Что надеваешь здесь, в том и бежишь.';
    $('prizeList').innerHTML = tab === 'ach' ? D.ACH_SHELVES.map(([title, sub], i) => shelf('a' + i, title, sub, D.ACHS.filter((a) => a.shelf === i), b, (a, got) => {
      if (got) return [a.name, a.title + '. ' + a.note + '.', null];
      if (a.hint) return ['Секретная', a.hint + '.', null];
      const k = D.achHave(a, bk, best); return [a.title, a.how + '.' + (a.sum || a.id === 'a-belt' ? ' Пока ' + k + ' из ' + a.need + '.' : ''), a.sum || a.id === 'a-belt' ? k / a.need : null];
    })).join('') : D.STAGES.concat(moon ? [D.SECRET] : []).map((st, i) => shelf('r' + (i + 1), st.name, trackName(i + 1), D.PRIZES.filter((q) => q.race === i + 1), b, (q, got) => got ? [q.name, q.note + '.', null]
      : [TIER[q.tier][0].toUpperCase() + TIER[q.tier].slice(1), q.tier === 1 ? q.hint + '. Первый забирает заодно шлейф и звание.' : LOCKED[q.tier], null])).join('');
  }
  for (const [id, k] of [['tabRace', 'race'], ['tabAch', 'ach']]) $(id).addEventListener('click', () => { tab = k; showPrizes(); A.play('click'); });
  /* Кто бежит: парень или девушка (решение заказчика, 28.12.2026). По умолчанию — как в профиле: приложение открывает игру
     с ?sex=F или ?sex=M (поле gender из /me). Своя кнопка на заставке важнее профиля и запоминается. */
  function setSex(v, keep) {
    D.sex = v === 'f' ? 'f' : 'm'; if (keep) try { G.localStorage.setItem('dusty_sex', D.sex); } catch (e) { /* хранилище недоступно */ }
    if (R.setSex) R.setSex(D.sex); const b = $('sexBtn'); b.hidden = !R.setSex; b.querySelector('img').src = PIC['who_' + D.sex] || ''; b.querySelector('b').textContent = D.sex === 'f' ? 'Она' : 'Он'; b.setAttribute('aria-label', 'Бежит ' + (D.sex === 'f' ? 'девушка' : 'парень') + '. Сменить'); showPrizes(); startStill();
  }
  function firstSex() { // своя кнопка → профиль из адреса → профиль с прошлого запуска → парень
    const ls = (k, v) => { try { if (v) G.localStorage.setItem(k, v); return G.localStorage.getItem(k); } catch (e) { return null; } }, q = (/[?&]sex=([fm])/i.exec(G.location.search) || [])[1];
    return ls('dusty_sex') || (q ? (ls('dusty_sex_profile', q.toLowerCase()), q.toLowerCase()) : ls('dusty_sex_profile')) || 'm';
  }
  $('sexBtn').addEventListener('click', () => { setSex(D.sex === 'f' ? 'm' : 'f', true); A.play('click'); });
  const toggle = (id) => { const p = D.prize(id), s = p && D.prizeSlot(p), b = bag(); if (!s || (!b.got[id] && showMe !== 'prizes')) return; if (b.on[s] === id) delete b.on[s]; else b.on[s] = id; if (!trial) save('dusty_prizes'); dress(); showPrizes(); A.play('click'); };
  $('prizeList').addEventListener('click', (e) => {
    const w = e.target.closest('[data-wear]'), q = e.target.closest('[data-prize]');
    if (w) toggle(w.dataset.wear); else if (q) { picked[q.dataset.shelf] = q.dataset.prize; showPrizes(); }
  });
  $('fPrize').addEventListener('click', (e) => { const w = e.target.closest('[data-wear]'); if (w) { toggle(w.dataset.wear); w.textContent = bag().on[D.prizeSlot(D.prize(w.dataset.wear))] === w.dataset.wear ? 'Снять' : 'Надеть'; } });
  const wearBtn = (p) => { const s = D.prizeSlot(p); return s && p.kind === 'wear' && !trial ? '<button type="button" class="pz-on" data-wear="' + p.id + '">' + (bag().on[s] === p.id ? 'Снять' : 'Надеть') + '</button>' : ''; };
  const card = (p, over, more, cls) => '<div class="fin-prize ' + cls + '"><div class="pz-pic">' + prizePic(p, g.finalPos) + '</div><div><small>' + h(over) + '</small><b>' + h(p.name) + '</b><span>' + h(p.note) + '.</span>' + more + wearBtn(p) + '</div></div>';
  function finishPrize(run) {
    const p = run.prize.main, again = !run.prize.fresh.includes(p.id);
    $('fPrize').innerHTML = card(p, again ? 'Такой приз у тебя уже есть' : 'Твой приз за ' + g.finalPos + ' место', run.prize.extra.length ? '<p>К нему ' + run.prize.extra.map((q) => (q.kind === 'trail' ? 'шлейф ' : 'звание ') + '«' + h(q.name) + '»').join(' и ') + '.</p>' : '', 't' + p.tier) +
      run.achs.map((a) => card(a, 'Ачивка «' + a.title + '»', '', 'ach')).join('');
  }

  // ачивка выполнена прямо на бегу — говорим сразу, вещь выдаём на финише
  function achTell() {
    if (trial || !g) return; const told = g._ach || (g._ach = {});
    for (const a of D.achLive(g, book(), bag().got)) if (!told[a.id]) { told[a.id] = 1; const n = D.say(a.name); D.Msg.toast(('Ачивка: ' + D.say(a.title)).toUpperCase(), 'добеги, и твоя вещь: ' + n[0].toLowerCase() + n.slice(1), 'star'); A.play('bonus'); }
  }
  const showLevel = showMe === 'duck' ? D.LEVEL_MAX : showMe === 'moon' ? MOON : 0;
  const hello = () => D.Msg.big(D.stageOf(g.level).name.toUpperCase(), D.R.name + ', ' + (g.level === MOON ? 'вне зачёта и притяжения' : g.level < D.LEVEL_MAX ? 'дальше пускает тройка' : 'выше только Кипчоге'));
  // экран подготовки: пока собираются мир и свет, бегун делает то же, что все в стартовом городке
  const PREP = ['Завязываем шнурки на два узла', 'Ищем четвёртую булавку для номера', 'Стоим в очереди в синюю кабинку', 'Часы ловят спутники, мы — волну', 'Мажем всё, что может натереть', 'Обещаем себе не стартовать быстро']; let prepT = 0, prepI = 0, prepP = 0, ready = null; // ready — что сказать, когда всё готово
  function loadUI(p, first) {
    const el = $('load'); if (first) { prepT = performance.now(); prepI = Math.floor(Math.random() * PREP.length); prepP = 0; $('loadImg').src = trackImg(g.level); $('loadName').textContent = D.R.name; $('loadTxt').textContent = PREP[prepI]; el.classList.add('show'); }
    prepP = Math.max(prepP, p); $('loadBar').style.setProperty('--p', Math.round(prepP * 100) + '%'); if (performance.now() - prepT > 1500) { prepT = performance.now(); prepI = (prepI + 1) % PREP.length; $('loadTxt').textContent = PREP[prepI]; }
  }
  /* Живая заставка (решение заказчика, 28.12.2026: фотореализм): это старт выбранного забега, а не отдельная сцена. Пока игрок смотрит на экран,
     мир готовится по частям; до готовности стоит снимок того же места (DUSTY_STARTS), потом картинка оживает, и «Старт» уже ничего не ждёт.
     Готовим, только пока экран не трогают. Дважды подряд не догрузилось (похоже, систему сорвало по памяти) — готовим по кнопке, как раньше. */
  const PRE = 'dusty_pre', preFails = () => { try { return +(G.localStorage.getItem(PRE) || 0); } catch (e) { return 0; } }, preMark = (n) => { try { if (n) G.localStorage.setItem(PRE, String(n)); else G.localStorage.removeItem(PRE); } catch (e) { /* хранилище недоступно */ } };
  let pre = null, touchAt = -1e9, drawn = 0; const preOff = preFails() >= 2; if (preOff) preMark(1);
  for (const ev of ['pointerdown', 'pointermove', 'scroll']) document.addEventListener(ev, () => { touchAt = performance.now(); }, { capture: true, passive: true });
  const levelNow = () => showLevel || prog().sel, startKey = () => [levelNow(), routeOf(levelNow()), rivalLane, roster.mode, roster.participants.length].join();
  const newRun = () => D.newGame(roster.participants, (Date.now() ^ (Math.random() * 1e9)) >>> 0, { rivalLane, level: levelNow(), route: routeOf(levelNow()) });
  function startStill() { const im = $('startImg'), s = (G.DUSTY_STARTS || {})[routeOf(levelNow()) + (D.sex === 'f' ? '-f' : '')] || ''; if (im && im.getAttribute('src') !== s) { if (s) im.src = s; else im.removeAttribute('src'); } }
  // мир следующего забега — по частям, в паузах между касаниями; true — готов
  function prepare(now, wait) {
    const key = startKey(); if (!pre || pre.key !== key) { pre = { key, at: now, g: null, ok: false, n: 0, dt: 0 }; $('start').classList.remove('live'); startStill(); D.Start.reset(); }
    if (preOff || showMe === 'duck') return false; if (pre.ok) return true;
    if (now - pre.at < wait || D.Start.ptr.down || performance.now() - touchAt < 220) return false;
    if (!pre.g) { pre.g = newRun(); dress(); preMark(preFails() + 1); }
    if (R.load(pre.g) < 1) return false; pre.ok = true; preMark(0); return true;
  }
  function menuFrame(now, dt) {
    if (!R.load || !D.Start) { R.drawHero($('heroCanvas'), now / 1000); return; } // без WebGL2 — плоская заставка
    if (!prepare(now, 400)) return;
    if (reduced() || document.querySelector('#start .sheet:not([hidden])')) return; // под шторкой картинка стоит
    pre.dt += dt; if (now - drawn < 29 && !D.Start.busy()) return; drawn = now; // на заставке хватает 30 кадров в секунду; камеру крутят — рисуем каждый
    R.render(pre.g, Math.min(0.05, pre.dt), { musicLevel: 0, start: 1 }); pre.dt = 0; if (++pre.n === 2) $('start').classList.add('live');
  }
  function startRun() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    const p0 = pre && pre.g && pre.key === startKey() ? pre : null, hot = !!(p0 && p0.ok); pre = null; if (!hot) preMark(0);
    g = p0 ? p0.g : newRun(); dress();
    if (showMe === 'duck') { g.pz = D.kmToZ(41.86); g.t = 118; g.gel = g.drink = g.food = 20; for (const rv of g.rivals) { rv.T = 1e6; rv.z0 -= 9000; } } // сразу к финишу, все позади
    $('finTitle').firstChild.textContent = D.R.finish + ' ';
    dropRun();
    paused = false; finishDelay = 0; hudT = 0;
    clearBig();
    state = R.load && !hot ? 'loading' : 'countdown'; countT = 0; countShown = -1; lastStep = 0;
    if (hot) { const el = $('start'); el.classList.add('leaving'); setTimeout(() => el.classList.remove('leaving'), 360); } // надписи тают, картинка та же
    show(null); if (state === 'loading') loadUI(0, true);
    document.body.classList.add('playing');
    buildTrackTicks();
    A.setPaused(false);
    if (state === 'countdown') hello(); else ready = hello;
    updateHUD(true);
  }
  /* Сохранённый забег: если страницу перезагрузила система, а не игрок, — сразу продолжаем с того же места.
     Пишем в localStorage; если приложение его не даёт — в history.state (переживает перезагрузку страницы). */
  const RUN = 'dusty_run';
  let resumes = 0, runT = 0, userPause = false; // userPause — паузу нажал игрок, а не система
  function saveRun(force) {
    const now = performance.now();
    if (!force && now - runT < 1000) return;
    runT = now;
    const s = state === 'run' || state === 'countdown' ? D.saveGame(g) : null;
    if (!s) return;
    s.ms = Date.now(); s.mode = roster.mode; s.resumes = resumes; s.byUser = userPause;
    let ok = false;
    try { G.localStorage.setItem(RUN, JSON.stringify(s)); ok = true; } catch (e) { /* хранилище недоступно */ }
    if (!ok) try { G.history.replaceState({ dustyRun: s }, ''); } catch (e) { /* и так нельзя — играем без сохранения */ }
  }
  function dropRun() {
    resumes = 0; userPause = false;
    try { G.localStorage.removeItem(RUN); } catch (e) { /* нет хранилища */ }
    try { if (G.history.state && G.history.state.dustyRun) G.history.replaceState(null, ''); } catch (e) { /* нет истории */ }
  }
  function readRun() {
    let s = null;
    try { s = JSON.parse(G.localStorage.getItem(RUN) || 'null'); } catch (e) { /* нет хранилища */ }
    try { if (!s && G.history.state) s = G.history.state.dustyRun || null; } catch (e) { /* нет истории */ }
    return s;
  }
  // true — забег продолжен. Оборвался только что — отсчёт и вперёд; давно или стоял на паузе — экран паузы, решает игрок
  function resumeRun() {
    const s = readRun();
    if (!s) return false;
    const age = Date.now() - s.ms;
    let ng = null;
    if (s.mode === roster.mode && age >= 0 && age < 12 * 3600e3) try { ng = D.loadGame(roster.participants, s); } catch (e) { ng = null; }
    if (!ng) { dropRun(); return false; }
    g = ng; resumes = (s.resumes | 0) + 1;
    // каждый обрыв — на ступень легче графика: если телефону не хватает памяти, повтор вероятно пройдёт
    if (R.startLighter) R.startLighter(resumes);
    paused = false; finishDelay = 0; hudT = 0; clearBig();
    state = R.load ? 'loading' : 'countdown'; countT = 0; countShown = -1; lastStep = Math.floor(g.phase / Math.PI); if (R.load) loadUI(0, true);
    $('finTitle').firstChild.textContent = D.R.finish + ' ';
    show(null); document.body.classList.add('playing'); buildTrackTicks(); updateHUD(true);
    { const say = () => toast('ПРОДОЛЖАЕМ', 'с ' + D.zToKm(g.pz).toFixed(1).replace('.', ',') + ' км — ничего не потеряно', 'good'); if (state === 'loading') ready = say; else say(); }
    userPause = !!s.byUser;
    if (age > 60e3 || s.byUser || resumes > 3 || document.hidden) setPause(true);
    return true;
  }
  function setPause(p) {
    if (state !== 'run' && state !== 'countdown' && state !== 'loading') return;
    paused = p; if (!p) userPause = false;
    bbSave(); saveRun(true);
    A.setPaused(p);
    show(p ? 'pause' : null);
    if (!p) last = performance.now();
  }
  function toMenu() {
    bbSave('menu'); dropRun();
    state = 'menu'; paused = false; g = null; clearBig();
    document.body.classList.remove('playing');
    $('countdown').classList.remove('show');
    A.updateMusic(0); A.updateCrowd(0); A.updatePack(0); A.setPaused(false);
    show('start');
  }
  $('btnStart').addEventListener('click', startRun);
  $('btnAgain').addEventListener('click', startRun);
  $('btnRestart').addEventListener('click', startRun);
  $('btnResume').addEventListener('click', () => setPause(false));
  $('btnMenu').addEventListener('click', toMenu);
  $('btnMenu2').addEventListener('click', toMenu);
  $('btnPause').addEventListener('click', () => { userPause = !paused; setPause(!paused); });

  /* ---------- HUD ---------- */
  const fmt = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const fmtMS = (s) => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const meter = (id, val, pct, low) => {
    const el = $(id); pct = Math.round(Math.max(0, Math.min(100, pct)));
    if (!same('v' + id, String(val))) el.querySelector('em').textContent = val;
    if (!same('w' + id, pct)) el.querySelector('i').style.width = pct + '%';
    if (!same('l' + id, !!low)) el.classList.toggle('low', !!low);
  };
  function buildTrackTicks() {
    const tr = $('track');
    tr.querySelectorAll('s').forEach((s) => s.remove());
    D.DISTRICTS.slice(1).forEach((d) => { const s = document.createElement('s'); s.style.left = (d.from / D.KM_TOTAL * 100) + '%'; tr.appendChild(s); });
  }
  let lastChips = '';
  // Плашки пишем в страницу, только если значение изменилось: каждая запись — это перерисовка слоя HUD поверх 3D
  const seen = new Map();
  const same = (k, v) => { if (seen.get(k) === v) return true; seen.set(k, v); return false; };
  const setT = (id, v) => { v = String(v); if (!same('t' + id, v)) $(id).textContent = v; };
  const setC = (id, cls, on) => { on = !!on; if (!same('c' + id + cls, on)) $(id).classList.toggle(cls, on); };
  function updateHUD(force) {
    if (!g) return;
    const km = Math.min(D.KM_TOTAL, D.zToKm(g.pz));
    setT('hDist', km.toFixed(1).replace('.', ','));
    setT('hTime', fmt(g.finished ? g.result : D.raceTime(g)));
    setT('hPos', g.position + '/' + g.total);
    // запасы — в секундах игры; за 5 с до конца шкала жёлтая, пустая — красная
    for (const [id, k] of [['mGel', 'gel'], ['mDrink', 'drink'], ['mFood', 'food']]) {
      meter(id, Math.ceil(g[k]) + ' с', g[k] / D.SUPPLY[k] * 100, g.warn[k]);
      setC(id, 'empty', g[k] <= 0);
    }
    meter('mHr', Math.round(g.hr), (g.hr - 60) / 1.4, g.hr > 180);
    // фактический каденс: с бустером, пустыми запасами и сбитым темпом
    meter('mCad', Math.round(g.cadEff), (g.cadEff - 120) / (D.CAD.boost - 120) * 100, g.cadEff < g.cad);
    // кнопка шота: что в кармане и сколько; светится, а «дышит» — только когда шот правда нужен
    const kind = g.pocket[0] || '', need = !!kind && (g.knock || g.walking || g.warn.gel || g.warn.drink || g.oopsT > 0);
    for (const v of D.ITEMS.boost.variants) setC('shotBtn', v.id, kind === v.id);
    setC('shotBtn', 'has', !!kind); setC('shotBtn', 'two', g.pocket.length > 1);
    setC('shotBtn', 'beat', need && !reduced() && Math.floor(performance.now() / 300) % 2); // переключение класса, а не CSS-анимация
    setT('shotName', kind ? D.ITEMS.boost.variants.find((v) => v.id === kind).name : 'пусто');
    const left = (g.oopsT / D.SHOT.oops * 283).toFixed(0); if (!same('oops', left)) $('shotLeft').setAttribute('stroke-dasharray', left + ' 283');
    setT('hDistrict', D.DISTRICTS[g.district].name);
    const pr = (km / D.KM_TOTAL * 100).toFixed(1); if (!same('prog', pr)) $('hProg').style.width = pr + '%';
    for (const [id, k, what] of [['wGel', 'gel', 'гель'], ['wDrink', 'drink', 'питьё'], ['wFood', 'food', 'еда']]) {
      const out = g[k] <= 0;
      setC(id, 'show', g.warn[k]); setC(id, 'out', out);
      const walkRes = D.WALK.supplies.includes(k);
      if (g.warn[k]) setT(id, out ? 'Нет: ' + what + (walkRes ? ' — идёшь шагом' : ' — каденс −' + D.CAD.empty) : what[0].toUpperCase() + what.slice(1) + ' закончится через ' + Math.ceil(g[k]) + ' с');
    }
    let chips = '';
    if (g.boostT > 0) chips += '<span class="chip c-caff">' + D.ITEMS.boost.variants.find((v) => v.id === g.boostKind).name + ' · ' + D.CAD.boost + ' · ' + Math.ceil(g.boostT) + ' с</span>';
    if (g.pacerT > 0) chips += '<span class="chip c-pacer">Пейсер ' + Math.ceil(g.pacerT) + ' с</span>';
    if (g.walking) chips += '<span class="chip c-walk">Идёшь шагом — нужен ' + D.WALK.supplies.filter((k) => g[k] <= 0).map((k) => D.SUPPLY_NAME[k]).join(' и ') + '</span>';
    if (g.oopsT > 0) chips += '<span class="chip c-walk">Пей шот: ' + Math.ceil(g.oopsT) + ' с — и ошибка сотрётся</span>';
    else if (g.knock && !g.walking) chips += '<span class="chip c-slow">' + (g.gel > 0 && g.drink > 0 ? 'Разгоняешься: ' + Math.round(g.cad) : 'Каденс не растёт — нужен ' + D.WALK.supplies.filter((k) => g[k] <= 0).map((k) => D.SUPPLY_NAME[k]).join(' и ')) + '</span>';
    if (chips !== lastChips) { $('chips').innerHTML = chips; lastChips = chips; }
    const sh = (chips ? 1 : 0) + '' + g.warn.gel + g.warn.drink + g.warn.food;
    if (force === 1 || !same('hudH', sh)) D.Msg.top = Math.round($('hud').getBoundingClientRect().bottom) || 130; // под плашкой — место для сообщений
  }

  // сообщения рисуются на холсте забега (labels.js, D.Msg), а не элементами страницы
  function toast(title, sub, tone) { D.Msg.toast(title, sub, tone); }

  // Крупное предупреждение о запасе: всплывает по центру и улетает с уменьшением в свою плашку под HUD.
  // Несколько подряд — по очереди: следующее появляется, когда предыдущее уже улетает.
  const bigQueue = [];
  let bigBusy = false;
  function bigWarn(res, out, custom) { bigQueue.push({ res, out, custom }); if (!bigBusy) nextBig(); }
  function clearBig() {
    bigQueue.length = 0; bigBusy = false;
    D.Msg.clear();
  }
  function nextBig() {
    const it = bigQueue.shift();
    if (!it || !g || state === 'done' || state === 'menu') { bigBusy = false; return; }
    // пока ждало очереди, запас уже пополнили (или он кончился — тогда покажем «нет»)
    if (it.custom ? !g.walking : it.out ? g[it.res] > 0 : !g.warn[it.res] || g[it.res] <= 0) return nextBig();
    bigBusy = true;
    const w = { gel: ['ГЕЛЬ', 'ГЕЛЯ', 'гель'], drink: ['ПИТЬЁ', 'ПИТЬЯ', 'питьё'], food: ['ЕДА', 'ЕДЫ', 'еду'] }[it.res];
    const walkRes = D.WALK.supplies.includes(it.res);
    D.Msg.big(it.custom ? it.custom[0] : it.out ? 'НЕТ ' + w[1] : w[0] + ' — 5 СЕКУНД',
      it.custom ? it.custom[1] : it.out ? (walkRes ? 'через секунду — шаг. Подбери ' + w[2] : 'каденс −' + D.CAD.empty + ' — подбери ' + w[2]) : 'скоро закончится — возьми ' + w[2], it.out);
    setTimeout(nextBig, 1300);
  }

  function handleEvents() {
    for (const e of g.events) {
      switch (e.kind) {
        case 'item':
          toast(e.title, e.sub, 'good');
          A.play(e.type === 'boost' ? 'pocket' : e.type === 'highfive' ? 'clap' : e.type === 'pacer' ? 'bonus' : 'pickup');
          if (e.type === 'highfive') A.cheer(1);
          if (G.navigator && navigator.vibrate && !reduced()) try { navigator.vibrate(12); } catch (x) { /* нет вибрации */ }
          break;
        case 'hit':
          toast(e.title, e.sub, 'bad');
          A.play('hit'); if (e.type === 'photographer') A.play('flash');
          A.groan(crowdLevel(g));
          if (G.navigator && navigator.vibrate) try { navigator.vibrate(40); } catch (x) { /* нет вибрации */ }
          break;
        case 'shot': case 'forgive':
          toast(e.title, e.sub, 'good'); A.play('shot'); A.cheer(e.kind === 'forgive' ? 1 : 0.6); updateHUD();
          if (G.navigator && navigator.vibrate && !reduced()) try { navigator.vibrate(30); } catch (x) { /* нет вибрации */ }
          break;
        case 'shotNo': toast(e.title, e.sub, 'info'); A.play('tick'); break;
        case 'shield': toast(e.title, e.sub, 'good'); A.play('shield'); break;
        case 'district': toast(e.title, '', 'info'); break;
        case 'info': toast(e.title, e.sub, 'info'); break;
        case 'km': toast(e.title, e.sub, 'info'); A.play('bonus'); break;
        case 'warn': updateHUD(true); bigWarn(e.res, false); A.play('tick'); break;
        case 'empty': updateHUD(true); bigWarn(e.res, true); A.play('hit'); break;
        case 'walk': updateHUD(true); bigWarn(e.res, true, [e.title, e.sub]); A.play('walk'); break;
        case 'run': updateHUD(true); toast(e.title, e.sub, 'good'); A.play('bonus'); A.cheer(0.8); break;
        case 'star': toast(e.title, e.sub, 'star'); A.play('bonus'); A.cheer(0.6); break;
        case 'jump': A.play('jump'); break;
        case 'honk': A.play(D.R.honk || 'honk'); break;
        case 'finish': A.play('finish'); break;
        case 'shout': A.shout(e.id); break;
      }
    }
    g.events.length = 0;
  }

  // шаг героя — звук на каждой смене опорной ноги (в прыжке тихо)
  let lastStep = 0;
  function stepSound(track) {
    const n = Math.floor(g.phase / Math.PI);
    if (n !== lastStep) { lastStep = n; if (g.y < 0.05) A.step(track, g.hr, n, g.walkFrac || 0); }
  }
  // сколько соперников бежит рядом с героем (их шаги слышно)
  function packNear(g) {
    let n = 0;
    for (const rv of g.rivals) { const dz = rv.z - g.pz; if (dz > -7 && dz < 9) n++; }
    return n;
  }
  // громкость болельщиков: сколько людей рядом на набережной, у финиша — громче
  function crowdLevel(g) {
    const f = g.scenery.fans, z0 = g.pz - 25;
    let lo = 0, hi = f.length, n = 0;
    while (lo < hi) { const m = (lo + hi) >> 1; if (f[m].z < z0) lo = m + 1; else hi = m; }
    for (let i = lo; i < f.length && f[i].z < g.pz + 45; i++) n++;
    const toEnd = D.WORLD_LEN - g.pz;
    return D.clamp(0.22 + n / 28 + (toEnd < 120 ? (1 - toEnd / 120) * 0.6 : 0), 0, 1);
  }

  function showFinish() {
    bbSave('finish'); dropRun();
    state = 'done';
    A.updateMusic(0); A.updateCrowd(0); A.updatePack(0); A.roar(0);
    $('fTime').textContent = fmt(g.result);
    const gm = Math.floor(g.finishT / 60), gs = Math.floor(g.finishT % 60);
    $('fFormula').textContent = 'На трассе — ' + fmt(g.finishT * D.TIME_SCALE) + ' (' + gm + ' мин ' + String(gs).padStart(2, '0') + ' с игры: секунда идёт за минуту марафона). Итоговое время — со штрафами и бонусами.' +
      (g.recordCapped ? ' Быстрее 2:00:00 финишировать нельзя — результат упёрся в рекорд-лимит. Идеальный забег!' : '');
    // вывод двумя строками: место и коротко почему (подробности — в примечании ниже)
    $('fPos').textContent = g.finalPos + ' место из ' + g.total;
    const run = countRun(), st = D.stageOf(g.level), moonRun = g.level === MOON; finishPrize(run);
    $('fWhy').textContent = g.finalPos === 1 ? 'победа!' : run.pass ? 'есть тройка!' : g.finalPos <= 10 ? 'тройка рядом' : 'нужна тройка';
    // что дальше: название следующего забега — крупно, шрифтом заголовков
    $('fNext').className = 'fin-next' + (run.pass ? ' ok' : '');
    $('fNextLbl').textContent = run.moon ? 'Об этом забеге нигде не написано' : moonRun ? 'Секретный забег' : !run.next ? (run.pass ? 'Пройдены все пять забегов' : 'Забег 5 из 5') : run.pass ? (run.fresh ? 'Открыт забег ' : 'Дальше забег ') + (g.level + 1) + ' из ' + D.LEVEL_MAX : 'Чтобы открыть следующий, приди в тройке';
    $('fNextName').textContent = run.next && run.pass ? run.next.name : st.name;
    $('fNextSub').textContent = run.next && run.pass ? 'Трасса: ' + trackName(g.level + 1) + '. ' + run.next.sub[0].toUpperCase() + run.next.sub.slice(1) : run.pass || moonRun ? 'Трасса: ' + D.R.name : 'Забег ' + g.level + ' из ' + D.LEVEL_MAX + ', трасса ' + D.R.name;
    $('fNextImg').src = trackImg(run.next && run.pass ? g.level + 1 : g.level); $('fNext').classList.toggle('moon', run.moon || moonRun);
    $('fPts').textContent = trial ? 'Пробный забег: очки не идут' : moonRun ? 'Луна вне зачёта: очков тут не дают' : '+' + pts(run.got) + '. За неделю: ' + run.sum;
    $('btnAgainText').textContent = run.moon ? 'Бежать по Луне' : run.next && run.pass ? 'Следующий забег' : 'Бежать снова';
    // тройка лидеров и строка игрока со временем (время — только у игрока)
    const pd = D.podium(g), esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const row = (e) => e.me ? '<li class="me"><i>' + e.pos + '</i><span>Ты' + (bag().on.title ? '<small>' + h(D.prize(bag().on.title).name) + '</small>' : '') + '</span><b>' + fmt(pd.me.time) + '</b></li>'
      : '<li class="p' + e.pos + (e.star ? ' star' : '') + '"><i>' + e.pos + '</i><span>' + (e.star ? '<em>★</em>' : '') + esc(e.name) + '</span></li>';
    $('fPodium').innerHTML = pd.top.map(row).join('') + (pd.me.pos > 3 ? (pd.me.pos > 4 ? '<li class="gap" aria-hidden="true">···</li>' : '') + row({ me: true, pos: pd.me.pos }) : '');
    $('fOvt').textContent = g.overtakes;
    $('fBonus').textContent = '−' + fmtMS(g.bonus);
    $('fPen').textContent = '+' + fmtMS(g.penalty);
    const names = { gel: 'гели', drink: 'питьё', food: 'еда', boost: 'шоты', pacer: 'пейсер', highfive: '«дай пять»' };
    const hn = { puddle: 'лужи', fanbarrier: 'фан-барьеры', photographer: 'фотографы', dog: 'собаки', scooter: 'самокатчики', rider: 'встречные самокаты', truck: 'поливалка', volunteer: 'волонтёры', runner: 'бегуны' }; if (D.R.many) Object.assign(hn, D.R.many);
    const it = Object.keys(g.stats.items).map((k) => names[k] + ' ×' + g.stats.items[k]).join(', ');
    const ht = Object.keys(g.stats.hits).map((k) => hn[k] + ' ×' + g.stats.hits[k]).join(', ');
    $('fItems').textContent = 'Подобрано: ' + (it || 'ничего') + '.';
    $('fHits').textContent = 'Столкновения: ' + (ht || 'ни одного') + (g.forgiven ? ', одно стёрто шотом' : '') + (g.stats.shield ? '; пейсер защитил ×' + g.stats.shield : '') + '.';
    // сколько шли пешком (секунда игры = минута марафона)
    if (g.stats.walks) $('fHits').textContent += ' Шагом: ' + g.stats.walks + ' раз, ' + Math.round(g.stats.walkSec) + ' мин марафона — вовремя бери гель и питьё.';
    const nSt = g.rivals.filter((rv) => rv.star).length, slips = [];
    if (g.stats.walks) slips.push(D.say('переходил{а} на шаг'));
    if (g.stats.empties) slips.push('кончался запас');
    const starNote = (g.clean ? 'Чистый забег: очков на четверть больше. ' : slips.length ? 'Время съело то, что ты ' + slips.join(' и ') + '. ' : '') +
      (nSt && g.starsAhead ? 'Звёзд бега впереди: ' + g.starsAhead + ' из ' + nSt + '. Пей все шоты и хватай ништяки. ' : '');
    $('fNote').textContent = starNote +
      (roster.mode === 'demo' ? 'Соперники — демонстрационный список вымышленных бегунов.' : roster.mode === 'club' ? 'Соперники — участники клуба «Пыльные Гантели».' : 'Соперники загружены из файла «' + roster.file + '».') +
      ' Трасса — художественная адаптация, не GPS-копия.';
    show('finish'); $('finish').scrollTop = 0; // итог всегда открывается сверху
    document.body.classList.remove('playing');
  }

  /* ---------- управление ---------- */
  const reduced = () => !!(reduceMQ && reduceMQ.matches);
  function act(a) {
    if (!g || paused || state !== 'run') return;
    D.act(g, a);
    if (a === 'shot') updateHUD(); // кнопка отвечает сразу
  }
  G.addEventListener('keydown', (e) => {
    const k = e.key, c = e.code;
    let handled = true;
    if (state === 'menu' && (k === 'Enter') && document.activeElement === document.body) { startRun(); }
    else if (k === 'ArrowLeft' || c === 'KeyA') act('left');
    else if (k === 'ArrowRight' || c === 'KeyD') act('right');
    else if (k === ' ' || k === 'ArrowUp' || c === 'KeyW') { if (state === 'run' || state === 'countdown') act('jump'); else handled = false; }
    else if (k === 'ArrowDown') act('shot');
    else if (k === 'p' || k === 'P' || c === 'KeyP' || k === 'Escape') { if (state === 'run' || state === 'countdown') setPause(!paused); else handled = false; }
    else if (c === 'KeyM') toggleSound();
    else handled = false;
    if (handled && (state === 'run' || state === 'countdown')) e.preventDefault();
  });
  {
    const b = $('shotBtn'), stop = () => b.classList.remove('on');
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); act('shot'); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, stop);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  // свайпы по игровому полю
  let ts = null;
  const cvs = $('game');
  // Во время забега касание поля отменяем сразу (preventDefault на touchstart): иначе свайп, начатый у края экрана, Safari
  // на iPhone принимает за свой жест «назад/вперёд» и уводит страницу — игра «сама» оказывается в меню (заказчик, 15.12.2026:
  // обрывается только когда играешь, без касаний — нет). Кнопки каденса и паузы — отдельные элементы, их это не касается.
  // То же — для касаний мимо поля (плашки, область вокруг кнопок каденса). Паузе и звуку нужен обычный click — их не трогаем.
  document.addEventListener('touchstart', (e) => {
    if ((state === 'run' || state === 'countdown') && !paused && e.cancelable && !(e.target.closest && e.target.closest('.icon-btns'))) e.preventDefault();
  }, { passive: false });
  cvs.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0]; ts = { x: t.clientX, y: t.clientY, t: performance.now() };
    if ((state === 'run' || state === 'countdown') && !paused && e.cancelable) e.preventDefault();
  }, { passive: false });
  cvs.addEventListener('touchend', (e) => {
    if (!ts) return; const t = e.changedTouches[0];
    const dx = t.clientX - ts.x, dy = t.clientY - ts.y, dur = performance.now() - ts.t; ts = null;
    // короткое касание в любом месте поля — прыжок; свайп — перестроение
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) { if (dur < 450) act('jump'); return; }
    if (Math.abs(dx) > Math.abs(dy)) act(dx < 0 ? 'left' : 'right'); else act(dy < 0 ? 'jump' : 'shot'); // вверх — прыжок, вниз — выпить шот: палец не надо уводить с дороги
  }, { passive: true });
  // мышь: клик по полю — прыжок
  cvs.addEventListener('mousedown', (e) => { if (e.button === 0) act('jump'); });
  // отключаем прокрутку и масштаб во время игры
  document.addEventListener('touchstart', () => document.body.classList.add('touch'), { passive: true, once: true });
  if (G.matchMedia && G.matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
  document.addEventListener('touchmove', (e) => { if (!e.target.closest('.screen')) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if ((state === 'run' || state === 'countdown') && !paused) setPause(true); else if (!paused) A.setPaused(true); } // свернули — тишина
    else if (!paused) A.setPaused(false);
  });
  G.addEventListener('pagehide', () => { if (state === 'run') saveRun(true); if ((state === 'run' || state === 'countdown') && !paused) setPause(true); });
  G.addEventListener('resize', () => { if (R) R.resize(); if (g) updateHUD(1); });
  if (reduceMQ && reduceMQ.addEventListener) reduceMQ.addEventListener('change', () => R && R.setReduced(reduceMQ.matches));

  /* ---------- игровой цикл ---------- */
  // замирание: кадр дольше 0,5 с. Пишем в журнал, что именно тормозило и что было перед этим
  const part = { rules: 0, events: 0, draw: 0 }; let lastEv = '';
  function frame(now) {
    if (state === 'run' && !paused && last && now - last > 500 && now - last < 60000 && !document.hidden && g && g.t > 1) keepLog('Замирание ' + ((now - last) / 1000).toFixed(1).replace('.', ',') + ' с на ' + D.zToKm(g.pz).toFixed(1).replace('.', ',') + ' км, сборка ' + VER + ': рисование ' + Math.round(part.draw) + ' мс, правила ' + Math.round(part.rules) + ' мс, события ' + Math.round(part.events) + ' мс, качество ' + (R.quality ? R.quality().level : '2D') + (lastEv ? ', перед этим: ' + lastEv : '') + '.');
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000 || 0));
    last = now;
    try {
      if (state === 'menu') {
        menuFrame(now, dt);
        A.roar(0.8); // заставка: ликование толпы
      } else if (g && !paused) {
        if (state === 'loading') { // мир и шейдеры — по частям; экран живой, полоса двигается
          const p = R.load(g); loadUI(p); A.roar(0.5); last = now;
          if (p >= 1) { $('load').classList.remove('show'); state = 'countdown'; countT = 0; last = 0; if (ready) ready(); ready = null; R.render(g, 0.001, { musicLevel: 0, start: reduced() ? 0 : 1 }); }
        } else if (state === 'countdown') {
          countT += dt;
          const n = 3 - Math.floor(countT / 0.6);
          if (n !== countShown) {
            countShown = n;
            const el = $('countdown');
            el.textContent = n > 0 ? String(n) : 'Марш!';
            el.classList.add('show');
            A.play(n > 0 ? 'tick' : 'go');
          }
          if (countT >= 1.8) { state = 'run'; setTimeout(() => { if (state !== 'countdown') $('countdown').classList.remove('show'); }, 450); }
          A.updateCrowd(0.7); A.roar(0.7); // старт: болельщики шумят
          R.render(g, dt, { musicLevel: 0, start: reduced() || g.pz > 1 ? 0 : Math.max(0, 1 - countT / 1.3) }); // камера уходит с заставки на своё место в забеге
        } else if (state === 'run') {
          const p0 = performance.now(); D.update(g, dt); const p1 = performance.now();
          if (g.events.length) lastEv = g.events.map((e) => e.kind + (e.type ? ' ' + e.type : '')).join(', ');
          handleEvents(); const p2 = performance.now(); part.rules = p1 - p0; part.events = p2 - p1;
          bbTick(); saveRun();
          // техно DJ KIM: в Лужниках — на всю зону поддержки, на точках Дасти — слышно издалека, на малых — тише
          let lvl = 0;
          for (const k of D.RAVE_KM) {
            const main = k === D.DJ_KM, range = main ? 420 : 220;
            lvl = Math.max(lvl, Math.pow(D.clamp(1 - Math.abs(g.pz - D.kmToZ(k)) / range, 0, 1), 1.5) * (main ? 1 : 0.65));
          }
          const zk = D.zToKm(g.pz);
          lvl = Math.max(lvl, D.clamp(1 - Math.max(D.TRACK_KM[0] - zk, zk - D.TRACK_KM[1], 0) / 0.6, 0, 1));
          A.updateMusic(lvl);
          A.updateCrowd(crowdLevel(g));
          // ликование толпы слышно на старте (стихает за первые метры) и на финишной прямой; между ними — только выкрики
          const toEnd = D.WORLD_LEN - g.pz;
          A.roar(Math.max(0.7 * D.clamp(1 - g.pz / 70, 0, 1), D.clamp(1 - toEnd / 160, 0, 1)));
          A.updatePack(packNear(g), zk >= D.TRACK_KM[0] && zk <= D.TRACK_KM[1]);
          stepSound(zk >= D.TRACK_KM[0] && zk <= D.TRACK_KM[1]);
          if (g.finished) { state = 'finishing'; finishDelay = 0; }
          const p3 = performance.now(); R.render(g, dt, { musicLevel: lvl }); part.draw = performance.now() - p3;
          hudT -= dt; if (hudT <= 0) { updateHUD(); hudT = 0.2; achTell(); }
        } else if (state === 'finishing') {
          // после финиша бегун плавно сбавляет; мир для результата уже зафиксирован
          finishDelay += dt;
          g.speed *= Math.pow(0.25, dt); g.pz += g.speed * dt; g.phase += dt * 6;
          A.updateMusic(0); A.updateCrowd(1); A.roar(1); A.updatePack(0); stepSound(false);
          R.render(g, dt, { musicLevel: 0 });
          if (finishDelay > 1.4) { updateHUD(true); if (duckTime()) startCut(); else showFinish(); }
        } else if (state === 'cut') {
          cutT += dt; const cue = D.DUCK_CUES[cutCue];
          if (cue && cutT >= cue[0]) { cutCue++; if (cue[1]) A.play(cue[1]); if (cue[2]) D.Msg.big(cue[2], cue[3]); }
          A.updateMusic(0); A.roar(cutT < 8 ? 1 : 0);
          if (cutT >= D.Duck.END) endCut(); else R.render(g, dt, { musicLevel: 0, cut: cutT });
        } else if (state === 'done') {
          // экран финиша: сцену не перерисовываем, а пока игрок смотрит результат, готовим следующий забег
          if (R.load && D.Start && !trial) prepare(now, 2600);
        }
      }
    } catch (err) {
      fatal('Игра остановилась из-за ошибки: ' + err.message);
      return;
    }
    requestAnimationFrame(frame);
  }

  /* Первое место в Бостоне: за победителем приезжает «Утка-1» и увозит на Луну (duck3d.js). Тап — пропустить.
     Кадры ведёт R.render по cutT; подписи и звуки — здесь: [секунда, звук, заголовок, строка] */
  D.DUCK_CUES = [[0.3, null, 'А ЭТО ЗА ТОБОЙ', 'чемпионов тут возят на утках'], [2.35, 'quack'], [2.6, 'jump'], [3.5, 'clap'], [3.7, 'boost', 'ПРИСТЕГНИСЬ', 'хотя пристёгиваться нечем'], [4.45, 'quack'], [5.0, 'launch', 'ПОЕХАЛИ', 'утка-1 набирает высоту'], [8.6, null, 'ДАЛЬШЕ БОСТОНА', 'бегают не все'], [9.1, 'quack'], [10.8, 'boost']];
  let cutT = 0, cutCue = 0;
  const duckTime = () => g.level === D.LEVEL_MAX && g.finalPos === 1 && D.R.id === 'boston' && D.Duck && R.cutEnd && !reduced();
  function startCut() { state = 'cut'; cutT = 0; cutCue = 0; dropRun(); D.Msg.clear(); document.body.classList.add('cut'); }
  function endCut() { R.cutEnd(); document.body.classList.remove('cut'); showFinish(); }
  G.addEventListener('pointerdown', () => { if (state === 'cut' && cutT > 1.5) endCut(); });

  function fatal(msg) {
    $('fatalMsg').textContent = msg;
    $('fatal').classList.add('show');
  }

  D._game = () => g; // для самопроверки в консоли
  D._setPause = setPause;

  /* ---------- «чёрный ящик» ----------
     На iPhone игра иногда сама возвращается в меню посреди забега (заказчик, 14.12.2026). Кода, который так делает, в игре нет:
     значит, iOS перезагружает страницу. Чтобы узнать, где и после чего, раз в секунду пишем состояние забега в localStorage;
     если забег оборвался без финиша, паузы и кнопки «Меню», при следующем запуске показываем на заставке, что было в последнюю
     секунду. `?gfx=2d` в адресе — запуск без 3D (проверить, не в графике ли дело); звук отключается кнопкой. */
  const force2d = /[?&]gfx=2d(&|$)/.test(G.location.search);
  const VER = '27.12-м'; // меняем при каждой правке по вылетам: в журнале видно, на какой сборке оборвалось
  const BB = 'dusty_blackbox', bbLog = [];
  let bbT = 0, bbFrames = 0, bbWorst = 0, bbHidden = 0;
  // последнее касание: где началось (в долях экрана), куда и на сколько сдвинулось — жест от края экрана iPhone может увести страницу
  let bbTouch = null;
  const bbPt = (e) => { const t = (e.changedTouches && e.changedTouches[0]) || e; return [t.clientX / G.innerWidth, t.clientY / G.innerHeight]; };
  document.addEventListener('touchstart', (e) => { const p = bbPt(e); bbTouch = { x: +p[0].toFixed(2), y: +p[1].toFixed(2), dx: 0, dy: 0, n: e.touches.length, at: Date.now(), up: 0 }; }, { capture: true, passive: true });
  document.addEventListener('touchmove', (e) => { if (!bbTouch) return; const p = bbPt(e); bbTouch.dx = +(p[0] - bbTouch.x).toFixed(2); bbTouch.dy = +(p[1] - bbTouch.y).toFixed(2); }, { capture: true, passive: true });
  for (const ev of ['touchend', 'touchcancel']) document.addEventListener(ev, () => { if (bbTouch) { bbTouch.up = Date.now(); bbTouch.end = ev; } }, { capture: true, passive: true });
  const bbNote = (m) => { bbLog.push(Math.round(performance.now() / 1000) + 'с ' + m); if (bbLog.length > 6) bbLog.shift(); bbSave(); };
  function bbSave(end) {
    try {
      if (end) { G.localStorage.setItem(BB, JSON.stringify({ end })); return; }
      if (!g || (state !== 'run' && state !== 'countdown')) return;
      const q = R && R.quality ? R.quality() : null, mem = G.performance && performance.memory;
      G.localStorage.setItem(BB, JSON.stringify({
        km: +D.zToKm(g.pz).toFixed(2), t: Math.round(g.t || 0), gfx: gfx3d ? '3D' : '2D', q: q ? q.level : -1, fps: bbFrames, worst: Math.round(bbWorst),
        sound: A.isEnabled ? !!A.isEnabled() : null, audio: A.ready ? A.ready().state : '', heap: mem ? Math.round(mem.usedJSHeapSize / 1e6) : -1,
        up: Math.round(performance.now() / 1000), res: resumes, ver: VER,
        hidden: bbHidden, paused, log: bbLog, at: new Date().toISOString().slice(11, 19), ms: Date.now(), touch: bbTouch,
      }));
    } catch (e) { /* хранилище недоступно — играем без записи */ }
  }
  let bbPrev = 0;
  function bbTick() { // зовётся каждый кадр забега
    const now = performance.now(), ms = bbPrev ? now - bbPrev : 0;
    bbPrev = now; bbFrames++; if (ms > bbWorst && ms < 5000) bbWorst = ms;
    if (now - bbT >= 1000) { bbSave(); bbT = now; bbFrames = 0; bbWorst = 0; }
  }
  function bbReport() {
    let r = null;
    try { r = JSON.parse(G.localStorage.getItem(BB) || 'null'); G.localStorage.removeItem(BB); } catch (e) { return ''; }
    if (!r || r.end) return '';
    return 'Прошлый забег оборвался на ' + String(r.km).replace('.', ',') + ' км (' + r.at + ' UTC), страница работала ' + (r.up || '?') + ' с, обрыв подряд № ' + ((r.res | 0) + 1) + ', сборка ' + (r.ver || '?') + '. Графика ' + r.gfx + (r.q >= 0 ? ', качество ' + r.q : '') +
      ', кадров за последнюю секунду ' + r.fps + ', самый долгий кадр ' + r.worst + ' мс, звук ' + (r.sound ? 'вкл' : 'выкл') + (r.audio ? ' (' + r.audio + ')' : '') +
      (r.heap >= 0 ? ', память ' + r.heap + ' МБ' : '') + (r.hidden ? ', сворачивали ' + r.hidden + ' раз' : '') + (r.paused ? ', стояла пауза' : '') +
      (r.touch ? '. Последнее касание за ' + ((r.ms - r.touch.at) / 1000).toFixed(1) + ' с до записи: начало ' + Math.round(r.touch.x * 100) + '%×' + Math.round(r.touch.y * 100) +
        '%, сдвиг ' + Math.round(r.touch.dx * 100) + '%×' + Math.round(r.touch.dy * 100) + '%, ' + (r.touch.up ? (r.touch.end === 'touchcancel' ? 'система отобрала жест' : 'палец отпущен') : 'палец ещё на экране') : '. Касаний не было') +
      (r.log && r.log.length ? '. События: ' + r.log.join('; ') : '. Ошибок не записано') + '.';
  }
  // последние пять обрывов — в «Как играть» → «Журнал сбоев»; на заставке игроку техническое не показываем
  function keepLog(txt) {
    let a = [];
    try { a = JSON.parse(G.localStorage.getItem('dusty_crashes') || '[]'); if (txt) { a.unshift(txt); a = a.slice(0, 5); G.localStorage.setItem('dusty_crashes', JSON.stringify(a)); } } catch (e) { if (txt) a = [txt]; }
    $('crashText').textContent = 'Сборка ' + VER + '. ' + (a.length ? '\n\n' + a.join('\n\n') : 'Сбоев и замираний не записано.');
  }
  G.addEventListener('error', (e) => bbNote('ошибка: ' + (e.message || (e.target && e.target.tagName) || '?')));
  G.addEventListener('unhandledrejection', (e) => bbNote('отказ: ' + (e.reason && e.reason.message || e.reason)));
  $('game').addEventListener('webglcontextlost', () => bbNote('потерян WebGL'));
  $('game').addEventListener('webglcontextrestored', () => bbNote('WebGL вернулся'));
  // страница уходит «по-хорошему» (обновление, переход назад, закрытие вкладки) — это видно по этим событиям; если их нет, её убила система
  G.addEventListener('pagehide', (e) => bbNote('страница ушла' + (e.persisted ? ' в кэш' : '')), true);
  G.addEventListener('beforeunload', () => bbNote('страница выгружается'), true);
  G.addEventListener('pageshow', (e) => { if (e.persisted) bbNote('страница вернулась из кэша'); });
  document.addEventListener('freeze', () => bbNote('страница заморожена'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { bbHidden++; bbNote('свернули'); } else bbNote('развернули'); });

  /* ---------- запуск ---------- */
  function boot() {
    let note = '';
    try {
      if (force2d) note = 'включена ссылкой ?gfx=2d для проверки.';
      else if (D.Render3D && D.Render3D.supported()) { R = D.Render3D; R.init($('game'), $('overlay')); gfx3d = true; $('start').classList.add('gl'); D.Start.bind($('start'), () => A.play('jump')); }
    } catch (e) { R = null; note = 'WebGL не запустился: ' + e.message; }
    if (!R) {
      try { R = D.Render2D; R.init($('game')); $('overlay').style.display = 'none'; }
      catch (e) { fatal('Браузер не дал доступ ни к WebGL, ни к Canvas 2D. Обнови браузер или открой игру в Safari или Chrome.'); return; }
      $('gfxNote').textContent = 'Упрощённая графика: ' + (note || '3D (WebGL) недоступен в этом браузере.');
    }
    keepLog(bbReport());
    loadRoster(); renderRoster();
    if (soundPref() && A.supported()) A.setEnabled(true); // зазвучит с первого касания (или сразу, если приложение разрешает)
    soundUI();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => R.refreshShirt()).catch(() => {});
    showStages(); setSex(firstSex()); dress();
    resumeRun();
    last = performance.now();
    requestAnimationFrame(frame);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
