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
    if (!cv) { cv = document.createElement('canvas'); cv.width = CW * COLS; cv.height = CH * ROWS; x = cv.getContext('2d'); x.font = FONT; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; x.lineWidth = PX * 0.24; x.strokeStyle = 'rgba(30,11,46,0.9)'; }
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
