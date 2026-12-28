# Небеса трасс: окно впереди (jpg) и вся сфера для отражений и рассеянного света (webp). python3 bake_sky.py [трасса …]
# Кодировка цвета — как в кадре игры: sqrt(c / (1 + max(c))), c — линейная яркость, умноженная на E (см. sky.json)
import json, os, subprocess, sys
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'cine'); BIN = '/tmp/sky'
subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-o', BIN, os.path.join(HERE, 'sky.cpp')], check=True)
AZ, EL = 28, (-3, 37); W, H = 1024, 732
# солнце: азимут (вправо +), высота; облачность, зерно, дымка, перистые; exp — экспозиция, при которой освещённый белый ≈ 1
R = {'moscow': dict(sun=(38, 17), cover=.34, seed=3, haze=1.2, cirrus=.35, scale=.7, exp=.185),
     'forest': dict(sun=(-24, 9), cover=.20, seed=90, haze=1.1, cirrus=.40, scale=.5, exp=.24),
     'sadovoe': dict(sun=(24, 40), cover=.30, seed=29, haze=.8, cirrus=.3, scale=.6, exp=.010, dusk=((16, -4.6), (4.6, 11., 21.), .62)),  # луна в облаках плюс последний свет у горизонта
     'gory': dict(sun=(-40, 27), cover=.38, seed=14, haze=1.0, cirrus=.30, scale=.55, exp=.155),
     'boston': dict(sun=(42, 34), cover=.38, seed=6, haze=1.0, cirrus=.25, scale=.5, exp=.15)}
def enc(c): c = np.maximum(c, 0); return np.sqrt(c / (1 + c.max(2, keepdims=True)))
def one(w, h, a0, a1, e0, e1, sun, cover, r):
    f = '/tmp/_sky.f32'; o = subprocess.run([BIN, f] + [str(v) for v in (w, h, a0, a1, e0, e1, *sun, cover, r['seed'], r['haze'], r['cirrus'], r['scale'])], check=True, capture_output=True, text=True).stdout.split()
    return np.fromfile(f, np.float32).reshape(h, w, 4), [float(v) for v in o[1:4]]
def run(w, h, a0, a1, e0, e1, r):
    a, sun = one(w, h, a0, a1, e0, e1, r['sun'], r['cover'], r); c = a[..., :3] * r['exp']
    if 'dusk' in r: # ночь: сумерки гаснут за облаками, облака подсвечены луной
        d, k, m = r['dusk']; q, _ = one(w, h, a0, a1, e0, e1, d, 0, dict(r, cirrus=0)); c = c * np.array([.75, .95, 1.35], np.float32) + q[..., :3] * np.array(k, np.float32) * (1 - m * (1 - a[..., 3:4]))
    return c, [v * r['exp'] for v in sun]
js = os.path.join(OUT, 'sky.json'); J = json.load(open(js)) if os.path.exists(js) else {}
for k in sys.argv[1:] or R:
    r = R[k]; win, sun = run(W, H, -AZ, AZ, *EL, r); pan, _ = run(256, 128, -180, 180, -90, 90, r); 
    rng = np.random.default_rng(1); w8 = np.clip(enc(win) * 255 + rng.normal(0, .55, (H, W, 1)), 0, 255).astype(np.uint8); p8 = np.clip(enc(pan) * 255 + .5, 0, 255).astype(np.uint8)
    cv2.imwrite(f'{OUT}/sky-{k}.jpg', w8[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88, cv2.IMWRITE_JPEG_PROGRESSIVE, 1, cv2.IMWRITE_JPEG_OPTIMIZE, 1]); cv2.imwrite(f'{OUT}/pan-{k}.webp', p8[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 95])
    J[k] = dict(sun=[round(v, 4) for v in sun], az=r['sun'][0], el=r['sun'][1]); print(k, 'солнце', J[k]['sun'], 'небо среднее', pan[:60].mean((0, 1)).round(3), os.path.getsize(f'{OUT}/sky-{k}.jpg') // 1024, 'КБ', os.path.getsize(f'{OUT}/pan-{k}.webp') // 1024, 'КБ', flush=True)
J['_'] = dict(az=AZ, el=EL); json.dump(J, open(js, 'w'), ensure_ascii=False)
