"""Картинки «Стартового пакета» и «Собери гантель» с трассировкой лучей (модели — items.js).
   python3 games/tools/bake_items.py [pack|board|hero|merge|ui|race|start] [spp=256] [only=shoe,gel] [out=папка]   (после sh build.sh)
   pack, board, hero → games/pack/*.webp;  merge → games/merge/*.webp;  ui → games/ui/*.webp"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bake_fling import *
VIEW = dict(shoe=(.10, -.28), gel=(0, -.3), banana=(0, .15), drink=(.06, -.25), bell=(.18, -.5), whistle=(.12, -.35), medal=(-.05, -.22), plate=(-.12, -.35), dash=(.10, -.28), scoot=(.05, -.3), disco=(0, 0), box1=(.16, -.36), box2=(.16, -.36), box3=(.16, -.36), mud=(0, 0), gun=(0, .12), roll=(0, 0), mix=(0, 0), star=(.18, -.5))
SCENE = "([js, rx, ry]) => { const g = new THREE.Group(); g.add(eval(js)); g.rotation.set(rx, ry, 0); const s = new THREE.Scene(); s.add(g); s.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g); window.__bx = [b.min.x, b.max.x, b.min.y, b.max.y]; return s; }"
def one(T, S, js, rx=0, ry=0): d = T.dump(SCENE, [js, rx, ry]); return d, T.pg.evaluate('() => __bx')
def save(im, f, q=88): os.makedirs(os.path.dirname(f), exist_ok=True); (im if isinstance(im, Image.Image) else Image.fromarray(im)).save(f, quality=q, method=6); print(os.path.basename(f), os.path.getsize(f) // 1024, 'КБ', flush=True)
def pack(T, S, o, out, spp):
    for n, (rx, ry) in VIEW.items():
        if o.get('only') and n not in o['only'].split(','): continue
        d, (x0, x1, y0, y1) = one(T, S, f"ITEMS.box({n[3]})" if n[:3] == 'box' else f"ITEMS.{n}()", rx, ry); w = max(x1 - x0, y1 - y0) * 1.1; save(finish(ortho(d, S, (x0 + x1) / 2, (y0 + y1) / 2, w, w, 220 / w, spp)), f'{out}/{n}.webp'); os.remove(d)
def board(T, S, o, out, spp):
    d, _ = one(T, S, 'PIECES.cells()'); im = finish(ortho(d, S, 2, 1, 4, 2, 192, spp)); os.remove(d); save(im[..., :3], f'{out}/cells.webp', 86)
    for n in (1, 2):
        d, _ = one(T, S, f'PIECES.tape({n})'); im = finish(ortho(d, S, 0, 0, 1, 1, 200, spp)); os.remove(d); save(im, f'{out}/tape{n}.webp'); v = []
        for q in range(4): d, _ = one(T, S, f'PIECES.dust({n}, {q})'); v.append(finish(ortho(d, S, 0, 0, 1, 1, 180, spp))); os.remove(d)
        save(np.concatenate(v, 1), f'{out}/dust{n}.webp', 82)
def hero(T, S, o, out, spp):
    for f in (0, 1):
        for p in ('run', 'win', 'out'):
            d, (x0, x1, y0, y1) = one(T, S, f"PIECES.hero({f}, '{p}')"); w, h = (x1 - x0) * 1.05, (y1 - y0) * 1.04; px = min(360 / w, 420 / h); save(finish(ortho(d, S, (x0 + x1) / 2, (y0 + y1) / 2, w, h, px, spp)), f"{out}/hero-{'f' if f else 'm'}-{p}.webp"); os.remove(d)
def lamps(base=.10):
    """студийный свет для стекла: большой мягкий ящик слева сверху, узкая лампа справа, слабая подсветка снизу"""
    W, H = 512, 256; az = (np.arange(W) + .5) / W * 360 - 180; el = 90 - (np.arange(H) + .5) / H * 180; A, E = np.meshgrid(az, el); box = lambda a0, a1, e0, e1, q: np.clip((A - a0) / q, 0, 1) * np.clip((a1 - A) / q, 0, 1) * np.clip((E - e0) / q, 0, 1) * np.clip((e1 - E) / q, 0, 1)
    L = base + .22 * np.clip(E / 90, 0, 1); c = np.dstack([L, L * 1.02, L * 1.08]); c += box(-112, -34, 30, 70, 9)[..., None] * np.array([7.6, 7.4, 7.0]); c += box(58, 74, -40, 44, 5)[..., None] * np.array([3., 3.2, 3.5]); c += box(-60, 60, -70, -40, 12)[..., None] * .5; e = np.zeros((H, W, 4), np.float32); e[..., :3] = c; f = tempfile.mktemp('.f32', 'lamp_', '/tmp'); e.tofile(f)
    return dict(env=f, ew=W, eh=H, sun=(-.5, .7, .5), sune=(0, 0, 0))
def merge(T, S, o, out, spp):
    R = dict(water=4.6, magnesium=6, gel=7.6, banana=9.2, orange=11, puer=12.9, burger=14.9, shoe=17.1, medal=19.6, plate=22.4, dumbbell=25.6)
    for n, r in R.items():
        if o.get('only') and n not in o['only'].split(','): continue
        z = int(min(480, max(150, r * 21))); d, _ = one(T, S, f"PIECES.capsule('{n}')"); im = finish(ortho(d, dict(S, sune=[v * .55 for v in S['sune']]), 0, 0, 2, 2, z / 2, spp, sunr=.30, sky=1.9, bounces=4)); os.remove(d); y, x = np.mgrid[0:z, 0:z]; m = np.clip(z / 2 - np.hypot(x + .5 - z / 2, y + .5 - z / 2) + .5, 0, 1); im[..., 3] = u8(m); save(im, f'{out}/{n}.webp', 87)
    if not o.get('only') or 'shell' in o['only']:
        d, _ = one(T, S, 'PIECES.shell()'); z = 480; S = lamps(); b = ortho(d, S, 0, 0, 2, 2, z / 2, spp, back='0,0,0', clamp=40, bounces=8); w = ortho(d, S, 0, 0, 2, 2, z / 2, spp, back='1,1,1', clamp=40, bounces=8); os.remove(d); t = np.clip((w[..., :3] - b[..., :3]).mean(-1), 0, 1); cov = np.clip(b[..., 3], 0, 1); al = np.clip((1 - t) * cov, 0, 1); c = b[..., :3] * 1.25; al = np.maximum(al, np.clip(c.max(-1), 0, 1) * cov); save(np.dstack([u8(tone(c / np.maximum(al, .03)[..., None], 1, 1.05, 1.05)), u8(al)]), f'{out}/shell.webp', 90)
def ui(T, S, o, out, spp):
    """стартовый номер и клавиши — растягиваются с девяти кусков (border-image); диски уровней — тем же светом, что карта"""
    if o.get('only') == 'strip': d, _ = one(T, S, 'PIECES.strip()'); return save(finish(ortho(d, S, 0, 0, 4.2, 1, 150, spp)), f'{out}/strip.webp', 88)
    d, _ = one(T, S, 'PIECES.bib()'); im = finish(ortho(d, S, 0, 0, 3.2, 2, 150, spp)).astype(np.float32); os.remove(d); m = np.median(im[90:210, 90:390, :3], (0, 1)); im[..., :3] *= np.array([243, 241, 236]) / m; save(np.clip(im, 0, 255).astype(np.uint8), f'{out}/bib.webp', 90); L = lamps(.62); L['sune'] = [.9, .86, .8]; L['sun'] = (-.35, .75, .55)
    for n, c in dict(ink='#1d1526', lime='#b4e010', pink='#ea2c80', paper='#eae7de').items(): d, _ = one(T, L, f"PIECES.key('{c}')"); im = finish(ortho(d, L, 0, 0, 1, 1, 156, spp, sunr=.2)); im[..., :3] = im[..., :3] * (.60 if n == 'ink' else 1); save(im, f'{out}/key-{n}.webp', 92); os.remove(d)
    d, _ = one(T, S, 'PIECES.strip()'); save(finish(ortho(d, S, 0, 0, 4.2, 1, 150, spp)), f'{out}/strip.webp', 88); os.remove(d)
    for k, n in enumerate(('rubber', 'tartan')):
        d, _ = one(T, S, f'PIECES.floor({k})'); N, M = 448, 64; im = finish(ortho(d, S, 0, 0, (N + M) / 192, (N + M) / 192, 192, max(64, spp // 6)))[..., :3].astype(np.float32); os.remove(d); w = np.linspace(0, 1, M)[None, :, None]  # края перетекают друг в друга — плитка без шва
        im[:, :M] = im[:, :M] * w + im[:, N:N + M] * (1 - w); w = w.transpose(1, 0, 2); im[:M] = im[:M] * w + im[N:N + M] * (1 - w); save(im[:N, :N].astype(np.uint8), f'{out}/floor-{n}.webp', 80)
    from bake_map import SUN, EXP; M = sky(SUN, .36, 21, 1.1, .2, .55, EXP); a = np.radians(52); sn, cs = np.sin(a), np.cos(a)
    for n, (c, r) in dict(ok=('#a8d810', '#f4f4ee'), now=('#ea2c80', '#ffffff'), off=('#5c5566', '#8e8898'), gold=('#d8a020', '#fff0c0')).items():
        d, _ = one(T, M, f"PIECES.disc('{c}', '{r}')"); W, H = 168, 146; im = shot(d, w=W * 2, h=H * 2, spp=spp, cam=(0, sn * 20, cs * 20), fwd=(0, -sn, -cs), up=(0, cs, -sn), right=(1, 0, 0), ortho=1, x0=-1.05, x1=1.05, y0=-1.05 * H / W, y1=1.05 * H / W, bounces=4, clamp=4, ground=(.12, .11, .09), alpha=1, dn=2, dk=.5, eps=1e-4, **M); os.remove(d); al = np.clip(im[..., 3], 0, 1); im = np.dstack([u8(tone(im[..., :3], 1.32, 1.1, 1.12)), u8(al)]); im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32); D = np.zeros((H + 26, W + 26, 4), np.float32); D[:H, :W] = im
        sh = np.zeros(D.shape[:2], np.float32); sh[14:14 + H, 18:18 + W] = im[..., 3] / 255; sh = cv2.GaussianBlur(sh, (0, 0), 4.5) * .55; a1 = D[..., 3] / 255; al = a1 + sh * (1 - a1); c = D[..., :3] * a1[..., None] / np.maximum(al, 1e-3)[..., None]; save(np.dstack([c, al * 255]).astype(np.uint8), f'{out}/disc-{n}.webp', 90)
def race(T, S, o, out, spp):
    """кнопка шота для марафона → part1-design-graphics/ui/shot-*.webp"""
    L = lamps(.42); L['sune'] = [1.3, 1.24, 1.14]; L['sun'] = (-.45, .7, .6)
    for k in ('', 'caffeine', 'magnesium', 'puer'):
        d, _ = one(T, L, f"PIECES.shot('{k}')"); im = finish(ortho(d, L, 0, 0, 2.06, 2.06, 276 / 2.06, spp, sunr=.08, bounces=8)); os.remove(d); save(im, f"{out}/shot-{k or 'none'}.webp", 90)
def start(T, S, o, out, spp):
    """заставка и шкаф марафона: диск «СТАРТ», полка → part1-design-graphics/ui"""
    T.pg.evaluate("async () => { await document.fonts.load('900 100px \"Rubik\"', 'СТАРТDUSTY42,195 КМ'); await document.fonts.load('400 100px \"Rubik Dirt\"', 'СТАРТ'); }"); L = lamps(.42); L['sune'] = [1.3, 1.24, 1.14]; L['sun'] = (-.45, .7, .6)
    if 'shelf' not in o.get('only', 'start'): d, _ = one(T, L, 'PIECES.start()'); im = finish(ortho(d, L, 0, 0, 2, 2, 210, spp, sunr=.08)); os.remove(d); save(im, f'{out}/start-plate.webp', 88)
    if 'plate' not in o.get('only', 'shelf'): d, _ = one(T, S, 'PIECES.shelf()'); im = finish(ortho(d, dict(S, sun=(-.30, .62, .72)), 0, 0, 7.08, 1.82, 100, spp, sunr=.16)); os.remove(d); save(im[..., :3], f'{out}/shelf.webp', 82)
if __name__ == '__main__':
    a = [v for v in sys.argv[1:] if '=' not in v] or ['pack', 'board', 'hero', 'merge', 'ui']; o = dict(v.split('=', 1) for v in sys.argv[1:] if '=' in v); T = Tracer(['trace_kit.js', 'items.js']); S = studio(); spp = int(o.get('spp', 256))
    for k in a: globals()[k](T, S, o, (o.get('out') or os.path.join(ROOT, 'part1-design-graphics')) + '/ui' if k in ('race', 'start') else os.path.join(o.get('out', os.path.join(ROOT, 'games')), k if k in ('merge', 'ui') else 'pack'), spp)
    T.close()
