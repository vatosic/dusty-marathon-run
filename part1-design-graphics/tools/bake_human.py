#!/usr/bin/env python3
"""Запекает тело человека для игры из открытых данных MakeHuman (CC0) в part1-design-graphics/human.js.

Источники (все CC0, в репозиторий игры не кладём):
  base.obj, default.mhskel, default_weights.mhw — github.com/makehumancommunity/makehuman, makehuman/data/{3dobjs,rigs}
  targets.npz — из пакета `pip download makehuman --no-deps` (внутри wheel: makehuman/data/targets.npz)

  python3 bake_human.py --mh <папка makehuman/data> --targets <targets.npz> --out ../human.js [--debug shots/]

Что делает: формы тела (мужчина, женщина) из макро-целей → поза «руки вниз, пальцы согнуты» линейным скиннингом на
полном скелете MakeHuman → веса сводятся к 20 костям игры → стопы убираются (на их месте кроссовки) → упрощение сетки
(герой подробнее, толпа экономнее) → одежда: поля «майка / шорты / носки / волосы» (границы рисует шейдер), ткань
отодвинута от тела и висит свободно → развёртка майки героя → компактные массивы в base64.
Нужны: numpy, scipy, fast-simplification.
"""
import argparse, base64, json, math, os, sys
import numpy as np
from scipy.spatial import cKDTree
import fast_simplification

ap = argparse.ArgumentParser()
ap.add_argument('--mh', required=True)
ap.add_argument('--targets', required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--debug')
ap.add_argument('--hero-verts', type=int, default=7000)
ap.add_argument('--crowd-verts', type=int, default=1700)
args = ap.parse_args()

# ---------------------------------------------------------------- исходные данные
def load_obj(path):
    V, F, grp = [], [], None
    groups = []
    for line in open(path):
        if line.startswith('v '):
            V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g '):
            grp = line.split()[1]
        elif line.startswith('f '):
            idx = [int(p.split('/')[0]) - 1 for p in line.split()[1:]]
            F.append(idx); groups.append(grp)
    return np.array(V), F, groups

V0, F0, G0 = load_obj(os.path.join(args.mh, '3dobjs/base.obj'))
skel = json.load(open(os.path.join(args.mh, 'rigs/default.mhskel')))
wts = json.load(open(os.path.join(args.mh, 'rigs/default_weights.mhw')))['weights']
# object-массивы (лицензия) не читаем — только числовые цели
T = np.load(args.targets, allow_pickle=False)

def target(name):
    return T['targets/' + name + '.index'].astype(np.int64), T['targets/' + name + '.vector'].astype(np.float64) * 1e-3

def morph(gender, muscle, weight):
    """Макро-цели MakeHuman: пол, молодой возраст, мышцы 0…1 (0,5 — средние), вес 0…1."""
    v = V0.copy()
    def axis(val, names):
        lo, mid, hi = names
        return [(lo, max(0, 1 - val * 2)), (mid, 1 - abs(val - 0.5) * 2), (hi, max(0, val * 2 - 1))]
    for mn, mw in axis(muscle, ['minmuscle', 'averagemuscle', 'maxmuscle']):
        for wn, ww in axis(weight, ['minweight', 'averageweight', 'maxweight']):
            k = mw * ww
            if k > 1e-6:
                i, d = target('macrodetails/universal-%s-young-%s-%s' % (gender, mn, wn)); v[i] += d * k
    for race in ['caucasian', 'asian', 'african']:
        i, d = target('macrodetails/%s-%s-young' % (race, gender)); v[i] += d / 3
    return v

# ---------------------------------------------------------------- скелет MakeHuman и поза «руки вниз»
BONES = skel['bones']
ORDER = []
def visit(n):
    if n in ORDER: return
    p = BONES[n]['parent']
    if p: visit(p)
    ORDER.append(n)
for n in BONES: visit(n)

def joint(v, name):
    return v[skel['joints'][name]].mean(axis=0)

def rot_axis(axis, ang):
    axis = np.asarray(axis, float); axis /= np.linalg.norm(axis)
    x, y, z = axis; c, s = math.cos(ang), math.sin(ang); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])

def rot_between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    ax = np.cross(a, b); s = np.linalg.norm(ax)
    if s < 1e-9: return np.eye(3)
    return rot_axis(ax / s, math.atan2(s, float(a @ b)))

def weight_matrix(nv):
    W = np.zeros((nv, len(ORDER)))
    for bi, n in enumerate(ORDER):
        for vi, w in wts.get(n, []): W[vi, bi] = w
    s = W.sum(axis=1); s[s == 0] = 1
    return W / s[:, None]

def bake_pose(v):
    """Руки опускаются вдоль тела, пальцы слегка согнуты. Возвращает вершины и головы костей в новой позе."""
    heads = {n: joint(v, BONES[n]['head']) for n in ORDER}
    tails = {n: joint(v, BONES[n]['tail']) for n in ORDER}
    local = {}
    for side, sx in (('L', 1.0), ('R', -1.0)):
        arm = heads['lowerarm01.' + side] - heads['upperarm01.' + side]
        # вниз, чуть в сторону от бедра и чуть вперёд (исходная модель смотрит в +z)
        local['upperarm01.' + side] = rot_between(arm, np.array([sx * 0.13, -1.0, 0.02]))
        # локоть почти выпрямляем: в исходной позе предплечье заметно согнуто вперёд
        fore = heads['wrist.' + side] - heads['lowerarm01.' + side]
        an = arm / np.linalg.norm(arm); fn_ = fore / np.linalg.norm(fore)
        local['lowerarm01.' + side] = rot_between(fn_, an * 0.92 + fn_ * 0.08)
        # кисть расслаблена: пальцы согнуты вокруг оси поперёк ладони (в исходной Т-позе ладони вниз)
        for f in range(2, 6):
            for seg, ang in ((1, 0.5), (2, 0.6), (3, 0.4)):
                n = 'finger%d-%d.%s' % (f, seg, side)
                d = tails[n] - heads[n]
                ax = np.cross(d, np.array([0, -1.0, 0]))   # ось сгиба: поперёк пальца, в плоскости ладони
                local[n] = rot_axis(ax, ang)
        n = 'finger1-2.' + side
        d = tails[n] - heads[n]; local[n] = rot_axis(np.cross(d, np.array([0, -1.0, 0])), 0.3)
        # ноги — вертикально под тазобедренными суставами: бегун ставит стопы почти по одной линии, а не вразвалку
        leg = heads['foot.' + side] - heads['upperleg01.' + side]
        local['upperleg01.' + side] = rot_between(leg, np.array([-sx * 0.012 * abs(leg[1]), leg[1], leg[2]]))
    G = {}   # глобальное преобразование кости: x → R x + t
    for n in ORDER:
        p = BONES[n]['parent']
        Rp, tp = G[p] if p else (np.eye(3), np.zeros(3))
        Rl = local.get(n, np.eye(3)); h = heads[n]
        # вращение вокруг головы кости в исходной позе, затем преобразование родителя
        R = Rp @ Rl; t = Rp @ (h - Rl @ h) + tp
        G[n] = (R, t)
    W = weight_matrix(len(v))
    out = np.zeros_like(v)
    for bi, n in enumerate(ORDER):
        w = W[:, bi]
        if not w.any(): continue
        R, t = G[n]
        out += w[:, None] * (v @ R.T + t)
    nh = {n: G[n][0] @ heads[n] + G[n][1] for n in ORDER}
    return out, nh, W

# ---------------------------------------------------------------- 20 костей игры
KEEP = {'root': 'pelvis', 'spine04': 'spineA', 'spine03': 'spineB', 'spine02': 'spineC', 'neck01': 'neck', 'head': 'head'}
for s in 'LR':
    KEEP.update({'clavicle.' + s: 'clavicle' + s, 'upperarm01.' + s: 'upperarm' + s, 'lowerarm01.' + s: 'lowerarm' + s, 'wrist.' + s: 'hand' + s,
                 'upperleg01.' + s: 'thigh' + s, 'lowerleg01.' + s: 'calf' + s, 'foot.' + s: 'foot' + s})
GAME = ['pelvis', 'spineA', 'spineB', 'spineC', 'neck', 'head', 'clavicleL', 'upperarmL', 'lowerarmL', 'handL', 'clavicleR', 'upperarmR', 'lowerarmR', 'handR',
        'thighL', 'calfL', 'footL', 'thighR', 'calfR', 'footR']
PARENT = {'pelvis': None, 'spineA': 'pelvis', 'spineB': 'spineA', 'spineC': 'spineB', 'neck': 'spineC', 'head': 'neck'}
for s in 'LR':
    PARENT.update({'clavicle' + s: 'spineC', 'upperarm' + s: 'clavicle' + s, 'lowerarm' + s: 'upperarm' + s, 'hand' + s: 'lowerarm' + s,
                   'thigh' + s: 'pelvis', 'calf' + s: 'thigh' + s, 'foot' + s: 'calf' + s})
def kept(n):
    while n not in KEEP: n = BONES[n]['parent']
    return KEEP[n]
COLLAPSE = np.zeros((len(ORDER), len(GAME)))
for bi, n in enumerate(ORDER): COLLAPSE[bi, GAME.index(kept(n))] = 1
GI = {n: i for i, n in enumerate(GAME)}

# ---------------------------------------------------------------- сборка одной фигуры
def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def vertex_normals(P, Tri):
    n = np.zeros_like(P)
    fn = np.cross(P[Tri[:, 1]] - P[Tri[:, 0]], P[Tri[:, 2]] - P[Tri[:, 0]])
    for k in range(3): np.add.at(n, Tri[:, k], fn)
    l = np.linalg.norm(n, axis=1); l[l == 0] = 1
    return n / l[:, None]

def build(gender, muscle, weight, target_verts, hero):
    v = morph(gender, muscle, weight)
    v, heads, W = bake_pose(v)
    Wg = W @ COLLAPSE
    # метры, лицом в −z (поворот на 180° вокруг вертикали: левая сторона остаётся левой)
    S = np.array([-0.1, 0.1, -0.1])
    v = v * S
    J = {KEEP[n]: heads[n] * S for n in KEEP}
    eyes = {s: heads['eye.' + s] * S for s in 'LR'}
    body = [f for f, g in zip(F0, G0) if g == 'body']
    used = np.unique(np.array(body).ravel())
    # стопы убираем: вместо них кроссовки на костях стоп
    foot_w = Wg[:, GI['footL']] + Wg[:, GI['footR']]
    ankle_y = (J['footL'][1] + J['footR'][1]) / 2
    quads = [f for f in body if not all(foot_w[i] > 0.45 and v[i, 1] < ankle_y + 0.035 for i in f)]
    tri = []
    for f in quads:
        tri.append([f[0], f[1], f[2]])
        if len(f) == 4: tri.append([f[0], f[2], f[3]])
    tri = np.array(tri)
    ids = np.unique(tri.ravel()); remap = -np.ones(len(v), int); remap[ids] = np.arange(len(ids))
    P = v[ids]; Tri = remap[tri]; Wb = Wg[ids]
    # упрощение сетки; веса — от ближайших исходных вершин
    red = 1 - target_verts / len(P)
    P2, T2 = fast_simplification.simplify(P.astype(np.float32), Tri.astype(np.int32), target_reduction=float(red), agg=5)
    P2 = P2.astype(np.float64); T2 = T2.astype(np.int64)
    # соседей берём только с той же стороны поверхности: кисть висит у бедра, и без проверки нормалей
    # вершины кисти получали бы веса бедра (и наоборот) — в движении это давало «шипы»
    N0 = vertex_normals(P, Tri); N2 = vertex_normals(P2, T2)
    d, nn = cKDTree(P).query(P2, k=10)
    same = np.clip((N0[nn] * N2[:, None, :]).sum(axis=2), 0, 1) ** 2
    wk = same / (d + 1e-4) ** 2 + 1e-9 / (d + 1e-4)
    wk /= wk.sum(axis=1)[:, None]
    W2 = (Wb[nn] * wk[:, :, None]).sum(axis=1)
    P, Tri, Wb = P2, T2, W2
    # пол: подошва кроссовка на 7,8 см ниже голеностопа
    lift = 0.078 - ankle_y
    P[:, 1] += lift
    for k in J: J[k] = J[k] + np.array([0, lift, 0])
    for k in eyes: eyes[k] = eyes[k] + np.array([0, lift, 0])
    N = vertex_normals(P, Tri)

    w = lambda *names: sum(Wb[:, GI[n]] for n in names)
    w_arm = w('upperarmL', 'lowerarmL', 'handL', 'upperarmR', 'lowerarmR', 'handR')
    w_leg = w('thighL', 'calfL', 'footL', 'thighR', 'calfR', 'footR')
    w_head = w('head', 'neck')
    y = P[:, 1]
    hip_y = (J['thighL'][1] + J['thighR'][1]) / 2
    knee_y = (J['calfL'][1] + J['calfR'][1]) / 2
    sh_y = (J['upperarmL'][1] + J['upperarmR'][1]) / 2
    neck = J['neck']; head = J['head']
    K = 0.4
    # --- майка: от линии ниже пояса до ворота, рукава до ~45 % плеча
    hem_y = hip_y + 0.005 if not hero else hip_y - 0.005
    collar = (y - (neck[1] + 0.012)) - 0.55 * np.clip(P[:, 2] - neck[2], -0.07, 0.07)     # ворот: сзади выше, спереди ниже
    f_shirt = np.minimum(y - hem_y, -collar)
    f_sleeve = np.full(len(P), 9.0); t_arm = np.zeros(len(P))
    for s in 'LR':
        a0, a1 = J['upperarm' + s], J['lowerarm' + s]
        ax = (a1 - a0); L = np.linalg.norm(ax); ax /= L
        t = (P - a0) @ ax
        side = (P[:, 0] * (-1 if s == 'L' else 1)) > 0
        fs = 0.47 * L - t
        f_sleeve = np.where(side, np.minimum(f_sleeve, fs), f_sleeve)
        t_arm = np.where(side, t / L, t_arm)
    f_shirt = np.minimum(f_shirt, f_sleeve + (1 - smooth(0.15, 0.6, w_arm)) * K)
    # --- шорты: от пояса до середины бедра; руки, висящие у бёдер, не красим
    f_thigh = np.full(len(P), 9.0); leg_ax = {}
    for s in 'LR':
        a0, a1 = J['thigh' + s], J['calf' + s]
        ax = (a1 - a0); L = np.linalg.norm(ax); ax /= L; leg_ax[s] = (a0, ax, L)
        t = (P - a0) @ ax
        side = (P[:, 0] * (-1 if s == 'L' else 1)) > 0
        f_thigh = np.where(side, np.minimum(f_thigh, 0.40 * L - t), f_thigh)
    waist_y = hip_y + (0.12 if gender == 'male' else 0.215)   # у женщин шорты с высокой посадкой
    f_shorts = np.minimum(waist_y - y, f_thigh + (1 - smooth(0.2, 0.7, w_leg)) * K)
    f_shorts = np.minimum(f_shorts, 0.12 - w_arm)
    # --- носки: чуть выше голеностопа
    f_sock = (J['footL'][1] + 0.075 - y) - (1 - smooth(0.3, 0.8, w_leg)) * K
    # --- волосы: шапка по черепу — наклонная плоскость от лба к затылку, уши и лицо ниже неё
    hmask = w_head > 0.5
    top_y = y[hmask].max(); zs = P[hmask, 2]; front_z, back_z = zs.min(), zs.max()
    hc = np.array([0, top_y - 0.11, (front_z + back_z) / 2])
    nrm = np.array([0, 0.80, 0.60]); nrm /= np.linalg.norm(nrm)
    f_hair = (P - hc) @ nrm - 0.012
    f_hair = np.minimum(f_hair, 0.5 - (1 - smooth(0.3, 0.7, w_head)))
    # кепка закрывает макушку: плоскость положе и выше
    ncap = np.array([0, 0.97, 0.24]); ncap /= np.linalg.norm(ncap)
    f_cap = (P - hc) @ ncap - 0.045
    f_cap = np.minimum(f_cap, 0.5 - (1 - smooth(0.3, 0.7, w_head)))
    # --- грудь / живот (для топов): выше линии под грудью — «верх»
    bust_y = sh_y - 0.20
    f_bust = y - bust_y

    # --- ткань: отодвигаем от тела; майка висит свободно от груди, штанины шорт — трубой от паха
    off = np.zeros(len(P))
    on_shirt = smooth(0.0, 0.02, f_shirt); on_shorts = smooth(0.0, 0.02, f_shorts) * (1 - on_shirt)
    off += 0.006 * on_shirt + 0.008 * on_shorts + 0.004 * smooth(0, 0.01, f_sock) * (1 - on_shorts)
    off += 0.009 * smooth(0.0, 0.015, f_hair)
    P = P + N * off[:, None]
    torso = (w_arm < 0.25) & (f_shirt > 0)
    chest_y = sh_y - 0.13
    ring = (np.abs(y - chest_y) < 0.035) & (w_arm < 0.2) & (w_head < 0.1)
    cx, cz = P[ring, 0].mean(), P[ring, 2].mean()
    ang = np.arctan2(P[:, 0] - cx, P[:, 2] - cz); rad = np.hypot(P[:, 0] - cx, P[:, 2] - cz)
    nb = 36; bins = ((ang + math.pi) / (2 * math.pi) * nb).astype(int) % nb
    rmax = np.zeros(nb)
    for b in range(nb):
        m = ring & (bins == b)
        rmax[b] = rad[m].max() if m.any() else 0
    rmax = np.where(rmax > 0, rmax, rmax[rmax > 0].mean())
    rmax = (np.roll(rmax, 1) + rmax * 2 + np.roll(rmax, -1)) / 4
    below = torso & (y < chest_y)
    drop = np.clip((chest_y - y) / max(1e-6, chest_y - hem_y), 0, 1)
    loose = 0.96 if gender == 'male' else 0.90
    want = rmax[bins] * (1.0 - (1 - loose) * drop)
    k = np.where(below & (rad < want), want / np.maximum(rad, 1e-6), 1.0)
    k = 1 + (k - 1) * smooth(0.0, 0.03, chest_y - y)
    P[:, 0] = cx + (P[:, 0] - cx) * k; P[:, 2] = cz + (P[:, 2] - cz) * k
    for s in 'LR':
        a0, ax, L = leg_ax[s]
        side = (P[:, 0] * (-1 if s == 'L' else 1)) > 0
        rel = P - a0; t = rel @ ax
        perp = rel - np.outer(t, ax); r = np.linalg.norm(perp, axis=1)
        m = side & (f_shorts > 0) & (w_leg > 0.6) & (t > 0.06)
        top = side & (w_leg > 0.6) & (np.abs(t - 0.09) < 0.03)
        r0 = np.percentile(r[top], 80) if top.any() else 0.09
        want = r0 * 0.9
        kk = np.where(m & (r < want), 1 + (want / np.maximum(r, 1e-6) - 1) * smooth(0.06, 0.12, t), 1.0)
        P[:] = np.where(m[:, None], a0 + np.outer(t, ax) + perp * kk[:, None], P)
    N = vertex_normals(P, Tri)

    # --- 4 кости на вершину
    order = np.argsort(-Wb, axis=1)[:, :4]
    sw = np.take_along_axis(Wb, order, axis=1); sw /= sw.sum(axis=1)[:, None]
    q = np.round(sw * 255).astype(int); q[:, 0] += 255 - q.sum(axis=1)

    # --- развёртка майки героя: цилиндр вокруг корпуса, шов спереди по центру
    uv = None
    if hero:
        u = 0.5 + np.arctan2(P[:, 0] - cx, P[:, 2] - cz) / (2 * math.pi)      # спина (+z) → 0,5
        collar_y = neck[1] + 0.02
        vv = np.clip((y - hem_y) / (collar_y - hem_y), 0, 1)
        uv = np.stack([u, vv], axis=1)
        newP, newN, newUV, extra = [], [], [], {}
        Tri = Tri.copy()
        for ti in range(len(Tri)):
            us = uv[Tri[ti], 0]
            if us.max() - us.min() > 0.5:
                for c in range(3):
                    vi = Tri[ti, c]
                    if uv[vi, 0] < 0.5:
                        if vi not in extra:
                            extra[vi] = len(P) + len(newP); newP.append(vi)
                        Tri[ti, c] = extra[vi]
        if newP:
            idx = np.array(newP)
            add_uv = uv[idx].copy(); add_uv[:, 0] += 1
            P = np.vstack([P, P[idx]]); N = np.vstack([N, N[idx]]); uv = np.vstack([uv, add_uv])
            order = np.vstack([order, order[idx]]); q = np.vstack([q, q[idx]])
            dup = lambda a: np.concatenate([a, a[idx]])
            f_shirt, f_shorts, f_sock, f_hair, f_cap, f_bust, w_arm, f_thigh = map(dup, (f_shirt, f_shorts, f_sock, f_hair, f_cap, f_bust, w_arm, f_thigh))

    kit = np.stack([f_shirt, f_shorts, f_sock, f_hair], axis=1)
    # kit2: линия под грудью, доля «руки» (рукав), поле штанины ниже паха, кепка
    y = P[:, 1]
    f_legpart = np.minimum(f_shorts, -(y - (hip_y - 0.045)))
    kit2 = np.stack([f_bust, w_arm * 0.2 - 0.1, f_legpart, f_cap], axis=1)

    hmask2 = (np.abs(P[:, 0]) < 0.2) & (P[:, 1] > neck[1] + 0.05)
    info = {
        'top': float(P[:, 1].max()),
        'headTop': float(P[hmask2, 1].max()), 'headFront': float(P[hmask2, 2].min()), 'headBack': float(P[hmask2, 2].max()),
        'headHalf': float(np.abs(P[hmask2, 0]).max()), 'headC': [float(c) for c in hc],
        'eyeL': [float(c) for c in eyes['L']], 'eyeR': [float(c) for c in eyes['R']],
        'chest': [float(cx), float(chest_y), float(cz)], 'hip': float(hip_y),
    }
    return dict(P=P, N=N, Tri=Tri, idx4=order, w4=q, kit=kit, kit2=kit2, uv=uv, J=J, info=info)

# ---------------------------------------------------------------- упаковка
def b64(a): return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()

def pack(m):
    P = m['P']; lo = P.min(axis=0); hi = P.max(axis=0)
    qp = np.round((P - lo) / (hi - lo) * 65535).astype('<u2')
    out = {
        'n': int(len(P)), 'lo': [float(x) for x in lo], 'hi': [float(x) for x in hi],
        'pos': b64(qp), 'nor': b64(np.clip(np.round(m['N'] * 127), -127, 127).astype('i1')),
        'idx': b64(m['Tri'].astype('<u2' if len(P) < 65536 else '<u4')),
        'bi': b64(m['idx4'].astype('u1')), 'bw': b64(m['w4'].astype('u1')),
        # поля одежды: миллиметры, −127…127
        'kit': b64(np.clip(np.round(m['kit'] * 1000), -127, 127).astype('i1')),
        'kit2': b64(np.clip(np.round(m['kit2'] * 1000), -127, 127).astype('i1')),
        'info': m['info'],
    }
    if m['uv'] is not None:
        out['uv'] = b64(np.round(np.clip(m['uv'], 0, 2) / 2 * 65535).astype('<u2'))
    return out

hero = build('male', 0.68, 0.42, args.hero_verts, True)
male = build('male', 0.58, 0.47, args.crowd_verts, False)
female = build('female', 0.55, 0.42, args.crowd_verts, False)

def bones_of(m):
    return [{'name': n, 'parent': GAME.index(PARENT[n]) if PARENT[n] else -1, 'pos': [round(float(c), 5) for c in m['J'][n]]} for n in GAME]

data = {'license': 'Тело — MakeHuman (makehumancommunity.org), базовая сетка, скелет и цели формы под CC0; запечено bake_human.py',
        'hero': dict(pack(hero), bones=bones_of(hero)), 'male': dict(pack(male), bones=bones_of(male)), 'female': dict(pack(female), bones=bones_of(female))}
js = ('/* Часть 1 · Дизайн и графика — тело человека для героя и толпы. Файл сгенерирован tools/bake_human.py, руками не править.\n'
      '   Источник: MakeHuman (CC0) — базовая сетка, скелет, веса и цели формы. */\n'
      '(function (G) { (G.DUSTY || (G.DUSTY = {})).HUMAN = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '; })(typeof globalThis !== \'undefined\' ? globalThis : window);\n')
open(args.out, 'w').write(js)
for k in ('hero', 'male', 'female'):
    m = {'hero': hero, 'male': male, 'female': female}[k]
    print(k, 'вершин', len(m['P']), 'треугольников', len(m['Tri']), 'рост', round(m['info']['top'], 3))
print('human.js', round(len(js) / 1024), 'КБ')

if args.debug:
    from PIL import Image, ImageDraw
    os.makedirs(args.debug, exist_ok=True)
    for name, m in (('hero', hero), ('male', male), ('female', female)):
        im = Image.new('RGB', (900, 700), '#20242c'); dr = ImageDraw.Draw(im)
        P, kit = m['P'], m['kit']
        col = np.where(kit[:, 3:4] > 0, [[60, 40, 30]], np.where(kit[:, 0:1] > 0, [[255, 46, 147]], np.where(kit[:, 1:2] > 0, [[30, 30, 40]], np.where(kit[:, 2:3] > 0, [[240, 240, 240]], [[212, 154, 114]]))))
        for vi, (ox, proj) in enumerate(((150, lambda p: (p[0], p[1])), (450, lambda p: (p[2], p[1])), (750, lambda p: (-p[0], p[1])))):
            order = np.argsort(P[:, 2] if vi != 1 else -P[:, 0])
            if vi == 2: order = order[::-1]
            for i in order:
                x, yv = proj(P[i]); px, py = ox + x * 340, 660 - yv * 340
                dr.point((px, py), fill=tuple(int(c) for c in col[i]))
        for n, pos in m['J'].items():
            dr.ellipse((150 + pos[0] * 340 - 2, 660 - pos[1] * 340 - 2, 150 + pos[0] * 340 + 2, 660 - pos[1] * 340 + 2), outline='#c8ff1a')
        im.save(os.path.join(args.debug, name + '.png'))
