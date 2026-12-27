"""Картинки призов для «Шкафа» и экрана финиша: рисует те же модели, что на герое (prizes3d.js), плюс медали (prize_models.js).
   Запуск из корня репозитория после sh build.sh: python3 part1-design-graphics/tools/bake_prizes.py → part1-design-graphics/prizes/*.webp"""
import base64, io, os, time
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'part1-design-graphics/prizes')
JS = """()=>{
  const D=DUSTY,P3=D.Prizes3D,S=448,r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(S,S,false);r.setClearColor(0,0);D.Fx3D.env=D.Fx3D.env||D.Fx3D.envMap(r);
  const s=new THREE.Scene(),k=new THREE.DirectionalLight('#fff4e0',1.15),b=new THREE.DirectionalLight('#8fb4ff',0.55);k.position.set(-3,5,6);b.position.set(4,1,-4);s.add(k,b,new THREE.HemisphereLight('#ffffff','#6a6078',0.72));
  const cam=new THREE.PerspectiveCamera(24,1,.01,60),out={};
  const shot=(name,o,p,look,fov)=>{s.add(o);cam.fov=fov||24;cam.position.set(...p);cam.lookAt(...look);cam.updateProjectionMatrix();r.render(s,cam);out[name]=r.domElement.toDataURL('image/png');s.remove(o)};
  const PI_=(k)=>Math.PI*k;
  const F=(g,sc)=>{const w=new THREE.Group();w.add(g);g.scale.setScalar(sc);return w};
  const anim=(g,t)=>{if(g.userData.animate)g.userData.animate(t,0);return g};
  shot('ushanka',F(anim(P3.make('ushanka'),0),5),[-1.7,1.25,-5.2],[0,.28,0],27);
  const rig=()=>D.Chars.buildRig({skin:'#d49a72',hair:'#2e211a',shirt:'#ff2e93',shorts:'#121216',shoes:'#f4f4f4',cap:'#ff2e93',stripe:'#2a2a30'},{shirtTex:D.Tex.shirt()});
  const worn=(name,on,pose,cam,look,fov,t)=>{const h=rig();P3.wear(h,on);pose(h);P3.animate(h,t||0,0);h.root.updateMatrixWorld(true);shot(name,h.root,cam,look,fov)};
  const stand=(h)=>D.Chars.posePerson(h,'stand',0,0);
  worn('beacon',{head:'3-1'},stand,[1.3,2.3,2.4],[0,1.77,0],11.5,.12);
  worn('laurel',{head:'5-1'},stand,[1.1,2.25,2.4],[0,1.68,0],12,1.2);
  {const g=P3.make('helmet');shot('helmet',F(g,4.6),[-1.4,.9,5.6],[0,.28,0],21)}
  worn('wings',{back:'4-1'},stand,[.5,1.7,4.2],[0,1.4,0],19,.25);
  worn('goldshoes',{feet:'2-1'},stand,[1.6,.7,1.25],[0,.1,0],17,0);
  // те же вещи на девушке и портреты для кнопки «Он / Она»
  const both=(name,f,on,cam,look,fov,t)=>{const h=D.Chars.hero(f);P3.wear(h,on);h.root.traverse(o=>{if(o.userData.ray)o.visible=false});stand(h);if(h.sway)h.sway(.12,.25,0);P3.animate(h,t||0,0);h.root.updateMatrixWorld(true);shot(name,h.root,cam,look,fov)};
  both('f_beacon',true,{head:'3-1'},[1.3,2.2,2.4],[0,1.67,0],11.5,.12);both('f_laurel',true,{head:'5-1'},[1.1,2.15,2.4],[0,1.58,0],12,1.2);both('f_wings',true,{back:'4-1'},[.5,1.6,4.2],[0,1.32,0],19,.25);both('f_goldshoes',true,{feet:'2-1'},[1.6,.7,1.25],[0,.1,0],17,0);
  both('who_m',false,{},[.9,1.75,3.4],[0,1.42,0],14);both('who_f',true,{},[.9,1.68,3.4],[0,1.34,0],14);
  // вещи за ачивки (gear3d.js): что читается само — отдельно, остальное — на бегуне
  const solo=(name,cam,look,fov,t,side,run)=>{const g=P3.make(name,side||1);if(g.userData.animate)g.userData.animate(t||0,run||0);shot(name,F(g,4),cam,look,fov)};
  {const g=new THREE.Group();for(const s of [-1,1]){const w=P3.make('gloves',s);w.position.x=s*.085;w.rotation.set(PI_(1),s*PI_(.5),0);g.add(w)}shot('gloves',F(g,4),[0,.6,6],[0,.25,0],20)}
  {const g=P3.make('foam',1);g.rotation.x=PI_(1);shot('foam',F(g,4),[4.8,1.6,2.4],[0,.86,.2],25)}solo('belt',[1.6,1.5,5.6],[0,.18,-.2],20);solo('duck',[-3.4,2.2,-5.4],[0,.7,-.5],30);solo('spoiler',[1.8,2.6,5.6],[0,1.0,1],28);solo('straws',[-1.8,1.7,-5.4],[0,.5,0],22);solo('bananas',[1.6,1.5,5.8],[0,.5,.5],27);
  solo('antlers',[0,1.2,7.6],[0,1.1,0],28);worn('cast',{arm:'a-cast'},stand,[-2.3,1.35,1.1],[-.24,1.0,-.03],12,0);solo('cone',[1.2,2.1,6],[0,1.2,0],24);{const g=P3.make('cane',1);g.rotation.set(PI_(.5)+.62,0,0);shot('cane',F(g,4),[6,0,0],[0,-.9,-.4],34)}
  worn('boots',{feet:'a-boots'},stand,[1.6,.8,1.35],[0,.17,0],21,0);worn('slippers',{feet:'a-slippers'},stand,[1.2,.75,-1.5],[0,.07,-.05],17,0);
  for(const [q,f] of [['',false],['f_',true]]){both(q+'lamp',f,{head:'a-lamp'},[-1.5,2.15,2.1],[-.02,f?1.6:1.68,-.1],15,.2);both(q+'foil',f,{back:'a-foil'},[1.1,1.7,3.9],[0,f?1.08:1.14,0],22,.4)}
  // шлейфы: комета по дуге, голова справа вверху
  for(const [name,T] of Object.entries(P3.TRAILS)){const g=new THREE.Group(),q=D.rng(7),big=T.s>.12?.8:T.s<.06?1.5:1.2;
    for(let i=0;i<170;i++){const u=Math.pow(q(),1.15),a=-.1+u*1.9,R=1.02,sp=.05+u*.3,an=q()*6.28,r2=Math.sqrt(q())*sp,m=new THREE.Mesh(new THREE.IcosahedronGeometry(.5,name==='leaves'?0:2),new THREE.MeshLambertMaterial({color:T.bits[i%T.bits.length],emissive:T.bits[i%T.bits.length],emissiveIntensity:T.add?.75:.3}));m.position.set(-.55+Math.cos(a)*(R+Math.cos(an)*r2)+u*-.1,.62-Math.sin(a)*(R+Math.cos(an)*r2)*1.05,Math.sin(an)*r2);m.scale.setScalar(T.s*big*(.7+q()*.9)*(1.9-u*1.45));if(T.flat)m.scale.y*=.3;m.rotation.set(q()*6,q()*6,q()*6);g.add(m)}
    shot('t_'+name,g,[0,0,6],[0,0,0],24)}
  for(const m of ['ski','anchor','whistle','acorn','lobster','cheese']){const g=medal(m);g.rotation.set(-.08,.36,0);shot(m,g,[0,.55,7.6],[0,.5,0],24)}
  return out}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(); pg.on('pageerror', lambda e: print('ОШИБКА', str(e)[:300]))
    pg.goto('file://' + os.path.join(ROOT, 'dist/index.html')); time.sleep(2); pg.add_script_tag(path=os.path.join(ROOT, 'part1-design-graphics/tools/prize_models.js'))
    os.makedirs(OUT, exist_ok=True); total = 0
    for name, url in pg.evaluate(JS).items():
        im = Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))).convert('RGBA'); bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox(); im = im.crop(bb)
        side = int(max(im.size) * 1.04); sq = Image.new('RGBA', (side, side), (0, 0, 0, 0)); sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2)); sq = sq.resize((224, 224), Image.LANCZOS)
        f = os.path.join(OUT, name + '.webp'); sq.save(f, quality=82, method=6); total += os.path.getsize(f)
    print('картинок:', len(os.listdir(OUT)), 'всего КБ:', total // 1024); b.close()
