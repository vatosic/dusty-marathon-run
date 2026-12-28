"""Карта «Стартового пакета»: шесть полос снизу вверх → games/pack/map0…5.webp. После sh build.sh: python3 games/tools/bake_map.py [одна полоса]"""
import base64, io, os, sys, time
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); W = 860
JS = """([i,W])=>{const D=DUSTY,P=DustyPack,M=P.MAP,h=M.H/M.TILES,H=Math.round(W*h/M.W);if(!window._r){const r=window._r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;D.Fx3D.env=D.Fx3D.envMap(r);window._s=buildMap();}
 const r=_r,s=_s;r.setSize(W,H,false);s.background=new THREE.Color('#e9f1fb');if(!s._l){const k=s._l=new THREE.DirectionalLight('#fff0d6',.84);k.castShadow=true;k.shadow.mapSize.set(4096,4096);Object.assign(k.shadow.camera,{left:-24,right:24,top:30,bottom:-30,near:1,far:120});k.shadow.bias=-.0006;s.add(k,k.target,new THREE.HemisphereLight('#e4f0ff','#a090a8',.6))}
 const T=M.TILT,y=(i+.5)*h-M.BASE,z=-y/Math.sin(T),c=new THREE.OrthographicCamera(-M.W/2,M.W/2,h/2,-h/2,1,200);c.position.set(0,Math.sin(T)*80,z+Math.cos(T)*80);c.lookAt(0,0,z);c.updateMatrixWorld();s._l.position.set(-16,34,z+14);s._l.target.position.set(0,0,z);r.render(s,c);return r.domElement.toDataURL('image/png')}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(); pg.on('console', lambda m: print('·', m.text[:200]) if 'щит' in m.text else None); pg.on('pageerror', lambda e: print('ОШИБКА', str(e)[:400])); pg.set_default_timeout(170000)
    pg.goto('file://' + ROOT + '/dist/index.html'); time.sleep(2)
    for f in ('games/pack-core.js', 'games/pack-levels.js', 'games/tools/pack_map.js'): pg.add_script_tag(path=os.path.join(ROOT, f))
    tot = 0
    for i in ([int(sys.argv[1])] if len(sys.argv) > 1 else range(6)):
        im = Image.open(io.BytesIO(base64.b64decode(pg.evaluate(JS, [i, W]).split(',')[1]))).convert('RGB'); f = f'{ROOT}/games/pack/map{i}.webp'; im.save(f, quality=80, method=6); tot += os.path.getsize(f)
    print('размер', im.size, 'КБ', tot // 1024); b.close()
