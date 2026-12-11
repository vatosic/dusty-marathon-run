"""Голосовые выкрики болельщиков и ликование толпы для заставки → part2-logic-tech/shouts.js

    python3 part2-logic-tech/tools/make_shouts.py --voices <папка с голосами Piper> [--work <папка для черновиков>] [--asr <папка с моделью распознавания>] [--fresh]

Нужны: pip install piper-tts, ffmpeg (с фильтрами rubberband, asoftclip) и два голоса Piper — ru_RU-denis-medium и
ru_RU-dmitri-medium (обучены на данных с лицензией CC0; голоса irina — лицензия неизвестна — и ruslan — CC BY-NC-SA —
не брать). Голоса лежат в выпусках github.com/k2-fsa/sherpa-onnx (tts-models) и в rhasspy/piper-voices; в репозиторий
их не кладём. Скрипт озвучивает фразы, делает из чтения выкрик (выше, плотнее, с «улицей»), а из десятков наложенных
голосов — ликование толпы для заставки; всё складывает в shouts.js (mp3 в base64 — игра работает без сети).
С --asr (pip install sherpa-onnx, модель sherpa-onnx-small-zipformer-ru из выпусков k2-fsa/sherpa-onnx, asr-models) каждая
фраза синтезируется до восьми раз и остаётся самая разборчивая. Фразы меняются здесь же, в PHRASES: порядок — это номера в D.SHOUTS, после правок перегенерировать файл.
"""
import base64, json, os, random, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'shouts.js')
VOICES = {'d': 'denis', 'm': 'dmitri'}

# (текст, тон, голос, высота). Голос: d, m — один человек; 'g' — кричат группой. Высота: 1 — как есть, выше — моложе и звонче.
# Пятым элементом — на каких километрах фраза уместна («Финиш уже близко!» на первом километре не кричат).
PHRASES = [
    ('Давай, давай, давай!', 'support', 'g', 1.0),
    ('Не сдавайся!', 'support', 'd', 1.06),
    ('Молодец! Красавчик!', 'support', 'm', 1.22),
    ('Ещё чуть-чуть!', 'support', 'd', 1.25),
    ('Терпи, терпи!', 'support', 'm', 0.96),
    ('Ты можешь!', 'support', 'd', 1.0),
    ('Беги, беги, беги!', 'support', 'd', 1.12),
    ('Держи темп!', 'support', 'm', 1.04),
    ('Хорошо идёшь!', 'support', 'd', 0.94),
    ('Работаем, работаем!', 'support', 'm', 1.0),
    ('Не останавливайся!', 'support', 'd', 1.2),
    ('Пыльные, вперёд!', 'support', 'g', 1.05),
    ('Гантели, давай!', 'support', 'g', 0.98),
    ('Красиво бежишь!', 'support', 'm', 1.24),
    ('Дыши, дыши!', 'support', 'd', 1.0),
    ('Вперёд, к Кремлю!', 'support', 'm', 1.08),
    ('Мы в тебя верим!', 'support', 'g', 1.15),
    ('Улыбайся, тебя снимают!', 'support', 'd', 1.22),
    ('Воду пей!', 'support', 'm', 0.95),
    ('Финиш уже близко!', 'support', 'd', 1.1, (36, 42.2)),
    ('Бег — не твоё, можешь сойти!', 'irony', 'm', 1.0),
    ('Ты это сам выбрал!', 'irony', 'd', 1.0),
    ('И ты за это заплатил?', 'irony', 'm', 1.2),
    ('Быстрее, пицца остывает!', 'irony', 'd', 1.24),
    ('Такси вызвать?', 'irony', 'm', 0.95),
    ('Осталось всего ничего, километров тридцать!', 'irony', 'd', 1.0, (9, 14)),
    ('Кенийцы уже в душе!', 'irony', 'm', 1.06, (25, 42.2)),
    ('Это не пробежка, это марафон!', 'irony', 'd', 0.95),
    ('Пешком было бы быстрее!', 'irony', 'm', 1.22),
    ('Зато медаль красивая!', 'irony', 'd', 1.2, (20, 42.2)),
    ('Диван по тебе скучает!', 'irony', 'm', 1.0),
    ('Улыбнись, ты сам записался!', 'irony', 'd', 1.08),
    ('Не пешком — уже молодец!', 'irony', 'm', 1.1),
    ('Беги, как будто опаздываешь на работу!', 'irony', 'd', 1.0),
]
# возгласы для ликования толпы на заставке (накладываются десятками)
CROWD = ['Ура-а-а!', 'Да-а-а!', 'О-о-о-о!', 'Э-э-эй!', 'У-у-у-у!', 'А-а-а-а!', 'Давай!', 'Молодцы!', 'Вперёд!', 'Браво!', 'Красавцы!', 'Пыльные!']


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kw)


def tts(vdir, voice, text, path, length=0.86, nw=0.9):
    m = os.path.join(vdir, 'vits-piper-ru_RU-%s-medium' % voice, 'ru_RU-%s-medium.onnx' % voice)
    run([sys.executable, '-m', 'piper', '-m', m, '-c', m + '.json', '-f', path, '--length-scale', str(length), '--noise-scale', '0.8', '--noise-w-scale', str(nw)], input=text.encode('utf-8'))


# из спокойного чтения — выкрик: обрезать тишину, поднять голос, добавить верх, выровнять громкость. Сильное сжатие и
# перегруз не ставить: проверено распознаванием речи — слова перестают разбираться
def shout_fx(pitch):
    return ('silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_threshold=-45dB:stop_duration=0.25,'
            'rubberband=pitch=%.3f:formant=shifted,highpass=f=170,equalizer=f=2700:t=q:w=0.9:g=7,equalizer=f=900:t=q:w=1:g=2,'
            'acompressor=threshold=-22dB:ratio=4:attack=8:release=120:makeup=4,alimiter=limit=0.92') % pitch


def mp3(src, dst, af=None, rate=24000, br='48k'):
    run(['ffmpeg', '-y', '-i', src] + (['-af', af] if af else []) + ['-ac', '1', '-ar', str(rate), '-c:a', 'libmp3lame', '-b:a', br, dst])


class Asr:
    """Проверка разборчивости: распознаём готовый выкрик (sherpa-onnx, модель small-zipformer-ru) и сравниваем с текстом."""

    def __init__(self, d):
        import glob, sherpa_onnx
        f = lambda n: glob.glob(os.path.join(d, '**', n), recursive=True)[0]
        self.rec = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=f('encoder*.int8.onnx'), decoder=f('decoder*.onnx'), joiner=f('joiner*.int8.onnx'), tokens=f('tokens.txt'), num_threads=2)

    def text(self, path):
        import numpy as np
        pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-af', 'adelay=300,apad=pad_dur=0.3', '-ar', '16000', '-ac', '1', '-f', 's16le', '-'], check=True, stdout=subprocess.PIPE).stdout
        st = self.rec.create_stream()
        st.accept_waveform(16000, np.frombuffer(pcm, dtype='<i2').astype(np.float32) / 32768)
        self.rec.decode_stream(st)
        return st.result.text

    def score(self, path, want):
        import difflib, re
        norm = lambda t: re.sub(r'[^а-я ]', '', t.lower().replace('ё', 'е')).split()
        return difflib.SequenceMatcher(None, ' '.join(norm(self.text(path))), ' '.join(norm(want))).ratio()


def main():
    a = sys.argv[1:]
    vdir = a[a.index('--voices') + 1]
    work = a[a.index('--work') + 1] if '--work' in a else os.path.join(vdir, '_shouts')
    os.makedirs(work, exist_ok=True)
    rnd = random.Random(2019)
    asr = Asr(a[a.index('--asr') + 1]) if '--asr' in a else None
    items = []

    def render(i, text, voice, pitch, n):
        out = os.path.join(work, 's%02d_try%d.mp3' % (i, n))
        if voice == 'g':  # группа кричит хором: одна запись и её копии выше и ниже с малой задержкой (слоги совпадают —
            # слова разборчивы), второй голос тихо подмешан для плотности
            parts = []
            for v, lvl in (('d', 1.0), ('m', 0.3)):
                raw = os.path.join(work, 's%02d_%s_raw.wav' % (i, v))
                tts(vdir, VOICES[v], text, raw, 0.9, 0.3)
                for k, (pt, d) in enumerate([(pitch, 0), (pitch * 1.26, 18), (pitch * 0.9, 34), (pitch * 1.12, 9)] if v == 'd' else [(pitch * 1.05, 22)]):
                    w = os.path.join(work, 's%02d_%s%d.wav' % (i, v, k))
                    run(['ffmpeg', '-y', '-i', raw, '-af', shout_fx(pt) + ',volume=%.2f' % lvl + (',adelay=%d' % d if d else ''), '-ar', '24000', '-ac', '1', w])
                    parts.append(w)
            cmd = ['ffmpeg', '-y']
            for w in parts:
                cmd += ['-i', w]
            mix = os.path.join(work, 's%02d_mix.wav' % i)
            run(cmd + ['-filter_complex', 'amix=inputs=%d:duration=longest:normalize=0,volume=0.5,alimiter=limit=0.92' % len(parts), mix])
            mp3(mix, out)
        else:
            raw = os.path.join(work, 's%02d_raw.wav' % i)
            tts(vdir, VOICES[voice], text, raw)
            mp3(raw, out, shout_fx(pitch))
        return out

    for i, (text, kind, voice, pitch, *km) in enumerate(PHRASES):
        out = os.path.join(work, 's%02d.mp3' % i)
        if not os.path.exists(out) or '--fresh' in a:
            # синтез каждый раз чуть другой: делаем до восьми попыток и берём ту, что лучше всех распознаётся
            # (с четвёртой попытки — другой голос и высота ближе к обычной)
            best = (-1, None)
            for n in range(8 if asr else 1):
                v = voice if n < 4 or voice == 'g' else ('m' if voice == 'd' else 'd')
                cand = render(i, text, v, pitch if n < 4 else 1 + (pitch - 1) * 0.4, n)
                sc = asr.score(cand, text) if asr else 1
                if sc > best[0]:
                    best = (sc, cand)
                if sc >= 0.93:
                    break
            os.replace(best[1], out)
            print(i, text, os.path.getsize(out), 'разборчивость %.2f' % best[0] if asr else '')
        items.append(dict({'text': text, 'kind': kind}, **({'km': list(km[0])} if km else {}), a=base64.b64encode(open(out, 'rb').read()).decode('ascii')))

    L = 14.0
    crowd = os.path.join(work, 'crowd.mp3')
    if not os.path.exists(crowd) or '--fresh' in a:
        # ликование толпы для заставки: сотни возгласов двумя голосами на разной высоте и длине, вразнобой, волнами —
        # как трибуна; сверху свист и дружные хлопки, эхо площади. круг — 14 секунд; в файле он с запасом по полсекунды с краёв (mp3 добавляет
        # тишину в начале и конце), игра крутит ровно 14 секунд из середины — D.INTRO_CROWD_LOOP
        import wave
        import numpy as np
        sr = 24000
        N = int(L * sr)

        def load(path):
            with wave.open(path, 'rb') as w:
                return np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float32) / 32768

        clips = []
        k = 0
        for text in CROWD:
            for v in 'dm':
                for ls in (1.15, 1.7):
                    raw = os.path.join(work, 'c%03d_raw.wav' % k)
                    tts(vdir, VOICES[v], text, raw, ls)
                    for p in (0.84, 0.95, 1.07, 1.2, 1.34, 1.5):
                        w = os.path.join(work, 'c%03d_%d.wav' % (k, int(p * 100)))
                        run(['ffmpeg', '-y', '-i', raw, '-af', shout_fx(p), '-ar', str(sr), '-ac', '1', '-c:a', 'pcm_s16le', w])
                        x = load(w)
                        if len(x) > sr * 0.25:
                            clips.append(x / (np.sqrt(np.mean(x * x)) + 1e-6))
                    k += 1
        mix = np.zeros(N, dtype=np.float32)
        swell = lambda t: 0.5 + 0.5 * (0.5 - 0.5 * np.cos(2 * np.pi * (t / L * 2 - 0.15)))  # две волны за круг
        for _ in range(620):
            x = clips[rnd.randrange(len(clips))]
            t0 = rnd.random() * L
            g = (0.25 + rnd.random() ** 2) * swell(t0)
            i0 = int(t0 * sr)
            idx = (i0 + np.arange(len(x))) % N  # хвост заворачивается в начало — шва нет
            np.add.at(mix, idx, x * g)
        t = np.arange(N) / sr
        # хлопки в ладоши всей трибуной: «раз-два, раз-два-три» — короткие щелчки, каждый из десятка рук вразнобой
        claps = np.zeros(N, dtype=np.float32)
        nz = np.random.RandomState(7)
        bar = L / 6
        for b in range(6):
            for off in (0, 0.25, 0.5, 0.625, 0.75):
                for _ in range(14):
                    i0 = int((b * bar + off * bar + nz.normal(0, 0.012)) * sr) % N
                    n = int(sr * 0.02)
                    burst = nz.normal(0, 1, n).astype(np.float32) * np.exp(-np.arange(n) / (sr * 0.004))
                    np.add.at(claps, (i0 + np.arange(n)) % N, burst * (0.5 + nz.rand()))
        # свист: скользящий тон с дрожью, несколько раз за круг
        wh = np.zeros(N, dtype=np.float32)
        for t0, f0, f1, d in ((1.2, 2300, 3100, 0.55), (4.9, 2800, 2200, 0.4), (5.3, 2200, 3300, 0.6), (8.4, 2500, 3200, 0.5), (11.6, 3000, 2400, 0.45), (12.1, 2400, 3400, 0.7)):
            n = int(d * sr)
            tt = np.arange(n) / sr
            f = f0 + (f1 - f0) * (tt / d) + 60 * np.sin(2 * np.pi * 11 * tt)
            env = np.sin(np.pi * tt / d) ** 0.6
            np.add.at(wh, (int(t0 * sr) + np.arange(n)) % N, (np.sin(2 * np.pi * np.cumsum(f) / sr) * env).astype(np.float32))
        mix /= np.sqrt(np.mean(mix * mix))
        claps /= np.sqrt(np.mean(claps * claps)) + 1e-6
        out = mix * 0.2 + claps * 0.035 + wh * 0.03
        dry = os.path.join(work, 'crowd_dry.wav')
        with wave.open(dry, 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
            w.writeframes((np.clip(np.tile(out, 3), -1, 1) * 32767).astype('<i2').tobytes())
        # эхо считаем на трёх кругах подряд и берём средний — хвост эха тоже без шва
        loop = os.path.join(work, 'crowd_loop.wav')
        run(['ffmpeg', '-y', '-i', dry, '-af',
             'highpass=f=140,aecho=0.8:0.7:70|130|210|330:0.4|0.3|0.22|0.15,equalizer=f=350:t=q:w=1:g=3,lowpass=f=8000,'
             'acompressor=threshold=-24dB:ratio=4:attack=20:release=250:makeup=5,asoftclip=type=tanh:threshold=0.8,alimiter=limit=0.9,'
             'atrim=start=%.3f:end=%.3f,asetpts=PTS-STARTPTS' % (L - 0.5, 2 * L + 0.5), '-ar', str(sr), '-ac', '1', loop])
        mp3(loop, crowd, None, sr, '64k')
        print('crowd', os.path.getsize(crowd))

    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('/* DUSTY Marathon Run — голоса: выкрики болельщиков (D.SHOUTS) и ликование толпы для заставки (D.INTRO_CROWD).\n'
                '   Сгенерировано tools/make_shouts.py: синтез речи Piper (голоса denis и dmitri, данные CC0), mp3 в base64.\n'
                '   Руками не править: фразы — в PHRASES того же скрипта. */\n'
                '(function (G) {\n  \'use strict\';\n  const D = G.DUSTY;\n  D.SHOUTS = [\n' +
                ',\n'.join('    ' + json.dumps(it, ensure_ascii=False) for it in items) +
                '\n  ];\n  D.INTRO_CROWD = ' + json.dumps(base64.b64encode(open(crowd, 'rb').read()).decode('ascii')) + ';\n'
                '  D.INTRO_CROWD_LOOP = [0.5, %.1f];\n' % (0.5 + L) +
                '})(typeof globalThis !== \'undefined\' ? globalThis : window);\n')
    print('wrote', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    main()
