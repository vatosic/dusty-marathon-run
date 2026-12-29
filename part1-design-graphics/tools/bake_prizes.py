"""Картинки призов для «Шкафа» и экрана финиша → part1-design-graphics/prizes/*.webp: те же модели, что на герое, снятые с трассировкой лучей (prize_shots.js,
   prize_models.js, games/tools/trace.py). Запуск после sh build.sh: python3 part1-design-graphics/tools/bake_prizes.py [имя…] [spp=256] [out=папка]"""
import os, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, os.path.join(ROOT, 'games/tools'))
from trace import *
from bake_fling import studio, finish
import cv2
P = '../../part1-design-graphics/tools/'
def fit(im):
    """обрезать по краю, вписать в квадрат 224"""
    im = Image.fromarray(im) if not isinstance(im, Image.Image) else im; bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox(); im = im.crop(bb); s = int(max(im.size) * 1.04); q = Image.new('RGBA', (s, s), (0, 0, 0, 0)); q.paste(im, ((s - im.width) // 2, (s - im.height) // 2)); return q.resize((224, 224), Image.LANCZOS)
def comet(bits, size, add, flat, kind, seed=7):
    """шлейф: комета из мягких частиц; снег и листья — резкие, дым и пыль — клубами, золото и неон светятся"""
    N = 448; r = np.random.default_rng(seed); col = np.zeros((N, N, 3), np.float32); al = np.zeros((N, N), np.float32); Y, X = np.mgrid[0:N, 0:N].astype(np.float32); n = {'smoke': 420, 'moon': 520}.get(kind, 300); rgb = [np.array([int(b[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2 for b in bits]
    for i in np.argsort(-r.random(n)):
        u = r.random() ** 1.15; a = -.1 + u * 1.75; sp = .03 + u * .28; an = r.random() * 6.28; q = np.sqrt(r.random()) * sp; x = -.62 + np.cos(a) * (1.1 + np.cos(an) * q); y = .62 - np.sin(a) * (1.1 + np.cos(an) * q) * 1.05 + np.sin(an) * q * .4; cx, cy = (x + 1.05) / 2.1 * N, (.95 - y) / 2.1 * N; big = {'smoke': 30, 'moon': 17, 'snow': 6.5, 'leaves': 15, 'gold': 6, 'neon': 6}[kind] * (.45 + r.random()) * (1.25 - .8 * u); c = rgb[r.integers(len(rgb))]
        d = np.hypot(X - cx, Y - cy)
        if kind in ('smoke', 'moon'): g = np.exp(-(d / big) ** 2 * 1.6) * (.30 if kind == 'smoke' else .34) * (1 - u * .55); sh = np.clip(.62 - ((X - cx) * -.4 + (Y - cy) * .75) / big * .34, .25, 1.15); a2 = g; k = c * sh[..., None] * 1.1
        elif kind == 'snow': f = r.random() < .25; w = big * (1.7 if f else .8); a2 = np.clip(1 - (d / w) ** (2 if f else 5), 0, 1) * (.35 if f else .95); k = np.broadcast_to(c * np.clip(1.05 - (Y - cy) / w * .22, .6, 1.2)[..., None], (N, N, 3))
        else: a2 = np.exp(-(d / (big * .42)) ** 2) + .42 * np.exp(-(d / (big * 2.3)) ** 2); a2 = np.clip(a2 * (1.1 - u * .4), 0, 1); k = c * (1 + 2.2 * np.exp(-(d / (big * .4)) ** 2))[..., None]
        al2 = a2 + al * (1 - a2); col = (k * a2[..., None] + col * al[..., None] * (1 - a2[..., None])) / np.maximum(al2, 1e-4)[..., None]; al = al2
    return np.dstack([u8(np.clip(col, 0, 1) ** (1 / 2.2)), u8(al)])
def leaves(T, S, spp):
    """шлейф из настоящих кленовых листьев"""
    d = T.dump("""() => { const r = DUSTY.rng(7), L = []; for (let i = 0; i < 150; i++) { const u = Math.pow(r(), 1.15), a = -0.1 + u * 1.75, sp = 0.05 + u * 0.32, an = r() * 6.28, q = Math.sqrt(r()) * sp, s = new THREE.Shape(), g = new THREE.PlaneGeometry(1, 1), k = 0.30 * (0.6 + r() * 0.7) * (1.25 - 0.62 * u), n = g.attributes.position.count, c = new THREE.Color(['#f0b040', '#e88030', '#d85028', '#e8c850', '#c06a28'][Math.floor(r() * 5)]); void s; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, j) => [c.r, c.g, c.b][j % 3]), 3)); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(-0.62 + Math.cos(a) * (1.1 + Math.cos(an) * q), 0.62 - Math.sin(a) * (1.1 + Math.cos(an) * q) * 1.05, Math.sin(an) * q), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.7, (r() - 0.5) * 1.7, r() * 6.28)), new THREE.Vector3(k, k, k))); g.userData.m = TK.mat('leaf', { map: DUSTY.Flora.tex('mapleaf'), at: 0.4, trans: 0.8, rough: 0.6 }); L.push(g); } return TK.build(L); }""")
    im = view(d, S, (0, 0, 6), (0, 0, 0), 22, spp); os.remove(d); return im
def turn(S, cam):
    """свет идёт за камерой: солнце всегда слева сверху от зрителя, с какой стороны ни снимай"""
    p = np.arctan2(cam[0], cam[2]); e = np.fromfile(S['env'], np.float32).reshape(S['eh'], S['ew'], 4); f = tempfile.mktemp('.f32', 'turn_', '/tmp'); np.roll(e, -int(round(p / (2 * np.pi) * S['ew'])), axis=1).tofile(f); x, y, z = S['sun']; return dict(S, env=f, sun=(x * np.cos(p) + z * np.sin(p), y, -x * np.sin(p) + z * np.cos(p)))
def view(d, S, cam, look, fov, spp, N=448, mode=''):
    c, l = np.array(cam, float), np.array(look, float); f = l - c; f /= np.linalg.norm(f); rt = np.cross(f, (0, 1, 0)); rt /= np.linalg.norm(rt); up = np.cross(rt, f); t = np.tan(np.radians(fov) / 2) * 1.12  # чуть шире: лишнее обрежем
    S = turn(S, cam); k = dict(w=N * 2, h=N * 2, spp=max(4, spp // 4), cam=tuple(c), fwd=tuple(f), right=tuple(rt), up=tuple(up), x0=-t, x1=t, y0=-t, y1=t, ground=(.16, .145, .12), alpha=1, eps=1e-4, bounces=9 if mode == 'glass' else 7, clamp=6, dn=2, dk=.55, **S)
    if mode == 'glass':  # стекло: чёрный и белый фон → прозрачность
        b = shot(d, back=(0, 0, 0), **k); w = shot(d, back=(1, 1, 1), **k); t = np.clip((w[..., :3] - b[..., :3]).mean(-1), 0, 1); cov = np.clip(b[..., 3], 0, 1); al = np.maximum(np.clip((1 - t) * cov, 0, 1), np.clip(b[..., :3].max(-1) * .8, 0, 1) * cov); c = b[..., :3] / np.maximum(al, .03)[..., None]; im = np.dstack([u8(tone(c, 1.05, 1.08, 1.08)), u8(al)]); return cv2.resize(im, (N, N), interpolation=cv2.INTER_AREA)
    im = shot(d, **k)
    if mode == 'glow':  # лампы: мягкий ореол вокруг светящегося
        e = np.maximum(im[..., :3] - 1.0, 0) * im[..., 3:4]; h = cv2.GaussianBlur(e, (0, 0), N * .05) * 1.0 + cv2.GaussianBlur(e, (0, 0), N * .13) * 1.6; hl = np.clip(h.max(-1), 0, .9); a0 = np.clip(im[..., 3], 0, 1); a1 = a0 + hl * (1 - a0); im = np.dstack([(im[..., :3] * a0[..., None] + h) / np.maximum(a1, 1e-3)[..., None], a1]).astype(np.float32)
    return finish(im)
if __name__ == '__main__':
    a = [v for v in sys.argv[1:] if '=' not in v]; o = dict(v.split('=', 1) for v in sys.argv[1:] if '=' in v); spp = int(o.get('spp', 256)); OUT = o.get('out', os.path.join(ROOT, 'part1-design-graphics')) + '/prizes'; os.makedirs(OUT, exist_ok=True); T = Tracer(['trace_kit.js', 'items.js', P + 'prize_models.js', P + 'prize_shots.js']); S = studio(); tot = 0
    L = T.pg.evaluate('() => PRZ.map((q, i) => [q.name, i, q.cam, q.look, q.fov])'); TR = T.pg.evaluate('() => DUSTY.Prizes3D.TRAILS')
    for n, i, cam, look, fov in L:
        if a and n not in a: continue
        d = T.dump('(i) => { const s = new THREE.Scene(); s.add(PRZ[i].make()); s.updateMatrixWorld(true); return s; }', i); im = fit(view(d, S, cam, look, fov, spp, mode='glass' if n == 'helmet' else 'glow' if n in ('beacon', 'f_beacon', 'lamp', 'f_lamp') else '')); os.remove(d); f = f'{OUT}/{n}.webp'; im.save(f, quality=86, method=6); tot += os.path.getsize(f); print(n, os.path.getsize(f) // 1024, 'КБ', flush=True)
    for k, t in TR.items():
        if a and 't_' + k not in a: continue
        im = leaves(T, S, spp) if k == 'leaves' else comet(t['bits'], t['s'], t.get('add'), t.get('flat'), k); f = f'{OUT}/t_{k}.webp'; fit(im).save(f, quality=86, method=6); tot += os.path.getsize(f); print('t_' + k, flush=True)
    print('всего КБ:', tot // 1024); T.close()
