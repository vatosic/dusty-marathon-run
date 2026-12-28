# «Dusty Игры»: меню и «Собери гантель» в браузере — касания, партия, перезагрузка, переходы. python3 test/games.py [390x844]
import os, sys, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT); os.makedirs('shots', exist_ok=True)
w, h = [int(v) for v in (sys.argv[1] if len(sys.argv) > 1 else '390x844').split('x')]
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True, offline=True); pg = c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto('file://' + ROOT + '/dist/games.html'); time.sleep(.4); pg.screenshot(path=f'shots/{w}_hub.png', full_page=True)
    pg.click('text=Собери гантель'); time.sleep(1.2); pg.screenshot(path=f'shots/{w}_merge_how.png'); pg.click('#go')
    for i in range(14): pg.touchscreen.tap(w * (.2 + .6 * ((i * 7) % 10) / 10), h * .5); time.sleep(.5)
    n = pg.evaluate("() => [DustyMerge._game().drops, DustyMerge._game().score]"); assert n[0] >= 12, n
    pg.evaluate("""() => { const M = DustyMerge, g = M._game(); const s = M.create({ score: 5230, top: 9, next: [2, 4], shakes: 2, drops: 99, uid: 999, over: false, balls: [[9,24,104],[8,70,107],[7,48,72],[6,82,75],[5,14,72],[4,60,45],[3,30,50],[2,88,50],[1,76,52],[0,46,48],[4,14,48],[3,78,38],[0,22,38]] }); Object.assign(g, s); }""")
    time.sleep(1.5); pg.touchscreen.tap(w * .2, h * .5); time.sleep(.25); pg.screenshot(path=f'shots/{w}_merge.png')
    s = pg.evaluate("() => DustyMerge._game().score"); pg.evaluate("() => dispatchEvent(new Event('pagehide'))"); pg.reload(); time.sleep(1.2)
    s2 = pg.evaluate("() => DustyMerge._game().score"); assert s2 >= s, (s, s2)
    pg.click('#shake'); time.sleep(.5)
    pg.evaluate("() => { const g = DustyMerge._game(); for (const q of g.balls) { q.y = 10; q.high = 2.19; q.age = 5; } }"); time.sleep(1.6); pg.screenshot(path=f'shots/{w}_merge_end.png'); assert pg.is_visible('#end')
    pg.click('#end a'); time.sleep(.4); assert 'games.html' in pg.url and 'рекорд' in pg.inner_text('#mb'); pg.click('text=Марафон'); time.sleep(1.5); pg.screenshot(path=f'shots/{w}_mar.png'); pg.click('.to-hub'); time.sleep(.4); assert 'games.html' in pg.url
    # «Стартовый пакет»: из меню на карту, уровень настоящими касаниями, победа, запись, перезагрузка
    pg.goto('file://' + ROOT + '/dist/games.html'); time.sleep(.3); pg.click('text=Стартовый пакет'); time.sleep(1.2); pg.screenshot(path=f'shots/{w}_pack_map.png'); assert pg.locator('.node').count() == 43
    pg.evaluate("() => document.querySelectorAll('.node')[4].click()"); time.sleep(.2); assert not pg.is_visible('#win'), 'закрытый уровень открылся'
    pg.click('.node.now', force=True); time.sleep(.5); pg.click('#go'); time.sleep(1.5); cdp = c.new_cdp_session(pg)
    def drag(m):
        a, b2 = m; tp = lambda t, x, y: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if t == 'touchEnd' else [{'x': x, 'y': y}]}); tp('touchStart', *a); tp('touchMove', (a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2); tp('touchMove', *b2); tp('touchEnd', *b2)
    best = "() => { const P = DustyPack, st = P.UI.state(), m = P.best(st), q = P.View.box(), f = (i) => [q.ox + (i % st.W + .5) * q.cell, q.oy + (Math.floor(i / st.W) + .5) * q.cell]; return m.map(f); }"; free = "() => !DustyPack.View.busy || !!DustyPack.UI.state().over"
    m0 = pg.evaluate("() => DustyPack.UI.state().moves")
    for i in range(3):
        if pg.evaluate("() => !!DustyPack.UI.state().over"): break
        drag(pg.evaluate(best)); time.sleep(.1); pg.wait_for_function(free, timeout=9000)
    assert pg.evaluate("() => DustyPack.UI.state().moves") == m0 - i - 1 or pg.evaluate("() => DustyPack.UI.state().over") == 'win', 'касания не дошли'; pg.screenshot(path=f'shots/{w}_pack.png')
    for i in range(14):
        if pg.is_visible('#win'): break
        if not pg.evaluate("() => !!DustyPack.UI.state().over") and pg.evaluate(free): drag(pg.evaluate(best))
        time.sleep(.8)
    pg.wait_for_selector('#next', timeout=15000); time.sleep(1.2); pg.screenshot(path=f'shots/{w}_pack_win.png'); pg.reload(); time.sleep(1); assert pg.inner_text('.node.now').startswith('2'), 'прогресс не сохранился'; pg.click('#mtop a'); time.sleep(.4); assert 'Пройдено 1' in pg.inner_text('#pk'); pg.screenshot(path=f'shots/{w}_hub2.png', full_page=True)
    # «Улёт со старта»: бросок пальцем, счётчик, победа, запись, перезагрузка
    pg.goto('file://' + ROOT + '/dist/games.html'); time.sleep(.3); pg.click('text=Улёт со старта'); time.sleep(1.2); pg.screenshot(path=f'shots/{w}_fling_home.png'); assert pg.locator('.run').count() == 42
    pg.click('.run.now', force=True); time.sleep(1.1)
    def shot(a, k=1.0):
        import math
        q = 2.1 / .86 * w / 12 * k; x, y = w * .6, h * .5; tp = lambda t, X, Y: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if t == 'touchEnd' else [{'x': X, 'y': Y}]}); tp('touchStart', x, y); tp('touchMove', x - math.cos(a) * q * .5, y + math.sin(a) * q * .5); tp('touchMove', x - math.cos(a) * q, y + math.sin(a) * q); time.sleep(.15); tp('touchEnd', 0, 0)
    f0 = pg.evaluate("() => DustyFling.UI.state().team.length"); shot(.16); time.sleep(.5); assert pg.evaluate("() => DustyFling.UI.state().team.length") == f0 - 1, 'бросок не дошёл'; pg.screenshot(path=f'shots/{w}_fling.png')
    aim = "() => { const F = DustyFling, st = F.UI.state(); let m = [99, .2]; for (let a = .02; a < 1.2; a += .04) { const q = F.clone(st); F.launch(q, Math.cos(a) * F.SLING.v, Math.sin(a) * F.SLING.v); for (let i = 0; i < 600; i++) F.step(q); if (q.foes < m[0]) m = [q.foes, a]; } return m[1]; }"
    for _ in range(90):
        if pg.is_visible('#next'): break
        if pg.is_visible('#again'): pg.click('#again'); time.sleep(1)
        if pg.evaluate("() => DustyFling.ready(DustyFling.UI.state())"): shot(pg.evaluate(aim))
        time.sleep(.4)
    pg.wait_for_selector('#next', timeout=25000); time.sleep(1.2); pg.screenshot(path=f'shots/{w}_fling_win.png'); pg.reload(); time.sleep(1); assert pg.inner_text('.run.now').startswith('2'), 'прогресс не сохранился'; pg.click('#htop a'); time.sleep(.4); assert 'Очищено стартов: 1' in pg.inner_text('#fl'); pg.screenshot(path=f'shots/{w}_hub3.png', full_page=True)
    assert not errs, errs
    print('OK', n, s, s2, 'ошибки:', errs); b.close()
