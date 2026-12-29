#!/bin/sh
# Сборка: часть 1 (дизайн и графика) + часть 2 (технология и логика) → dist/index.html
set -e
cd "$(dirname "$0")"
mkdir -p dist
python3 - <<'PY'
order = ['part2-logic-tech/data.js', 'part2-logic-tech/prizes.js', 'part2-logic-tech/achievements.js', 'part2-logic-tech/club.js', 'part2-logic-tech/shouts.js', 'part2-logic-tech/sim.js', 'part2-logic-tech/audio.js',
         'part1-design-graphics/labels.js', 'part1-design-graphics/render2d.js', 'part1-design-graphics/textures.js', 'part1-design-graphics/fx3d.js', 'part1-design-graphics/cine3d.js', 'part1-design-graphics/flora3d.js', 'part1-design-graphics/human.js', 'part1-design-graphics/human-f.js', 'part1-design-graphics/characters.js', 'part1-design-graphics/architecture3d.js',
         'part1-design-graphics/world3d.js', 'part1-design-graphics/world-forest.js', 'part1-design-graphics/prizes3d.js', 'part1-design-graphics/gear3d.js', 'part1-design-graphics/world-boston.js', 'part1-design-graphics/world-sadovoe.js', 'part1-design-graphics/world-gory.js', 'part1-design-graphics/world-moon.js', 'part1-design-graphics/duck3d.js', 'part1-design-graphics/render3d.js', 'part1-design-graphics/start3d.js', 'part2-logic-tech/main.js']
t = open('part1-design-graphics/index.template.html').read()
js = ''.join('<script>\n/* ' + f + ' */\n' + open(f).read() + '\n</script>\n' for f in order)
# Игра — один файл без обращений к сети (её кладут внутрь приложения iOS): Three.js и шрифты вшиваются сюда же
import base64
lib = open('part1-design-graphics/vendor/three.min.js').read()
# Одна правка библиотеки: список полей шейдера читается при первой отрисовке, а не сразу после сборки (как в three.js r158) — тогда шейдеры собираются пачкой, браузер делает это параллельно (R.load в render3d.js)
old = 'const d=h.getUniforms(),m=rs.seqWithValue(d.seq,u);return n.currentProgram=h,n.uniformsList=m,h'; assert lib.count(old) == 1, 'three.js: место правки не найдено'
lib = lib.replace(old, 'let m;return Object.defineProperty(n,"uniformsList",{configurable:!0,enumerable:!0,get(){return m||(m=rs.seqWithValue(h.getUniforms().seq,u))},set(t){m=t}}),n.currentProgram=h,h')
three = '<script>\n/* three.js r149, MIT — part1-design-graphics/vendor/three.min.js */\n' + lib + '\n</script>'
def face(family, weight, file, rng):
    data = base64.b64encode(open('part1-design-graphics/fonts/' + file, 'rb').read()).decode()
    return "@font-face{font-family:'%s';font-style:normal;font-weight:%s;font-display:block;src:url(data:font/woff2;base64,%s) format('woff2');unicode-range:%s}" % (family, weight, data, rng)
CYR = 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'
LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+20BD,U+2122,U+2191-2193,U+2212,U+2215'
fonts = '<style>\n/* Rubik и Rubik Dirt — SIL Open Font License; Rubik Dirt урезан до латиницы, кириллицы, цифр и знаков */\n' + '\n'.join([
    face('Rubik Dirt', '400', 'RubikDirt-cyrillic.woff2', CYR), face('Rubik Dirt', '400', 'RubikDirt-latin.woff2', LAT),
    face('Rubik', '300 900', 'Rubik-cyrillic.woff2', CYR), face('Rubik', '300 900', 'Rubik-latin.woff2', LAT)]) + '\n</style>'
# Картинки трасс для выбора забега — тоже внутри файла
import json, os
tracks = {k: 'data:image/jpeg;base64,' + base64.b64encode(open('part1-design-graphics/tracks/' + k + '.jpg', 'rb').read()).decode() for k in ('forest', 'moscow', 'sadovoe', 'gory', 'boston', 'moon')}
prizes = {f[:-5]: 'data:image/webp;base64,' + base64.b64encode(open('part1-design-graphics/prizes/' + f, 'rb').read()).decode() for f in sorted(os.listdir('part1-design-graphics/prizes')) if f.endswith('.webp')}
# небо трасс (tools/cine/bake_sky.py): r — солнце и границы окна, w — окно впереди, p — вся сфера
uri = lambda f, t: 'data:image/' + t + ';base64,' + base64.b64encode(open('part1-design-graphics/cine/' + f, 'rb').read()).decode()
sky = json.load(open('part1-design-graphics/cine/sky.json')); sk = [k for k in sky if k != '_']
js = '<script>window.DUSTY_EARTH=' + json.dumps(uri('earth.webp', 'webp')) + ';window.DUSTY_MOON=' + json.dumps(uri('moon.webp', 'webp')) + '</script>\n' + js
js = '<script>window.DUSTY_SKY=' + json.dumps({'r': sky, 'w': {k: uri('sky-' + k + '.jpg', 'jpeg') for k in sk}, 'p': {k: uri('pan-' + k + '.webp', 'webp') for k in sk}}) + ';window.DUSTY_LEAF=' + json.dumps({f[5:-5]: uri(f, 'webp') for f in sorted(os.listdir('part1-design-graphics/cine')) if f.startswith('leaf-')}) + '</script>\n' + js
# снимки старта для заставки (tools/shoot_start.py)
starts = {f[:-5]: 'data:image/webp;base64,' + base64.b64encode(open('part1-design-graphics/start/' + f, 'rb').read()).decode() for f in sorted(os.listdir('part1-design-graphics/start')) if f.endswith('.webp')} if os.path.isdir('part1-design-graphics/start') else {}
js = '<script>window.DUSTY_STARTS=' + json.dumps(starts) + ';window.DUSTY_TRACKS=' + json.dumps(tracks) + ';window.DUSTY_PRIZES=' + json.dumps(prizes) + '</script>\n' + js
import re, os
# картинки кнопок (ui/…) и скотч для крупных сообщений
t = re.sub(r'url\(ui/([\w-]+\.webp)\)', lambda m: 'url(data:image/webp;base64,' + base64.b64encode(open('part1-design-graphics/ui/' + m.group(1), 'rb').read()).decode() + ')', t)
t = re.sub(r'url\(gui/([\w-]+\.webp)\)', lambda m: 'url(data:image/webp;base64,' + base64.b64encode(open('games/ui/' + m.group(1), 'rb').read()).decode() + ')', t)
js = '<script>window.DUSTY_TAPE=' + json.dumps('data:image/webp;base64,' + base64.b64encode(open('games/ui/strip.webp', 'rb').read()).decode()) + '</script>\n' + js
html = t.replace('<!--FONTS-->', fonts).replace('<!--THREE-->', three).replace('<!--SCRIPTS-->', js)
assert 'https://' not in html.split('<body')[0].replace('https://vatosic', ''), 'в шапке остались внешние ссылки'
open('dist/index.html', 'w').write(html)
# Набор «Dusty Игры»: меню (games.html) и отдельные игры — каждая одним файлом, тоже без сети. Марафон остаётся в index.html
import os, re
js = lambda *f: ''.join('<script>\n' + open('games/' + n).read() + '\n</script>\n' for n in f)
def img(m):
    f = 'games/img/' + m.group(1) + '.jpg'
    return 'data:image/jpeg;base64,' + base64.b64encode(open(f, 'rb').read()).decode() if os.path.exists(f) else ''
# картинки «Стартового пакета» запекают games/tools/bake_items.py и bake_map.py
pack = '<script>window.PACK_IMG=' + json.dumps({f[:-5]: 'data:image/webp;base64,' + base64.b64encode(open('games/pack/' + f, 'rb').read()).decode() for f in sorted(os.listdir('games/pack')) if f.endswith('.webp')}) + '</script>\n'
# «Улёт со старта»: команда, Отмазки, фоны мест; герой и золотая гантель — общие со «Стартовым пакетом»
webp = lambda f: 'data:image/webp;base64,' + base64.b64encode(open(f, 'rb').read()).decode()
# общий вид игр: клавиши, номера, диски (games/ui.css + games/ui)
ui = '<style>:root{' + ''.join('--' + f[:-5].replace('key-', 'k-').replace('disc-', 'd-').replace('floor-', 'f-') + ':url(' + webp('games/ui/' + f) + ');' for f in sorted(os.listdir('games/ui')) if f.endswith('.webp')) + '}\n' + open('games/ui.css').read() + '</style>\n<script>window.UI_IMG=' + json.dumps({'strip': webp('games/ui/strip.webp')}) + '</script>'
merge = '<script>window.MERGE_IMG=' + json.dumps({f[:-5]: webp('games/merge/' + f) for f in sorted(os.listdir('games/merge')) if f.endswith('.webp')}) + '</script>\n'
fl = {f[:-5]: webp('games/fling/' + f) for f in sorted(os.listdir('games/fling')) if f.endswith('.webp')}
fl.update({k: webp('games/pack/' + k + '.webp') for k in ('star', 'hero-m-win', 'hero-f-win')})
fling = '<script>window.FLING_IMG=' + json.dumps(fl) + ';window.FLING_SIZE=' + open('games/fling/size.json').read() + ';window.FLING_BLOCKS=' + (open('games/fling/blocks.json').read() if os.path.exists('games/fling/blocks.json') else 'null') + '</script>\n'
for name, src, code in [('fling', 'fling.html', fling + js('fling-phys.js', 'fling-core.js', 'fling-levels.js', 'fling-sound.js', 'fling-view.js', 'fling-ui.js')), ('merge', 'merge.html', merge + js('merge-core.js', 'merge-art.js', 'merge-ui.js')), ('pack', 'pack.html', pack + js('pack-core.js', 'pack-levels.js', 'pack-sound.js', 'pack-view.js', 'pack-ui.js')), ('games', 'hub.html', '')]:
    page = re.sub(r'<!--IMG:(\w+)-->', img, open('games/' + src).read()).replace('<!--FONTS-->', fonts).replace('<!--UI-->', ui).replace('<!--SCRIPTS-->', code)
    assert 'https://' not in page.replace('http://www.w3.org', ''), name + ': внешние ссылки'
    open('dist/' + name + '.html', 'w').write(page)
PY
echo built dist/index.html dist/games.html dist/merge.html dist/pack.html dist/fling.html
