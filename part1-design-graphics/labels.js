/* Часть 1 · Дизайн и графика — фамилии над бегунами (для 3D и 2D).
   Каждая фамилия рисуется шрифтом ОДИН раз, одним и тем же размером, в общий холст-атлас; дальше в кадре только картинка,
   растянутая до нужного размера. Раньше шрифт просили заново в каждом кадре с дробным размером («600 13.47px Rubik»): за минуту
   забега набиралось ~12 000 разных шрифтов. Safari держит каждый в памяти — вероятная причина вылетов на iPhone (27.12.2026).
   Правило: в кадре забега — никаких ctx.font с вычисляемым размером. Проверка — test/fonts.py. */
(function (G) {
  'use strict';
  const D = G.DUSTY, L = (D.Labels = {});
  const PX = 34, CW = 512, CH = 50, COLS = 2, ROWS = 24, PAD = 8, BASE = 37; // атлас 1024×1200, 48 мест, самое давнее вытесняется
  const FONT = '600 ' + PX + 'px "Rubik", system-ui, -apple-system, "Segoe UI", sans-serif';
  let cv = null, x = null, tick = 0;
  const slots = new Map();
  function get(name, star) {
    const key = (star ? '*' : '') + name; let s = slots.get(key); tick++;
    if (s) { s.t = tick; return s; }
    if (!cv) { cv = document.createElement('canvas'); cv.width = CW * COLS; cv.height = CH * ROWS; x = cv.getContext('2d'); x.font = FONT; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; x.lineWidth = PX * 0.18; x.strokeStyle = 'rgba(12,6,20,0.78)'; }
    let i = slots.size;
    if (i >= COLS * ROWS) { let old = null; for (const [k, v] of slots) if (!old || v.t < old[1].t) old = [k, v]; slots.delete(old[0]); i = old[1].i; }
    const ox = (i % COLS) * CW, oy = Math.floor(i / COLS) * CH, w = Math.min(CW - PAD * 2, x.measureText(name).width);
    x.clearRect(ox, oy, CW, CH); x.strokeText(name, ox + PAD, oy + BASE, w); x.fillStyle = star ? '#ffd23f' : '#ffffff'; x.fillText(name, ox + PAD, oy + BASE, w); // звёзды бега — золотом
    s = { i, ox, oy, w, t: tick }; slots.set(key, s); return s;
  }
  L.width = (name, star, size) => get(name, star).w * size / PX;
  // cx — середина, y — линия текста; amp — высота волны
  L.draw = function (c, name, star, cx, y, size, amp, time) {
    const s = get(name, star), k = size / PX, W = Math.ceil(s.w + PAD * 2), x0 = cx - s.w * k / 2 - PAD * k, y0 = y - BASE * k;
    if (!amp) { c.drawImage(cv, s.ox, s.oy, W, CH, x0, y0, W * k, CH * k); return; }
    const st = 11;
    for (let a = 0; a < W; a += st) { const w = Math.min(st + 0.6, W - a); c.drawImage(cv, s.ox + a, s.oy, w, CH, x0 + a * k, y0 + Math.sin(time * 4 + a * 0.026) * amp, w * k, CH * k); }
  };
  L._stats = () => slots.size;
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* Сообщения забега («ГЕЛЬ SiS −10 сек», «ГЕЛЬ — 5 СЕКУНД») — на холсте, а не элементами страницы.
   Элементы с CSS-анимацией появлялись и удалялись при каждом подборе и столкновении; на iPhone игра замерла ровно в момент
   подбора (27.12.2026). Теперь каждое сообщение один раз рисуется в свой холстик (их четыре, переиспользуются), дальше — картинка. */
(function (G) {
  'use strict';
  const D = G.DUSTY, M = (D.Msg = { top: 130 }); // top — нижний край плашки HUD, ставит main.js
  const S = 2, FAM = '"Rubik", system-ui, -apple-system, "Segoe UI", sans-serif', still = () => !!(G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const TONE = { good: '#c8ff1a', bad: '#ff8a3d', info: '#ffffff', star: '#ffd23f' };
  const free = []; let toasts = [], big = null;
  // крупные сообщения — на полоске скотча (та же, что в остальных играх): края не тянутся, середина тянется
  let tape = null; if (G.DUSTY_TAPE && G.Image) { tape = new Image(); tape.src = G.DUSTY_TAPE; }
  function strip(x, x0, w, h, red) { const e = tape.width * 0.12, a = e * h / tape.height; x.drawImage(tape, 0, 0, e, tape.height, x0, 0, a, h); x.drawImage(tape, e, 0, tape.width - e * 2, tape.height, x0 + a - 0.4, 0, w - a * 2 + 0.8, h); x.drawImage(tape, tape.width - e, 0, e, tape.height, x0 + w - a, 0, a, h); if (red) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(214,38,30,0.84)'; x.fillRect(x0, 0, w, h); x.globalCompositeOperation = 'source-over'; } }
  function paint(title, sub, look) {
    const cv = free.pop() || document.createElement('canvas'); if (cv.width !== 760) { cv.width = 760; cv.height = 150; }
    const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 760, 150); x.scale(S, S); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const f1 = '800 ' + look.a + 'px ' + FAM, f2 = '500 ' + look.b + 'px ' + FAM, MAX = 350;
    x.font = f1; const w1 = Math.min(MAX, x.measureText(title).width); let w2 = 0; if (sub) { x.font = f2; w2 = Math.min(MAX, x.measureText(sub).width); }
    const w = Math.max(w1, w2) + 28, h = look.a * 1.2 + (sub ? look.b * 1.35 : 0) + 11, x0 = 190 - w / 2;
    if (look.tape && tape && tape.width) { const p = 9; strip(x, x0 - 14, w + 28, h + p * 2 - 4, look.red); x.translate(0, p - 1); x.font = f1; x.fillStyle = look.red ? '#fff' : '#2a1838'; x.fillText(title, 190, look.a + 5, MAX); if (sub) { x.font = f2; x.fillText(sub, 190, look.a * 1.2 + look.b + 5, MAX); } return { cv, h: h + p * 2 - 4, t: 0 }; }
    { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(50,45,59,0.92)'); g.addColorStop(1, 'rgba(22,18,28,0.92)'); x.fillStyle = look.bg || g; } x.beginPath(); const r = 14; x.moveTo(x0 + r, 0); x.arcTo(x0 + w, 0, x0 + w, h, r); x.arcTo(x0 + w, h, x0, h, r); x.arcTo(x0, h, x0, 0, r); x.arcTo(x0, 0, x0 + w, 0, r); x.closePath(); x.fill();
    x.font = f1; x.fillStyle = look.fg; x.fillText(title, 190, look.a + 5, MAX); if (sub) { x.font = f2; x.fillStyle = look.dim; x.fillText(sub, 190, look.a * 1.2 + look.b + 5, MAX); }
    return { cv, h, t: 0 };
  }
  const drop = (m) => { if (m && free.length < 4) free.push(m.cv); };
  M.toast = function (title, sub, tone) { while (toasts.length >= 2) drop(toasts.shift()); toasts.push(paint(title, sub, { a: 17, b: 12, fg: TONE[tone] || '#fff', dim: 'rgba(255,247,251,0.75)' })); };
  M.big = function (title, sub, out) { drop(big); big = paint(title, sub, { a: 23, b: 13, bg: out ? '#ff5a5a' : '#ffd23f', fg: out ? '#fff' : '#1e0b2e', dim: out ? '#fff' : '#1e0b2e', tape: true, red: !!out }); };
  M.clear = function () { toasts.forEach(drop); toasts = []; drop(big); big = null; };
  const put = (c, m, cx, y, k, a) => { c.globalAlpha = Math.max(0, Math.min(1, a)); c.drawImage(m.cv, cx - 190 * k, y, 380 * k, 75 * k); };
  M.draw = function (c, W, H, dt) {
    const calm = still(); let y = M.top + 6;
    for (let i = 0; i < toasts.length; i++) {
      const m = toasts[i]; m.t += dt; if (m.t > 2.3) { drop(m); toasts.splice(i--, 1); continue; }
      const q = m.t / 2.3; put(c, m, W / 2, y + (calm ? 0 : q < 0.08 ? (1 - q / 0.08) * 8 : q > 0.78 ? -(q - 0.78) * 30 : 0), 1, Math.min(q / 0.08, (1 - q) / 0.2)); y += m.h + 4;
    }
    if (big) { // всплывает, держится и улетает с уменьшением к плашке HUD — дорогу не закрывает
      big.t += dt; const q = big.t / 2.4;
      if (q >= 1) { drop(big); big = null; } else {
        const y0 = Math.max(H * 0.25 - big.h / 2, y), fly = calm ? 0 : Math.max(0, (q - 0.55) / 0.45), e = fly * fly, pop = calm ? 1 : q < 0.1 ? 0.6 + 4.8 * q : q < 0.18 ? 1.08 - (q - 0.1) : 1, k = pop * (1 - 0.78 * e);
        put(c, big, W / 2, y0 + (M.top - y0) * e + big.h * (1 - k) / 2, k, Math.min(q / 0.08, (1 - q) / 0.1));
      }
    }
    c.globalAlpha = 1;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
