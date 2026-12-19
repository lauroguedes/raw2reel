"""Beat grid with librosa: when every beat of the music lands, so cuts and pops can land on them.

usage: beats.py [--src r2r/audio/music.wav] [--offset 0]
-> r2r/analysis/beats.json {bpm, beats: [seconds on the music's clock], downbeats: [every 4th beat from the strongest]}
The engine snaps layout changes to the nearest beat (within a quarter of a beat) and the mix starts the music with
the film, so music time = film time.
"""
import argparse

import numpy as np

from common import W, log, write_json

ap = argparse.ArgumentParser()
ap.add_argument('--src', default=W('audio', 'music.wav'))
a = ap.parse_args()

import librosa
y, sr = librosa.load(a.src, sr=22050, mono=True)
onset = librosa.onset.onset_strength(y=y, sr=sr)
tempo, frames = librosa.beat.beat_track(onset_envelope=onset, sr=sr, units='frames')
bpm = float(np.atleast_1d(tempo)[0])
beats = librosa.frames_to_time(frames, sr=sr)
if len(beats) < 8:
    raise SystemExit('librosa found too few beats: use a track with a steady pulse')
# downbeats: the phase (0..3) whose beats carry the most onset energy
strength = onset[np.minimum(frames, len(onset) - 1)]
phase = int(np.argmax([strength[k::4].mean() for k in range(4)]))
write_json(W('analysis', 'beats.json'), {'bpm': round(bpm, 2), 'beats': [round(float(b), 3) for b in beats],
                                          'downbeats': [round(float(b), 3) for b in beats[phase::4]]}, indent=None)
log(f'librosa: {bpm:.1f} BPM, {len(beats)} beats ({beats[0]:.2f}-{beats[-1]:.2f} s) -> r2r/analysis/beats.json')
