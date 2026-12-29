"""Команда, Отмазки, рогатка, постройки и опоры «Улёта со старта» — с трассировкой лучей.
   python3 games/tools/bake_fling.py [chars|blocks] [spp=196] [only=t_new,f_sofa] [out=папка]  (после sh build.sh)
   chars → games/fling/<имя>.webp и size.json;  blocks → blocks.webp (все постройки и опоры одним листом) и blocks.json"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from trace import *
import cv2
OUT = os.path.join(ROOT, 'games/fling'); U = 90  # точек на единицу мира у построек
LIGHT = dict(sun=(-138, 46), cover=.32, seed=16, cirrus=.1, exp=.16); FILM = dict(exp=1.32, sat=1.14, con=1.12)
def studio(): return sky(LIGHT['sun'], LIGHT['cover'], LIGHT['seed'], 1.0, LIGHT['cirrus'], .55, LIGHT['exp'])
def ortho(d, S, cx, cy, w, h, px, spp, **k):
    """прямой вид спереди: окно w×h вокруг (cx, cy), px точек на единицу; считаем вдвое крупнее"""
    W, H = max(2, round(w * px)), max(2, round(h * px)); im = shot(d, w=W * 2, h=H * 2, spp=max(4, spp // 4), cam=(cx, cy, 30), ortho=1, x0=-w / 2, x1=w / 2, y0=-h / 2, y1=h / 2, ground=(.16, .145, .12), alpha=1, eps=1e-4, **{**dict(bounces=6, clamp=6, dn=2, dk=.55), **S, **k})
    im[..., :3] *= im[..., 3:4]; return cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA)
def finish(im, exp=None):
    """премноженная яркость → картинка с прозрачностью"""
    a = np.clip(im[..., 3], 0, 1); c = im[..., :3] / np.maximum(a, 1e-3)[..., None]; return np.dstack([u8(tone(c, exp or FILM['exp'], FILM['sat'], FILM['con'])), u8(a)])
def glass(d, S, *a, **k):
    b = ortho(d, S, *a, back='0,0,0', **k); w = ortho(d, S, *a, back='1,1,1', **k); t = np.clip((w[..., :3] - b[..., :3]).mean(-1), 0, 1); cov = np.clip(b[..., 3], 0, 1); al = np.clip((1 - t) * cov, .0, 1); al = np.maximum(al, cov * .16); c = b[..., :3] * FILM['exp'] / np.maximum(al, .08)[..., None]; return np.dstack([u8(tone(c, 1, FILM['sat'], 1.05)), u8(al)])
def pane(im):
    """стекло на листе: лёгкий тон, светлая фаска сверху и слева, тёмная снизу и справа, два косых блика"""
    h, w = im.shape[:2]; a = im[..., 3] / 255.; c = im[..., :3] / 255.; m = (a > .02).astype(np.float32); y, x = np.mgrid[0:h, 0:w].astype(np.float32); d = cv2.distanceTransform((m > 0).astype(np.uint8), cv2.DIST_L2, 5); e = np.clip(1 - np.abs(d - 3.2) / 2.2, 0, 1); lt = np.minimum(x, y) < np.minimum(w - x, h - y) + 0; q = (x + y * .62) % 210.; s = np.exp(-((q - 60) / 15) ** 2) + .55 * np.exp(-((q - 92) / 5) ** 2)
    lay = [(np.array([.70, .88, .90]), .20 * m), (np.array([1., 1., 1.]), .34 * s * m), (np.array([1., 1., 1.]), .80 * e * lt), (np.array([.16, .34, .36]), .42 * e * ~lt)]; C, A = c * a[..., None], a
    for col, al in lay: C = C * (1 - al[..., None]) + col * al[..., None]; A = A * (1 - al) + al
    return np.dstack([u8(C / np.maximum(A, 1e-3)[..., None]), u8(A * m)])
def chars(T, o):
    S = studio(); meta = json.load(open(OUT + '/size.json')) if o.get('only') else {}; out = o.get('out', OUT); os.makedirs(out, exist_ok=True); names = T.pg.evaluate("() => Object.keys(FLING).flatMap((n) => (n[0] === 'f' ? [n, n + 'x'] : [n]))")
    for n in names:
        if o.get('only') and n not in o['only'].split(','): continue
        ry, rx = (-.98, .12) if n[0] == 't' else (-.3, .1) if n[0] == 'f' else (.4, .12); t = time.time()
        d = T.dump("([n, ry, rx]) => { const hurt = n[0] === 'f' && n.endsWith('x'), g = new THREE.Group(); g.add(FLING[hurt ? n.slice(0, -1) : n](hurt)); g.rotation.set(rx, ry, 0); const s = new THREE.Scene(); s.add(g); s.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g); window.__bx = [Math.max(-b.min.x, b.max.x) * 1.05, Math.max(-b.min.y, b.max.y) * 1.05]; return s; }", [n, ry, rx]); W, H = T.pg.evaluate('() => __bx')
        px = (420 if 'sofa' in n else 260) / (2 * max(W, H)); im = finish(ortho(d, S, 0, 0, 2 * W, 2 * H, px, int(o.get('spp', 196)))); os.remove(d); Image.fromarray(im).save(f'{out}/{n}.webp', quality=88, method=6); meta[n] = [round(W, 3), round(H, 3)]; print(n, im.shape[:2], f'{time.time() - t:.0f} с', flush=True)
    open(out + '/size.json', 'w').write(json.dumps(meta))
LIST = """() => { const F = DustyFling, B = {}, P = {}; for (const L of F.LEVELS) { const st = F.create(L), pl = F.PLACES[L.place].id; for (const b of st.w.list) { if (b.k === 'block') { const [t, w, h] = b.shape; B[F.blockKey(b.mat, pl, t, w, h)] = [b.mat, pl, t, w, h === undefined ? w : h]; } else if (b.k === 'plat') { const k = F.platKey(b); P[k] = [b.skin, b.wv.map((q) => [+(q[0] - b.x0).toFixed(3), +(q[1] - b.y0).toFixed(3)])]; } } } return [B, P]; }"""
def blocks(T, o):
    S = studio(); spp = int(o.get('spp', 196)); B, P = T.pg.evaluate(LIST); items = []; pad = 2
    for i, (k, (mat, pl, t, w, h)) in enumerate(sorted(B.items())):
        d = T.dump('(a) => flingBlock(...a)', [mat, pl, t, w, h, i * 37 + 11]); bw, bh = (2 * w, 2 * w) if t == 'ball' else (w, h); cy = h / 2 if t == 'tri' else 0; e = pad / U; a = (0, cy, bw + 2 * e, bh + 2 * e, U, spp); im = pane(glass(d, S, *a)) if mat == 'g' and pl != 'ice' else finish(ortho(d, S, *a)); os.remove(d); items.append((k, im, [round(bw / 2 + e, 4), round(bh / 2 + e, 4)])); print(k, im.shape[:2], flush=True)
    for i, (k, (skin, pts)) in enumerate(sorted(P.items())):
        d = T.dump('(a) => flingPlat(...a)', [skin, pts, i * 53 + 7]); x1 = max(p[0] for p in pts); y1 = max(p[1] for p in pts); m = (.14, .32, .1); a = (x1 / 2, (y1 + m[1] - m[2]) / 2, x1 + 2 * m[0], y1 + m[1] + m[2], U, spp); im = finish(ortho(d, S, *a)); os.remove(d); items.append((k, im, [m[0], m[2]])); print(k, im.shape[:2], flush=True)
    # укладка на лист полками
    items.sort(key=lambda q: -q[1].shape[0]); W = 1024; x = y = sh = 0; pos = []
    for k, im, m in items:
        h, w = im.shape[:2]
        if x + w > W: x, y, sh = 0, y + sh, 0
        pos.append((k, im, m, x, y)); x += w; sh = max(sh, h)
    A = np.zeros((y + sh, W, 4), np.uint8); M = {}
    for k, im, m, x, y in pos: A[y:y + im.shape[0], x:x + im.shape[1]] = im; M[k] = [x, y, im.shape[1], im.shape[0]] + m
    out = o.get('out', OUT); os.makedirs(out, exist_ok=True); Image.fromarray(A).save(out + '/blocks.webp', quality=86, method=6); open(out + '/blocks.json', 'w').write(json.dumps(dict(u=U, m=M), ensure_ascii=False, separators=(',', ':'))); print('лист', A.shape, os.path.getsize(out + '/blocks.webp') // 1024, 'КБ')
if __name__ == '__main__':
    a = [v for v in sys.argv[1:] if '=' not in v] or ['chars', 'blocks']; o = dict(v.split('=', 1) for v in sys.argv[1:] if '=' in v); T = Tracer(['trace_kit.js', 'fling_models.js', '../fling-phys.js', '../fling-core.js', '../fling-levels.js'])
    if 'chars' in a: chars(T, o)
    if 'blocks' in a: blocks(T, o)
    T.close()
