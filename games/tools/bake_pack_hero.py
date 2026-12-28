"""Бегун и бегунья клуба для карты и окон «Стартового пакета»: бежит, победа, выдохся → games/pack/hero-*.webp. После sh build.sh."""
import base64, io, os, time
from PIL import Image, ImageFilter
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'games/pack')
JS = """()=>{const D=DUSTY,C=D.Chars,W=700,H=900,r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(W,H,false);r.setClearColor(0,0);D.Fx3D.env=D.Fx3D.envMap(r);
 const s=new THREE.Scene(),k=new THREE.DirectionalLight('#fff4e4',1.05),b=new THREE.DirectionalLight('#9ac4ff',.5);k.position.set(-2.5,4,4);b.position.set(3,2,-3);s.add(k,b,new THREE.HemisphereLight('#ffffff','#a090b8',.8));const cam=new THREE.PerspectiveCamera(22,W/H,.01,60),out={};
 for(const f of [0,1])for(const p of ['run','win','out']){const J=C.hero(!!f);
  if(p==='run'){C.poseRun(J,.9,1.15,.16);if(J.sway)J.sway(.1,1,0)}
  if(p==='win'){C.posePerson(J,'jump',.35,0);J.shoulderL.rotation.set(.5,0,-2.35);J.shoulderR.rotation.set(.5,0,2.35);J.elbowL.rotation.x=.55;J.elbowR.rotation.x=.55;J.kneeL.rotation.x=-1.2;J.hipL.rotation.x=.75;J.head.rotation.x=.12;if(J.sway)J.sway(.2,.5,0)}
  if(p==='out'){C.posePerson(J,'x',0,0);J.pelvis.position.y=.86;J.torso.rotation.x=-.78;J.hipL.rotation.x=.55;J.hipR.rotation.x=.55;J.kneeL.rotation.x=-.75;J.kneeR.rotation.x=-.75;J.shoulderL.rotation.set(1.05,0,-.1);J.shoulderR.rotation.set(1.05,0,.1);J.elbowL.rotation.x=.12;J.elbowR.rotation.x=.12;J.head.rotation.x=.45;if(J.sway)J.sway(0,0,0)}
  J.apply();const g=new THREE.Group();g.add(J.root);J.root.visible=true;g.rotation.y=p==='run'?Math.PI+.85:p==='win'?Math.PI-.3:Math.PI+.7;s.add(g);g.updateMatrixWorld(true);cam.position.set(0,1.25,6.6);cam.lookAt(0,p==='win'?1.06:.92,0);r.render(s,cam);out['hero-'+(f?'f':'m')+'-'+p]=r.domElement.toDataURL('image/png');s.remove(g)}
 return out}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(); pg.on('pageerror', lambda e: print('ОШИБКА', str(e)[:400]))
    pg.goto('file://' + ROOT + '/dist/index.html'); time.sleep(2); tot = 0
    for n, u in pg.evaluate(JS).items():
        im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA'); bb = im.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox(); im = im.crop(bb); im.thumbnail((330, 380), Image.LANCZOS)
        o = Image.new('RGBA', (im.width + 16, im.height + 16), (0, 0, 0, 0)); o.paste(im, (8, 8)); a = o.getchannel('A').filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(0.9)); w = Image.new('RGBA', o.size, (255, 247, 251, 0)); w.putalpha(a); w.alpha_composite(o)
        f = f'{OUT}/{n}.webp'; w.save(f, quality=86, method=6); tot += os.path.getsize(f)
    print('КБ', tot // 1024); b.close()
