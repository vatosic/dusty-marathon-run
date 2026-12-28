"""Картинки трасс для выбора забега и экрана подготовки → part1-design-graphics/tracks/*.jpg, картинка марафона в меню игр → games/img/marathon.jpg.
   Кадры берутся прямо из игры (dist/index.html), после смены света или мира — переснять: sh build.sh && python3 part1-design-graphics/tools/shoot_tracks.py && sh build.sh"""
import base64, io, os, sys, time
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# трасса: километр, верх и низ вырезки (доли высоты кадра), сдвиг бегуна по полосам
SET = dict(forest=(9.3, .20, .66), moscow=(40.6, .20, .66), sadovoe=(3.0, .20, .66), gory=(38.4, .20, .66), boston=(39.3, .20, .66), moon=(12.0, .13, .59))
SHOT = """([km]) => { const D = DUSTY, g = D._game(), z = D.kmToZ(km); g.pz = z; g.t = z / 14; g.speed = 16; g.lane = 1; g.px = 0; g.y = g.vy = g.vx = g.hitT = g.pickT = g.boostT = 0; g.objIdx = 0; g.plan.objs = []; g.phase = 1.0;
  for (const rv of g.rivals) { rv.z = D.rivalZ(rv, g.t); rv.x = rv.laneX; } for (let i = 0; i < 5; i++) D.Render3D.render(g, 0.02, { musicLevel: 0 }); return document.getElementById('game').toDataURL('image/png'); }"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for r in sys.argv[1:] or SET:
        km, y0, y1 = SET[r]; pg = b.new_page(viewport={'width': 640, 'height': 1130}, device_scale_factor=2); pg.set_default_timeout(300000); pg.goto('file://' + ROOT + '/dist/index.html?route=' + r); time.sleep(1.5); pg.click('#btnStart', force=True); pg.wait_for_function('() => !!DUSTY._game()'); pg.evaluate("() => { DUSTY._setPause(true); DUSTY.Render3D._setQuality(0); }")
        im = Image.open(io.BytesIO(base64.b64decode(pg.evaluate(SHOT, [km]).split(',')[1]))).convert('RGB'); pg.close(); W, H = im.size; c = im.crop((0, int(H * y0), W, int(H * y1))); t = c.resize((640, round(c.height * 640 / W)), Image.LANCZOS); t.save(f'{ROOT}/part1-design-graphics/tracks/{r}.jpg', quality=84, optimize=True, progressive=True); print(r, t.size, os.path.getsize(f'{ROOT}/part1-design-graphics/tracks/{r}.jpg') // 1024, 'КБ', flush=True)
        if r == 'sadovoe': m = im.crop((0, int(H * .16), W, int(H * .16) + round(W * 773 / 900))).resize((900, 773), Image.LANCZOS); m.save(f'{ROOT}/games/img/marathon.jpg', quality=84, optimize=True, progressive=True)
    b.close()
