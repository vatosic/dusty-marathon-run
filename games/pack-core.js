/* «Стартовый пакет» — три в ряд: правила без экрана (решение заказчика, 28.12.2026: «многоуровневый пазл, клубная и беговая тематика»).
   Поле — клетки по строкам, i = r * W + c. Фишка: { id, k: вид 0…5, s: усиление, m: медаль }.
   Усиления: h / v — «Спринт» (вся строка / весь столбец), b — «Блин» (3×3), d — «Диско-гантель» (все одного вида), q — «Самокатчик»
   (едет к тому, что нужно для цели). Усиление срабатывает, если сдвинуть его с соседом, тапнуть дважды или задеть другим.
   Каждый ход возвращает журнал волн — экран проигрывает его по порядку (pack-ui.js). Случайность своя, от зерна: партии повторяются в тестах. */
(function (G) {
  'use strict';
  const P = (G.DustyPack = {});
  // виды фишек; порядок важен: уровни берут первые n
  P.KINDS = [
    { id: 'shoe', name: 'Кроссовок', many: 'кроссовки', col: '#ff2e93' }, { id: 'gel', name: 'Гель', many: 'гели', col: '#9be000' }, { id: 'banana', name: 'Банан', many: 'бананы', col: '#ffc31a' },
    { id: 'drink', name: 'Изотоник', many: 'изотоники', col: '#1fa4ff' }, { id: 'bell', name: 'Гантель', many: 'гантели', col: '#8a45ff' }, { id: 'whistle', name: 'Свисток', many: 'свистки', col: '#ff6a1a' }];
  P.WHAT = { dust: 'пыль', box: 'коробки', tape: 'скотч', mud: 'грязь', medal: 'медали' };
  P.BOOST = { gun: 'Массажный пистолет', roll: 'Ролл', mix: 'Перетасовка' };
  const rnd = (st) => { st.seed = (st.seed + 0x6d2b79f5) | 0; let t = st.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (st, l) => l[Math.floor(rnd(st) * l.length)];

  /* ---------- уровень ---------- */
  // знаки карты: . клетка, # дыра, 1 2 3 коробка, d D пыль в один и два слоя, t T скотч, e скотч на пыли, m грязь, x коробка на пыли
  P.create = function (L, seed) {
    const rows = L.map, H = rows.length, W = rows[0].length, n = W * H, st = { W, H, n, colors: L.colors || 5, moves: L.moves, start: L.moves, seed: (seed == null ? Math.floor(Math.random() * 1e9) : seed) | 0, uid: 1, score: 0, combo: 0,
      hole: new Array(n).fill(false), box: new Array(n).fill(0), tape: new Array(n).fill(0), mud: new Array(n).fill(0), dust: new Array(n).fill(0), pc: new Array(n).fill(null), medals: L.medals || 0, medalGap: 0, over: '', level: L.n || 0, made: 0 };
    rows.forEach((row, r) => [...row].forEach((ch, c) => { const i = r * W + c; if (ch === '#') st.hole[i] = true; if ('123'.includes(ch)) st.box[i] = +ch; if (ch === 'x') { st.box[i] = 1; st.dust[i] = 1; } if (ch === 'd') st.dust[i] = 1; if (ch === 'D') st.dust[i] = 2; if (ch === 't') st.tape[i] = 1; if (ch === 'T') st.tape[i] = 2; if (ch === 'e') { st.tape[i] = 1; st.dust[i] = 1; } if (ch === 'm') st.mud[i] = 1; }));
    st.bottom = Array.from({ length: W }, (_, c) => { for (let r = H - 1; r >= 0; r--) if (!st.hole[r * W + c]) return r * W + c; return -1; }); // финиш для медалей
    st.goals = {}; for (const k in L.goals) st.goals[k] = L.goals[k]; const sum = (a) => a.reduce((x, y) => x + y, 0);
    for (const k of ['dust', 'box', 'tape', 'mud']) if (st.goals[k] === true) st.goals[k] = k === 'dust' ? sum(st.dust) : st[k].filter(Boolean).length;
    if (st.goals.medal === true) st.goals.medal = st.medals;
    st.total = Object.assign({}, st.goals); fill(st); return st;
  };
  const open = (st, i) => !st.hole[i] && !st.box[i] && !st.mud[i], free = (st, i) => open(st, i) && st.pc[i] && !st.tape[i];
  const piece = (st, k, s) => ({ id: st.uid++, k, s: s || '', m: false });
  function fill(st) { // первая раскладка: без готовых троек и квадратов и хотя бы с одним ходом
    for (let tries = 0; tries < 200; tries++) {
      for (let i = 0; i < st.n; i++) { if (!open(st, i)) { st.pc[i] = null; continue; } let k, g = 0; do { k = Math.floor(rnd(st) * st.colors); st.pc[i] = piece(st, k); } while (g++ < 30 && early(st, i)); }
      if (P.moves(st).length) break;
    }
    // медали: первые стоят сверху, остальные приедут позже
    const tops = []; for (let c = 0; c < st.W; c++) { for (let r = 0; r < st.H - 2; r++) { const i = r * st.W + c; if (st.hole[i]) continue; if (free(st, i)) tops.push(i); break; } }
    for (let q = Math.min(st.medals, 2); q > 0 && tops.length; q--) { const i = tops.splice(Math.floor(rnd(st) * tops.length), 1)[0]; st.pc[i] = Object.assign(piece(st, -1), { m: true }); st.medals--; }
  }
  const kind = (st, i) => (st.pc[i] && !st.pc[i].m && !st.pc[i].s && open(st, i) ? st.pc[i].k : -1);
  const at = (st, r, c) => (r < 0 || c < 0 || r >= st.H || c >= st.W ? -1 : kind(st, r * st.W + c));
  function early(st, i) { const r = Math.floor(i / st.W), c = i % st.W, k = kind(st, i); return (at(st, r, c - 1) === k && at(st, r, c - 2) === k) || (at(st, r - 1, c) === k && at(st, r - 2, c) === k) || (at(st, r - 1, c) === k && at(st, r, c - 1) === k && at(st, r - 1, c - 1) === k); }

  /* ---------- тройки ---------- */
  // группы совпавших: { cells, s: какое усиление получится, at }
  P.matches = function (st, prefer) {
    const { W, H } = st, mark = new Map(), runs = [], add = (l, t) => { runs.push({ l, t }); };
    for (let r = 0; r < H; r++) for (let c = 0; c < W;) { const k = at(st, r, c); let e = c + 1; if (k >= 0) while (e < W && at(st, r, e) === k) e++; if (k >= 0 && e - c >= 3) add(Array.from({ length: e - c }, (_, q) => r * W + c + q), 'h'); c = e; }
    for (let c = 0; c < W; c++) for (let r = 0; r < H;) { const k = at(st, r, c); let e = r + 1; if (k >= 0) while (e < H && at(st, e, c) === k) e++; if (k >= 0 && e - r >= 3) add(Array.from({ length: e - r }, (_, q) => (r + q) * W + c), 'v'); r = e; }
    for (let r = 0; r < H - 1; r++) for (let c = 0; c < W - 1; c++) { const k = at(st, r, c); if (k >= 0 && at(st, r, c + 1) === k && at(st, r + 1, c) === k && at(st, r + 1, c + 1) === k) add([r * W + c, r * W + c + 1, r * W + W + c, r * W + W + c + 1], 'q'); }
    if (!runs.length) return [];
    const par = runs.map((_, i) => i), root = (i) => (par[i] === i ? i : (par[i] = root(par[i])));
    runs.forEach((q, i) => q.l.forEach((x) => { if (mark.has(x)) par[root(i)] = root(mark.get(x)); else mark.set(x, i); }));
    const gr = new Map(); runs.forEach((q, i) => { const k = root(i); if (!gr.has(k)) gr.set(k, []); gr.get(k).push(q); });
    return [...gr.values()].map((l) => {
      const cells = [...new Set(l.flatMap((q) => q.l))], line = l.filter((q) => q.t !== 'q'), long = line.reduce((a, q) => (q.l.length > (a ? a.l.length : 0) ? q : a), null), cross = line.find((q) => q.t === 'h') && line.find((q) => q.t === 'v');
      const s = long && long.l.length >= 5 ? 'd' : cross ? 'b' : long && long.l.length === 4 ? (long.t === 'h' ? 'v' : 'h') : l.some((q) => q.t === 'q') ? 'q' : '';
      let i = prefer && prefer.find((x) => cells.includes(x)); if (i == null || i < 0) { const hub = cross && !(long.l.length >= 5) ? cells.find((x) => line.filter((q) => q.l.includes(x)).length > 1) : null; i = hub != null ? hub : long ? long.l[long.l.length >> 1] : cells[0]; }
      if (s && st.tape[i]) i = cells.find((x) => !st.tape[x]); // на заклеенной клетке усиление не поставить
      return { cells, s: i == null ? '' : s, at: i, k: kind(st, cells[0]) };
    });
  };
  const near = (st, a, b) => { const d = Math.abs(a - b); return (d === st.W) || (d === 1 && Math.floor(a / st.W) === Math.floor(b / st.W)); };
  const flip = (st, a, b) => { const q = st.pc[a]; st.pc[a] = st.pc[b]; st.pc[b] = q; };
  function works(st, a, b) { // даёт ли сдвиг хоть что-то
    if (!free(st, a) || !free(st, b)) return false; const x = st.pc[a], y = st.pc[b]; if (x.s && y.s) return true; if ((x.s && !y.m) || (y.s && !x.m)) return true; if (x.m && y.m) return false; if (!x.m && !y.m && x.k === y.k) return false;
    flip(st, a, b); const ok = makes(st, a) || makes(st, b); flip(st, a, b); return ok;
  }
  function makes(st, i) { // входит ли клетка в тройку или квадрат
    const k = kind(st, i); if (k < 0) return false; const r = Math.floor(i / st.W), c = i % st.W, go = (dr, dc) => { let n = 0; while (at(st, r + dr * (n + 1), c + dc * (n + 1)) === k) n++; return n; };
    if (go(0, 1) + go(0, -1) >= 2 || go(1, 0) + go(-1, 0) >= 2) return true;
    for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (at(st, r + dr, c) === k && at(st, r, c + dc) === k && at(st, r + dr, c + dc) === k) return true; return false;
  }
  P.moves = function (st) { const l = []; for (let i = 0; i < st.n; i++) for (const j of [i % st.W < st.W - 1 ? i + 1 : -1, i + st.W < st.n ? i + st.W : -1]) if (j >= 0 && works(st, i, j)) l.push([i, j]); return l; };

  /* ---------- удар по клеткам: одна волна ---------- */
  // hits: что случилось и когда (d — задержка в сотых секунды от начала волны); fx — росчерки усилений
  function Wave() { return { hits: [], fx: [], made: [], falls: [], out: [], score: 0, ticks: 0 }; }
  const goal = (st, k, n) => { if (st.goals[k] > 0) st.goals[k] = Math.max(0, st.goals[k] - (n || 1)); };
  function strike(st, w, start) {
    const seen = new Map(), side = new Set(), q = start.slice(); // {i, d, mt: совпадение (бьёт соседние коробки), hard: пробивает насквозь}
    const beat = (i, d) => { if (st.box[i] && !side.has(i)) { side.add(i); boxHit(i, d); } else if (st.mud[i] && !side.has(i)) { side.add(i); mudHit(i, d); } };
    const boxHit = (i, d) => { st.box[i]--; w.hits.push({ t: 'box', i, d, left: st.box[i] }); w.score += 40; if (!st.box[i]) goal(st, 'box'); };
    const mudHit = (i, d) => { st.mud[i] = 0; st.mudHit = true; w.hits.push({ t: 'mud', i, d }); w.score += 40; goal(st, 'mud'); };
    q.sort((a, b) => a.d - b.d);
    while (q.length) {
      let m = 0; for (let j = 1; j < q.length; j++) if (q[j].d < q[m].d) m = j; const e = q.splice(m, 1)[0], i = e.i; if (i < 0 || i >= st.n || st.hole[i] || seen.has(i)) continue; seen.set(i, 1);
      if (st.box[i]) { if (!side.has(i)) { side.add(i); boxHit(i, e.d); } continue; } if (st.mud[i]) { if (!side.has(i)) { side.add(i); mudHit(i, e.d); } continue; }
      const p = st.pc[i]; if (e.mt) for (const j of around(st, i)) beat(j, e.d + 4);
      if (st.tape[i]) { st.tape[i]--; w.hits.push({ t: 'tape', i, d: e.d, left: st.tape[i] }); w.score += 30; if (!st.tape[i]) goal(st, 'tape'); continue; }
      if (st.dust[i] && !(p && p.m)) { st.dust[i]--; w.hits.push({ t: 'dust', i, d: e.d, left: st.dust[i] }); w.score += 30; goal(st, 'dust'); }
      if (!p || p.m) continue; st.pc[i] = null; w.hits.push({ t: 'pc', i, d: e.d, id: p.id, k: p.k, s: p.s, into: e.into }); w.score += 20 * (1 + Math.min(4, st.combo)); if (!p.s) goal(st, 'k' + p.k);
      if (p.s && !e.mute) for (const x of fire(st, w, i, p.s, e.d)) q.push(x);
    }
  }
  const around = (st, i) => { const c = i % st.W, l = []; if (i >= st.W) l.push(i - st.W); if (i + st.W < st.n) l.push(i + st.W); if (c) l.push(i - 1); if (c < st.W - 1) l.push(i + 1); return l; };
  const rowOf = (st, i, d) => { const r = Math.floor(i / st.W), c = i % st.W; return Array.from({ length: st.W }, (_, x) => ({ i: r * st.W + x, d: d + 3 * Math.abs(x - c) })); };
  const colOf = (st, i, d) => { const c = i % st.W, r = Math.floor(i / st.W); return Array.from({ length: st.H }, (_, y) => ({ i: y * st.W + c, d: d + 3 * Math.abs(y - r) })); };
  const area = (st, i, R, d) => { const r = Math.floor(i / st.W), c = i % st.W, l = []; for (let y = r - R; y <= r + R; y++) for (let x = c - R; x <= c + R; x++) if (y >= 0 && x >= 0 && y < st.H && x < st.W) l.push({ i: y * st.W + x, d: d + 3 * Math.max(Math.abs(y - r), Math.abs(x - c)) }); return l; };
  // куда ехать самокатчику: к тому, что нужно для цели
  function target(st, used) {
    const L = [[], [], []]; for (let i = 0; i < st.n; i++) { if (st.hole[i] || used.has(i)) continue; const p = st.pc[i];
      if ((st.box[i] && st.goals.box) || (st.mud[i] && st.goals.mud) || (st.tape[i] && st.goals.tape) || (st.dust[i] && st.goals.dust && !st.box[i] && !(p && p.m))) L[0].push(i); else if (st.goals.medal && p && p.m) { for (let j = i + st.W; j < st.n; j += st.W) if (!st.hole[j]) { L[0].push(j); break; } } else if (p && !p.s && !p.m && st.goals['k' + p.k]) L[1].push(i); else if (st.box[i] || st.mud[i] || st.tape[i] || (p && !p.m && !p.s)) L[2].push(i); }
    const l = L.find((q) => q.length); return l ? pick(st, l) : -1;
  }
  function common(st) { const n = new Array(6).fill(0); for (let i = 0; i < st.n; i++) { const k = kind(st, i); if (k >= 0) n[k]++; } return n.indexOf(Math.max(...n)); }
  const allOf = (st, k) => { const l = []; for (let i = 0; i < st.n; i++) if (kind(st, i) === k) l.push(i); return l; };
  function fire(st, w, i, s, d, extra) { // что задевает усиление s в клетке i
    if (s === 'h') { w.fx.push({ s, i, d }); return rowOf(st, i, d); } if (s === 'v') { w.fx.push({ s, i, d }); return colOf(st, i, d); } if (s === 'b') { w.fx.push({ s, i, d, R: 1 }); return area(st, i, 1, d); }
    if (s === 'q') { const used = st.used || (st.used = new Set()), to = target(st, used), l = around(st, i).map((j) => ({ i: j, d: d + 2 })); if (to >= 0) { used.add(to); w.fx.push({ s, i, d, to, with: extra || '' }); if (extra) l.push(...fire(st, w, to, extra, d + 46)); else l.push({ i: to, d: d + 46 }); } return l; }
    if (s === 'd') { const k = extra == null ? common(st) : extra, l = allOf(st, k); w.fx.push({ s, i, d, k, to: l }); return l.map((j, q) => ({ i: j, d: d + 22 + q * 2 })); } return [];
  }
  function combo(st, w, a, b) { // два усиления столкнулись; b — где встретились
    const x = st.pc[a].s, y = st.pc[b].s, two = [x, y].sort().join(''), has = (q) => x === q || y === q, line = (q) => q === 'h' || q === 'v', rest = x === 'd' ? y : x, list = [];
    for (const i of [a, b]) { const p = st.pc[i]; st.pc[i] = null; w.hits.push({ t: 'pc', i, d: 0, id: p.id, k: p.k, s: p.s, into: i === a ? b : null }); if (st.dust[i]) list.push({ i, d: 0 }); }
    if (two === 'dd') { w.fx.push({ s: 'all', i: b, d: 0 }); const r = Math.floor(b / st.W), c = b % st.W; for (let i = 0; i < st.n; i++) list.push({ i, d: 10 + 6 * Math.hypot(Math.floor(i / st.W) - r, i % st.W - c), mute: true }); return list; }
    if (has('d')) { const k = common(st), l = allOf(st, k); w.fx.push({ s: 'd', i: b, d: 0, k, to: l, turn: rest }); l.forEach((i, q) => { const s = line(rest) ? (rnd(st) < 0.5 ? 'h' : 'v') : rest; st.pc[i].s = s; goal(st, 'k' + k); w.hits.push({ t: 'turn', i, d: 20 + q * 2, id: st.pc[i].id, s }); list.push({ i, d: 60 + q * 7 }); }); return list; }
    if (line(x) && line(y)) { list.push(...fire(st, w, b, 'h', 0), ...fire(st, w, b, 'v', 0)); return list; }
    if (two === 'bb') { w.fx.push({ s: 'b', i: b, d: 0, R: 2 }); list.push(...area(st, b, 2, 0)); return list; }
    if (has('b') && !has('q')) { const r = Math.floor(b / st.W), c = b % st.W; for (const o of [-1, 0, 1]) { if (r + o >= 0 && r + o < st.H) list.push(...fire(st, w, b + o * st.W, 'h', 0)); if (c + o >= 0 && c + o < st.W) list.push(...fire(st, w, b + o, 'v', 0)); } return list; }
    if (two === 'qq') { for (let n = 0; n < 3; n++) list.push(...fire(st, w, b, 'q', n * 8)); return list; }
    list.push(...fire(st, w, b, 'q', 0, x === 'q' ? y : x)); return list;
  }

  /* ---------- падение ---------- */
  function fall(st, w) {
    const { W, H, n } = st, path = new Map(), born = new Map(); let tick = 0, flipSide = 0;
    const above = (i) => { for (let j = i - W; j >= 0; j -= W) if (!st.hole[j]) return j; return -1; };
    for (; tick < 120; tick++) {
      const moved = new Set(), fed = new Array(n).fill(false); let any = false;
      for (let i = 0; i < n; i++) { if (!open(st, i)) continue; const u = above(i); fed[i] = u < 0 || (open(st, u) && !st.tape[u] && fed[u]); }
      for (let i = n - 1; i >= 0; i--) { if (!open(st, i) || st.pc[i]) continue; const u = above(i), take = (j) => { const p = st.pc[j]; st.pc[i] = p; st.pc[j] = null; moved.add(p.id); if (!path.has(p.id)) path.set(p.id, [[tick, j]]); path.get(p.id).push([tick + 1, i]); any = true; };
        if (u < 0) { let p; if (st.medals > 0 && st.goals.medal && ++st.medalGap > 14 && onField(st) < 2) { p = Object.assign(piece(st, -1), { m: true }); st.medals--; st.medalGap = 0; } else p = piece(st, Math.floor(rnd(st) * st.colors)); st.pc[i] = p; born.set(p.id, tick); path.set(p.id, [[tick, -1], [tick + 1, i]]); moved.add(p.id); any = true; continue; }
        if (free(st, u) && !moved.has(st.pc[u].id)) { take(u); continue; } if (fed[i]) continue;
        // сверху закрыто — ссыпается наискосок
        const c = i % W, dg = (flipSide++ % 2 ? [-1, 1] : [1, -1]).filter((o) => c + o >= 0 && c + o < W && i - W >= 0).map((o) => i - W + o).find((j) => free(st, j) && !moved.has(st.pc[j].id)); if (dg != null) take(dg);
      }
      if (!any) break;
    }
    for (const [id, l] of path) { const e = l[l.length - 1][1], p = st.pc[e]; w.falls.push({ id, path: l, born: born.has(id), k: p ? p.k : 0, m: !!(p && p.m), s: p ? p.s : '' }); } w.ticks = tick; return path.size;
  }
  const onField = (st) => st.pc.filter((p) => p && p.m).length;
  function finish(st, w) { let n = 0; for (const i of st.bottom) if (i >= 0 && st.pc[i] && st.pc[i].m && free(st, i)) { w.out.push({ id: st.pc[i].id, i }); st.pc[i] = null; goal(st, 'medal'); w.score += 500; n++; } return n; }

  /* ---------- ход ---------- */
  function settle(st, log, w, prefer) { // волна за волной, пока есть что падать и совпадать
    for (let guard = 0; guard < 80; guard++) {
      if (w) { st.used = null; st.score += w.score; const same = log[log.length - 1] === w; if (!same) log.push(w); do fall(st, w); while (0); if (finish(st, w)) { const w2 = Wave(); fall(st, w2); log.push(w2); } st.combo++; }
      const g = P.matches(st, prefer); prefer = null; if (!g.length) break; w = Wave();
      const list = []; for (const q of g) for (const i of q.cells) list.push({ i, d: 0, mt: true, into: q.s ? q.at : null });
      strike(st, w, list); for (const q of g) if (q.s && !st.pc[q.at]) { const p = piece(st, q.k, q.s); st.pc[q.at] = p; st.made++; w.made.push({ i: q.at, id: p.id, s: q.s, k: q.k }); w.score += 60; }
    }
  }
  function after(st, log) { // конец хода: грязь ползёт, проверяем победу, поражение и тупик
    const end = {}; if (!st.mudHit && st.mud.some(Boolean)) { const l = []; for (let i = 0; i < st.n; i++) if (st.mud[i]) for (const j of around(st, i)) if (free(st, j) && !st.pc[j].m && !st.pc[j].s) l.push([i, j]); if (l.length) { const [a, j] = pick(st, l); end.mud = { from: a, i: j, id: st.pc[j].id }; st.pc[j] = null; st.mud[j] = 1; if (st.goals.mud > 0) st.goals.mud++; } }
    st.mudHit = false; if (P.won(st)) st.over = 'win'; else if (st.moves <= 0) st.over = 'lose'; else if (!P.moves(st).length) end.mix = P.shuffle(st); log.end = end; return log;
  }
  P.won = (st) => Object.values(st.goals).every((n) => n <= 0);
  // сдвиг. null — нельзя; { back: true } — не совпало, фишки вернулись
  P.swap = function (st, a, b) {
    if (st.over || !near(st, a, b) || !free(st, a) || !free(st, b)) return null; const log = []; log.swap = [a, b]; if (!works(st, a, b)) { log.back = true; return log; }
    st.moves--; st.combo = 0; st.mudHit = false; const x = st.pc[a], y = st.pc[b]; let w = null; flip(st, a, b);
    if (x.s && y.s) { flip(st, a, b); w = Wave(); log.push(w); strike(st, w, combo(st, w, a, b)); }
    else if (x.s || y.s) { const i = x.s ? b : a, p = st.pc[i], o = x.s ? y : x, g = P.matches(st, [a, b]); w = Wave(); log.push(w); st.pc[i] = null; w.hits.push({ t: 'pc', i, d: 0, id: p.id, k: p.k, s: p.s }); const list = [{ i, d: 0 }].concat(fire(st, w, i, p.s, 0, p.s === 'd' ? o.k : undefined)); for (const q of g) for (const c of q.cells) list.push({ i: c, d: 0, mt: true }); strike(st, w, list); }
    settle(st, log, w, [b, a]); return after(st, log);
  };
  P.tap = function (st, i) { // двойной тап по усилению
    if (st.over || !free(st, i) || !st.pc[i].s) return null; const log = [], w = Wave(); log.push(w); st.moves--; st.combo = 0; st.mudHit = false; strike(st, w, [{ i, d: 0 }]); settle(st, log, w); return after(st, log);
  };
  P.boost = function (st, b, i) { // помощь: ход не тратит
    if (st.over) return null; const log = []; st.combo = 0; if (b === 'mix') { log.end = { mix: P.shuffle(st) }; return log; } if (i == null || st.hole[i] || (st.pc[i] && st.pc[i].m && b === 'gun')) return null;
    const w = Wave(); log.push(w); log.boost = b; if (b === 'roll') { w.fx.push({ s: 'roll', i, d: 0 }); strike(st, w, rowOf(st, Math.floor(i / st.W) * st.W, 0).map((q) => ({ i: q.i, d: q.d * 1.6 }))); } else strike(st, w, [{ i, d: 18 }]);
    settle(st, log, w); st.mudHit = true; return after(st, log);
  };
  P.shuffle = function (st) { // перетасовать обычные фишки, чтобы ход точно был
    const l = []; for (let i = 0; i < st.n; i++) if (free(st, i) && !st.pc[i].m && !st.pc[i].s) l.push(i);
    for (let t = 0; t < 300; t++) { const p = l.map((i) => st.pc[i]); for (let j = p.length - 1; j > 0; j--) { const q = Math.floor(rnd(st) * (j + 1)); [p[j], p[q]] = [p[q], p[j]]; } l.forEach((i, j) => { st.pc[i] = p[j]; }); if (t > 150) for (const i of l) st.pc[i].k = Math.floor(rnd(st) * st.colors); if (!P.matches(st).length && P.moves(st).length) break; }
    return l.map((i) => ({ i, id: st.pc[i].id, k: st.pc[i].k }));
  };
  // финишный рывок: оставшиеся ходы превращаются в спринты и взрываются
  P.sprint = function (st) {
    const log = [], n = Math.min(12, st.moves), l = []; for (let i = 0; i < st.n; i++) if (free(st, i) && !st.pc[i].m && !st.pc[i].s) l.push(i); const left = st.moves; st.moves = 0; st.score += left * 100; const w = Wave(), list = []; log.push(w); st.combo = 0;
    for (let q = 0; q < n && l.length; q++) { const i = l.splice(Math.floor(rnd(st) * l.length), 1)[0], s = rnd(st) < 0.5 ? 'h' : 'v'; st.pc[i].s = s; w.hits.push({ t: 'turn', i, d: q * 7, id: st.pc[i].id, s }); list.push({ i, d: n * 7 + 25 + q * 9 }); }
    for (let i = 0; i < st.n; i++) if (free(st, i) && st.pc[i].s && !list.some((e) => e.i === i)) list.push({ i, d: 20 }); if (list.length) { strike(st, w, list); settle(st, log, w); } else log.pop(); log.end = {}; return log;
  };
  // сколько «гантелей» за уровень: по запасу ходов
  P.stars = (st, left) => { const k = left / st.start; return k >= 0.25 ? 3 : k >= 0.1 ? 2 : 1; };
  P.clone = (st) => { const q = Object.assign({}, st, { goals: Object.assign({}, st.goals), used: null }); for (const k of ['box', 'tape', 'mud', 'dust']) q[k] = st[k].slice(); q.pc = st.pc.map((p) => p && Object.assign({}, p)); return q; };

  /* ---------- подсказка и бот ---------- */
  // насколько ход приближает цель: считаем на копии, только то, что видно сразу
  P.value = function (st, a, b) {
    const q = P.clone(st), need = (g) => { let n = 0; for (const k in g) n += g[k] * (k === 'medal' ? 14 : k[0] === 'k' ? 1 : 2.4); return n; }, x = q.pc[a], y = q.pc[b]; let v = 0; q.seed = 7; const rows = (s) => { let n = 0; for (let i = 0; i < s.n; i++) if (s.pc[i] && s.pc[i].m) n += Math.floor(i / s.W); return n; }, r0 = st.goals.medal ? rows(st) : 0, m0 = st.goals.medal || 0;
    const mud = q.mud.filter(Boolean).length, sp = (s) => s.pc.reduce((n, p) => n + (p && p.s ? { h: 3, v: 3, b: 4.5, q: 3, d: 8 }[p.s] : 0), 0), s0 = sp(q), log = P.swap(q, a, b); if (!log || log.back) return -1; void x; void y;
    v += need(st.goals) - need(q.goals) + (mud - q.mud.filter(Boolean).length) * 1.6 + (sp(q) - s0) * 0.8 + (q.over === 'win' ? 1000 : 0); if (st.goals.medal) v += (rows(q) - r0 + (m0 - q.goals.medal) * 8) * 1.1; for (let i = 0; i < st.n; i++) v += (st.box[i] - q.box[i]) * (st.goals.box ? 1.2 : 0.6) + (st.tape[i] - q.tape[i]) * 0.6; return v;
  };
  P.best = function (st, noise) { let b = null, m = -1e9; for (const [i, j] of P.moves(st)) for (const [a, c] of [[i, j], [j, i]]) { if (!(st.pc[i].s || st.pc[j].s) && a !== i) continue; const v = P.value(st, a, c) + (noise ? rnd(st) * noise : 0); if (v > m) { m = v; b = [a, c]; } } return b; };
})(typeof globalThis !== 'undefined' ? globalThis : window);
