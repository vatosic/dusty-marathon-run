"""Фон «Собери гантель»: короб на дорожке стадиона → games/merge/bg.webp.  python3 games/tools/bake_merge_bg.py [spp=121] [w=860] [ss=1.5] [out=папка]
   Дно короба (y = 0) в кадре на 1,85 ширины от верха, ширина поля — 0,929 ширины картинки: по этому игра ставит фон (merge-ui.js)."""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from trace import *
import cv2
CAM, F, UP, DN = (0, .668, 1.4), 1.3, 1.85, .5
if __name__ == '__main__':
    o = dict(v.split('=', 1) for v in sys.argv[1:] if '=' in v); w = int(o.get('w', 860)); ss = float(o.get('ss', 1.5)); T = Tracer(['trace_kit.js', 'merge_scene.js']); d = T.dump('() => mergeScene()'); T.close(); t = time.time(); q = float(o.get('sky', 4096)); S = sky((-104, 27), .34, int(o.get('seed', 58)), 1.0, .35, .5, .16, int(q), int(q / 2))
    b = -CAM[1] / CAM[2]; W, H = round(w * ss), round(w * (UP + DN) * ss); im = shot(d, w=W, h=H, spp=int(o.get('spp', 121)), cam=CAM, x0=-.5 / F, x1=.5 / F, y0=b - DN / F, y1=b + UP / F, aperture=.012, focus=1.42, bounces=7, clamp=4, fog=.0012, fogh=.02, ground=(.10, .10, .08), dn=3, dk=.6, eps=1e-4, **S)
    im = cv2.resize(np.maximum(im[..., :3], 0), (w, round(w * (UP + DN))), interpolation=cv2.INTER_AREA); g = cv2.GaussianBlur(np.minimum(im, 6), (0, 0), w * .012) * .6 + cv2.GaussianBlur(np.minimum(im, 6), (0, 0), w * .04) * .4; im = im * .93 + g * .07; out = o.get('out', os.path.join(ROOT, 'games/merge')); os.makedirs(out, exist_ok=True)
    Image.fromarray(u8(tone(im, float(o.get('k', 1.85)), 1.10, 1.15))).save(out + '/bg.webp', quality=int(o.get('q', 82)), method=6); print(f'фон: {time.time() - t:.0f} с')
