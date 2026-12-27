# Постановочные кадры забега: цикл игры остановлен, рисуются только нужные кадры. Запуск: python3 test/scene3d.py [390x844]
import base64, os, sys, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT); os.makedirs('shots', exist_ok=True)
w, h = [int(v) for v in (sys.argv[1] if len(sys.argv) > 1 else '390x844').split('x')]
SHOT = """([km, objs, set, frames]) => { const D = DUSTY, g = D._game(), z = D.kmToZ(km);
  g.pz = z; g.t = z / 14; g.speed = 16; g.lane = 1; g.px = 0; g.y = 0; g.vy = 0; g.vx = 0; g.hitT = 0; g.pickT = 0; g.boostT = 0; g.objIdx = 0;
  for (const rv of g.rivals) { rv.z = D.rivalZ(rv, g.t); rv.x = rv.laneX; }
  g.plan.objs = objs.map((o) => Object.assign({ kind: D.ITEMS[o.type] ? 'item' : 'obs', target: 1, dir: 1, a: 0, phase: 1, omega: 2 }, o, { z: z + o.dz })); Object.assign(g, set);
  for (let i = 0; i < (frames || 3); i++) D.Render3D.render(g, 0.02, { musicLevel: 0 });
  return document.getElementById('game').toDataURL('image/jpeg', 0.92); }"""
ROUTE = sys.argv[2] if len(sys.argv) > 2 else ''
SCENES = {
 'barriers': [3, [dict(type='fanbarrier', x=-1.45, dz=5), dict(type='fanbarrier', x=0, dz=8.3), dict(type='fanbarrier', x=1.45, dz=5.2), dict(type='puddle', x=0, dz=3.6)], dict(phase=2)],
 'live': [31, [dict(type='dog', x=-0.6, dz=4), dict(type='scooter', x=1.3, dz=6), dict(type='photographer', x=-1.45, dz=9), dict(type='volunteer', x=0, dz=11)], dict(phase=4)],
 'cross': [31, [dict(type='scooter', x=1.2, dz=4.2, dir=1, turn=1), dict(type='scooter', x=-0.9, dz=5.5, dir=-1, turn=-1), dict(type='dog', x=0.75, dz=8, dir=1, turn=1), dict(type='dog', x=-0.75, dz=8, dir=-1, turn=-1)], dict(phase=2)],
 'truck': [31, [dict(type='truck', x=-0.725, lane=0, dz=9, zr=5000, moving=True)], dict(phase=2, lane=2, px=1.3)],
 'truck2': [31, [dict(type='truck', x=0.725, lane=1, dz=30, zr=5000, moving=True), dict(type='puddle', x=0, dz=5)], dict(phase=2, lane=0, px=-1.45)],
 'shot': [13, [dict(type='fanbarrier', x=0, lane=0, dz=4.4), dict(type='boost', variant='magnesium', high=True, x=0, dz=4.4), dict(type='volunteer', x=1.45, dz=4.4)], dict(phase=2, y=0.2, vy=6)],
 'mix': [31, [dict(type='puddle', x=-0.725, lane=0, wide=True, dz=4), dict(type='fanbarrier', x=1.45, dz=4), dict(type='volunteer', x=-1.45, dz=11), dict(type='puddle', x=0, dz=11)], dict(phase=2)],
 'duo': [31, [dict(type='rider', x=0, dz=4.5, turn=0), dict(type='rider', x=1.45, dz=8.5, turn=0, alt=True), dict(type='dog', x=-0.7, dz=2.6, turn=-1), dict(type='dog', x=-1.4, dz=4.2, turn=1, alt=True)], dict(phase=2, lane=0, px=-1.45)],
 'rider': [31, [dict(type='rider', x=0, dz=5, turn=0), dict(type='volunteer', x=1.45, dz=5), dict(type='rider', x=-1.45, dz=17, turn=0)], dict(phase=2, lane=2, px=0.75, vx=8)],
 'turn': [31, [dict(type='scooter', x=1.5, dz=4.5, dir=1, turn=0.3), dict(type='dog', x=-1.4, dz=3.4, dir=-1, turn=-0.2), dict(type='volunteer', x=0.4, dz=6, lane=0, step=1, walking=True)], dict(phase=2)],
 'jump': [13, [dict(type='fanbarrier', x=0, dz=1), dict(type='gel', variant='sis', x=1.45, dz=5), dict(type='drink', variant='cola', x=-1.45, dz=6), dict(type='food', variant='burger', x=0, dz=9)], dict(y=1.2, vy=2.5)],
 'pick': [36.5, [dict(type='boost', variant='puer', x=1.45, dz=6), dict(type='food', variant='banana', x=0, dz=8)], dict(phase=1, pickT=0.5, pickColor='#ffd23f', vx=8, px=0.5), 7],
}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1.75, is_mobile=True, has_touch=True); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300])); pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' else None)
    pg.goto('file://' + os.path.join(ROOT, 'dist/index.html') + ('?route=' + ROUTE if ROUTE else '')); time.sleep(1.5)
    pg.click('#btnStart', force=True); pg.wait_for_function('() => !!DUSTY._game()', timeout=30000); time.sleep(1)
    pg.evaluate("() => { DUSTY._setPause(true); DUSTY.Render3D._setQuality(0); }")
    for n, sc in SCENES.items():
        open(f'shots/{'s' if not ROUTE else ROUTE}_{n}.jpg', 'wb').write(base64.b64decode(pg.evaluate(SHOT, sc + [3] if len(sc) < 4 else sc).split(',')[1]))
    print('errors:', errs[:5]); b.close()
