/* «Собери гантель» — рисунки шариков (вектор, радиус 1). Каждый рисуется один раз в свой холст, дальше — готовая картинка. */
(function (G) {
  'use strict';
  const M = G.DustyMerge, INK = '#1e0b2e', A = (M.Art = {});
  const PI2 = Math.PI * 2;
  function shape(x, fill, path, lw) { x.beginPath(); path(); x.closePath(); x.fillStyle = fill; x.fill(); if (lw !== 0) { x.lineWidth = lw || 0.06; x.strokeStyle = INK; x.stroke(); } }
  const el = (x, cx, cy, a, b, r) => () => x.ellipse(cx, cy, a, b, r || 0, 0, PI2);
  const rr = (x, a, b, w, h, r) => () => x.roundRect(a, b, w, h, r);
  const PIC = {
    water(x) { // капля
      shape(x, '#ffffff', () => { x.moveTo(0, -0.68); x.bezierCurveTo(0.2, -0.3, 0.46, -0.05, 0.46, 0.2); x.bezierCurveTo(0.46, 0.8, -0.46, 0.8, -0.46, 0.2); x.bezierCurveTo(-0.46, -0.05, -0.2, -0.3, 0, -0.68); }, 0.09);
      x.beginPath(); x.arc(0, 0.2, 0.27, 0.3, 1.7); x.lineWidth = 0.11; x.lineCap = 'round'; x.strokeStyle = '#29b6f6'; x.stroke();
    },
    magnesium(x) { // капсула
      x.save(); x.rotate(-0.7); shape(x, '#ffffff', rr(x, -0.66, -0.29, 1.32, 0.58, 0.29), 0.09);
      x.save(); x.beginPath(); x.roundRect(-0.66, -0.29, 1.32, 0.58, 0.29); x.clip(); x.fillStyle = '#ff2e93'; x.fillRect(0, -0.4, 1, 0.8); x.restore();
      x.beginPath(); x.roundRect(-0.66, -0.29, 1.32, 0.58, 0.29); x.lineWidth = 0.09; x.strokeStyle = INK; x.stroke(); x.beginPath(); x.moveTo(0, -0.29); x.lineTo(0, 0.29); x.stroke();
      x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.roundRect(0.1, -0.19, 0.34, 0.1, 0.05); x.fill(); x.restore();
    },
    gel(x) { // пакет геля
      x.save(); x.rotate(0.16);
      shape(x, '#c8ff1a', () => { x.moveTo(-0.13, -0.5); x.lineTo(-0.1, -0.75); x.lineTo(0.1, -0.75); x.lineTo(0.13, -0.5); }, 0.07);
      shape(x, '#fff7fb', () => { x.moveTo(-0.24, -0.5); x.lineTo(0.24, -0.5); x.quadraticCurveTo(0.45, -0.38, 0.42, 0); x.lineTo(0.44, 0.62); x.lineTo(-0.44, 0.62); x.lineTo(-0.42, 0); x.quadraticCurveTo(-0.45, -0.38, -0.24, -0.5); }, 0.07);
      x.fillStyle = '#6c2bd9'; x.fillRect(-0.4, -0.08, 0.8, 0.4); x.fillStyle = '#fff'; x.font = '900 0.27px Rubik, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('ГЕЛЬ', 0, 0.13);
      x.lineWidth = 0.045; x.strokeStyle = INK; x.beginPath(); x.moveTo(-0.42, 0.52); x.lineTo(0.42, 0.52); x.stroke(); x.restore();
    },
    banana(x) {
      x.save(); x.rotate(-0.25);
      shape(x, '#fff3a6', () => { x.moveTo(-0.62, -0.32); x.bezierCurveTo(-0.5, 0.25, 0.05, 0.42, 0.62, 0.02); x.lineTo(0.7, 0.14); x.bezierCurveTo(0.35, 0.78, -0.62, 0.72, -0.76, -0.24); }, 0.07);
      x.beginPath(); x.moveTo(-0.67, -0.24); x.bezierCurveTo(-0.5, 0.45, 0.1, 0.58, 0.6, 0.14); x.lineWidth = 0.05; x.strokeStyle = '#e0a800'; x.stroke();
      shape(x, '#7a5230', rr(x, -0.8, -0.44, 0.2, 0.2, 0.05), 0.06); shape(x, '#7a5230', el(x, 0.66, 0.07, 0.07, 0.09, 0.3), 0.05); x.restore();
    },
    orange(x) { // разрез апельсина
      shape(x, '#fff1d6', el(x, 0, 0, 0.72, 0.72), 0.06); x.fillStyle = '#ff9d2e';
      for (let i = 0; i < 8; i++) { x.save(); x.rotate(i * PI2 / 8); x.beginPath(); x.moveTo(0, -0.1); x.lineTo(0.2, -0.52); x.quadraticCurveTo(0, -0.7, -0.2, -0.52); x.closePath(); x.lineJoin = 'round'; x.lineWidth = 0.05; x.strokeStyle = '#ff9d2e'; x.stroke(); x.fill(); x.restore(); }
      x.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 8; i += 2) { x.save(); x.rotate(i * PI2 / 8 + 0.12); x.beginPath(); x.ellipse(0, -0.46, 0.03, 0.09, 0, 0, PI2); x.fill(); x.restore(); }
    },
    puer(x) { // пиала с паром
      x.strokeStyle = '#ffe9d2'; x.lineWidth = 0.08; x.lineCap = 'round'; for (const s of [-0.24, 0, 0.24]) { x.beginPath(); x.moveTo(s, -0.3); x.bezierCurveTo(s - 0.14, -0.44, s + 0.14, -0.56, s, -0.72); x.stroke(); }
      shape(x, '#f6e3c8', el(x, 0, 0.56, 0.62, 0.12), 0.06); shape(x, '#ffffff', () => { x.moveTo(-0.6, -0.12); x.bezierCurveTo(-0.55, 0.62, 0.55, 0.62, 0.6, -0.12); }, 0.07);
      shape(x, '#a33c12', el(x, 0, -0.12, 0.6, 0.15), 0.07); x.fillStyle = '#ff2e93'; for (let i = -2; i <= 2; i++) { x.beginPath(); x.arc(i * 0.19, 0.18 - Math.abs(i) * 0.02, 0.055, 0, PI2); x.fill(); }
    },
    burger(x) {
      shape(x, '#f0a044', rr(x, -0.66, 0.3, 1.32, 0.3, 0.14), 0.06); shape(x, '#6b3418', rr(x, -0.72, 0.12, 1.44, 0.22, 0.1), 0.05);
      shape(x, '#ffd23f', () => { x.moveTo(-0.7, 0.02); x.lineTo(0.7, 0.02); x.lineTo(0.42, 0.13); x.lineTo(0.2, 0.28); x.lineTo(-0.02, 0.13); }, 0.045);
      shape(x, '#6bd13d', () => { x.moveTo(-0.74, 0.02); for (let i = 0; i < 6; i++) x.quadraticCurveTo(-0.74 + 0.247 * i + 0.123, i % 2 ? -0.02 : 0.16, -0.74 + 0.247 * (i + 1), 0.02); x.lineTo(0.7, -0.1); x.lineTo(-0.7, -0.1); }, 0.045);
      shape(x, '#ffb257', () => { x.moveTo(-0.68, -0.08); x.bezierCurveTo(-0.7, -0.78, 0.7, -0.78, 0.68, -0.08); }, 0.065);
      x.fillStyle = '#fff6dd'; for (const [a, b, r] of [[-0.35, -0.3, 0.4], [-0.08, -0.45, -0.2], [0.22, -0.36, 0.3], [0.42, -0.22, 0.6], [-0.1, -0.24, 0]]) { x.beginPath(); x.ellipse(a, b, 0.065, 0.034, r, 0, PI2); x.fill(); }
    },
    shoe(x) {
      x.save(); x.rotate(-0.16);
      shape(x, '#ffffff', () => { x.moveTo(-0.74, 0.18); x.lineTo(0.7, 0.2); x.quadraticCurveTo(0.84, 0.24, 0.74, 0.4); x.lineTo(-0.66, 0.48); x.quadraticCurveTo(-0.84, 0.42, -0.74, 0.18); }, 0.055);
      shape(x, '#ff2e93', () => { x.moveTo(-0.72, 0.2); x.bezierCurveTo(-0.76, -0.1, -0.7, -0.3, -0.62, -0.46); x.quadraticCurveTo(-0.45, -0.3, -0.2, -0.44); x.bezierCurveTo(0, -0.16, 0.3, -0.08, 0.56, -0.02); x.quadraticCurveTo(0.76, 0.06, 0.74, 0.22); }, 0.055);
      shape(x, '#6c2bd9', () => { x.moveTo(-0.72, 0.2); x.bezierCurveTo(-0.76, -0.1, -0.7, -0.3, -0.62, -0.46); x.quadraticCurveTo(-0.52, -0.1, -0.36, 0.2); }, 0.04);
      x.strokeStyle = '#fff'; x.lineWidth = 0.065; x.lineCap = 'round'; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(-0.17 + i * 0.13, -0.33 + i * 0.09); x.lineTo(-0.27 + i * 0.13, -0.16 + i * 0.085); x.stroke(); }
      x.lineWidth = 0.09; x.strokeStyle = '#c8ff1a'; x.beginPath(); x.moveTo(-0.2, 0.12); x.quadraticCurveTo(0.1, 0.14, 0.4, 0.04); x.stroke(); x.restore();
    },
    medal(x) {
      shape(x, '#ff2e93', () => { x.moveTo(-0.5, -0.8); x.lineTo(-0.14, -0.86); x.lineTo(0.14, -0.2); x.lineTo(-0.12, -0.1); }, 0.05); shape(x, '#c8ff1a', () => { x.moveTo(0.5, -0.8); x.lineTo(0.14, -0.86); x.lineTo(-0.14, -0.2); x.lineTo(0.12, -0.1); }, 0.05);
      shape(x, '#ffc21a', el(x, 0, 0.24, 0.5, 0.5), 0.06); shape(x, '#ffe07a', el(x, 0, 0.24, 0.38, 0.38), 0.035);
      x.fillStyle = INK; x.font = '900 0.4px Rubik, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('42', 0, 0.25);
    },
    plate(x) { // блин для штанги
      shape(x, '#ff2e93', el(x, 0, 0, 0.8, 0.8), 0.04); shape(x, '#33304a', el(x, 0, 0, 0.66, 0.66), 0.03); shape(x, '#d9dbe6', el(x, 0, 0, 0.24, 0.24), 0.05); shape(x, INK, el(x, 0, 0, 0.1, 0.1), 0);
      x.fillStyle = '#fff'; x.font = '900 0.23px Rubik, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('20 КГ', 0, -0.44); x.save(); x.rotate(Math.PI); x.fillText('DUSTY', 0, -0.44); x.restore();
    },
    dumbbell(x) {
      x.save(); x.rotate(-0.32); shape(x, '#fff0b0', rr(x, -0.4, -0.1, 0.8, 0.2, 0.05), 0.04);
      for (const s of [-1, 1]) { shape(x, '#ff9d00', rr(x, s * 0.42 - 0.12, -0.44, 0.24, 0.88, 0.09), 0.045); shape(x, '#ffdc5e', rr(x, s * 0.65 - 0.1, -0.3, 0.2, 0.6, 0.08), 0.045); x.fillStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.roundRect(s * 0.42 - 0.07, -0.36, 0.06, 0.36, 0.03); x.fill(); }
      x.restore();
      x.fillStyle = '#fff'; for (const [a, b, r] of [[-0.5, -0.56, 0.13], [0.56, 0.5, 0.1], [0.3, -0.68, 0.07]]) { x.beginPath(); for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4, k = i % 2 ? r * 0.35 : r; x.lineTo(a + Math.cos(q) * k, b + Math.sin(q) * k); } x.fill(); }
    }
  };
  const mix = (hex, to, k) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = p(hex), b = p(to); return 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',') + ')'; };
  // рисунок шарика вида l в текущей системе координат, радиус r
  A.draw = function (x, l, r) {
    const k = M.KINDS[l]; x.save(); x.scale(r, r); x.lineJoin = 'round';
    x.beginPath(); x.arc(0, 0, 0.965, 0, PI2); x.fillStyle = mix(k.c, '#1e0b2e', 0.32); x.fill();
    x.save(); x.beginPath(); x.arc(0, 0, 0.965, 0, PI2); x.clip(); x.beginPath(); x.arc(-0.05, -0.08, 0.93, 0, PI2); x.fillStyle = k.c; x.fill(); x.restore();
    x.save(); x.scale(0.93, 0.93); PIC[k.id](x); x.restore();
    x.beginPath(); x.arc(0, 0, 0.965, 0, PI2); x.lineWidth = 0.07; x.strokeStyle = INK; x.stroke(); x.restore();
  };
  // блик не крутится вместе с шариком — рисуется отдельно, поверх
  A.gloss = function (x, r) { x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = r * 0.09; x.beginPath(); x.arc(0, 0, r * 0.8, 3.55, 4.35); x.stroke(); x.beginPath(); x.arc(0, 0, r * 0.8, 4.55, 4.62); x.stroke(); };
  A.bake = function (unit) { return M.KINDS.map((k, l) => { const s = Math.ceil(k.r * unit * 2) + 4, c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'); x.translate(s / 2, s / 2); A.draw(x, l, k.r * unit); return c; }); };
})(typeof globalThis !== 'undefined' ? globalThis : window);
