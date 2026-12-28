"""Команда, Отмазки и стойка рогатки → games/fling/*.webp. После sh build.sh: python3 games/tools/bake_fling.py"""
import base64, io, os, time
from PIL import Image, ImageFilter
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'games/fling')
JS = """()=>{const D=DUSTY,S=560,r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setClearColor(0,0);D.Fx3D.env=D.Fx3D.envMap(r);
 const s=new THREE.Scene(),k=new THREE.DirectionalLight('#fff6e8',1),b=new THREE.DirectionalLight('#a8c8ff',.45);k.position.set(-3,6,5);b.position.set(5,-1,2);s.add(k,b,new THREE.HemisphereLight('#ffffff','#9a8ab0',.8));const out={};
 // R — сколько единиц модели в радиусе физического тела: картинка потом ложится на тело один к одному
 const shot=(n,o,ry,rx)=>{const g=new THREE.Group();g.add(o);g.rotation.set(rx||0,ry,0);s.add(g);g.updateMatrixWorld(true);const bx=new THREE.Box3().setFromObject(g),W=Math.max(-bx.min.x,bx.max.x)*1.08,H=Math.max(-bx.min.y,bx.max.y)*1.08,cam=new THREE.OrthographicCamera(-W,W,H,-H,.1,50);cam.position.set(0,0,20);r.setSize(Math.round(S*Math.min(1,W/H)),Math.round(S*Math.min(1,H/W)),false);r.render(s,cam);out[n]=[r.domElement.toDataURL('image/png'),W,H];s.remove(g)};
 for(const n in FLING){if(n[0]==='t')shot(n,FLING[n](),-.98,.12);else if(n[0]==='f'){shot(n,FLING[n](false),-.3,.1);shot(n+'x',FLING[n](true),-.3,.1)}else shot(n,FLING[n](),.4,.12)}return out}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(); pg.on('pageerror', lambda e: print('ОШИБКА', str(e)[:400])); pg.goto('file://' + ROOT + '/dist/index.html'); time.sleep(2); pg.add_script_tag(path=ROOT + '/games/tools/fling_models.js'); os.makedirs(OUT, exist_ok=True); tot = 0; meta = {}
    for n, (u, W, H) in pg.evaluate(JS).items():
        im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA'); k = (300 if 'sofa' in n else 190) / max(im.size); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); a = im.getchannel('A').filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.7)); o = Image.new('RGBA', im.size, (30, 11, 46, 0)); o.putalpha(a.point(lambda v: int(v * 0.95))); o.alpha_composite(im); f = f'{OUT}/{n}.webp'; o.save(f, quality=88, method=6); tot += os.path.getsize(f); meta[n] = [round(W, 3), round(H, 3)]
    print('КБ', tot // 1024); print(meta); open(OUT + '/size.json', 'w').write(__import__('json').dumps(meta)); b.close()
