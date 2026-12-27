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
    print('OK', n, s, s2, 'ошибки:', errs); b.close()
