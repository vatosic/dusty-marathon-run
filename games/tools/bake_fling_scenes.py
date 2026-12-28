"""Фоны «Улёта со старта» с трассировкой лучей → games/fling/bg-*.webp.  python3 games/tools/bake_fling_scenes.py [место…] [spp=16] [w=860] [ss=1.5] [out=папка]
Нужна сборка dist/index.html (sh build.sh): деревья, люди и помощники берутся из марафона. Одна картинка — 5–10 минут на двух ядрах."""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from trace import *
import cv2
# sun — [азимут, высота]: 0 — солнце за макетом, ±180 — за спиной камеры; cover — облачность; exp — выдержка неба, tone — плёнка
SC = dict(
    luzh=dict(sun=(-128, 36), cover=.40, seed=18, cirrus=.15, scale=.55, k=1.24, fog=.0011),
    bitza=dict(sun=(-36, 24), cover=.22, seed=5, cirrus=.2, haze=1.7, k=1.7, fog=.0022, vol=.0032, volg=.62, sune=1.3),
    kryl=dict(sun=(128, 42), cover=.42, seed=26, cirrus=.15, scale=.5, k=1.24, fog=.0012),
    vdnh=dict(sun=(-112, 22), cover=.36, seed=33, cirrus=.2, k=1.36, fog=.0013),
    city=dict(sun=(30, 1.6), cover=.32, seed=12, cirrus=.6, k=2.7, fog=.0020, sat=1.02),
    london=dict(sun=(-120, 34), cover=.66, seed=17, cirrus=.2, scale=.6, haze=2.2, k=1.5, fog=.0019, sat=1.08),
    berlin=dict(sun=(124, 40), cover=.36, seed=45, cirrus=.15, scale=.5, k=1.24, fog=.0011),
    medoc=dict(sun=(-62, 11), cover=.30, seed=54, cirrus=.35, k=1.7, fog=.0011, vol=.0008, volg=.6),
    ny=dict(sun=(-104, 28), cover=.30, seed=64, cirrus=.25, k=1.3, fog=.0014),
    tokyo=dict(sun=(116, 20), cover=.32, seed=75, cirrus=.35, k=1.4, fog=.0014),
    wall=dict(sun=(-112, 27), cover=.38, seed=84, cirrus=.2, haze=1.4, k=1.36, fog=.0026),
    iten=dict(sun=(26, 14), cover=.30, seed=94, cirrus=.25, k=1.55, fog=.0014, vol=.0014),
    ice=dict(sun=(-64, 15), cover=.30, seed=103, cirrus=.35, k=1.4, fog=.0012, sat=1.05),
    athens=dict(sun=(-68, 13), cover=.28, seed=116, cirrus=.4, k=1.5, fog=.0014))
OUT = os.path.join(ROOT, 'games/fling'); D34 = 34.
def window(c, W, H, exp):
    """кусок неба в кадре: рисуется крупно и ложится по перспективе камеры"""
    f = tempfile.mktemp('.f32', 'win_', '/tmp'); w, h = int(W * 1.12), int(H * .86); az = (-13., 13.); el = (-1.5, 36.); subprocess.run([SKY, f] + [str(v) for v in (w, h, *az, *el, *c['sun'], c['cover'], c['seed'], c.get('haze', 1.1), c.get('cirrus', .3), c.get('scale', .6))], check=True, capture_output=True); a = np.fromfile(f, np.float32).reshape(h, w, 4)[..., :3] * exp; os.remove(f)
    x = ((np.arange(W) + .5) / W * 14 - 7) / D34; y = (14 * H / W - 7.6 - (np.arange(H) + .5) / W * 14) / D34; X, Y = np.meshgrid(x, y); A = np.degrees(np.arctan2(X, 1)); E = np.degrees(np.arctan2(Y, np.hypot(X, 1))); mx = ((A - az[0]) / (az[1] - az[0]) * w - .5).astype(np.float32); my = ((el[1] - np.maximum(E, -1)) / (el[1] - el[0]) * h - .5).astype(np.float32); return cv2.remap(a, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
def bake(T, i, W=860, spp=16, ss=1.5, dn=3):
    """ss — во сколько раз крупнее считаем и чистим от шума, потом уменьшаем: края ровные, фактура не смазана"""
    c = SC[i]; H = round(W * 1864 / 860); W0, H0 = W, H; W, H = round(W * ss), round(H * ss); t = time.time(); d = T.dump('(i) => flingScene(i)', i); exp = .16; S = sky(c['sun'], c['cover'], c['seed'], c.get('haze', 1.1), c.get('cirrus', .3), c.get('scale', .6), exp); S['sune'] = [v * c.get('sune', 1) for v in S['sune']]
    k = 1 / D34; im = shot(d, w=W, h=H, spp=spp, cam=(7, 2.6, D34), x0=-7 * k, x1=7 * k, y0=-7.6 * k, y1=(14 * H / W - 7.6) * k, aperture=c.get('ap', .05), focus=D34, fog=c['fog'], fogh=.02, vol=c.get('vol', 0), volg=c.get('volg', .5), bounces=4, clamp=3, ground=c.get('ground', (.12, .11, .09)), alpha=1, dn=dn, dk=.6, **S); os.remove(d); os.remove(S['env'])
    im = cv2.resize(np.concatenate([im[..., :3] * im[..., 3:4], im[..., 3:4]], -1), (W0, H0), interpolation=cv2.INTER_AREA); W, H = W0, H0; full = im[..., :3] + window(c, W, H, exp) * (1 - im[..., 3:4])
    # свечение ярких мест, как у настоящего объектива
    b = cv2.GaussianBlur(np.minimum(full, 6), (0, 0), W * .012) * .6 + cv2.GaussianBlur(np.minimum(full, 6), (0, 0), W * .04) * .4; full = full * .94 + b * .06
    o = tone(full, c['k'], sat=c.get('sat', 1.12), con=c.get('con', 1.15)); print(f'{i}: {time.time() - t:.0f} с', flush=True); return o
if __name__ == '__main__':
    a = [v for v in sys.argv[1:] if '=' not in v]; o = dict(v.split('=') for v in sys.argv[1:] if '=' in v); T = Tracer(['trace_kit.js', 'fling_scenes.js']); out = o.get('out', OUT)
    for i in a or SC:
        im = Image.fromarray(u8(bake(T, i, int(o.get('w', 860)), int(o.get('spp', 16)), float(o.get('ss', 1.5)), int(o.get('dn', 3))))); os.makedirs(out, exist_ok=True); im.save(f'{out}/bg-{i}.webp', quality=int(o.get('q', 82)), method=6)
    T.close()
