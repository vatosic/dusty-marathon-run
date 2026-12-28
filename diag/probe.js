/* Проверка картинки в настоящем WebKit айфона (симулятор): ставит забег на нужные километры, шлёт кадры, ошибки шейдеров и время кадра. В игру не входит. */
(async function () {
  const Q = new URLSearchParams(location.search), post = (u, b) => fetch(u, { method: 'POST', body: b }).catch(() => {}), log = (o) => post('/log', JSON.stringify(o)), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  if (location.pathname !== '/game') { await wait(4000); await log({ ev: 'page', p: location.pathname, w: innerWidth, h: innerHeight, log: (window.__log || []).slice(0, 8) }); return log({ ev: 'done' }); }
  const D = window.DUSTY, route = Q.get('route') || 'moscow'; await wait(2500); const t0 = performance.now(); await log({ ev: 'start', route, ua: navigator.userAgent, dpr: devicePixelRatio, w: innerWidth, h: innerHeight, note: (document.getElementById('gfxNote') || {}).textContent });
  try {
    document.getElementById('btnStart').click(); for (let i = 0; i < 200 && !D._game(); i++) await wait(100); const warm = performance.now(); await wait(2500); D._setPause(true); const R = D.Render3D, C = D.Cine, g = D._game(), ren = R._renderer(), gl = ren.getContext(); R._setQuality(0);
    await log({ ev: 'ready', ms: Math.round(warm - t0), probe: C.probe, noDepth: C.noDepth, plain: C.plain, programs: ren.info.programs.length, err: gl.getError(), gpu: (() => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })(), maxSamples: gl.getParameter(gl.MAX_SAMPLES), log: (window.__log || []).slice(0, 6) });
    const px = new Uint8Array(4), one = (km, lv) => { const z = D.kmToZ(km); R._setQuality(lv); g.pz = z; g.t = z / 14; g.speed = 15; for (const v of g.rivals) { v.z = D.rivalZ(v, g.t); v.x = v.laneX; } R.render(g, 0.02, { musicLevel: 0 }); R.render(g, 0.02, { musicLevel: 0 }); const u = document.getElementById('game').toDataURL('image/jpeg', 0.9), a = performance.now(); for (let i = 0; i < 12; i++) { g.pz += 0.3; R.render(g, 0.02, { musicLevel: 0 }); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [u, (performance.now() - a) / 12]; };
    for (const [km, lv] of [[3, 0], [12, 0], [24.5, 0], [38, 0], [12, 2], [12, 4]]) { const [u, ms] = one(km, lv); await post('/img/' + route + '_' + km + '_' + lv, u); await log({ ev: 'shot', route, km, lv, ms: +ms.toFixed(1), err: gl.getError(), size: [gl.drawingBufferWidth, gl.drawingBufferHeight] }); await wait(150); }
    await log({ ev: 'end', route, log: (window.__log || []).slice(0, 12), programs: ren.info.programs.length });
  } catch (e) { await log({ ev: 'fail', route, m: String(e && e.stack || e).slice(0, 700), log: (window.__log || []).slice(0, 12) }); }
  await log({ ev: 'done' });
})();
