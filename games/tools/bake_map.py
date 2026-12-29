"""Карта «Стартового пакета» с трассировкой лучей: шесть полос снизу вверх → games/pack/map0…5.webp.
   python3 games/tools/bake_map.py [полоса…] [spp=25] [w=860] [ss=1.5] [out=папка]   (после sh build.sh)
   Кружки уровней стоят по P.road: поменял дорогу — перепеки карту."""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from trace import *
import cv2
SUN, EXP = (-62, 34), .16  # солнце слева из-за макета: тени ложатся к зрителю, у всего светлая кромка
def bake(T, S, i, W=860, spp=25, ss=1.5):
    t = time.time(); M = T.pg.evaluate('() => DustyPack.MAP'); h = M['H'] / M['TILES']; H = round(W * h / M['W']); a = M['TILT']; sn, cs = np.sin(a), np.cos(a); y0, y1 = i * h - M['BASE'], (i + 1) * h - M['BASE']; zc = -(y0 + y1) / 2 / sn
    d = T.dump('(zr) => buildMap(zr)', [-y0 / sn + 14, -y1 / sn - 7]); w2, h2 = round(W * ss), round(H * ss)
    im = shot(d, w=w2, h=h2, spp=spp, cam=(0, sn * 80, zc + cs * 80), fwd=(0, -sn, -cs), up=(0, cs, -sn), right=(1, 0, 0), ortho=1, x0=-M['W'] / 2, x1=M['W'] / 2, y0=-h / 2, y1=h / 2, bounces=4, clamp=3, ground=(.10, .11, .07), dn=3, dk=.6, eps=5e-4, **S); os.remove(d)
    im = cv2.resize(np.maximum(im[..., :3], 0), (W, H), interpolation=cv2.INTER_AREA); b = cv2.GaussianBlur(np.minimum(im, 6), (0, 0), W * .010); im = im * .95 + b * .05
    print(f'полоса {i}: {time.time() - t:.0f} с', flush=True); return tone(im, 1.62, sat=1.10, con=1.10)
if __name__ == '__main__':
    a = [int(v) for v in sys.argv[1:] if '=' not in v] or range(6); o = dict(v.split('=', 1) for v in sys.argv[1:] if '=' in v); out = o.get('out', os.path.join(ROOT, 'games/pack')); os.makedirs(out, exist_ok=True)
    T = Tracer(['trace_kit.js', '../pack-core.js', '../pack-levels.js', 'pack_map.js']); S = sky(SUN, .36, 21, 1.1, .2, .55, EXP)
    for i in a: Image.fromarray(u8(bake(T, S, i, int(o.get('w', 860)), int(o.get('spp', 25)), float(o.get('ss', 1.5))))).save(f'{out}/map{i}.webp', quality=int(o.get('q', 80)), method=6)
    T.close()
