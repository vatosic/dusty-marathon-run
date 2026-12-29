"""Трассировка лучей для картинок игр. Модели собирает браузер (Three.js), геометрия уходит в trace.cpp, оттуда — линейная яркость.
   from trace import Tracer;  T = Tracer(); d = T.dump('() => моя_сцена()'); im = T.shot(d, w=…, h=…, spp=…, cam=…, …)"""
import base64, io, os, struct, subprocess, sys, tempfile, time
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); CINE = os.path.join(ROOT, 'part1-design-graphics/tools/cine')
BIN, SKY = '/tmp/trace', '/tmp/sky'
KIND = dict(plain=0, asphalt=1, stone=2, wood=3, cloth=4, snow=5, grass=6, metal=7, leaf=8, water=9, skin=10, tartan=11, bark=12, glow=13, brick=16, roof=17, auto=18, dust=20, sand=21, toy=22, fur=23, paving=24, leather=25, knit=26, card=27, soil=29, ice=28, curtain=30)
def build():
    for b, s in ((BIN, os.path.join(HERE, 'trace.cpp')), (SKY, os.path.join(CINE, 'sky.cpp'))):
        if not os.path.exists(b) or os.path.getmtime(b) < os.path.getmtime(s): subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-o', b, s], check=True)
# выгрузка сцены: треугольники в мире, цвет вершин, развёртка, материалы и картинки. Дополнительные свойства материала — в userData.t: {kind, p0, p1, clear, trans, glass, noshadow}
DUMP = """(scene) => { const KIND = %s; scene.updateMatrixWorld(true); const mats = [], texs = [], mk = new Map(), tk = new Map(), P = [], MI = [];
  const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  const tex = (t) => { if (!t || !(t.image || t.isDataTexture)) return -1; if (tk.has(t)) return tk.get(t); let w, h, d; const im = t.image; if (im && im.data) { w = im.width; h = im.height; d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) d.set(im.data.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); } else { w = im.naturalWidth || im.width; h = im.naturalHeight || im.height; if (!w) return -1; const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0); d = new Uint8Array(x.getImageData(0, 0, w, h).data.buffer); } texs.push({ w, h, d: b64(d) }); tk.set(t, texs.length - 1); return texs.length - 1; };
  const mat = (m) => { if (mk.has(m)) return mk.get(m); const u = m.userData.t || {}, basic = m.isMeshBasicMaterial || m.isSpriteMaterial, hex = (c) => [c.r, c.g, c.b], k = u.kind != null ? (KIND[u.kind] != null ? KIND[u.kind] : u.kind) : basic ? (u.flat ? 0 : 13) : m._cine ? (m._cine.x === 8 ? 8 : m._cine.x === 14 ? 12 : m._cine.x) : (m.vertexColors ? 18 : 22); const em = m.emissive ? m.emissive.clone().multiplyScalar(m.emissiveIntensity == null ? 1 : m.emissiveIntensity) : { r: 0, g: 0, b: 0 }; let fl = m.side === 2 ? 1 : 0; if (u.glass) fl |= 2; if (u.noshadow || (basic && !u.shadow)) fl |= 4;
    mats.push({ col: hex(m.color || { r: 1, g: 1, b: 1 }), rough: m.roughness == null ? 0.7 : m.roughness, metal: m.metalness || 0, em: hex(em), op: m.transparent ? m.opacity : 1, at: m.alphaTest || 0, clear: u.clear || 0, trans: u.trans != null ? u.trans : (k === 8 ? (m._cine && m._cine.w ? m._cine.w : 1) : 0), kind: k, tex: tex(m.map), fl, p0: u.p0 || 0, p1: u.p1 || (k === 13 ? 1.6 : 0) }); mk.set(m, mats.length - 1); return mats.length - 1; };
  const v = new THREE.Vector3(), n = new THREE.Vector3(), M = new THREE.Matrix4(), N = new THREE.Matrix3(), I = new THREE.Matrix4(), IC = new THREE.Color(1, 1, 1);
  scene.traverseVisible((o) => { if (!o.isMesh || !o.geometry || o.userData.notrace) return; const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, col = g.attributes.color, uv = g.attributes.uv, ix = g.index, cnt = ix ? ix.count : pos.count, multi = Array.isArray(o.material), gs = multi ? g.groups : [{ start: 0, count: cnt, materialIndex: 0 }], inst = o.isInstancedMesh ? o.count : 1;
    for (const gr of gs) { const m = multi ? o.material[gr.materialIndex] : o.material; if (!m || m.visible === false) continue; const mi = mat(m), a0 = Math.max(gr.start, g.drawRange.start), a1 = Math.min(cnt, gr.start + gr.count, g.drawRange.start + g.drawRange.count);
      for (let q = 0; q < inst; q++) { if (o.isInstancedMesh) { o.getMatrixAt(q, I); M.multiplyMatrices(o.matrixWorld, I); if (o.instanceColor) o.getColorAt(q, IC); } else M.copy(o.matrixWorld); N.getNormalMatrix(M); const flip = M.determinant() < 0;
        for (let i = a0; i + 2 < a1 + 0.5; i += 3) { for (let e = 0; e < 3; e++) { const e2 = flip ? 2 - e : e, j = ix ? ix.getX(i + e2) : i + e2; if (o.isSkinnedMesh) { v.fromBufferAttribute(pos, j); o.boneTransform(j, v); } else v.fromBufferAttribute(pos, j); v.applyMatrix4(M); if (nor) n.fromBufferAttribute(nor, j).applyMatrix3(N).normalize(); else n.set(0, 0, 0); P.push(v.x, v.y, v.z, n.x, n.y, n.z, (m.vertexColors && col ? col.getX(j) : 1) * IC.r, (m.vertexColors && col ? col.getY(j) : 1) * IC.g, (m.vertexColors && col ? col.getZ(j) : 1) * IC.b, uv ? uv.getX(j) : 0, uv ? uv.getY(j) : 0); } MI.push(mi); } IC.setRGB(1, 1, 1); } } });
  window.__d = { p: new Float32Array(P), m: new Int32Array(MI) }; window.__b64 = b64; return { mats, texs, n: P.length / 11 }; }""" % __import__('json').dumps(KIND)
class Tracer:
    def __init__(self, scripts=(), page='dist/index.html', wait=2):
        build(); self.p = sync_playwright().start(); self.b = self.p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); self.pg = self.b.new_page(); self.pg.set_default_timeout(300000); self.pg.on('pageerror', lambda e: print('ОШИБКА', str(e)[:500])); self.pg.goto('file://' + os.path.join(ROOT, page)); time.sleep(wait); self.pg.evaluate('() => { window.requestAnimationFrame = () => 0; }')  # заставка игры не должна отбирать процессор
        for s in scripts: self.pg.add_script_tag(path=os.path.join(HERE, s))
        self.pg.evaluate('() => { window.__dump = ' + DUMP + ' }')
    def close(self): self.b.close(); self.p.stop()
    def dump(self, js, arg=None, out=None):
        """js — функция, возвращает THREE.Scene или группу; результат — путь к файлу сцены"""
        r = self.pg.evaluate('(a) => { const s = (' + js + ')(a); return __dump(s); }', arg); n = r['n']; out = out or tempfile.mktemp('.bin', 'dtr_', '/tmp'); f = open(out, 'wb'); f.write(struct.pack('<Iiii', 0x31525444, len(r['mats']), len(r['texs']), n))
        for m in r['mats']: f.write(struct.pack('<3fff3fffffiiiff', *m['col'], m['rough'], m['metal'], *m['em'], m['op'], m['at'], m['clear'], m['trans'], m['kind'], m['tex'], m['fl'], m['p0'], m['p1']))
        for t in r['texs']: f.write(struct.pack('<ii', t['w'], t['h'])); f.write(base64.b64decode(t['d']))
        step = 11 * 3 * 100000
        for i in range(0, n * 11, step): f.write(base64.b64decode(self.pg.evaluate('([a, b]) => __b64(__d.p.slice(a, b))', [i, min(n * 11, i + step)])))
        for i in range(0, n // 3, 1000000): f.write(base64.b64decode(self.pg.evaluate('([a, b]) => __b64(__d.m.slice(a, b))', [i, i + 1000000])))
        f.close(); return out
def sky(sun=(38, 30), cover=.35, seed=3, haze=1.1, cirrus=.3, scale=.6, exp=.17, W=512, H=256):
    """небо и солнце для сцены: файл панорамы и освещённость солнцем"""
    build(); f = tempfile.mktemp('.f32', 'sky_', '/tmp'); o = subprocess.run([SKY, f] + [str(v) for v in (W, H, -180, 180, -90, 90, *sun, cover, seed, haze, cirrus, scale)], check=True, capture_output=True, text=True).stdout.split(); a = np.fromfile(f, np.float32) * exp; a.tofile(f)
    az, el = np.radians(sun); return dict(env=f, ew=W, eh=H, sun=(np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)), sune=[float(v) * exp for v in o[1:4]])
def shot(scene, **k):
    out = tempfile.mktemp('.f32', 'tr_', '/tmp'); a = [BIN, scene, out] + [f'{q}=' + (','.join(str(float(x)) for x in v) if isinstance(v, (tuple, list, np.ndarray)) else str(v)) for q, v in k.items() if v is not None]; r = subprocess.run(a, capture_output=True, text=True)
    if r.returncode: raise SystemExit(f'trace: код {r.returncode} {r.stderr[:300]}')
    print(' ', r.stdout.strip(), flush=True); im = np.fromfile(out, np.float32).reshape(int(k.get('h', 640)), int(k.get('w', 640)), 4); os.remove(out); return im
# та же плёнка, что в марафоне (cine3d.js, cTone)
def tone(x, exp=1.0, sat=1.1, con=1.15, shadow=(-.004, 0, .014), light=(.014, .006, -.010)):
    x = np.maximum(x[..., :3], 0) * exp; Y = np.array([.2126, .7152, .0722], np.float32); l = np.maximum(x @ Y, 1e-5)[..., None]; q = lambda v: (v * (2.51 * v + .03)) / (v * (2.43 * v + .59) + .14); ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); a = q(x); tl = q(l); h = x / l * tl; h = h + (tl - h) * ss(.8, 1.8, h.max(-1, keepdims=True)) * .6; a = np.clip(a + (h - a) * .38, 0, 1); g = (a @ Y)[..., None]
    a = g + (a - g) * sat; a = a + np.array(shadow) * (1 - ss(0, .5, g)) * (.25 + g) + np.array(light) * ss(.35, 1, g); a = np.clip(a, 0, 1); a = a + (a * a * (3 - 2 * a) - a) * (con - 1); return np.clip(a, 0, 1) ** (1 / 2.2)
def u8(a): return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
