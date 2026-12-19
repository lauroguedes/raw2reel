"""Sound effects for the engine's cues: synthesized in code, or found in your own sound folder with CLAP.

usage: sfx.py [--library ~/sounds] [--min 0.45]
-> r2r/audio/sfx/<kind>.wav for kind in whoosh, pop, tick, hit, type, riser (48 kHz mono)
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

from common import HOME, W, device, log

SR = 48000
KINDS = {   # what each cue sounds like, the CLAP description used to search a library
    'whoosh': 'fast airy whoosh transition swipe',
    'pop': 'soft bubbly pop user interface',
    'tick': 'short crisp click tick',
    'hit': 'deep cinematic impact boom hit',
    'type': 'keyboard typing clicks',
    'riser': 'short rising swell riser',
}
ap = argparse.ArgumentParser()
ap.add_argument('--library')
ap.add_argument('--min', type=float, default=0.45)
a = ap.parse_args()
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
    raise ValueError(kind)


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
        log(f'sfx {kind:6s} synthesized')
