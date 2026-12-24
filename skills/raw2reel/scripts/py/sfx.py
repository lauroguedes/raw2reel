"""Sound effects for the engine's cues: synthesized in code, or found in your own sound folder with CLAP.

usage: sfx.py [--library ~/sounds] [--min 0.45] [--style orbit]
-> r2r/audio/sfx/<kind>.wav for kind in whoosh, pop, tick, hit, type, riser, and the split styles' own set (rustle,
   ticking, polaroid, projector, servo...) when the brief picks one of those styles (48 kHz mono)
Without --library every sound is synthesized (no samples, no licences). With --library, CLAP (LAION's audio-text
model) embeds every short sound in the folder and each kind takes the file that best matches its description, when
the match clears --min; the rest stay synthesized. Needs `r2r setup --with clap` for the CLAP model.
"""
import argparse
import glob
import hashlib
import json
import os
import subprocess

import numpy as np

from common import HOME, W, brief, device, log

SR = 48000
KINDS = {   # what each cue sounds like, the CLAP description used to search a library
    'whoosh': 'fast airy whoosh transition swipe',
    'pop': 'soft bubbly pop user interface',
    'tick': 'short crisp click tick',
    'hit': 'deep cinematic impact boom hit',
    'type': 'keyboard typing clicks',
    'riser': 'short rising swell riser',
}
STYLE_KINDS = {   # the split styles' own sounds
    'rustle': 'a sheet of thick paper sliding and landing on a desk',
    'ticking': 'mechanical stopwatch ticking fast',
    'polaroid': 'instant camera shutter click and motor ejecting the print',
    'projector': 'small film projector running, steady flutter',
    'servo': 'small toy robot servo motor moving once',
    'brake': 'tape machine stopping abruptly',
    'burst': 'camera taking a rapid burst of photos',
    'thunk': 'soft solid plastic thunk, small object placed on a table',
    'keys': 'fast typing on a mechanical keyboard',
    'belt': 'small conveyor belt running, soft and low',
    'sweep': 'soft low airy whoosh passing behind',
    'chime': 'single soft glass chime',
    'iris': 'camera iris blades closing, metallic flick',
    'laser': 'soft scanning laser hum sweeping down',
    'grains': 'tiny glass grains flowing and settling',
    'bloom': 'deep soft energy bloom swelling',
    'sub': 'short deep sub bass drop',
}
ap = argparse.ArgumentParser()
ap.add_argument('--library')
ap.add_argument('--min', type=float, default=0.45)
ap.add_argument('--style')
a = ap.parse_args()
if brief().get('style', 'classic') != 'classic' or a.style not in (None, 'classic'):
    KINDS.update(STYLE_KINDS)
rng = np.random.default_rng(3)
t_ = lambda n: np.arange(n) / SR


def band(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    X[(f < lo) | (f > hi)] = 0
    return np.fft.irfft(X, len(x))


def synth(kind):
    if kind == 'whoosh':     # noise through a sweeping band, swelling to a peak at 0.22 s
        n = int(0.5 * SR); t = t_(n); x = rng.standard_normal(n); out = np.zeros(n); seg = 1024
        for i in range(0, n, seg // 2):
            c = 500 + 2800 * np.sin(np.pi * min(1, i / n)) ** 2
            w = np.hanning(min(seg, n - i)); out[i:i + len(w)] += band(x[i:i + len(w)] * w, c * 0.6, c * 1.6)
        e = np.where(t < 0.22, (t / 0.22) ** 2, np.exp(-(t - 0.22) / 0.08))
        return out * e
    if kind == 'pop':
        n = int(0.16 * SR); t = t_(n)
        f = 320 + 520 * np.exp(-t / 0.012)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.035) + 0.3 * band(rng.standard_normal(n), 2000, 8000) * np.exp(-t / 0.004)
    if kind == 'tick':
        n = int(0.06 * SR); t = t_(n)
        return np.sin(2 * np.pi * 2300 * t) * np.exp(-t / 0.008) + 0.5 * band(rng.standard_normal(n), 3000, 12000) * np.exp(-t / 0.002)
    if kind == 'hit':
        n = int(1.4 * SR); t = t_(n)
        f = 38 + 70 * np.exp(-t / 0.06)
        boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.45)
        crack = band(rng.standard_normal(n), 100, 3000) * np.exp(-t / 0.05)
        return boom + 0.4 * crack
    if kind == 'type':      # 0.5 s of key clicks
        n = int(0.5 * SR); out = np.zeros(n); i = 0
        while i < n - 400:
            k = int(SR * 0.002); click = band(rng.standard_normal(k * 4), 1800, 7000)[:k * 4] * np.exp(-t_(k * 4) / 0.003)
            out[i:i + len(click)] += click * rng.uniform(0.5, 1.0)
            i += int(SR * rng.uniform(0.045, 0.09))
        return out
    if kind == 'riser':
        n = int(1.0 * SR); t = t_(n)
        f = 200 * (6 ** (t / t[-1]))
        return (0.4 * np.sin(2 * np.pi * np.cumsum(f) / SR) + band(rng.standard_normal(n), 800, 9000)) * (t / t[-1]) ** 2
    return foley(kind)


def click(ms, lo, hi, tone=0):
    n = int(SR * ms / 1000 * 5)
    t = t_(n)
    y = band(rng.standard_normal(n), lo, hi) * np.exp(-t / (ms / 1000))
    y /= np.abs(y).max() + 1e-9
    return y + (0.7 * np.sin(2 * np.pi * tone * t) * np.exp(-t / (ms / 1000)) if tone else 0)


def put(out, at, y, g=1.0):
    i = int(at * SR)
    y = y[:max(0, len(out) - i)]
    out[i:i + len(y)] += y * g


def moving(n, centre, width=1.5, seg=1024):
    """Noise through a band that moves: centre(p) in Hz for p in 0..1."""
    out, x = np.zeros(n + seg), rng.standard_normal(n + seg)
    for i in range(0, n, seg // 2):
        c = centre(i / n)
        out[i:i + seg] += band(x[i:i + seg] * np.hanning(seg), c / width, c * width)
    return out[:n]


def foley(kind):
    """The split styles' sounds. ticking, projector, keys and belt are loops."""
    dur = {'rustle': .45, 'ticking': 2.0, 'polaroid': 1.1, 'projector': 2.0, 'servo': .5, 'brake': .4, 'burst': 1.0, 'thunk': .25, 'keys': 2.0,
           'belt': 2.0, 'sweep': .8, 'chime': 1.4, 'iris': .3, 'laser': 1.2, 'grains': 1.0, 'bloom': 1.4, 'sub': .32}[kind]
    n = int(dur * SR)
    t, out, p = t_(n), np.zeros(n), np.linspace(0, 1, n)
    if kind == 'rustle':       # dry slide, then the sheet lands
        rough = np.repeat(rng.uniform(.3, 1, n // 480 + 1), 480)[:n]
        out += .5 * moving(n, lambda q: 2500 + 3000 * q) * rough * np.exp(-((t - .1) / .06) ** 2)
        put(out, .19, click(9, 300, 5000), 1.0)
        put(out, .20, click(30, 900, 6000), .3)
    elif kind == 'ticking':    # 10 ticks a second, tick and tock
        for k in range(20):
            put(out, k * .1, click(2.2, 3500, 12000, 3100 if k % 2 else 2500), 1 if k % 2 else .8)
    elif kind == 'polaroid':
        put(out, 0, click(5, 900, 9000, 700)); put(out, .055, click(4, 1500, 9000), .7)
        m = (t > .16) & (t < 1.0)
        env = np.where(m, np.minimum(1, np.minimum((t - .16) / .05, (1.0 - t) / .08)), 0)
        out += env * (.16 * np.sign(np.sin(2 * np.pi * 118 * t)) * (1 + .3 * np.sin(2 * np.pi * 23 * t)) + .15 * moving(n, lambda q: 2600)) * .8
        out = np.where(t > .16, band(out, 250, 6000), out)
    elif kind == 'projector':  # 24 flutters a second: whole number of them, so it loops
        for k in range(48):
            put(out, k / 24, click(5, 500, 5200), .6 + .4 * ((k * 7) % 3 == 0))
        out += .05 * band(rng.standard_normal(n), 100, 900)
    elif kind == 'servo':
        f = 520 + 420 * np.sin(np.pi * p) + 25 * np.sin(2 * np.pi * 31 * t)
        ph = 2 * np.pi * np.cumsum(f) / SR
        out = (np.sin(ph) + .4 * np.sin(2 * ph) + .2 * np.sin(3 * ph)) * np.sin(np.pi * p) ** .6 * .5 + .1 * moving(n, lambda q: 3000) * np.sin(np.pi * p)
        put(out, dur - .06, click(4, 800, 6000), .5)
    elif kind == 'brake':      # pitch falls to nothing
        f = 420 * (1 - p) ** 1.7 + 20
        ph = 2 * np.pi * np.cumsum(f) / SR
        out = (np.sin(ph) + .5 * np.sin(2.01 * ph) + .3 * np.sin(3.02 * ph)) * (1 - p) ** .5
    elif kind == 'burst':
        for k in range(10):
            put(out, k * .085, click(4, 1000, 9000, 900), .8); put(out, k * .085 + .03, click(3, 2000, 10000), .45)
    elif kind == 'thunk':
        out = np.sin(2 * np.pi * np.cumsum(150 + 120 * np.exp(-t / .01)) / SR) * np.exp(-t / .045) + .35 * band(rng.standard_normal(n), 300, 2500) * np.exp(-t / .012)
    elif kind == 'keys':
        i = 0.0
        while i < dur - .08:
            put(out, i, click(3, 1500, 7000), rng.uniform(.5, 1)); put(out, i + .035, click(2, 2500, 8000), .25)
            i += rng.uniform(.07, .14)
    elif kind == 'belt':
        rum = band(rng.standard_normal(n), 60, 420)
        out = rum / (np.abs(rum).max() + 1e-9) * (.8 + .2 * np.sin(2 * np.pi * 6 * t))
        for k in range(12):
            put(out, k / 6, click(6, 400, 2200), .18)
    elif kind == 'sweep':
        out = moving(n, lambda q: 260 + 900 * np.sin(np.pi * q) ** 2, 1.8, 2048) * np.sin(np.pi * p ** .7) ** 2
    elif kind == 'chime':
        for f, g, d in ((1318.5, 1, .5), (2637, .45, .32), (3955, .22, .2), (1975.5, .35, .42)):
            out += g * np.sin(2 * np.pi * f * t) * np.exp(-t / d)
        out *= np.minimum(1, t / .004)
    elif kind == 'iris':
        for k in range(5):
            put(out, k * .022, click(2.5, 2500, 12000, 4200 - k * 350), .5 + k * .12)
        put(out, .12, click(8, 600, 5000), .8)
    elif kind == 'laser':
        f = 900 * (.35 ** p)
        out = (np.sin(2 * np.pi * np.cumsum(f) / SR) * .5 + .3 * np.sin(2 * np.pi * np.cumsum(f * 1.51) / SR)) * (1 + .35 * np.sin(2 * np.pi * 47 * t)) * np.sin(np.pi * p) ** .8 + .1 * moving(n, lambda q: 4200 - 2500 * q) * np.sin(np.pi * p)
    elif kind == 'grains':
        for at in np.sort(rng.beta(1.6, 3.2, 420)) * (dur - .03):
            put(out, at, click(rng.uniform(.6, 1.6), 3500, 14000, rng.uniform(3500, 8500)), rng.uniform(.08, .5))
    elif kind == 'bloom':
        env = np.where(t < .35, (t / .35) ** 1.5, np.exp(-(t - .35) / .4))
        for f in (55, 82.5, 110, 165):
            out += np.sin(2 * np.pi * f * t + f) * env / (1 + f / 90)
        out += .12 * moving(n, lambda q: 500 + 700 * np.sin(np.pi * q)) * env
    elif kind == 'sub':
        out = np.sin(2 * np.pi * np.cumsum(45 + 75 * np.exp(-t * 22)) / SR) * np.exp(-t * 10)
    else:
        raise ValueError(kind)
    return out


def write(kind, y):
    import soundfile as sf
    y = np.asarray(y, np.float64)
    y = y / (np.abs(y).max() + 1e-9) * 0.9
    sf.write(W('audio', 'sfx', f'{kind}.wav'), y.astype(np.float32), SR, subtype='PCM_16')


chosen = {}
if a.library:
    files = [f for e in ('wav', 'mp3', 'aif', 'aiff', 'flac', 'ogg', 'm4a') for f in glob.glob(os.path.join(os.path.expanduser(a.library), '**', f'*.{e}'), recursive=True)]
    if not files:
        raise SystemExit(f'no sounds in {a.library}')
    import torch
    import librosa
    from transformers import ClapModel, ClapProcessor
    CLAP, REV = 'laion/larger_clap_general', 'ada0c23a36c4e8582805bb38fec3905903f18b41'
    dev = device()
    model = ClapModel.from_pretrained(CLAP, revision=REV).to(dev).eval()
    proc = ClapProcessor.from_pretrained(CLAP, revision=REV)
    cache_f = os.path.join(HOME, 'clap-cache.json')
    cache = json.load(open(cache_f)) if os.path.exists(cache_f) else {}
    nz = lambda v: v / (np.linalg.norm(v) + 1e-9)
    embs = []
    for f in files:
        st = os.stat(f)
        key = hashlib.sha1(f'{f}:{st.st_size}:{st.st_mtime}'.encode()).hexdigest()
        if key not in cache:
            y, _ = librosa.load(f, sr=SR, mono=True, duration=10)
            if len(y) < SR * 0.05:
                continue
            try:
                inp = proc(audio=[y], sampling_rate=SR, return_tensors='pt')
            except TypeError:
                inp = proc(audios=[y], sampling_rate=SR, return_tensors='pt')
            inp = {k: v.to(dev) for k, v in inp.items() if k in ('input_features', 'is_longer')}
            with torch.inference_mode():
                cache[key] = nz(model.get_audio_features(**inp).float().cpu().numpy()[0]).tolist()
        embs.append((f, np.array(cache[key])))
    json.dump(cache, open(cache_f, 'w'))
    t = proc(text=list(KINDS.values()), return_tensors='pt', padding=True)
    with torch.inference_mode():
        te = model.get_text_features(**{k: v.to(dev) for k, v in t.items()}).float().cpu().numpy()
    for (kind, desc), q in zip(KINDS.items(), te):
        q = nz(q)
        f, score = max(((f, float(e @ q)) for f, e in embs), key=lambda x: x[1])
        if score >= a.min:
            chosen[kind] = (f, score)
made = []
for kind in KINDS:
    if kind in chosen:
        f, score = chosen[kind]
        raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', f, '-t', '2.5', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'])
        y = np.frombuffer(raw, np.float32).copy()
        fade = min(len(y), int(0.08 * SR)); y[-fade:] *= np.linspace(1, 0, fade)
        write(kind, y)
        log(f'sfx {kind:6s} <- {os.path.basename(f)} (CLAP {score:.2f})')
    else:
        write(kind, synth(kind))
        made.append(kind)
if made:
    log(f'sfx synthesized: {", ".join(made)}')
