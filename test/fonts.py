# Сколько РАЗНЫХ шрифтов игра запрашивает у canvas за минуту бега. Должно быть до 60: раньше было ~12 000 — вероятная
# причина вылетов на iPhone (см. labels.js). python3 test/fonts.py
from playwright.sync_api import sync_playwright
import os
f=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'dist/index.html')
BOT="""([play])=>{const D=DUSTY,g=D._game(),R=location.search.includes('2d')?D.Render2D:D.Render3D;let n=0,prev=-1;__f.clear();const out=[];
 while(g.t<60&&!g.finished){ if(play){ if(g.knock||g.cad<196)D.act(g,'cadUp'); const row=D.rowNear(g.plan.rows,g.pz,2,11); if(row&&row.z!==prev){prev=row.z; const it=row.objs.find(o=>o.kind==='item'&&o.type!=='highfive'); let l=it?it.lane:[1,0,2].find(i=>!row.block[i]); if(l==null){l=g.lane;D.act(g,'jump')} while(g.lane<l)D.act(g,'right'); while(g.lane>l)D.act(g,'left');}}
  D.update(g,1/60);g.events.length=0; R.render(g,1/60,{musicLevel:0}); if(++n%900===0)out.push([Math.round(g.t)+'с',D.zToKm(g.pz).toFixed(1)+'км',__f.size]); } return out;}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for play in (False,True):
        pg=b.new_page(viewport={'width':428,'height':926}); pg.set_default_timeout(110000)
        pg.add_init_script("window.__f=new Set();{const d=Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype,'font');Object.defineProperty(CanvasRenderingContext2D.prototype,'font',{get:d.get,set(v){__f.add(v);d.set.call(this,v)}})}")
        pg.goto('file://'+f+'?gfx=2d'); pg.wait_for_timeout(400); pg.click('#btnStart',force=True); pg.wait_for_function('()=>!!DUSTY._game()'); pg.evaluate("()=>DUSTY._setPause(true)")
        r=pg.evaluate(BOT,[play]); print('игра' if play else 'без касаний',r,flush=True); assert r and r[-1][2]<60, r; pg.close()
    b.close()
