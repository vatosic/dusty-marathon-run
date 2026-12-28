"""Призы и пасхалка по-настоящему, в браузере: финиш на нужном месте → приз, шкаф, хранилище; первое место в Бостоне → «Утка-1» →
   Луна в списке; после перезагрузки всё на месте; пробы (?show=…) ничего не записывают. python3 test/prizes.py [390x844]"""
import json, os, sys, time
from playwright.sync_api import sync_playwright
w, h = [int(v) for v in (sys.argv[1] if len(sys.argv) > 1 else '390x844').split('x')]
URL = 'file://' + os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'dist/index.html'); bad = []
def ok(c, t): print(('  ок  ' if c else 'ПЛОХО ') + t); c or bad.append(t)
STORE = "()=>Object.fromEntries(['dusty_stage','dusty_week','dusty_prizes','dusty_ach'].map(k=>[k,JSON.parse(localStorage.getItem(k)||'null')]))"
# сразу к финишу на месте place: впереди ровно place − 1 соперников
END = """place=>{const D=DUSTY,g=D._game();g.pz=D.kmToZ(42.02);g.t=125;g.gel=g.drink=g.food=20;g.plan.objs.length=0;g.plan.rows.length=0;g.objIdx=0;g.rivals.forEach((r,i)=>{r.T=i<place-1?60:1e6;r.z0-=i<place-1?0:9000})}"""
def run(pg, place, cut=False):
    pg.wait_for_function('()=>!!DUSTY._game()&&document.body.classList.contains("playing")', timeout=60000); pg.wait_for_function('()=>DUSTY._game().t>0.2', timeout=60000); pg.evaluate(END, place)
    if cut:
        pg.wait_for_function('()=>document.body.classList.contains("cut")', timeout=90000); ok(True, 'приехала «Утка-1»')
    pg.wait_for_function('()=>document.getElementById("finish").classList.contains("show")', timeout=170000); time.sleep(.4)
txt = lambda pg, q: pg.evaluate("q=>document.querySelector(q).innerText", q)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); c = b.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True); pg = c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300])); pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' else None)
    pg.add_init_script('Date.prototype.getHours=()=>14') # утренние и ночные ачивки не зависят от времени проверки
    pg.goto(URL); time.sleep(1.5); ok(txt(pg, '#prizeCount') == '0 из 40', 'в начале шкаф пуст: ' + txt(pg, '#prizeCount')); ok('Лун' not in pg.content().split('<script')[0], 'о Луне в разметке ни слова')
    pg.click('#btnStart', force=True); run(pg, 41); s = pg.evaluate(STORE); ok({k: v for k, v in s['dusty_prizes']['got'].items() if k[0] != 'a'} == {'1-5': 41} and s['dusty_stage']['open'] == 1, '41 место: справка, следующий забег закрыт')
    pg.click('#btnAgain'); run(pg, 7); s = pg.evaluate(STORE); ok(s['dusty_prizes']['got'].get('1-4') == 7 and pg.evaluate("()=>document.querySelector('#fPrize em').textContent") == '7', '7 место: деревянная медаль с семёркой')
    pg.click('#btnAgain'); run(pg, 2); s = pg.evaluate(STORE); ok('1-2' in s['dusty_prizes']['got'] and '1-3' in s['dusty_prizes']['got'] and '1-1' not in s['dusty_prizes']['got'] and s['dusty_stage']['open'] == 2, '2 место: шлейф и звание, открыт забег 2'); ok('Почётный ходок' in txt(pg, '#fPodium'), 'звание стоит в итогах под именем')
    for n in (2, 3, 4):
        pg.click('#btnAgain'); run(pg, 1); ok(pg.evaluate(STORE)['dusty_prizes']['got'].get(f'{n}-1') == 1, f'забег {n}: первое место, главный приз')
    ok(pg.evaluate(STORE)['dusty_stage'].get('moon') is None, 'до Бостона Луны нет'); pg.click('#btnAgain'); run(pg, 1, True)
    s = pg.evaluate(STORE); ok(s['dusty_stage'].get('moon') == 1 and s['dusty_stage']['sel'] == 6, 'после победы в Бостоне открыта Луна'); ok('ЛУНЕ' in txt(pg, '#fNextName').upper() and 'ЛУНЕ' in txt(pg, '#btnAgain').upper(), 'финиш зовёт на Луну')
    pts = s['dusty_week']['runs']; pg.click('#btnAgain'); run(pg, 1); s = pg.evaluate(STORE); ok(pg.evaluate('()=>DUSTY._game().route') == 'moon' and s['dusty_prizes']['got'].get('6-1') == 1, 'Луна пройдена, шлем получен'); ok(s['dusty_week']['runs'] == pts, 'Луна не дала очков в неделю')
    pg.click('#btnMenu2'); time.sleep(1); pg.reload(); time.sleep(1.5); ok(txt(pg, '#prizeCount').endswith('из 45') and pg.evaluate('()=>document.querySelectorAll("#stageList li").length') == 6, 'после перезагрузки: ' + txt(pg, '#prizeCount') + ', в списке шесть забегов')
    pg.evaluate("()=>document.getElementById('prizeBtn').click()"); time.sleep(.3); worn = pg.evaluate(STORE)['dusty_prizes']['on']; ok(worn.get('head') == '6-1' and worn.get('back') == '4-1' and worn.get('feet') == '2-1', 'надето вместе: ' + json.dumps(worn))
    pg.click('[data-prize="5-1"]'); pg.click('[data-wear="5-1"]'); ok(pg.evaluate(STORE)['dusty_prizes']['on']['head'] == '5-1', 'венок надет вместо шлема'); pg.click('[data-wear="5-1"]'); ok('head' not in pg.evaluate(STORE)['dusty_prizes']['on'], 'и снят')
    # ачивки: чистые финиши выше уже дали перчатки, счётчики копятся; вещь за ачивку носится вместе с призами
    s = pg.evaluate(STORE); ok(s['dusty_prizes']['got'].get('a-gloves') == 1 and s['dusty_prizes']['on'].get('hands') == 'a-gloves' and s['dusty_prizes']['got'].get('a-belt') == 1, 'ачивки: перчатки за чистый финиш, пояс за пять троек'); ok(s['dusty_ach']['sum']['runs'] == 8 and s['dusty_ach']['sum']['passed'] > 500 and s['dusty_prizes']['got'].get('a-spoiler') == 1, 'счётчики: ' + json.dumps(s['dusty_ach']['sum']))
    pg.evaluate("()=>document.getElementById('tabAch').click()"); time.sleep(.2); ok(pg.evaluate("()=>document.querySelectorAll('#prizeList [data-prize]').length") == 15 and 'Секретная' in pg.evaluate("()=>[...document.querySelectorAll('[data-prize=\"a-duck\"]')].map(b=>{b.click();return document.getElementById('prizeList').textContent})[0]"), 'полки ачивок: 15 вещей, секретные не раскрыты'); pg.evaluate("()=>document.getElementById('tabRace').click()")
    before = pg.evaluate(STORE); pg.goto(URL + '?show=prizes'); time.sleep(1); pg.evaluate("()=>document.getElementById('prizeBtn').click()"); pg.click('[data-wear="1-1"]'); ok(pg.evaluate(STORE) == before, 'проба ничего не записала')
    # лось в Мещере: на бегу — сообщение, на финише — рога и карточка
    pg.evaluate("()=>localStorage.clear()"); pg.goto(URL); time.sleep(1); pg.evaluate("()=>{window._t=[];const f=DUSTY.Msg.toast;DUSTY.Msg.toast=function(a,b,c){window._t.push(a+' / '+b);return f.apply(this,arguments)}}"); pg.click('#btnStart', force=True); pg.wait_for_function('()=>!!DUSTY._game()&&DUSTY._game().t>0.3', timeout=60000); pg.evaluate("()=>{DUSTY._game().stats.hits.truck=1}"); pg.wait_for_function("()=>window._t.some(q=>q.includes('ЛОСИНАЯ'))", timeout=60000); time.sleep(3); said = pg.evaluate('()=>window._t'); ok(any('ЛОСИНАЯ ДРУЖБА' in q and 'рога' in q for q in said) and sum('ЛОСИНАЯ' in q for q in said) == 1, 'на бегу сказали про ачивку один раз')
    run(pg, 50); s = pg.evaluate(STORE); ok(s['dusty_prizes']['on'].get('head') == 'a-antlers' and 'Рога' in txt(pg, '#fPrize') or 'РОГА' in txt(pg, '#fPrize'), 'рога получены и надеты, карточка на финише'); pg.screenshot(path=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'shots/ach_finish.jpg'), type='jpeg', quality=85)
    # кто бежит: из профиля (?sex=F), запоминается, своя кнопка важнее
    who = lambda: pg.evaluate("()=>[DUSTY.sex,DUSTY.Render3D.sex(),document.querySelector('#sexBtn b').textContent]")
    pg.evaluate("()=>localStorage.setItem('dusty_stage',JSON.stringify({open:5,sel:1,best:{},moon:1}))"); pg.goto(URL); time.sleep(1); ok(who() == ['m', 'm', 'Он'], 'без профиля бежит он'); pg.goto(URL + '?sex=F'); time.sleep(1); ok(who() == ['f', 'f', 'Она'], 'в профиле женский пол: бежит она'); pg.goto(URL); time.sleep(1); ok(who()[0] == 'f', 'профиль запомнен')
    pg.click('#sexBtn', force=True); time.sleep(.5); pg.goto(URL + '?sex=F'); time.sleep(1); ok(who() == ['m', 'm', 'Он'], 'свой выбор важнее профиля'); pg.click('#sexBtn', force=True); time.sleep(.5); ok('{' not in txt(pg, '#prizeList') and 'Третья' in pg.evaluate("()=>document.getElementById('prizeList').textContent"), 'подписи призов в женском роде')
    pg.evaluate("()=>localStorage.setItem('dusty_prizes','{\"got\":7,\"on\":[1]}')"); pg.goto(URL); time.sleep(1); ok(txt(pg, '#prizeCount') == '0 из 45', 'испорченная копилка не роняет игру'); ok(not errs, 'ошибок нет: ' + str(errs[:3])); b.close()
print('\nпровалов:', len(bad)); sys.exit(bool(bad))
