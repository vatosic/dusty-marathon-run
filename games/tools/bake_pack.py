"""Картинки «Стартового пакета»: фишки, усиления, помехи → games/pack/*.webp. После sh build.sh: python3 games/tools/bake_pack.py"""
import base64, io, os, sys, time
from PIL import Image, ImageFilter
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'games/pack')
JS = """()=>{const D=DUSTY,S=640,r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(S,S,false);r.setClearColor(0,0);D.Fx3D.env=D.Fx3D.envMap(r);
 const s=new THREE.Scene(),k=new THREE.DirectionalLight('#fff6e8',1.0),b=new THREE.DirectionalLight('#a8c8ff',0.4);k.position.set(-3,6,5);b.position.set(4,-2,3);s.add(k,b,new THREE.HemisphereLight('#ffffff','#9a8ab0',0.78));const cam=new THREE.PerspectiveCamera(20,1,.01,60),out={};
 const V={shoe:[-.22,-.42,.1],gel:[-.12,.3,-.12],banana:[-.1,.2,0],drink:[.12,.25,-.2],bell:[-.25,.5,.42],whistle:[-.2,.42,.12],medal:[-.05,.22,0],dash:[-.15,.3,.12],plate:[-.2,.38,0],disco:[-.25,.45,.42],scoot:[-.1,-.35,0],box1:[-.32,.36,0],box2:[-.32,.36,0],box3:[-.32,.36,0],mud:[-.2,0,0],gun:[-.1,-.3,0],roll:[-.3,.5,.3],mix:[0,0,0],star:[-.25,.5,.42]};
 const shot=(n,o)=>{const g=new THREE.Group();g.add(o);g.rotation.set(-V[n][0],V[n][1],V[n][2]);s.add(g);cam.position.set(0,0,7.4);cam.lookAt(0,0,0);cam.updateProjectionMatrix();r.render(s,cam);out[n]=r.domElement.toDataURL('image/png');s.remove(g)};
 for(const n in V)shot(n,/^box/.test(n)?PACK.box(+n[3]):PACK[n]());return out}"""
def pack(im, size):
    bb = im.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox(); im = im.crop(bb); side = int(max(im.size) * 1.1); sq = Image.new('RGBA', (side, side), (0, 0, 0, 0)); sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2)); sq = sq.resize((size, size), Image.LANCZOS)
    a = sq.getchannel('A'); ring = a.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(0.8)); o = Image.new('RGBA', sq.size, (30, 11, 46, 0)); o.putalpha(ring.point(lambda v: int(v * 0.92))); o.alpha_composite(sq); return o   # тонкий тёмный контур: фишка читается на любом фоне
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(); pg.on('pageerror', lambda e: print('ОШИБКА', str(e)[:400]))
    pg.goto('file://' + ROOT + '/dist/index.html'); time.sleep(2); pg.add_script_tag(path=ROOT + '/games/tools/pack_models.js'); os.makedirs(OUT, exist_ok=True); tot = 0
    for n, u in pg.evaluate(JS).items():
        f = f'{OUT}/{n}.webp'; pack(Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA'), 200).save(f, quality=88, method=6); tot += os.path.getsize(f)
    print('КБ', tot // 1024); b.close()
