#!/bin/sh
# Сборка: часть 1 (дизайн и графика) + часть 2 (технология и логика) → dist/index.html
set -e
cd "$(dirname "$0")"
mkdir -p dist
python3 - <<'PY'
order = ['part2-logic-tech/data.js', 'part2-logic-tech/club.js', 'part2-logic-tech/shouts.js', 'part2-logic-tech/sim.js', 'part2-logic-tech/audio.js',
         'part1-design-graphics/render2d.js', 'part1-design-graphics/textures.js', 'part1-design-graphics/fx3d.js', 'part1-design-graphics/human.js', 'part1-design-graphics/characters.js', 'part1-design-graphics/architecture3d.js',
         'part1-design-graphics/world3d.js', 'part1-design-graphics/render3d.js', 'part1-design-graphics/intro3d.js', 'part2-logic-tech/main.js']
t = open('part1-design-graphics/index.template.html').read()
js = ''.join('<script>\n/* ' + f + ' */\n' + open(f).read() + '\n</script>\n' for f in order)
# Игра — один файл без обращений к сети (её кладут внутрь приложения iOS): Three.js и шрифты вшиваются сюда же
import base64
three = '<script>\n/* three.js r149, MIT — part1-design-graphics/vendor/three.min.js */\n' + open('part1-design-graphics/vendor/three.min.js').read() + '\n</script>'
def face(family, weight, file, rng):
    data = base64.b64encode(open('part1-design-graphics/fonts/' + file, 'rb').read()).decode()
    return "@font-face{font-family:'%s';font-style:normal;font-weight:%s;font-display:block;src:url(data:font/woff2;base64,%s) format('woff2');unicode-range:%s}" % (family, weight, data, rng)
CYR = 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'
LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+20BD,U+2122,U+2191-2193,U+2212,U+2215'
fonts = '<style>\n/* Rubik и Rubik Dirt — SIL Open Font License; Rubik Dirt урезан до латиницы, кириллицы, цифр и знаков */\n' + '\n'.join([
    face('Rubik Dirt', '400', 'RubikDirt-cyrillic.woff2', CYR), face('Rubik Dirt', '400', 'RubikDirt-latin.woff2', LAT),
    face('Rubik', '300 900', 'Rubik-cyrillic.woff2', CYR), face('Rubik', '300 900', 'Rubik-latin.woff2', LAT)]) + '\n</style>'
html = t.replace('<!--FONTS-->', fonts).replace('<!--THREE-->', three).replace('<!--SCRIPTS-->', js)
assert 'https://' not in html.split('<body')[0].replace('https://vatosic', ''), 'в шапке остались внешние ссылки'
open('dist/index.html', 'w').write(html)
PY
echo built dist/index.html
