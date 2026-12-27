/* DUSTY Marathon Run — звук (Web Audio). Синтез: техно-сет DJ KIM у точек Дасти и в Лужниках, шаги героя и бегунов
   рядом, свистки, колокольчики и гудки болельщиков. Записанные голоса (shouts.js): выкрики болельщиков, мимо которых
   пробегает герой, и ликование толпы — на заставке, на старте и на финише. Постоянного шума (гула) в игре нет. */
(function (G) {
  'use strict';
  const D = G.DUSTY;
  const A = (D.Audio = {});
  let ctx = null, master = null, sfx = null, music = null, pump = null, noise = null, amb = null, dub = null;
  let steps = null, pack = null, voices = null, crowdGain = null, crowdBuf = null, crowdSrc = null, roar = 0;
  const shoutBuf = [];
  let enabled = false, paused = false, nextStep = 0, step = 0, musicLevel = 0, ambT = 0;
  const BPM = D.BPM, STEP = 60 / BPM / 4;

  function ensure() {
    if (ctx) return true;
    const AC = G.AudioContext || G.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = 0.6; sfx.connect(master);
    music = ctx.createGain(); music.gain.value = 0; music.connect(master);
    // «насос»: бас и аккорды приседают под каждую бочку (sidechain)
    pump = ctx.createGain(); pump.gain.value = 1; pump.connect(music);
    const len = ctx.sampleRate * 0.5;
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // даб-эхо для аккордов: задержка на 3/16, затухающие повторы
    dub = ctx.createDelay(1); dub.delayTime.value = STEP * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.38;
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2200;
    dub.connect(dl); dl.connect(fb); fb.connect(dub); dl.connect(music);
    // болельщики: свистки, колокольчики, гудки (синтез) — без постоянного гула
    amb = ctx.createGain(); amb.gain.value = 1; amb.connect(master);
    // шаги героя — по центру, шаги бегунов — слева (их дорожка слева от героя)
    steps = ctx.createGain(); steps.gain.value = 0.9; steps.connect(master);
    pack = ctx.createGain(); pack.gain.value = 0.9;
    if (ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = -0.5; pack.connect(pn); pn.connect(master); } else pack.connect(master);
    // выкрики болельщиков: записанные голоса + короткое уличное эхо (отражение от домов набережной)
    voices = ctx.createGain(); voices.gain.value = 1; voices.connect(master);
    const slap = ctx.createDelay(0.5); slap.delayTime.value = 0.12;
    const slapF = ctx.createBiquadFilter(); slapF.type = 'lowpass'; slapF.frequency.value = 2600;
    const slapG = ctx.createGain(); slapG.gain.value = 0.22;
    voices.connect(slap); slap.connect(slapF); slapF.connect(slapG); slapG.connect(master);
    // ликование толпы (запись по кругу): заставка, старт, финиш
    crowdGain = ctx.createGain(); crowdGain.gain.value = roar * 0.55; crowdGain.connect(master);
    load();
    return true;
  }

  // Записанные голоса лежат в shouts.js (mp3 в base64); раскодируем один раз, пока идёт заставка
  function bytes(b64) {
    const bin = G.atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function decode(b64, done) {
    try { const pr = ctx.decodeAudioData(bytes(b64), done, () => {}); if (pr && pr.catch) pr.catch(() => {}); } catch (e) { /* не раскодировалось — играем без этого звука */ }
  }
  function load() {
    (D.SHOUTS || []).forEach((sh, i) => decode(sh.a, (b) => { shoutBuf[i] = b; }));
    if (D.INTRO_CROWD) decode(D.INTRO_CROWD, (b) => {
      crowdBuf = b;
      // mp3 добавляет тишину по краям: крутим ровно круг из середины записи (D.INTRO_CROWD_LOOP) — шва не слышно
      const lp = D.INTRO_CROWD_LOOP || [0, b.duration];
      crowdSrc = ctx.createBufferSource(); crowdSrc.buffer = b; crowdSrc.loop = true;
      crowdSrc.loopStart = lp[0]; crowdSrc.loopEnd = Math.min(lp[1], b.duration);
      crowdSrc.connect(crowdGain); crowdSrc.start(0, lp[0]);
    });
  }
  A.ready = () => ({ shouts: shoutBuf.filter(Boolean).length, crowd: !!crowdBuf, state: ctx ? ctx.state : 'none' }); // для самопроверки
  A._nodes = () => ({ ctx, master });

  A.isEnabled = () => enabled;
  A.supported = () => !!(G.AudioContext || G.webkitAudioContext);

  // Вызывается только из обработчика жеста пользователя
  A.setEnabled = function (on) {
    enabled = !!on;
    if (enabled) {
      if (!ensure()) { enabled = false; return false; }
      if (!paused) { resume(); master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0.9, ctx.currentTime); }
    } else if (ctx) {
      master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0, ctx.currentTime);
      ctx.suspend();
    }
    return enabled;
  };

  function resume() { try { const pr = ctx.resume(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) { /* подождём касания */ } }
  // Звук включён по умолчанию, но браузер и iOS дают ему начаться только после первого касания: это вызывается из
  // любого касания или нажатия. Заодно возвращает звук после звонка или сворачивания приложения.
  A.unlock = function () { if (enabled && !paused && ctx && ctx.state !== 'running') resume(); };

  A.setPaused = function (p) {
    paused = p;
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    if (p) {
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + 0.15);
      setTimeout(() => { if (paused && ctx) ctx.suspend(); }, 180);
    } else if (enabled) {
      resume();
      master.gain.setValueAtTime(0, t); master.gain.linearRampToValueAtTime(0.9, t + 0.2);
    }
  };

  const live = () => ctx && enabled && !paused && ctx.state === 'running';

  function tone(freq, start, dur, type, vol, dest, glideTo) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, start);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, start + dur);
    g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(dest || sfx); o.start(start); o.stop(start + dur + 0.02);
  }
  function hiss(start, dur, vol, freq, dest, type) {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const fl = ctx.createBiquadFilter(); fl.type = type || 'highpass'; fl.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, start); g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    s.connect(fl); fl.connect(g); g.connect(dest || sfx); s.start(start, Math.random() * Math.max(0, 0.48 - dur)); s.stop(start + dur + 0.02);
  }

  A.play = function (name) {
    if (!live()) return;
    const t = ctx.currentTime + 0.005;
    switch (name) {
      case 'pickup': tone(880, t, 0.12, 'triangle', 0.3); tone(1320, t + 0.06, 0.16, 'triangle', 0.25); break;
      case 'bonus': tone(660, t, 0.1, 'square', 0.12); tone(990, t + 0.07, 0.1, 'square', 0.12); tone(1320, t + 0.14, 0.2, 'square', 0.12); break;
      case 'hit': tone(180, t, 0.22, 'sawtooth', 0.25, sfx, 70); hiss(t, 0.12, 0.25, 800, sfx, 'lowpass'); break;
      case 'shield': tone(520, t, 0.25, 'sine', 0.3, sfx, 1040); break;
      case 'boost': hiss(t, 0.5, 0.2, 1200, sfx, 'bandpass'); tone(300, t, 0.45, 'sawtooth', 0.12, sfx, 900); break;
      case 'clap': hiss(t, 0.08, 0.45, 1500); hiss(t + 0.03, 0.1, 0.35, 1500); break;
      case 'pocket': tone(740, t, 0.1, 'triangle', 0.26); tone(1109, t + 0.08, 0.1, 'triangle', 0.24); tone(1480, t + 0.16, 0.3, 'triangle', 0.22); break;
      case 'shot': for (const d of [0, 0.09]) tone(260, t + d, 0.07, 'sine', 0.35, sfx, 420); hiss(t + 0.16, 0.7, 0.38, 900, sfx, 'bandpass'); tone(160, t + 0.16, 0.5, 'sawtooth', 0.2, sfx, 900); break;
      case 'moose': tone(150, t, 0.9, 'sawtooth', 0.2, sfx, 96); tone(228, t + 0.05, 0.8, 'triangle', 0.18, sfx, 140); hiss(t, 0.7, 0.1, 500, sfx, 'bandpass'); break;
      case 'honk': for (const d of [0, 0.34]) { tone(311, t + d, 0.24, 'sawtooth', 0.14); tone(392, t + d, 0.24, 'square', 0.07); } hiss(t + 0.2, 1.6, 0.14, 2600, sfx, 'bandpass'); break;
      case 'quack': for (const d of [0, 0.2]) { tone(430, t + d, 0.15, 'sawtooth', 0.2, sfx, 290); tone(860, t + d, 0.13, 'square', 0.07, sfx, 560); hiss(t + d, 0.09, 0.1, 1400, sfx, 'bandpass'); } break;
      case 'launch': hiss(t, 2.9, 0.55, 420, sfx, 'lowpass'); hiss(t + 0.15, 2.6, 0.22, 1700, sfx, 'bandpass'); tone(52, t, 2.7, 'sawtooth', 0.26, sfx, 120); break;
      case 'jump': tone(420, t, 0.12, 'sine', 0.15, sfx, 700); break;
      case 'flash': hiss(t, 0.06, 0.25, 4000); tone(2400, t, 0.05, 'square', 0.05); break;
      case 'click': tone(700, t, 0.05, 'square', 0.06); break;
      case 'finish': [523, 659, 784, 1047].forEach((fq, i) => tone(fq, t + i * 0.13, 0.4, 'triangle', 0.25)); break;
      case 'go': tone(880, t, 0.3, 'square', 0.12); break;
      case 'tick': tone(440, t, 0.12, 'square', 0.1); break;
      case 'walk': tone(392, t, 0.25, 'triangle', 0.18, sfx, 196); tone(262, t + 0.2, 0.45, 'triangle', 0.16, sfx, 131); break;
    }
  };

  // Оригинальный техно-сет DJ KIM: D.BPM, 16-тактовая фраза — 12 тактов драйва (с 5-го такта — acid-линия),
  // брейкдаун с тянущимся аккордом, подъём и дроп. Бочка с «рокотом», катящийся бас, даб-аккорды с эхом
  const ROLL = [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1];
  const ACID = [36, 0, 48, 36, 0, 43, 36, 46, 0, 36, 48, 0, 43, 36, 46, 48];
  const CHORDS = [[57, 60, 64], [57, 60, 64], [55, 58, 62], [53, 57, 60]];
  const ROOT = [33, 33, 31, 29];
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  function kick(t0) {
    const o = ctx.createOscillator(), gn = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(170, t0); o.frequency.exponentialRampToValueAtTime(44, t0 + 0.1);
    gn.gain.setValueAtTime(1.2, t0); gn.gain.exponentialRampToValueAtTime(0.001, t0 + 0.32);
    o.connect(gn); gn.connect(music); o.start(t0); o.stop(t0 + 0.34);
    hiss(t0, 0.01, 0.4, 3500, music);
    pump.gain.cancelScheduledValues(t0); pump.gain.setValueAtTime(0.2, t0); pump.gain.linearRampToValueAtTime(1, t0 + STEP * 3);
  }
  // «рокот»: низкий гул после бочки, как в зале с бетонными стенами
  function rumble(t0, freq) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(freq, t0);
    f.type = 'lowpass'; f.frequency.value = 140;
    gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.32, t0 + 0.03); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + STEP * 2.6);
    o.connect(f); f.connect(gn); gn.connect(pump); o.start(t0); o.stop(t0 + STEP * 2.7);
  }
  function clap(t0) { for (const d of [0, 0.011, 0.023]) hiss(t0 + d, d === 0.023 ? 0.18 : 0.02, 0.3, 1400, music, 'bandpass'); }
  function bass(freq, t0) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(freq, t0);
    f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(420, t0); f.frequency.exponentialRampToValueAtTime(120, t0 + STEP * 0.9);
    gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.26, t0 + 0.006); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + STEP * 0.9);
    o.connect(f); f.connect(gn); gn.connect(pump); o.start(t0); o.stop(t0 + STEP);
  }
  function acid(freq, t0, cut, len) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(freq, t0);
    f.type = 'lowpass'; f.Q.value = 15; f.frequency.setValueAtTime(cut, t0); f.frequency.exponentialRampToValueAtTime(180, t0 + len);
    gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.13, t0 + 0.008); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(f); f.connect(gn); gn.connect(pump); o.start(t0); o.stop(t0 + len + 0.02);
  }
  function stab(notes, t0, len, vol, echo) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; f.connect(pump);
    if (echo) f.connect(dub);
    for (const n of notes) for (const det of [-8, 0, 8]) {
      const o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(midi(n), t0); o.detune.value = det;
      gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(vol, t0 + 0.008); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      o.connect(gn); gn.connect(f); o.start(t0); o.stop(t0 + len + 0.02);
    }
  }
  function riser(t0, len) {
    const s2 = ctx.createBufferSource(); s2.buffer = noise; s2.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(400, t0); f.frequency.exponentialRampToValueAtTime(7000, t0 + len);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0.02, t0); gn.gain.exponentialRampToValueAtTime(0.3, t0 + len); gn.gain.linearRampToValueAtTime(0, t0 + len + 0.02);
    s2.connect(f); f.connect(gn); gn.connect(music); s2.start(t0); s2.stop(t0 + len + 0.05);
  }
  A.updateMusic = function (level) {
    musicLevel = level;
    if (!ctx) return;
    const t = ctx.currentTime;
    music.gain.setTargetAtTime(live() ? level * 0.7 : 0, t, 0.25);
    if (!live() || level < 0.02) { nextStep = 0; return; }
    if (nextStep < t) { nextStep = t + 0.05; }
    while (nextStep < t + 0.2) {
      const s = step % 16, bar = Math.floor(step / 16) % 16, ci = Math.floor(bar / 2) % 4;
      const breakdown = bar >= 12 && bar < 15, build = bar === 15, drive = !breakdown && !build;
      if (drive && s % 4 === 0) { kick(nextStep); rumble(nextStep + STEP * 0.5, midi(ROOT[ci] - 12) * 2); }
      if (build && s % 2 === 0) hiss(nextStep, 0.05, 0.1 + s * 0.02, 1800, music, 'bandpass'); // дробь перед дропом
      if (drive) {
        if (s % 4 === 2) hiss(nextStep, 0.12, 0.18, 7000, music); else hiss(nextStep, 0.022, s % 2 ? 0.05 : 0.08, 9500, music);
        if (s === 4 || s === 12) clap(nextStep);
        if (s === 7 || (s === 15 && bar % 2)) hiss(nextStep, 0.03, 0.12, 3200, music, 'bandpass'); // перкуссия
        if (ROLL[s]) bass(midi(ROOT[ci]), nextStep);
        if (bar >= 4 && ACID[s]) acid(midi(ACID[s] + (bar % 4 === 3 ? 3 : 0)), nextStep, 500 + 2400 * (0.5 + 0.5 * Math.sin(step / 48)), STEP * 1.4);
        if (s === 0 && bar % 2 === 0) stab(CHORDS[ci], nextStep + STEP * 2, STEP * 0.9, 0.04, true);
      }
      if (breakdown && s === 0 && bar === 12) stab(CHORDS[ci], nextStep, STEP * 44, 0.03, true); // брейкдаун: тянущийся аккорд
      if (build && s === 0) riser(nextStep, STEP * 16);
      nextStep += STEP; step++;
    }
  };

  // Шаг героя. Динамик телефона почти не воспроизводит звук ниже 250–300 Гц, поэтому шаг собран из того, что он
  // воспроизводит: удар стопы — короткий падающий тон 210→95 Гц треугольником (его обертоны слышны), шлепок подошвы
  // в полосе около 1 кГц и через 45–65 мс — передняя часть стопы чуть выше. Левая и правая нога и каждый шаг немного
  // разные. На тартане Лужников — мягче и ниже. walk 0…1 — переход на шаг: тише, реже, с шарканьем и тяжёлым дыханием.
  A.step = function (track, hr, n, walk) {
    if (!live()) return;
    walk = walk || 0;
    const t = ctx.currentTime + 0.003, side = n % 2, vary = 0.85 + Math.random() * 0.3;
    const loud = (track ? 0.75 : 1) * (1 - 0.4 * walk) * vary;
    tone((track ? 170 : 210) * (side ? 1.07 : 1) * (0.95 + Math.random() * 0.1), t, 0.075, 'triangle', 0.5 * loud, steps, track ? 80 : 95);
    hiss(t, 0.04, 0.5 * loud, (track ? 700 : 1050) + side * 140, steps, 'bandpass');
    const roll = (walk > 0.5 ? 0.11 : 0.045) + Math.random() * 0.02;
    hiss(t + roll, 0.028, (track ? 0.14 : 0.24) * loud, (track ? 1500 : 2300) + side * 250, steps, 'bandpass');
    if (walk > 0.3) hiss(t + roll * 0.5, 0.14, 0.05 * walk, 3200, steps, 'highpass'); // шарканье
    if (walk > 0.5 && side === 0) { // на шаге слышно дыхание: два шага вдох, два — выдох
      const inhale = (n >> 1) % 2 === 0, dur = inhale ? 0.42 : 0.5, vol = 0.05 * walk;
      const s = ctx.createBufferSource(); s.buffer = noise; s.playbackRate.value = 0.75 + Math.random() * 0.1;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = inhale ? 1500 : 800; f.Q.value = 0.9;
      const gn = ctx.createGain(); gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(gn); gn.connect(steps); s.start(t, Math.random() * 0.1); s.stop(t + Math.min(dur, 0.48) + 0.02);
    }
  };

  // Шаги бегунов рядом: те же удар и шлепок, тише и слева (дорожка соперников); чем больше людей, тем чаще
  let packT = 0;
  A.updatePack = function (n, track) {
    if (!ctx) return;
    const t = ctx.currentTime;
    if (!live() || !n) { packT = 0; return; }
    if (packT < t) packT = t;
    const rate = Math.min(11, n * 2.9); // шагов в секунду от всех вокруг
    while (packT < t + 0.15) {
      const near = 0.35 + Math.random() * 0.65, vol = (track ? 0.2 : 0.28) * near / Math.sqrt(Math.max(1, n / 3));
      tone((track ? 160 : 200) * (0.9 + Math.random() * 0.25), packT, 0.06, 'triangle', vol, pack, 90);
      hiss(packT + 0.004, 0.03, vol * 0.9, (track ? 650 : 950) + Math.random() * 500, pack, 'bandpass');
      packT += (0.5 + Math.random()) / rate;
    }
  };

  // Выкрик болельщика, мимо которого пробегает герой: записанная фраза D.SHOUTS[i]. Звучит справа (болельщики стоят
  // справа, у реки), сначала ближе к центру и громче, к концу уходит вправо-назад и стихает — герой пробежал мимо.
  A.shout = function (i) {
    const b = shoutBuf[i];
    if (!live() || !b) return false;
    const t = ctx.currentTime + 0.01, s = ctx.createBufferSource(), gn = ctx.createGain();
    s.buffer = b; s.playbackRate.value = 0.97 + Math.random() * 0.07;
    const d = b.duration / s.playbackRate.value;
    gn.gain.setValueAtTime(0.55, t); gn.gain.linearRampToValueAtTime(1, t + Math.min(0.3, d * 0.3));
    gn.gain.setValueAtTime(1, t + d * 0.65); gn.gain.linearRampToValueAtTime(0.55, t + d);
    s.connect(gn);
    if (ctx.createStereoPanner) {
      const pn = ctx.createStereoPanner(); pn.pan.setValueAtTime(0.2, t); pn.pan.linearRampToValueAtTime(0.85, t + d);
      gn.connect(pn); pn.connect(voices);
    } else gn.connect(voices);
    s.start(t);
    return true;
  };

  // Ликование толпы (запись D.INTRO_CROWD по кругу): уровень 0…1. Заставка, отсчёт на старте, финишная прямая.
  A.roar = function (level) {
    if (level === roar) return;
    roar = level;
    if (ctx) crowdGain.gain.setTargetAtTime(level * 0.55, ctx.currentTime, 0.5);
  };

  // Болельщики (синтез). Разовые реакции — возгласы голосами-формантами «у-у-у!», «о-о-о!» и хлопки; вдоль трассы —
  // свистки, коровий колокольчик и гудок: чем больше людей рядом (уровень 0…1), тем чаще.
  const VOWEL = { u: [320, 800, 2500], o: [480, 900, 2600], a: [760, 1250, 2700], e: [520, 1800, 2600] };
  function voice(t0, dur, f0, vowel, vol, rise) {
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t0); o.frequency.linearRampToValueAtTime(f0 * (rise || 1.3), t0 + dur * 0.35); o.frequency.linearRampToValueAtTime(f0 * 1.1, t0 + dur);
    const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 5 + Math.random() * 2; vg.gain.value = f0 * 0.025; vib.connect(vg); vg.connect(o.frequency);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(vol, t0 + 0.06);
    gn.gain.setValueAtTime(vol, t0 + dur * 0.6); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    VOWEL[vowel].forEach((fq, i) => { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fq * (0.9 + Math.random() * 0.2); f.Q.value = [6, 8, 10][i]; o.connect(f); f.connect(gn); });
    gn.connect(amb); o.start(t0); o.stop(t0 + dur + 0.05); vib.start(t0); vib.stop(t0 + dur + 0.05);
  }
  function cheer(t0, level) {
    const n = 3 + Math.floor(Math.random() * (2 + level * 4)), vol = 0.025 + 0.04 * level;
    for (let i = 0; i < n; i++) {
      const female = Math.random() < 0.45, f0 = female ? 300 + Math.random() * 180 : 150 + Math.random() * 110;
      voice(t0 + Math.random() * 0.3, 0.4 + Math.random() * 0.7, f0, ['u', 'o', 'e', 'a'][Math.floor(Math.random() * 4)], vol, 1.2 + Math.random() * 0.3);
    }
  }
  // хлопки: отдельные, не сплошной шум — полтора десятка за секунду
  function applause(t0, level, len) {
    const n = Math.floor((8 + 10 * level) * len);
    for (let i = 0; i < n; i++) hiss(t0 + Math.random() * len, 0.01 + Math.random() * 0.02, (0.05 + 0.08 * Math.random()) * (0.5 + level), 900 + Math.random() * 1800, amb, 'bandpass');
  }
  function whistle(t0, level) {
    const f0 = 2300 + Math.random() * 700, dur = 0.25 + Math.random() * 0.35;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t0);
    const tr = ctx.createOscillator(), tg = ctx.createGain(); tr.frequency.value = 28 + Math.random() * 12; tg.gain.value = 90; tr.connect(tg); tg.connect(o.frequency);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.03 + 0.03 * level, t0 + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(gn); gn.connect(amb); o.start(t0); o.stop(t0 + dur + 0.02); tr.start(t0); tr.stop(t0 + dur + 0.02);
  }
  function cowbell(t0, level) {
    for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) {
      const s = t0 + i * (0.16 + Math.random() * 0.04);
      for (const fq of [562, 845]) tone(fq, s, 0.2, 'square', 0.012 + 0.012 * level, amb);
    }
  }
  function horn(t0, level) {
    const dur = 0.5 + Math.random() * 0.5, f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800; f.connect(amb);
    for (const fq of [233, 466]) {
      const o = ctx.createOscillator(), gn = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = fq * (0.99 + Math.random() * 0.02);
      gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.02 + 0.02 * level, t0 + 0.05); gn.gain.setValueAtTime(0.02 + 0.02 * level, t0 + dur - 0.08); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(gn); gn.connect(f); o.start(t0); o.stop(t0 + dur + 0.02);
    }
  }
  // разовые реакции: «дай пять», обгон звезды, снова бегом — радостный возглас и аплодисменты
  A.cheer = function (level) {
    if (!live()) return;
    const t = ctx.currentTime + 0.02;
    cheer(t, level); applause(t, level, 1.3);
    if (Math.random() < 0.5) whistle(t + 0.2, level);
  };
  // столкновение: болельщики сочувственно ахают
  A.groan = function (level) {
    if (!live() || level < 0.2) return;
    const t = ctx.currentTime + 0.05;
    for (let i = 0, n = 3 + Math.floor(level * 4); i < n; i++) {
      const f0 = (i % 2 ? 160 : 270) * (0.9 + Math.random() * 0.2);
      voice(t + Math.random() * 0.1, 0.6 + Math.random() * 0.3, f0 * 1.25, 'o', 0.018 + 0.02 * level, 0.72);
    }
  };
  A.updateCrowd = function (level) {
    if (!ctx) return;
    const t = ctx.currentTime;
    if (!live() || level < 0.02) { ambT = 0; return; }
    if (ambT < t) ambT = t;
    const dt = 1 / 20;
    while (ambT < t + 0.15) {
      const at = ambT + Math.random() * dt;
      if (Math.random() < level * dt * 0.16) whistle(at, level);
      if (Math.random() < level * dt * 0.14) cowbell(at, level);
      if (Math.random() < level * level * dt * 0.05) horn(at, level);
      ambT += dt;
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
