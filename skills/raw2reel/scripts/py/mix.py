"""Final mix: your voice, the music ducked under it, the sound effects on the engine's cues, loudness for social.

usage: mix.py --format vertical [--music-db -17] [--duck 9] [--sfx-db -9] [--lufs -14] [--name video]
in : r2r/renders/silent-<format>.mp4, r2r/audio/cues-<format>.json (from `render`), r2r/cut/cut.mp4 (the voice),
     r2r/audio/music.wav, r2r/audio/sfx/*.wav
out: out/<name>-<format>.mp4   H.264 picture as rendered, AAC 192k, -14 LUFS integrated, -1 dBTP
The voice starts after the cover. The music runs from frame 0, sits --music-db under the voice's level and ducks a
further --duck dB while you speak, then rings out with the end card.
"""
import argparse
import json
import os
import re
import subprocess

import numpy as np

from common import WORK, W, brief, log, read_json

ap = argparse.ArgumentParser()
ap.add_argument('--format', default='vertical')
ap.add_argument('--music-db', type=float, help='default -17, split styles -10')
ap.add_argument('--duck', type=float, default=9)
ap.add_argument('--sfx-db', type=float, default=-9)
ap.add_argument('--lufs', type=float, default=-14)
ap.add_argument('--name')
a = ap.parse_args()

SR = 48000
silent = W('renders', f'silent-{a.format}.mp4')
C = read_json(W('audio', f'cues-{a.format}.json'))
if not os.path.exists(silent):
    raise SystemExit(f'render {a.format} first')
split = bool(C.get('style'))
if a.music_db is None:
    a.music_db = -10 if split else -17   # short films with little talk-free time: the bed has to be heard on the cover
dur, cover = float(C['duration']), float(C.get('cover', 0))
N = int(dur * SR)


def load(path, ch=1, filters=None):
    cmd = ['ffmpeg', '-v', 'error', '-i', path] + (['-af', filters] if filters else []) + ['-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-']
    y = np.frombuffer(subprocess.check_output(cmd), np.float32).astype(np.float64)
    return y.reshape(-1, ch) if ch > 1 else y


db = lambda x: 10 ** (x / 20)
# voice: high-pass, gentle compression, placed after the cover
v = load(W('cut', 'cut.mp4'), 1, 'highpass=f=75,acompressor=threshold=-22dB:ratio=3:attack=8:release=160:makeup=3')
voice = np.zeros(N)
i0 = int(cover * SR)
voice[i0:i0 + len(v)] = v[:max(0, N - i0)]
rms_v = np.sqrt(np.mean(v[np.abs(v) > 1e-4] ** 2)) if np.any(np.abs(v) > 1e-4) else 0.1
# ducking envelope from the voice (40 ms attack, 350 ms release)
hop = int(0.01 * SR)
fr = np.sqrt(np.convolve(voice ** 2, np.ones(hop * 3) / (hop * 3), 'same'))[::hop]
on = (fr > rms_v * 0.25).astype(float)
envl, g = np.zeros_like(on), 0.0
for k, x in enumerate(on):
    g += (x - g) * (0.25 if x > g else 0.03)
    envl[k] = g
duck = np.interp(np.arange(N) / hop, np.arange(len(envl)), envl)
# music: from frame 0, level relative to the voice, ducked while speaking, fade at the end
mus = np.zeros((N, 2))
mf = W('audio', 'music.wav')
if os.path.exists(mf):
    m = load(mf, 2)[:N]
    rms_m = np.sqrt(np.mean(m ** 2)) + 1e-9
    m = m * (rms_v / rms_m) * db(a.music_db)
    mus[:len(m)] = m
    mus *= (1 - (1 - db(-a.duck)) * duck)[:, None]
    fo = int(1.2 * SR)
    mus[-fo:] *= np.linspace(1, 0, fo)[:, None]
    # a split-style clock that stops holds the music with it: cut out (paper, footage) or pushed under water (the others)
    if C.get('holds'):
        under = np.zeros_like(mus)
        if C.get('hold') == 'under':
            f = np.fft.rfftfreq(N, 1 / SR)
            for ch in range(2):
                under[:, ch] = np.fft.irfft(np.fft.rfft(mus[:, ch]) / (1 + (f / 380) ** 4), N)
        k = np.zeros(N)
        for h0, h1 in C['holds']:
            i0h, i1h = int(h0 * SR), min(N, int(h1 * SR))
            k[i0h:i1h] = 1
        k = np.convolve(k, np.ones(960) / 960, 'same')[:, None]   # 20 ms edges
        mus = mus * (1 - k) + under * k
else:
    log('no r2r/audio/music.wav: mixing without music')
# sound effects on the cues; a whoosh peaks on its cue, everything else starts on it
sfx = np.zeros((N, 2))
PEAK = {'whoosh': 0.22, 'riser': 0.95}
LOOPS = {'ticking', 'projector', 'keys', 'belt'}   # repeated to the cue's length
bank = {}
for c in C['cues']:
    kind = c['type']
    f = W('audio', 'sfx', f'{kind}.wav')
    if not os.path.exists(f):
        continue
    if kind not in bank:
        bank[kind] = load(f, 1)
    y = bank[kind] * rms_v * 4 * db(a.sfx_db) * float(c.get('gain', 1))
    if c.get('len'):
        want = int(c['len'] * SR)
        y = (np.tile(y, want // len(y) + 1) if kind in LOOPS else y)[:want].copy()
        fi, fo_ = min(len(y) // 2, 480), min(len(y) // 2, 1440)
        y[:fi] *= np.linspace(0, 1, fi)
        y[-fo_:] *= np.linspace(1, 0, fo_)
    i = int((c['t'] - PEAK.get(kind, 0)) * SR)
    if i < 0:
        y, i = y[-i:], 0
    y = y[:max(0, N - i)]
    pan = float(c.get('pan', 0))
    sfx[i:i + len(y), 0] += y * np.sqrt(0.5 * (1 - pan))
    sfx[i:i + len(y), 1] += y * np.sqrt(0.5 * (1 + pan))
if C.get('style'):   # the split styles place many small sounds: they step back while you speak
    sfx *= (1 - .45 * duck)[:, None]
mixd = voice[:, None] * np.array([0.7071, 0.7071]) + mus + sfx
pk = np.abs(mixd).max()
if pk > 0.98:
    mixd *= 0.98 / pk
wav = W('audio', f'mix-{a.format}.wav')
import soundfile as sf
sf.write(wav, mixd.astype(np.float32), SR, subtype='FLOAT')

# loudness: two-pass loudnorm to the target; asks for -1.5 dBTP so the AAC encode lands under -1
meas = subprocess.run(['ffmpeg', '-hide_banner', '-i', wav, '-af', f'loudnorm=I={a.lufs}:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
                      capture_output=True, text=True).stderr
j = json.loads(re.findall(r'\{[^{}]+\}', meas)[-1])
ln = (f"loudnorm=I={a.lufs}:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}"
      f":measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true,aresample=48000")
name = a.name or brief().get('slug') or 'video'
outdir = os.path.join(os.path.dirname(WORK), 'out')
os.makedirs(outdir, exist_ok=True)
dst = os.path.join(outdir, f'{name}-{a.format}.mp4')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', silent, '-i', wav, '-map', '0:v:0', '-map', '1:a:0', '-af', ln,
                '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', dst], check=True)
chk = subprocess.run(['ffmpeg', '-hide_banner', '-i', dst, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
I = re.findall(r'I:\s+(-?[\d.]+) LUFS', chk)
P = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', chk)
log(f'mix {a.format}: {dur:.2f} s, {len(C["cues"])} cues, {I[-1] if I else "?"} LUFS, true peak {P[-1] if P else "?"} dBTP -> {dst}')
