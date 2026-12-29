"""Картинки меню игр → games/img/{merge,pack,fling}.jpg: снимает сами игры (сборка dist/ должна быть свежей). Марафон снимает shoot_tracks.py.
   python3 games/tools/shoot_menu.py [merge pack fling] [out=папка]"""
import io, os, sys, time
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); a = [v for v in sys.argv[1:] if '=' not in v] or ['merge', 'pack', 'fling']; o = dict(v.split('=') for v in sys.argv[1:] if '=' in v); OUT = o.get('out', ROOT + '/games/img')
W, H = 390, 331  # столько точек экрана попадает в картинку, дальше — ×2
def grab(pg, y, f, q=86): im = Image.open(io.BytesIO(pg.screenshot(clip=dict(x=0, y=y, width=W, height=H)))).convert('RGB').resize((756, 642), 3); im.save(f'{OUT}/{f}.jpg', quality=q, optimize=True, progressive=True); print(f, os.path.getsize(f'{OUT}/{f}.jpg') // 1024, 'КБ')
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport=dict(width=W, height=844), device_scale_factor=2, is_mobile=True, has_touch=True, offline=True); pg = c.new_page(); u = 'file://' + ROOT + '/dist/'
    if 'merge' in a:
        pg.goto(u + 'merge.html'); time.sleep(2.2); pg.click('#go'); pg.add_style_tag(content='#top,#bot{display:none!important}')
        pg.evaluate("""() => { const M = DustyMerge, g = M._game(); const add = (l, x, y, a) => g.balls.push({ id: 9000 + g.balls.length, l, x, y, vx: 0, vy: 0, a: a || 0, w: 0, r: M.KINDS[l].r, t: 9 }); add(9, 23, 105, .2); add(10, 73, 102, -.15); add(7, 46, 70, -.1); add(6, 84, 62, .25); add(5, 14, 66, 0); add(4, 64, 46, .4); add(3, 29, 44, 0); add(2, 48, 48, -.3); add(1, 8, 44, 0); add(0, 44, 36, 0); add(8, 80, 28, .1); }"""); time.sleep(2.2); grab(pg, 352, 'merge')
    if 'pack' in a:
        pg.goto(u + 'pack.html?level=14&seed=3&sex=f'); time.sleep(3); pg.add_style_tag(content='#top,#bot,#line,#say{display:none!important}')
        pg.evaluate("""() => { const st = DustyPack.UI.state(), V = DustyPack.View; [[2, 3, 'd'], [3, 5, 'h'], [5, 6, 'b'], [4, 2, 'q']].forEach(([y, x, s]) => { const q = st.pc[y * st.W + x]; if (q) q.s = s; }); V.sync(); V.draw && V.draw(); const im = new Image(); im.src = PACK_IMG['hero-f-run']; im.style.cssText = 'position:fixed;z-index:8;left:4px;top:246px;height:300px;filter:drop-shadow(8px 8px 7px rgba(8,4,14,.6))'; document.body.appendChild(im); }"""); time.sleep(.6); grab(pg, 236, 'pack')
    if 'fling' in a:
        pg.goto(u + 'fling.html?level=' + o.get('level', '33')); time.sleep(2.6); pg.add_style_tag(content='#top,#bot,#line,#hint,#play::before{display:none!important}')
        pg.evaluate("""() => { const V = DustyFling.View; V.aim = { x: -1.5, y: -0.9, ok: true }; V.draw(); }"""); time.sleep(.5); grab(pg, int(o.get('y', 392)), 'fling')
    b.close()
