"""Снимки старта для заставки → part1-design-graphics/start/<трасса>[-f].webp, картинка марафона в меню игр → games/img/marathon.jpg. Снимки стоят, пока мир забега готовится, потом картинка оживает (start3d.js).
   Кадры берутся прямо из игры. Поменял свет, мир у старта, вывеску или героя — переснять: sh build.sh && python3 part1-design-graphics/tools/shoot_start.py && sh build.sh"""
import io, os, sys, time
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = f'{ROOT}/part1-design-graphics/start'; os.makedirs(OUT, exist_ok=True)
W, H = 390, 844
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for r in [a for a in sys.argv[1:] if a != 'menu'] if sys.argv[1:] else ('forest', 'moscow', 'sadovoe', 'gory', 'boston', 'moon'):
        for sex in ('m', 'f'):
            pg = b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=2); pg.set_default_timeout(300000); pg.goto(f'file://{ROOT}/dist/index.html?route={r}&sex={sex}'); pg.evaluate("() => { const R = DUSTY.Render3D, f = R.render; R.render = (g, dt, s) => { R._time(1.25); return f(g, 0.0001, s); }; }")
            pg.add_style_tag(content='.intro { padding-top: 67px !important; padding-bottom: 50px !important }'); pg.wait_for_function("() => document.getElementById('start').classList.contains('live')"); pg.add_style_tag(content='.intro { visibility: hidden }'); time.sleep(2.5)
            im = Image.open(io.BytesIO(pg.screenshot(type='png'))).convert('RGB').resize((702, 1519), Image.LANCZOS); pg.close(); f = f"{OUT}/{r}{'-f' if sex == 'f' else ''}.webp"; im.save(f, quality=70, method=6); print(os.path.basename(f), im.size, os.path.getsize(f) // 1024, 'КБ', flush=True)
    if not sys.argv[1:] or 'menu' in sys.argv[1:]:  # картинка марафона в меню игр: та же заставка крупнее, вырез с вывеской и героем
        pg = b.new_page(viewport={'width': 600, 'height': 516}, device_scale_factor=2); pg.set_default_timeout(300000); pg.goto(f'file://{ROOT}/dist/index.html?route=sadovoe&sex=m'); pg.evaluate("() => { DUSTY.Start.wide = .72; const R = DUSTY.Render3D, f = R.render; R.render = (g, dt, s) => { R._time(1.25); return f(g, 0.0001, s); }; }"); pg.add_style_tag(content='.intro { visibility: hidden; padding: 74px 0 0 !important } .intro-top, .intro-bottom { display: none !important } .intro-mid { height: 516px }'); pg.wait_for_function("() => document.getElementById('start').classList.contains('live')"); time.sleep(3)
        im = Image.open(io.BytesIO(pg.screenshot(type='png'))).convert('RGB').resize((900, 774), Image.LANCZOS).crop((0, 0, 900, 773)); im.save(f'{ROOT}/games/img/marathon.jpg', quality=84, optimize=True, progressive=True); print('marathon.jpg', os.path.getsize(f'{ROOT}/games/img/marathon.jpg') // 1024, 'КБ')
    b.close()
