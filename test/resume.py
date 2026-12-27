# Обрыв забега: страницу перезагружают посреди бега — игра должна продолжиться с того же места, а не показать меню
import os, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'dist/index.html') + '?gfx=2d'
STATE = "() => { const g = DUSTY._game(); return { game: !!g, km: g ? +DUSTY.zToKm(g.pz).toFixed(2) : -1, menu: document.getElementById('start').classList.contains('show'), pause: document.getElementById('pause').classList.contains('show') } }"
def run(name, init=''):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); pg = ctx.new_page(); errs = []
    if init: pg.add_init_script(init)
    pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.goto(URL); time.sleep(0.6)
    pg.click('#btnStart', force=True); pg.wait_for_function('() => !!DUSTY._game()'); time.sleep(2.2)
    pg.evaluate("() => { const g = DUSTY._game(); g.pz = DUSTY.kmToZ(16.5); g.t = 70; g.penalty = 21; }"); time.sleep(1.5)
    s0 = pg.evaluate(STATE); pg.reload(); time.sleep(0.8); s1 = pg.evaluate(STATE); time.sleep(2.6); s2 = pg.evaluate(STATE)
    assert s1['game'] and not s1['menu'] and s1['km'] >= s0['km'] - 0.6, (name, s0, s1)
    assert s2['km'] > s1['km'], (name, 'забег не идёт', s1, s2)
    # пауза → перезагрузка: остаёмся на паузе; «Меню» → перезагрузка: меню, сохранения нет
    pg.click('#btnPause'); pg.reload(); time.sleep(0.8); s3 = pg.evaluate(STATE); assert s3['pause'], (name, s3)
    pg.click('#btnMenu'); pg.reload(); time.sleep(0.8); s4 = pg.evaluate(STATE); assert s4['menu'] and not s4['game'], (name, s4)
    print('OK', name, s0['km'], '→', s1['km'], '→', s2['km'], errs); assert not errs; ctx.close()
with sync_playwright() as p:
    b = p.chromium.launch()
    run('localStorage')
    run('без localStorage (history.state)', "Object.defineProperty(window, 'localStorage', { get() { throw new Error('SecurityError'); } });")
    b.close()
