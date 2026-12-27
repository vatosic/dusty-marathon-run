# Замирания: сколько шейдеров собирается и сколько раз пересоздаётся экранный буфер ПОСРЕДИ забега (было 46, должно быть до 3).
# На iPhone сборка шейдеров останавливает игру на доли секунды — секунды. python3 test/stall.py [файл]
import os, sys
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'dist/index.html')
H = "window.__p={link:0,size:0};{const P=WebGL2RenderingContext.prototype,l=P.linkProgram;P.linkProgram=function(a){if(this.canvas.id==='game')__p.link++;return l.call(this,a)};const d=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,'width');Object.defineProperty(HTMLCanvasElement.prototype,'width',{get:d.get,set(v){if(this.id==='game')__p.size++;d.set.call(this,v)}})}"
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 214, 'height': 463}); pg.set_default_timeout(110000); pg.add_init_script(H); pg.goto('file://' + f); pg.wait_for_timeout(1200)
    pg.click('#btnStart', force=True); pg.wait_for_function('()=>!!DUSTY._game()'); pg.wait_for_timeout(1500); pg.evaluate("()=>{DUSTY._setPause(true);DUSTY.Render3D._setQuality(0)}")
    r = pg.evaluate("""()=>{const D=DUSTY,g=D._game(),R=D.Render3D,out=[];let a=__p.link,s=__p.size;const mark=(n)=>{if(__p.link>a||__p.size>s)out.push(n+': шейдеров '+(__p.link-a)+', буфер '+(__p.size-s));a=__p.link;s=__p.size};
      const was=a; for(let k=0.5;k<42;k+=0.5){g.pz=D.kmToZ(k);g.t=g.pz/14;for(const v of g.rivals)v.z=D.rivalZ(v,g.t);g.lane=k%3|0;for(let i=0;i<2;i++){D.update(g,.016);g.events.length=0;g.boostT=k%4<1?3:0;g.boostKind='magnesium';g.pacerT=k%5<1?3:0;R.render(g,.016,{});}mark(k+' км');}
      for(const l of [1,2,3,4,3,0]){R._setQuality(l);R.render(g,.016,{});mark('качество '+l);} return {before:was,total:__p.link-was,out};}""")
    print('до старта собрано', r['before'], '· посреди забега', r['total'], *r['out'], sep='\n  '); b.close()
    if len(sys.argv) < 2: assert r['total'] <= 3  # одна-две мелкие (карта теней) допустимы
