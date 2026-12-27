/* Диагностика вылетов: сам играет касаниями и шлёт состояние на локальный сервер. В игру не входит. */
(function () {
  const Q = new URLSearchParams(location.search), D = window.DUSTY, idle = Q.get('play') === 'idle';
  const post = (o) => { try { navigator.sendBeacon('/log', JSON.stringify(o)); } catch (e) {} };
  let bb = null; try { bb = sessionStorage.getItem('n'); sessionStorage.setItem('n', String(+(bb || 0) + 1)); } catch (e) {}
  post({ ev: 'load', prevLoads: bb, note: (document.getElementById('gfxNote') || {}).textContent, ua: navigator.userAgent });
  addEventListener('error', (e) => post({ ev: 'error', m: e.message }));
  document.getElementById('game').addEventListener('webglcontextlost', () => post({ ev: 'ctxlost' }));
  addEventListener('pagehide', () => post({ ev: 'pagehide' }));
  if (Q.get('blur') === '0') { const s = document.createElement('style'); s.textContent = '*{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'; document.head.appendChild(s); }
  if (Q.get('hud') === '0') { const s = document.createElement('style'); s.textContent = '#hud,#controls,#toasts,.bigwarn{display:none!important}'; document.head.appendChild(s); }
  if (Q.get('ls') === '0') Storage.prototype.setItem = function () {};
  if (Q.get('menu') === '1') { return; }
  const cv = document.getElementById('game');
  let touches = 0, id = 1, started = 0, runs = 0, last = 0, frames = 0;
  function touch(dx, dy) {
    touches++; const x = innerWidth / 2, y = innerHeight * 0.6; id++;
    const mk = (type, X, Y, on) => { const t = new Touch({ identifier: id, target: cv, clientX: X, clientY: Y, pageX: X, pageY: Y });
      cv.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: on ? [t] : [], targetTouches: on ? [t] : [], changedTouches: [t] })); };
    mk('touchstart', x, y, 1); if (dx || dy) mk('touchmove', x + dx, y + dy, 1); mk('touchend', x + dx, y + dy, 0);
  }
  const press = (a) => { touches++; const b = document.querySelector('#controls [data-act=' + a + ']'); for (const t of ['pointerdown', 'pointerup']) b.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerType: 'touch' })); };
  let cool = 0;
  function play(g, now) {
    if (now < cool) return;
    const row = D.rowNear(g.plan.rows, g.pz, 0.5, 34); let best = g.lane, bs = -1e9;
    for (let l = 0; l < 3; l++) {
      let s = -Math.abs(l - g.lane) * 2;
      if (row) {
        if (row.objs.some((o) => o.kind === 'obs' && !D.OBST[o.type].jump && D.hardLane(o) === l)) continue;
        if (row.block[l]) s -= 15;
        for (const o of row.objs) if (o.kind === 'item' && !o.taken && o.lane === l) s += ['gel', 'drink', 'food'].includes(o.type) ? 30 : 8;
      }
      if (s > bs) { bs = s; best = l; }
    }
    if (best !== g.lane) { touch(best < g.lane ? -90 : 90, 0); cool = now + 120; return; }
    if (row) for (const o of row.objs) if (o.kind === 'obs' && D.OBST[o.type].jump && Math.abs(o.x - g.px) < 1.1) { const d = o.z - g.pz, L = g.speed * 0.3; if (d < L + 1 && d > L - 1.5) { touch(0, 0); cool = now + 300; return; } }
    if (g.cad < 186) { press('cadUp'); cool = now + 150; }
  }
  (function loop(now) {
    frames++; const g = D._game(), playing = document.body.classList.contains('playing');
    if (!playing && now - started > 6000) {
      if (g && g.finished) post({ ev: 'finish', runs, res: g.result });
      started = now; runs++;
      const b = document.getElementById(g && g.finished ? 'btnAgain' : 'btnStart'); if (b) b.click();
    }
    if (playing && g && !idle) play(g, now);
    if (now - last > 5000) {
      post({ ev: 'tick', runs, km: g ? +D.zToKm(g.pz).toFixed(2) : -1, fps: Math.round(frames / (now - last) * 1000), touches, dom: document.getElementsByTagName('*').length, aud: D.Audio.ready().state, q: D.Render3D && D.Render3D.quality ? D.Render3D.quality().level : -1, start: playing });
      last = now; frames = 0;
    }
    requestAnimationFrame(loop);
  })(performance.now());
})();
