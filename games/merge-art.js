/* «Собери гантель» — картинки: прозрачные шары, внутри вещь (games/merge/*.webp — трассировка лучей, games/tools/bake_items.py merge и bake_merge_bg.py).
   Вещь вертится вместе с шаром, стекло с бликами (shell) рисуется поверх и не вертится: свет стоит на месте. */
(function (G) {
  'use strict';
  const M = G.DustyMerge, A = (M.Art = {}), img = (A.img = {}), canv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h || w)); return c; }; A.canv = canv;
  A.load = () => Promise.all(Object.entries(G.MERGE_IMG || {}).concat(Object.entries(G.UI_IMG || {})).map(([k, u]) => new Promise((ok) => { const i = new Image(); i.onload = () => { img[k] = i; ok(); }; i.onerror = ok; i.src = u; })));
  const to = (i, z) => { const c = canv(z), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; if (i) x.drawImage(i, 0, 0, c.width, c.height); return c; };
  // шар радиуса r в начале координат: вещь и стекло
  A.draw = (x, l, r) => { const i = img[M.KINDS[l].id]; if (i) x.drawImage(i, -r, -r, r * 2, r * 2); };
  A.gloss = (x, r) => { if (img.shell) x.drawImage(img.shell, -r, -r, r * 2, r * 2); };
  // заготовки в размере экрана: картинка один раз уменьшена, дальше копируется пиксель в пиксель
  A.bake = (unit) => M.KINDS.map((k) => { const z = k.r * unit * 2; return { ball: to(img[k.id], z), glass: to(img.shell, z) }; });
  // мягкая тень под шаром — общая, растягивается под любой размер
  let SH = null; A.shade = () => { if (SH) return SH; SH = canv(128); const x = SH.getContext('2d'), g = x.createRadialGradient(64, 64, 26, 64, 64, 64); g.addColorStop(0, 'rgba(4,2,8,1)'); g.addColorStop(0.45, 'rgba(4,2,8,.62)'); g.addColorStop(1, 'rgba(4,2,8,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return SH; };
  // капелька цветного стекла для брызг
  const BD = {}; A.bead = (c) => { if (BD[c]) return BD[c]; const b = canv(32), x = b.getContext('2d'); x.beginPath(); x.arc(16, 16, 15, 0, 7); x.fillStyle = c; x.fill(); let g = x.createRadialGradient(20, 23, 2, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(0.55, 'rgba(0,0,0,.05)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); x.fillStyle = g; x.fill(); g = x.createRadialGradient(11, 10, 0, 11, 10, 6); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return (BD[c] = b); };
  // полоска скотча под громким словом: края не тянутся
  A.strip = (x, w, h) => { const i = img.strip; if (!i) return; const e = i.width * 0.12, k = h / i.height, a = e * k; x.fillStyle = 'rgba(5,2,10,.34)'; for (const q of [2, 4]) x.fillRect(-w / 2 + a * 0.5 + q * 0.5, -h * 0.40 + q, w - a, h * 0.86); x.drawImage(i, 0, 0, e, i.height, -w / 2, -h / 2, a, h); x.drawImage(i, e, 0, i.width - e * 2, i.height, -w / 2 + a - 0.5, -h / 2, w - a * 2 + 1, h); x.drawImage(i, i.width - e, 0, e, i.height, w / 2 - a, -h / 2, a, h); };
})(window);
