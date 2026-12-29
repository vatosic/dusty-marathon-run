# Все пять забегов подряд в одной вкладке: у каждого своя трасса, тройка открывает следующий, память между трассами не копится.
# python3 test/five.py [390x844] — снимки в shots/five_*.png
import os, sys, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); W, H = map(int, (sys.argv[1] if len(sys.argv) > 1 else '390x844').split('x')); os.makedirs(ROOT + '/shots', exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'])
    pg = b.new_page(viewport={'width': W, 'height': H}, is_mobile=True, has_touch=True); pg.set_default_timeout(90000); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); shot = lambda n: pg.screenshot(path=f'{ROOT}/shots/five_{n}.png')
    pg.goto('file://' + ROOT + '/dist/index.html'); time.sleep(3); shot('start'); pg.tap('.stage-btn'); time.sleep(.6); shot('list0'); pg.tap('#stageSheet [data-close]'); time.sleep(.3); pg.tap('#btnStart', force=True)
    want = ['forest', 'moscow', 'sadovoe', 'gory', 'boston']; mem = []
    for i, r in enumerate(want):
        pg.wait_for_function(f'()=>DUSTY._game()&&DUSTY._game().level==={i + 1}&&!DUSTY._game().finished&&DUSTY._game().t>0.05'); time.sleep(1.2); shot(f'run{i + 1}')  # считаем после подготовки забега
        q = pg.evaluate("()=>{const D=DUSTY,g=D._game(),m=D.Render3D._renderer().info.memory;return {route:g.route,skin:D.R.id,geo:m.geometries,tex:m.textures,heap:Math.round(performance.memory.usedJSHeapSize/1048576),label:document.getElementById('hDistrict').textContent}}"); mem.append(q); print(i + 1, q)
        assert q['route'] == r and q['skin'] == r, (q, r)
        pg.wait_for_function('()=>DUSTY._game().t>0.3'); pg.evaluate("()=>{const g=DUSTY._game();g.pz=DUSTY.WORLD_LEN-6;g.t=118;g.bonus=600;g.penalty=0}"); pg.wait_for_selector('#finish.show'); time.sleep(.8); shot(f'fin{i + 1}')
        print('   ', pg.inner_text('#finTitle').replace('\n', ' '), '|', pg.inner_text('#fNext').replace('\n', ' / '))
        if i < 4: pg.tap('#btnAgain')
    pg.evaluate("()=>document.getElementById('finish').scrollTo(0,9999)"); pg.tap('#btnMenu2') if pg.query_selector('#btnMenu2') else None
    pg.reload(); time.sleep(3); shot('start5'); pg.tap('.stage-btn'); time.sleep(.6); shot('list5'); assert not errs, errs
    assert mem[-1]['tex'] < mem[0]['tex'] * 2.2, ('память копится', mem); print('ошибок нет'); b.close()
