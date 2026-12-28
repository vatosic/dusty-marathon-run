# Ветки для деревьев → ../../cine/leaf-*.webp: слева цвет, справа прозрачность (непрозрачная картинка — край листа не темнеет в Safari)
import os, subprocess, sys
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'cine')
subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-o', '/tmp/leaves', os.path.join(HERE, 'leaves.cpp')], check=True)
SEED = dict(linden=11, maple=5, blossom=3, pine=3, spruce=3, grass=3, birch=8, frost=4, fir=3, mapleaf=2)
for k in sys.argv[1:] or SEED:
    n = {'grass': 256, 'mapleaf': 128}.get(k, 512); subprocess.run(['/tmp/leaves', k, '/tmp/_lf.rgba', str(n), str(SEED[k])], check=True); a = np.fromfile('/tmp/_lf.rgba', np.uint8).reshape(n, n, 4)
    o = np.hstack([a[..., 2::-1], np.repeat(a[..., 3:], 3, 2)]); f = f'{OUT}/leaf-{k}.webp'; cv2.imwrite(f, o, [cv2.IMWRITE_WEBP_QUALITY, 80]); print(k, os.path.getsize(f) // 1024, 'КБ')
