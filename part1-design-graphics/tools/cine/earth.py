# Земля с Луны → ../../cine/earth.webp: океан, материки, облачные вихри, атмосфера, тень с края. Материки выдуманные — под облаками не видно
import numpy as np, cv2, os
N = 640; rng = np.random.default_rng(12); g = np.linspace(-1.12, 1.12, N, dtype=np.float32); X, Y = np.meshgrid(g, -g); r2 = X * X + Y * Y; Z = np.sqrt(np.maximum(0, 1 - r2)); P = np.stack([X, Y, Z], -1)
a, b = .5, -.35; Ry = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]], np.float32); Rx = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]], np.float32); Q = P @ (Rx @ Ry).T.astype(np.float32)
L = rng.random((64, 64, 64), np.float32)
def vn(p):
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); o = 0
    for k in range(8):
        d = np.array([k & 1, k >> 1 & 1, k >> 2]); w = np.prod(np.where(d, f, 1 - f), -1); j = (i + d) % 64; o = o + w * L[j[..., 0], j[..., 1], j[..., 2]]
    return o
def fbm(p, n=7, g=.52): 
    s = t = 0; a = 1
    for k in range(n): s = s + a * vn(p * 2 ** k + 7.3 * k); t += a; a *= g
    return s / t
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); mix = lambda a, b, k: a + (b - a) * k[..., None]
lat = np.abs(Q[..., 1]); land = ss(.505, .53, fbm(Q * 1.7 + 11, 8)); dry = ss(.42, .62, fbm(Q * 3.1 + 3, 5)) * ss(.75, .2, np.abs(lat - .32)); 
sea = np.array([.006, .028, .085], np.float32) + np.array([.0, .02, .035], np.float32) * ss(.45, .505, fbm(Q * 1.7 + 11, 8))[..., None]; ld = mix(np.array([.035, .075, .022], np.float32), np.array([.32, .21, .10], np.float32), dry) * (.7 + .6 * fbm(Q * 9, 4))[..., None]; c = mix(sea, ld, land); c = mix(c, np.array([.75, .80, .85], np.float32), ss(.90, .97, lat + .08 * fbm(Q * 5, 4)))
w = np.stack([fbm(Q * 1.6 + 5, 4), fbm(Q * 1.6 + 25, 4), fbm(Q * 1.6 + 45, 4)], -1) - .5; q = Q + w * 1.5 + np.stack([Q[..., 1] * 0, np.zeros_like(X), np.zeros_like(X)], -1); cl = fbm(q * np.array([2.0, 4.2, 2.0], np.float32) + 60, 8, .56); cd = ss(.47, .66, cl) * (.55 + .45 * ss(.35, .6, fbm(Q * 2.3 + 80, 3)))
sun = np.array([.74, .30, .60], np.float32); sun /= np.linalg.norm(sun); nl = np.clip(P @ sun, 0, 1); day = ss(-.05, .25, P @ sun)
h = sun + np.array([0, 0, 1], np.float32); h /= np.linalg.norm(h); gl = np.clip(P @ h, 0, 1) ** 60 * (1 - land) * (1 - cd) * .35
c = mix(c, np.array([.86, .89, .93], np.float32), cd * .96); c = c * (nl ** .85 * 2.1)[..., None] + gl[..., None] * np.array([1, .92, .8], np.float32); rim = (1 - Z) ** 2.6; c = c + rim[..., None] * day[..., None] * np.array([.16, .42, 1.0], np.float32) * 1.15; c = mix(c, c * .75 + np.array([.03, .08, .2], np.float32) * nl[..., None], ss(.2, .9, 1 - Z))
inn = ss(1.006, .994, np.sqrt(r2)); R = np.sqrt(r2); hal = np.exp(-np.maximum(R - 1, 0) * 34) * (R > .99) * np.clip((X * sun[0] + Y * sun[1]) / np.maximum(R, 1e-3) * .75 + .45, 0, 1); out = c * inn[..., None] + (np.array([.18, .45, 1.0], np.float32) * (hal * (1 - inn))[..., None]) * 1.1; al = np.clip(inn + hal * .85, 0, 1)
u = np.clip(out / np.maximum(al, 1e-3)[..., None], 0, None); u = u * (2.51 * u + .03) / (u * (2.43 * u + .59) + .14); s = np.clip(u, 0, 1) ** (1 / 2.2); im = (np.dstack([s[..., ::-1], al]) * 255 + .5).astype(np.uint8); im = cv2.resize(im, (512, 512), interpolation=cv2.INTER_AREA); f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'cine', 'earth.webp'); cv2.imwrite(f, im, [cv2.IMWRITE_WEBP_QUALITY, 88]); print(os.path.getsize(f) // 1024, 'КБ'); cv2.imwrite('/tmp/out/earth.png', im)
