"""Картинки «Стартового пакета» и «Собери гантель» с трассировкой лучей (модели — items.js).
   python3 games/tools/bake_items.py [pack|board|hero|merge] [spp=256] [only=shoe,gel] [out=папка]   (после sh build.sh)
   pack, board, hero → games/pack/*.webp;  merge → games/merge/*.webp"""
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
    for k in ('dust', 'tape'):
        for n in (1, 2): d, _ = one(T, S, f'PIECES.{k}({n})'); im = finish(ortho(d, S, 0, 0, 1, 1, 200, spp)); os.remove(d); save(im, f'{out}/{k}{n}.webp')
def hero(T, S, o, out, spp):
    for f in (0, 1):
        for p in ('run', 'win', 'out'):
            d, (x0, x1, y0, y1) = one(T, S, f"PIECES.hero({f}, '{p}')"); w, h = (x1 - x0) * 1.05, (y1 - y0) * 1.04; px = min(360 / w, 420 / h); save(finish(ortho(d, S, (x0 + x1) / 2, (y0 + y1) / 2, w, h, px, spp)), f"{out}/hero-{'f' if f else 'm'}-{p}.webp"); os.remove(d)
def lamps():
    """студийный свет для стекла: большой мягкий ящик слева сверху, узкая лампа справа, слабая подсветка снизу"""
    W, H = 512, 256; az = (np.arange(W) + .5) / W * 360 - 180; el = 90 - (np.arange(H) + .5) / H * 180; A, E = np.meshgrid(az, el); box = lambda a0, a1, e0, e1, q: np.clip((A - a0) / q, 0, 1) * np.clip((a1 - A) / q, 0, 1) * np.clip((E - e0) / q, 0, 1) * np.clip((e1 - E) / q, 0, 1)
    L = .10 + .22 * np.clip(E / 90, 0, 1); c = np.dstack([L, L * 1.02, L * 1.08]); c += box(-112, -34, 30, 70, 9)[..., None] * np.array([7.6, 7.4, 7.0]); c += box(58, 74, -40, 44, 5)[..., None] * np.array([3., 3.2, 3.5]); c += box(-60, 60, -70, -40, 12)[..., None] * .5; e = np.zeros((H, W, 4), np.float32); e[..., :3] = c; f = tempfile.mktemp('.f32', 'lamp_', '/tmp'); e.tofile(f)
    return dict(env=f, ew=W, eh=H, sun=(-.5, .7, .5), sune=(0, 0, 0))
def merge(T, S, o, out, spp):
    R = dict(water=4.6, magnesium=6, gel=7.6, banana=9.2, orange=11, puer=12.9, burger=14.9, shoe=17.1, medal=19.6, plate=22.4, dumbbell=25.6)
    for n, r in R.items():
        if o.get('only') and n not in o['only'].split(','): continue
        z = int(min(480, max(150, r * 21))); d, _ = one(T, S, f"PIECES.capsule('{n}')"); im = finish(ortho(d, dict(S, sune=[v * .55 for v in S['sune']]), 0, 0, 2, 2, z / 2, spp, sunr=.30, sky=1.9, bounces=4)); os.remove(d); y, x = np.mgrid[0:z, 0:z]; m = np.clip(z / 2 - np.hypot(x + .5 - z / 2, y + .5 - z / 2) + .5, 0, 1); im[..., 3] = u8(m); save(im, f'{out}/{n}.webp', 87)
    if not o.get('only') or 'shell' in o['only']:
        d, _ = one(T, S, 'PIECES.shell()'); z = 480; S = lamps(); b = ortho(d, S, 0, 0, 2, 2, z / 2, spp, back='0,0,0', clamp=40, bounces=8); w = ortho(d, S, 0, 0, 2, 2, z / 2, spp, back='1,1,1', clamp=40, bounces=8); os.remove(d); t = np.clip((w[..., :3] - b[..., :3]).mean(-1), 0, 1); cov = np.clip(b[..., 3], 0, 1); al = np.clip((1 - t) * cov, 0, 1); c = b[..., :3] * 1.25; al = np.maximum(al, np.clip(c.max(-1), 0, 1) * cov); save(np.dstack([u8(tone(c / np.maximum(al, .03)[..., None], 1, 1.05, 1.05)), u8(al)]), f'{out}/shell.webp', 90)
if __name__ == '__main__':
    a = [v for v in sys.argv[1:] if '=' not in v] or ['pack', 'board', 'hero', 'merge']; o = dict(v.split('=', 1) for v in sys.argv[1:] if '=' in v); T = Tracer(['trace_kit.js', 'items.js']); S = studio(); spp = int(o.get('spp', 256))
    for k in a: globals()[k](T, S, o, os.path.join(o.get('out', os.path.join(ROOT, 'games')), 'merge' if k == 'merge' else 'pack'), spp)
    T.close()
