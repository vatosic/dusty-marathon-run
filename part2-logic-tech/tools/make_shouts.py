"""Голосовые выкрики болельщиков и ликование толпы для заставки → part2-logic-tech/shouts.js

    python3 part2-logic-tech/tools/make_shouts.py --model <папка с моделью> [--work <папка для черновиков>] [--asr <папка с моделью распознавания>] [--fresh]

Голоса — Qwen3-TTS VoiceDesign (huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign, лицензия Apache-2.0): голос не
копируется с человека, а придумывается моделью по словесному описанию («парень лет 25, орёт через улицу, смеётся») —
поэтому болельщики разные и кричат по-живому, а не читают, как диктор (так читал Piper — заказчик попросил заменить,
11.12.2026). Чужие голоса реальных людей не клонировать, модели с некоммерческими лицензиями не брать.
Нужны: pip install torch qwen-tts soundfile numpy (хватает процессора: 10–20 с на фразу), ffmpeg с фильтром rubberband;
модель (~4,3 ГБ) скачать в папку: huggingface_hub.snapshot_download('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', local_dir=...).
В репозиторий модель не кладём. Скрипт озвучивает фразы разными болельщиками (FANS), группы собирает из нескольких
голосов, из сотен наложенных возгласов делает ликование толпы для заставки; всё складывает в shouts.js (mp3 в base64 —
игра работает без сети). С --asr (pip install sherpa-onnx, модель sherpa-onnx-small-zipformer-ru из выпусков
k2-fsa/sherpa-onnx, asr-models) каждая фраза синтезируется до восьми раз и остаётся самая разборчивая — без проверки
модель иногда глотает или путает слова. Фразы меняются здесь же, в PHRASES: порядок — это номера в D.SHOUTS, после
правок перегенерировать файл.
"""
import base64, json, os, random, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'shouts.js')
# Болельщики: описание голоса для модели (по-английски — так она слушается точнее). Каждый синтез — новый человек.
FANS = {
    'guy': 'Male, around 25, energetic voice.',
    'dude': 'Male, in his forties, low and slightly hoarse voice.',
    'lad': 'Male, around 19, bright cheeky voice.',
    'gramps': 'Male, around 60, deep warm gravelly voice.',
    'girl': 'Female, mid twenties, bright ringing voice.',
    'woman': 'Female, around 35, warm strong voice.',
    'lass': 'Female, around 20, high lively voice.',
}
# как кричит: поддержка — от души, ирония — со смехом
MOOD = {
    'support': 'A marathon spectator shouting loudly across the street to cheer a runner on: excited, cheerful, heartfelt, '
               'raw and unpolished like a real fan, not an announcer.',
    'irony': 'A marathon spectator yelling loudly from the roadside, teasing the runner: playful, sarcastic, laughing while '
             'shouting, casual street speech, not an announcer.',
    'crowd': 'Cheering wildly in a stadium crowd, screaming with joy at the top of the lungs, drawn-out vowels.',
}
GROUP = ('guy', 'girl', 'dude', 'lass')  # кто кричит хором

# (текст, тон, кто кричит). Кто: ключ из FANS — один человек; 'g' — кричат группой.
# Четвёртым элементом — на каких километрах фраза уместна («Финиш уже близко!» на первом километре не кричат).
PHRASES = [
    ('Давай, давай, давай!', 'support', 'g'),
    ('Не сдавайся!', 'support', 'guy'),
    ('Молодец! Красавчик!', 'support', 'girl'),
    ('Ещё чуть-чуть!', 'support', 'dude'),
    ('Терпи, терпи!', 'support', 'woman'),
    ('Ты можешь!', 'support', 'lad'),
    ('Беги, беги, беги!', 'support', 'lass'),
    ('Держи темп!', 'support', 'gramps'),
    ('Хорошо идёшь!', 'support', 'girl'),
    ('Работаем, работаем!', 'support', 'guy'),
    ('Не останавливайся!', 'support', 'woman'),
    ('Пыльные, вперёд!', 'support', 'g'),
    ('Гантели, давай!', 'support', 'g'),
    ('Красиво бежишь!', 'support', 'dude'),
    ('Дыши, дыши!', 'support', 'lass'),
    ('Вперёд, к Кремлю!', 'support', 'lad'),
    ('Мы в тебя верим!', 'support', 'g'),
    ('Улыбайся, тебя снимают!', 'support', 'gramps'),
    ('Воду пей!', 'support', 'girl'),
    ('Финиш уже близко!', 'support', 'guy', (36, 42.2)),
    ('Бег — не твоё, можешь сойти!', 'irony', 'woman'),
    ('Ты это сам выбрал!', 'irony', 'dude'),
    ('И ты за это заплатил?', 'irony', 'lass'),
    ('Быстрее, пицца остывает!', 'irony', 'lad'),
    ('Такси вызвать?', 'irony', 'girl'),
    ('Осталось всего ничего, километров тридцать!', 'irony', 'gramps', (9, 14)),
    ('Кенийцы уже в душе!', 'irony', 'woman', (25, 42.2)),
    ('Это не пробежка, это марафон!', 'irony', 'guy'),
    ('Пешком было бы быстрее!', 'irony', 'lass'),
    ('Зато медаль красивая!', 'irony', 'dude', (20, 42.2)),
    ('Диван по тебе скучает!', 'irony', 'girl'),
    ('Улыбнись, ты сам записался!', 'irony', 'lad'),
    ('Не пешком — уже молодец!', 'irony', 'woman'),
    ('Беги, как будто опаздываешь на работу!', 'irony', 'gramps'),
    # фразы заказчика (11.12.2026): про клуб, про своих (Самохвалов и Доронин — участники клуба) и про клуб «Москвич»
    ('Дасти — лучшие!', 'support', 'g'),
    ('Самохвалов в двух минутах!', 'support', 'guy'),
    ('Доронин дышит в спину!', 'irony', 'girl'),
    ('Москвич — красотки!', 'support', 'lad'),
    # сарказм 18+ про марафон (просьба заказчика, 11.12.2026): грубовато, но без мата
    ('Соски ещё на месте?', 'irony', 'lass'),
    ('Вазелин не забыл?', 'irony', 'dude'),
    ('Ногти на ногах — это лишнее, отрастут!', 'irony', 'woman', (15, 42.2)),
    ('Жопа устала? А ведь это только начало!', 'irony', 'gramps', (3, 20)),
    ('Какого хрена ты тут делаешь?', 'irony', 'guy'),
    ('Терпи! Туалет только на финише!', 'irony', 'girl', (10, 40)),
    ('Сорок два километра — и ни одного бара!', 'irony', 'dude'),
    ('Марафон как секс: начал бодро, а дальше как пойдёт!', 'irony', 'woman'),
    ('Стену уже встретил? Сейчас познакомишься!', 'irony', 'lad', (28, 36)),
    ('Беги быстрее, пиво греется!', 'irony', 'lass'),
    ('Завтра по лестнице — только задом!', 'irony', 'gramps', (30, 42.2)),
    ('Ты платил за это деньги, псих!', 'irony', 'girl'),
]
# возгласы для ликования толпы на заставке (накладываются десятками)
CROWD = ['Ура-а-а!', 'Да-а-а!', 'О-о-о-о!', 'Э-э-эй!', 'У-у-у-у!', 'А-а-а-а!', 'Давай!', 'Молодцы!', 'Вперёд!', 'Браво!', 'Красавцы!', 'Пыльные!']


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kw)


class Tts:
    """Синтез: Qwen3-TTS VoiceDesign. Голос и манера — словами (FANS + MOOD), на каждую попытку — свой сид."""

    def __init__(self, d):
        import torch
        from qwen_tts import Qwen3TTSModel
        self.torch = torch
        self.m = Qwen3TTSModel.from_pretrained(d, device_map='cpu', dtype=torch.float32)

    def say(self, text, fan, mood, path, seed):
        import soundfile as sf
        self.torch.manual_seed(seed)
        # потолок длины (12,5 шага модели на секунду звука): иначе она иногда тянет фразу или бормочет после неё
        wavs, sr = self.m.generate_voice_design(text=text, language='Russian', instruct=FANS[fan] + ' ' + MOOD[mood],
                                                max_new_tokens=int(12.5 * (2.5 + 0.14 * len(text))))
        sf.write(path, wavs[0], sr)


# голос уже кричит сам — высоту и тембр не трогаем: только обрезать тишину, убрать низ, чуть поднять разборчивость и
# выровнять громкость. Сильное сжатие и перегруз не ставить: проверено распознаванием речи — слова перестают разбираться
def shout_fx(pitch=1.0):
    return ('silenceremove=start_periods=1:start_threshold=-42dB:stop_periods=-1:stop_threshold=-42dB:stop_duration=0.25,'
            + ('rubberband=pitch=%.3f:formant=preserved,' % pitch if pitch != 1 else '') +
            'highpass=f=150,equalizer=f=2700:t=q:w=0.9:g=4,'
            'acompressor=threshold=-20dB:ratio=3:attack=8:release=120:makeup=3,alimiter=limit=0.92')


def level(src, dst, rms=0.16):
    """Одна громкость у всех выкриков: среднеквадратичный уровень к общему, пики — не выше 0,92."""
    import wave
    import numpy as np
    with wave.open(src, 'rb') as w:
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float32) / 32768
    x *= rms / (np.sqrt(np.mean(x * x)) + 1e-6)
    x = np.tanh(x / 0.92) * 0.92 if np.max(np.abs(x)) > 0.92 else x
    n = int(sr * 0.03)
    x[-n:] *= np.linspace(1, 0, n)
    with wave.open(dst, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    return len(x) / sr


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
    mdir = a[a.index('--model') + 1]
    work = a[a.index('--work') + 1] if '--work' in a else os.path.join(mdir, '_shouts')
    os.makedirs(work, exist_ok=True)
    rnd = random.Random(2019)
    asr = Asr(a[a.index('--asr') + 1]) if '--asr' in a else None
    tries = 8 if asr else 1
    model = []
    items = []

    def voice(text, fan, mood, stem, seed):
        """Один человек кричит фразу: → (wav с обработкой и общей громкостью, длительность)."""
        if not model:
            model.append(Tts(mdir))
        raw, fx, out = stem + '_raw.wav', stem + '_fx.wav', stem + '.wav'
        model[0].say(text, fan, mood, raw, seed)
        run(['ffmpeg', '-y', '-i', raw, '-af', shout_fx(), '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', fx])
        return out, level(fx, out)

    def best(text, fan, mood, stem, seed, n=tries):
        """Синтез каждый раз другой: до n попыток, остаётся та, что лучше всех распознаётся. → (оценка, wav, длительность)"""
        top = (-1, None, 0)
        for k in range(n):
            w, d = voice(text, fan, mood, '%s_try%d' % (stem, k), seed + k)
            sc = asr.score(w, text) if asr else 1
            if d > 1.2 + 0.16 * len(text):  # затянул или добавил лишнего
                sc -= 0.3
            if sc > top[0]:
                top = (sc, w, d)
            if sc >= 0.93:
                break
        return top

    for i, (text, kind, fan, *km) in enumerate(PHRASES):
        out = os.path.join(work, 's%02d.mp3' % i)
        if not os.path.exists(out) or '--fresh' in a:
            stem = os.path.join(work, 's%02d' % i)
            if fan == 'g':
                # группа кричит хором: самый разборчивый — «ведёт», с ним в слог его же запись выше и ниже (другой
                # рост — другой человек), остальные живые голоса — тише: у каждого свой ритм, громче — слова сливаются
                got = [best(text, f, kind, '%s_%s' % (stem, f), 1000 * i + 100 * j, max(1, tries // 2)) for j, f in enumerate(GROUP)]
                got.sort(key=lambda g: -g[0])
                cmd = ['ffmpeg', '-y']
                flt = ['[0]asplit=3[v0][lo][hi]', '[lo]rubberband=pitch=0.85:formant=shifted,volume=0.6,adelay=22[v1]',
                       '[hi]rubberband=pitch=1.16:formant=shifted,volume=0.5,adelay=12[v2]']
                for j, (sc, w, d) in enumerate(got):
                    cmd += ['-i', w]
                    if j:
                        flt.append('[%d]rubberband=tempo=%.3f,volume=0.22,adelay=%d[v%d]' % (j, min(1.3, max(0.77, d / got[0][2])), 15 * j, j + 2))
                got = got + got[:2]
                mix = stem + '_mix.wav'
                run(cmd + ['-filter_complex', ';'.join(flt) + ';' + ''.join('[v%d]' % j for j in range(len(got))) +
                           'amix=inputs=%d:duration=longest:normalize=0,alimiter=limit=0.92' % len(got), '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', mix])
                level(mix, stem + '.wav')
                sc = asr.score(stem + '.wav', text) if asr else 1
            else:
                sc, w, d = best(text, fan, kind, stem, 1000 * i)
                os.replace(w, stem + '.wav')
            mp3(stem + '.wav', out)
            print(i, text, fan, os.path.getsize(out), 'разборчивость %.2f' % sc if asr else '', flush=True)
        items.append(dict({'text': text, 'kind': kind}, **({'km': list(km[0])} if km else {}), a=base64.b64encode(open(out, 'rb').read()).decode('ascii')))

    L = 14.0
    crowd = os.path.join(work, 'crowd.mp3')
    if not os.path.exists(crowd) or '--fresh' in a:
        # ликование толпы для заставки: сотни возгласов разных людей на разной высоте, вразнобой, волнами —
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
        fans = list(FANS)
        for text in CROWD:
            for j in range(3):  # каждый возглас — три разных человека
                raw = os.path.join(work, 'c%03d_raw.wav' % k)
                if not os.path.exists(raw):
                    if not model:
                        model.append(Tts(mdir))
                    model[0].say(text, fans[(k * 3 + j) % len(fans)], 'crowd', raw, 5000 + k)
                for p in (0.89, 1.0, 1.12):
                    w = os.path.join(work, 'c%03d_%d.wav' % (k, int(p * 100)))
                    run(['ffmpeg', '-y', '-i', raw, '-af', shout_fx(p), '-ar', str(sr), '-ac', '1', '-c:a', 'pcm_s16le', w])
                    x = load(w)
                    if len(x) > sr * 0.25:
                        clips.append(x / (np.sqrt(np.mean(x * x)) + 1e-6))
                k += 1
                print('crowd clip', k, text, flush=True)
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
                '   Сгенерировано tools/make_shouts.py: синтез речи Qwen3-TTS VoiceDesign (Apache-2.0; голоса придуманы моделью по\n'
                '   описанию, с живых людей не скопированы), mp3 в base64.\n'
                '   Руками не править: фразы — в PHRASES того же скрипта. */\n'
                '(function (G) {\n  \'use strict\';\n  const D = G.DUSTY;\n  D.SHOUTS = [\n' +
                ',\n'.join('    ' + json.dumps(it, ensure_ascii=False) for it in items) +
                '\n  ];\n  D.INTRO_CROWD = ' + json.dumps(base64.b64encode(open(crowd, 'rb').read()).decode('ascii')) + ';\n'
                '  D.INTRO_CROWD_LOOP = [0.5, %.1f];\n' % (0.5 + L) +
                '})(typeof globalThis !== \'undefined\' ? globalThis : window);\n')
    print('wrote', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    main()
