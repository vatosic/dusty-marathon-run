# Луна крупно (сценка «Утка-1») → ../../cine/moon.webp: моря, кратеры с валами и лучами, свет сбоку
import numpy as np, cv2, os
N = 720; rng = np.random.default_rng(7); g = np.linspace(-1.02, 1.02, N, dtype=np.float32); X, Y = np.meshgrid(g, -g); R = np.hypot(X, Y); Z = np.sqrt(np.maximum(0, 1 - R * R)); P = np.stack([X, Y, Z], -1); L = rng.random((64, 64, 64), np.float32)
def vn(p):
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); o = 0
    for k in range(8):
        d = np.array([k & 1, k >> 1 & 1, k >> 2]); w = np.prod(np.where(d, f, 1 - f), -1); j = (i + d) % 64; o = o + w * L[j[..., 0], j[..., 1], j[..., 2]]
    return o
def fbm(p, n=7, g=.55):
    s = t = 0; a = 1
    for k in range(n): s = s + a * vn(p * 2 ** k + 7.3 * k); t += a; a *= g
    return s / t
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
h = fbm(P * 5, 7) * .035; ray = np.zeros_like(X)
for i in range(620): # кратеры: чаша, вал, у молодых — светлые лучи
    d = rng.normal(size=3); d /= np.linalg.norm(d); d[2] = abs(d[2]); r = .012 + .16 * rng.random() ** 7 + .02 * rng.random() ** 2; c = P @ d.astype(np.float32); m = c > np.cos(min(1.4, r * 2.2)); 
    if not m.any(): continue
    q = np.arccos(np.clip(c[m], -1, 1)) / r; dep = .30 * r * (.5 + .5 * rng.random()); h[m] += dep * (np.where(q < 1, -(1 - q * q) + .32 * q ** 6, 0) + .32 * np.exp(-((q - 1) / .20) ** 2) * (q >= 1) + .10 * np.exp(-((q - 1) / .5) ** 2) * (q >= 1))
for d, r in [((.18, -.62, .75), .055), ((-.42, .10, .9), .035), ((.62, .32, .7), .03)]:
    d = np.array(d, np.float32); d /= np.linalg.norm(d); q = np.arccos(np.clip(P @ d, -1, 1)) / r; a = np.cross(d, [0, 1, 0]); a /= np.linalg.norm(a); b = np.cross(d, a); th = np.arctan2(P @ b.astype(np.float32), P @ a.astype(np.float32)); k = (vn(np.stack([np.cos(th) * 9 + 20, np.sin(th) * 9 + 20, q * .12], -1)) ** 3 * 2.6); ray += np.exp(-q * .13) * k * (q > 1) + (q < 1.3) * .35
h = h.astype(np.float32); gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) / 8 * N / 2.04; gy = -cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) / 8 * N / 2.04; n = P - np.stack([gx, gy, np.zeros_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); sun = np.array([.72, .34, .60], np.float32); sun /= np.linalg.norm(sun)
mar = ss(.50, .60, fbm(P * 1.5 + 3, 5)); al = (.30 - .17 * mar) * (.72 + .56 * fbm(P * 16, 4)) + ray * .10; li = np.clip(n @ sun, 0, 1) ** .8 * ss(-.02, .10, P @ sun); u = al * li * 4.2; u = u * (2.51 * u + .03) / (u * (2.43 * u + .59) + .14); s = np.clip(u, 0, 1) ** (1 / 2.2); a = ss(1.004, .996, R); im = np.dstack([s * .95, s * .985, s, a]); im = (np.clip(im, 0, 1) * 255 + .5).astype(np.uint8); im = cv2.resize(im, (512, 512), interpolation=cv2.INTER_AREA); f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'cine', 'moon.webp'); cv2.imwrite(f, im, [cv2.IMWRITE_WEBP_QUALITY, 84]); print(os.path.getsize(f) // 1024, 'КБ'); cv2.imwrite('/tmp/out/moon.jpg', (im[..., :3] * (im[..., 3:] / 255.)).astype(np.uint8))
