"""Music bed: your own track, or one synthesized in code (no samples, no licences, same result every run).

usage: music.py [--file track.mp3] [--mood driving|chill|tension] [--bpm 112] [--dur seconds] [--seed 7]
-> r2r/audio/music.wav (48 kHz stereo)
--file converts your track; otherwise a bed is synthesized: kick, clap, hats, bass and pad chords (plus an arpeggio
for "driving"), a sidechain pump under every kick, an 8-bar arc with fills, and a ring-out at the end.
--dur defaults to the cut's length plus the cover and the end card (it is trimmed and faded in the mix anyway).
Run `beats` afterwards: librosa reads the beat grid off whatever music.wav is.
"""
import argparse
import math
import os
import subprocess

import numpy as np

from common import W, brief, log, read_json

ap = argparse.ArgumentParser()
ap.add_argument('--file')
ap.add_argument('--mood', choices=['driving', 'chill', 'tension'])
ap.add_argument('--bpm', type=float)
ap.add_argument('--dur', type=float)
ap.add_argument('--seed', type=int, default=7)
a = ap.parse_args()

out = W('audio', 'music.wav')
B = brief()
M = B.get('music') if isinstance(B.get('music'), dict) else {'file': B.get('music')} if B.get('music') else {}
src = a.file or M.get('file')   # brief: "music": {"file": "track.mp3"} or {"mood": "chill", "bpm": 96}
if src:
    if not os.path.exists(src):
        raise SystemExit(f'no such file: {src}')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', out], check=True)
    log(f'music: {os.path.basename(src)} -> r2r/audio/music.wav (run `beats` next)')
    raise SystemExit(0)

SR = 48000
mood = a.mood or M.get('mood') or 'driving'
if mood not in ('driving', 'chill', 'tension'):
    log(f'music: unknown mood "{mood}", using driving')
    mood = 'driving'
bpm = a.bpm or M.get('bpm') or {'driving': 112, 'chill': 90, 'tension': 100}[mood]
dur = a.dur
if not dur:
    cut = read_json(W('cut', 'cut.json'), {'duration': 60})
    dur = cut['duration'] + 6
spb = 60 / bpm
bar = 4 * spb
nbars = int(math.ceil(dur / bar)) + 1
N = int((nbars * bar + 3) * SR)
L = np.zeros(N)
R = np.zeros(N)
rng = np.random.default_rng(a.seed)
t_ = lambda n: np.arange(n) / SR


def add(sig, at, pan=0.0, gain=1.0):
    i = int(at * SR)
    if i >= N:
        return
    s = sig[:N - i] * gain
    L[i:i + len(s)] += s * math.sqrt(0.5 * (1 - pan))
    R[i:i + len(s)] += s * math.sqrt(0.5 * (1 + pan))


def kick():
    n = int(0.45 * SR); t = t_(n)
    f = 45 + 105 * np.exp(-t / 0.035)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t / 0.16) + 0.15 * np.sin(ph * 2) * np.exp(-t / 0.03)


def noise_burst(dur_, decay, lo, hi):
    n = int(dur_ * SR); x = rng.standard_normal(n)
    X = np.fft.rfft(x); fr = np.fft.rfftfreq(n, 1 / SR)
    X[(fr < lo) | (fr > hi)] = 0
    return np.fft.irfft(X, n) * np.exp(-t_(n) / decay)


def clap():
    s = noise_burst(0.3, 0.07, 900, 6000)
    for d in (0.011, 0.022):   # the three hands of a clap
        k = int(d * SR); s[k:] += 0.6 * s[:-k]
    n = len(s); s += 0.4 * np.sin(2 * np.pi * 190 * t_(n)) * np.exp(-t_(n) / 0.05)
    return s / np.abs(s).max()


def hat(open_=False):
    s = noise_burst(0.35 if open_ else 0.06, 0.12 if open_ else 0.018, 7000, 16000)
    return s / np.abs(s).max()


def saw(freq, n, detune=0.0):
    t = t_(n); out = 0
    for d in (-detune, 0, detune) if detune else (0,):
        ph = (freq * (1 + d) * t) % 1.0
        out = out + (2 * ph - 1)
    return out / (3 if detune else 1)


def lowpass(x, cutoff):
    X = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (fr / cutoff) ** 4)
    return np.fft.irfft(X, len(x))


def env(n, a_, r_):
    t = t_(n); e = np.minimum(1, t / max(a_, 1e-4))
    rel = max(0, n - int(r_ * SR))
    e[rel:] *= np.linspace(1, 0, n - rel)
    return e


midi = lambda m: 440 * 2 ** ((m - 69) / 12)
# A minor: Am F C G (i VI III VII); chill: Am7 Fmaj7 Cmaj7 G6 voicing; tension: Am Am F E
PROG = {'driving': [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
        'chill': [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 64]],
        'tension': [[57, 60, 64], [57, 60, 64], [53, 57, 60], [52, 56, 59]]}[mood]
K, CL, HC, HO = kick(), clap(), hat(), hat(True)
kicks = []
for b in range(nbars):
    t0 = b * bar
    chord = PROG[b % 4]
    sec = b % 8
    intro = b < 2 and dur > 26   # a short film has no time for a build-up
    last = b == nbars - 1
    # drums
    for beat in range(4):
        tb = t0 + beat * spb
        if mood == 'driving' or beat in (0, 2) or (mood == 'tension' and beat == 3):
            if not (intro and beat % 2) and not last:
                add(K, tb, 0, 0.9); kicks.append(tb)
        if beat in (1, 3) and not intro and not last:
            add(CL, tb, 0.05, 0.32 if mood != 'chill' else 0.22)
        for h in (0, 0.5):
            if not intro and not last:
                add(HO if (h and beat == 3 and sec % 2) else HC, tb + h * spb, -0.3, 0.13 if h else 0.07)
    if sec == 7 and not last:   # fill: 16th claps into the next section
        for k in range(4):
            add(CL, t0 + 3 * spb + k * spb / 4, 0.1, 0.12 + 0.04 * k)
    # bass: 8ths on the root, an octave jump at the end of the bar
    root = chord[0] - 24
    for k in range(8):
        if intro or last:
            break
        n = int(spb / 2 * SR * 0.92)
        note = root + (12 if k == 7 else 0)
        s = lowpass(saw(midi(note), n, 0.003), 420) * env(n, 0.005, 0.05)
        add(s, t0 + k * spb / 2, 0, 0.28)
    # pad chords, whole bar, darker in the intro
    n = int(bar * SR * (2.5 if last else 1.02))
    pad = sum(saw(midi(m), n, 0.004) for m in chord) / len(chord)
    pad = lowpass(pad, 900 if not intro else 500) * env(n, 0.25, 0.6 if not last else 2.0)
    add(pad, t0, -0.2, 0.16); add(pad, t0 + 0.012, 0.2, 0.16)
    # arpeggio (driving only), 16ths over the chord, quiet
    if mood == 'driving' and not intro and not last:
        notes = chord + [chord[1] + 12]
        for k in range(16):
            n = int(spb / 4 * SR)
            m = notes[[0, 1, 2, 3, 2, 1, 2, 3][k % 8]] + 12
            s = lowpass(saw(midi(m), n), 2600) * np.exp(-t_(n) / 0.07)
            add(s, t0 + k * spb / 4, 0.35 if k % 2 else -0.35, 0.05)
# sidechain pump: the bed dips under every kick (drums stay as they are, it is a mix-level trick)
pump = np.ones(N)
for tk in kicks:
    i = int(tk * SR); n = min(int(0.28 * SR), N - i)
    pump[i:i + n] = np.minimum(pump[i:i + n], 1 - 0.45 * np.exp(-t_(n) / 0.09))
# room: a short exponential-noise reverb on everything
ir_n = int(0.9 * SR)
ir = rng.standard_normal(ir_n) * np.exp(-t_(ir_n) / 0.25)
ir /= np.sqrt((ir ** 2).sum())


def verb(x):
    m = len(x) + ir_n - 1; f = 1 << (m - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, f) * np.fft.rfft(ir, f), f)[:len(x)]


L2, R2 = L * pump, R * pump
L2 += 0.18 * verb(L2); R2 += 0.18 * verb(R2)
st = np.stack([L2, R2], 1)
st /= np.abs(st).max() / 0.89
end = int(min(N, (nbars * bar + 2.5) * SR))
st = st[:end]
fade = int(1.5 * SR)
st[-fade:] *= np.linspace(1, 0, fade)[:, None]
import soundfile as sf
sf.write(out, st.astype(np.float32), SR, subtype='PCM_16')
log(f'music: synthesized {mood} bed, {bpm:g} BPM, {nbars} bars ({len(st) / SR:.1f} s) -> r2r/audio/music.wav')
