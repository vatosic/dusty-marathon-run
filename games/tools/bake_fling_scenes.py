"""Фоны «Улёта со старта» → games/fling/bg-<место>.webp. После sh build.sh: python3 games/tools/bake_fling_scenes.py [место…]"""
import base64, io, os, sys, time
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'games/fling')
# экран 14 единиц в ширину, земля на 5 единиц выше нижнего края; камера на 34 единицы перед плоскостью игры, на высоте 2,6
JS = """([id,W,H])=>{if(!window._r){const r=window._r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap}
 const r=_r,s=flingScene(id),n=2,d=34,cy=2.6,k=n/d,top=(14*H/W-5-cy)*k;r.setSize(W,H,false);const c=new THREE.PerspectiveCamera();c.projectionMatrix.makePerspective(-7*k,7*k,top,(-5-cy)*k,n,420);c.projectionMatrixInverse.copy(c.projectionMatrix).invert();c.position.set(7,cy,d);c.updateMatrixWorld();r.render(s,c);const u=r.domElement.toDataURL('image/png');s.traverse(o=>{if(o.geometry)o.geometry.dispose()});return u}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(); pg.set_default_timeout(170000); pg.on('pageerror', lambda e: print('ОШИБКА', str(e)[:400])); pg.goto('file://' + ROOT + '/dist/index.html'); time.sleep(2); pg.add_script_tag(path=ROOT + '/games/tools/fling_scenes.js'); tot = 0
    for i in sys.argv[1:] or pg.evaluate('()=>FLING_IDS'):
        im = Image.open(io.BytesIO(base64.b64decode(pg.evaluate(JS, [i, 860, 1864]).split(',')[1]))).convert('RGB'); f = f'{OUT}/bg-{i}.webp'; im.save(f, quality=78, method=6); tot += os.path.getsize(f)
    print('КБ', tot // 1024); b.close()
