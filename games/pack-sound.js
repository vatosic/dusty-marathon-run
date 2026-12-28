/* «Стартовый пакет» — звук: всё считается на лету (Web Audio), файлов нет */
(function (G) {
  'use strict';
  const S = (G.DustyPack.S = {}), P5 = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; let ac = null, nb = null, on = true, last = {};
  try { on = localStorage.getItem('dusty_pack_snd') !== '0'; } catch (e) { /* хранилище недоступно */ }
  S.on = () => on; S.toggle = () => { on = !on; try { localStorage.setItem('dusty_pack_snd', on ? '1' : '0'); } catch (e) { /* хранилище недоступно */ } S.wake(); return on; };
  S.wake = () => { if (!on) return; try { ac = ac || new (G.AudioContext || G.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); if (!nb) { nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } } catch (e) { ac = null; } };
  const ok = (k, gap) => { if (!on || !ac || ac.state !== 'running') return false; const t = ac.currentTime; if (k && t - (last[k] || -1) < gap) return false; if (k) last[k] = t; return true; };
  const env = (v, s, d) => { const n = ac.createGain(); n.gain.setValueAtTime(0.0001, s); n.gain.exponentialRampToValueAtTime(v, s + 0.006); n.gain.exponentialRampToValueAtTime(0.0001, s + d); n.connect(ac.destination); return n; };
  const note = (f, d, v, type, to, at) => { const s = ac.currentTime + (at || 0), o = ac.createOscillator(); o.type = type || 'triangle'; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d); o.connect(env(v, s, d)); o.start(s); o.stop(s + d + 0.02); };
  const hiss = (f, d, v, to, at, q, type) => { const s = ac.currentTime + (at || 0), b = ac.createBufferSource(), l = ac.createBiquadFilter(); b.buffer = nb; l.type = type || 'bandpass'; l.Q.value = q || 1; l.frequency.setValueAtTime(f, s); if (to) l.frequency.exponentialRampToValueAtTime(to, s + d); b.connect(l); l.connect(env(v, s, d)); b.start(s, Math.random() * 0.5, d + 0.05); };
  const st = (n) => Math.pow(2, n / 12);
  S.pick = () => ok('pick', 0.04) && note(620, 0.05, 0.07, 'triangle', 760);
  S.swap = () => ok('swap', 0.04) && hiss(900, 0.1, 0.13, 2100);
  S.no = () => ok('no', 0.1) && (note(210, 0.09, 0.12, 'square', 170), note(170, 0.11, 0.1, 'square', 130, 0.09));
  S.pop = (n) => ok('pop', 0.045) && (note(392 * st(P5[Math.min(10, n)]), 0.15, 0.17), note(784 * st(P5[Math.min(10, n)]), 0.1, 0.06, 'sine', 0, 0.02), hiss(2600, 0.05, 0.05));
  S.land = () => ok('land', 0.05) && note(170, 0.045, 0.06, 'sine', 120);
  S.dust = () => ok('dust', 0.07) && hiss(3200, 0.16, 0.08, 1400, 0, 0.6);
  S.box = () => ok('box', 0.06) && (hiss(700, 0.12, 0.26, 260, 0, 0.8), note(150, 0.09, 0.16, 'triangle', 80));
  S.tape = () => ok('tape', 0.07) && hiss(1500, 0.17, 0.18, 5200, 0, 2.5);
  S.mud = () => ok('mud', 0.07) && (note(260, 0.13, 0.15, 'sine', 90), hiss(420, 0.1, 0.12, 200));
  S.make = () => ok('make', 0.06) && [0, 4, 7, 12].forEach((k, i) => note(523 * st(k), 0.13, 0.12, 'triangle', 0, i * 0.045));
  S.dash = () => ok('dash', 0.05) && (hiss(500, 0.36, 0.26, 4200, 0, 0.9), note(200, 0.3, 0.09, 'sawtooth', 900));
  S.plate = () => ok('plate', 0.08) && (note(120, 0.4, 0.42, 'sine', 42), hiss(320, 0.24, 0.3, 90), [1230, 1890, 2710].forEach((f) => note(f, 0.5, 0.035, 'sine')));
  S.disco = () => ok('disco', 0.1) && [0, 3, 7, 10, 12, 15, 19, 22].forEach((k, i) => note(330 * st(k), 0.16, 0.1, i % 2 ? 'square' : 'triangle', 0, i * 0.055));
  S.scoot = () => ok('scoot', 0.08) && (note(1760, 0.26, 0.09, 'sine'), note(2093, 0.3, 0.09, 'sine', 0, 0.09), hiss(300, 0.42, 0.09, 900));
  S.gun = () => ok('gun', 0.1) && [0, 1, 2, 3, 4, 5].forEach((i) => note(92, 0.028, 0.2, 'square', 0, i * 0.033));
  S.roll = () => ok('roll', 0.1) && hiss(180, 0.6, 0.35, 420, 0, 1.4);
  S.goal = () => ok('goal', 0.05) && note(988, 0.09, 0.055, 'sine', 1318);
  S.done = () => ok('done', 0.1) && [0, 7, 12].forEach((k, i) => note(659 * st(k), 0.2, 0.12, 'triangle', 0, i * 0.07));
  S.medal = () => ok('medal', 0.1) && [0, 4, 7, 11, 14].forEach((k, i) => note(784 * st(k), 0.34, 0.08, 'sine', 0, i * 0.06));
  S.whoop = (n) => ok('whoop', 0.2) && [0, 5, 9].forEach((k, i) => note(440 * st(k + Math.min(7, n)), 0.2, 0.12, 'square', 0, i * 0.06));
  S.few = () => ok('few', 0.5) && [0, 0.14].forEach((d) => note(880, 0.09, 0.1, 'square', 0, d));
  S.win = () => ok('win', 0.3) && [[0, 0], [4, 0.12], [7, 0.24], [12, 0.36], [16, 0.52], [19, 0.52], [24, 0.52]].forEach(([k, d]) => note(392 * st(k), d > 0.5 ? 0.9 : 0.2, 0.13, 'triangle', 0, d));
  S.lose = () => ok('lose', 0.3) && [[7, 0], [5, 0.17], [3, 0.34], [-2, 0.52]].forEach(([k, d]) => note(294 * st(k), d > 0.5 ? 0.7 : 0.2, 0.13, 'triangle', d > 0.5 ? 294 * st(k - 1) : 0, d));
  S.star = (i) => ok('star', 0.05) && (note(523 * st(i * 4), 0.3, 0.16), note(1046 * st(i * 4), 0.4, 0.07, 'sine', 0, 0.04), note(110, 0.12, 0.25, 'sine', 60));
  S.step = () => ok('step', 0.05) && hiss(520, 0.05, 0.12, 240);
})(typeof globalThis !== 'undefined' ? globalThis : window);
