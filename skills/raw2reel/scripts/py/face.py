"""Face tracking with YuNet (OpenCV FaceDetectorYN): where the face is in every frame of the cut.

usage: face.py [--src r2r/cut/cut.mp4] [--out r2r/analysis/face.json] [--score 0.6] [--sigma 2]
-> {W, H, fps, n, detected, smooth: [[cx, cy, size], ...]} one row per frame, in source pixels.
The engine frames the presenter on this track (split screen, zooms, picture-in-picture), so a zoom stays on the face
instead of the frame centre. Frames without a face are filled from their neighbours, then lightly smoothed
(5-frame median, gaussian sigma in frames; YuNet barely jitters).
"""
import argparse

import cv2
import numpy as np

from common import W, fetch, log, probe, read_frames, write_json

ap = argparse.ArgumentParser()
ap.add_argument('--src', default=W('cut', 'cut.mp4'))
ap.add_argument('--out', default=W('analysis', 'face.json'))
ap.add_argument('--score', type=float, default=0.6)
ap.add_argument('--sigma', type=float, default=2.0)
a = ap.parse_args()

det, raw, prev = None, [], None
w = h = 0
for fr in read_frames(a.src):
    h, w = fr.shape[:2]
    if det is None:
        det = cv2.FaceDetectorYN.create(fetch('yunet'), '', (w, h), a.score, 0.3, 5000)
    _, faces = det.detect(fr)
    if faces is None or not len(faces):
        raw.append(None)
        continue
    # the presenter = the face nearest the previous one (the largest at the start)
    f = (min(faces, key=lambda r: (r[0] + r[2] / 2 - prev[0]) ** 2 + (r[1] + r[3] / 2 - prev[1]) ** 2)
         if prev else max(faces, key=lambda r: r[2] * r[3]))
    prev = (f[0] + f[2] / 2, f[1] + f[3] / 2)
    raw.append([float(f[0] + f[2] / 2), float(f[1] + f[3] / 2), float(f[2])])

idx = [i for i, r in enumerate(raw) if r]
if not idx:
    raise SystemExit('YuNet found no face: raw2reel needs a talking-head recording')
arr = np.array([raw[i] for i in idx], float)
full = np.array([np.interp(range(len(raw)), idx, arr[:, k]) for k in range(3)]).T
if a.sigma > 0 and len(full) > 5:
    from numpy.lib.stride_tricks import sliding_window_view
    med = np.median(sliding_window_view(np.pad(full, ((2, 2), (0, 0)), mode='edge'), 5, axis=0), axis=2)
    R = int(3 * a.sigma) + 1
    k = np.exp(-0.5 * (np.arange(-R, R + 1) / a.sigma) ** 2)
    k /= k.sum()
    full = np.array([np.convolve(np.pad(med[:, c], R, mode='edge'), k, 'valid') for c in range(3)]).T
fps = probe(a.src)[2]
write_json(a.out, {'W': w, 'H': h, 'fps': fps, 'n': len(raw), 'detected': len(idx),
                   'smooth': [[round(v, 1) for v in r] for r in full.tolist()]}, indent=None)
log(f'YuNet: face in {len(idx)}/{len(raw)} frames, size {full[:, 2].min():.0f}-{full[:, 2].max():.0f} px -> r2r/analysis/face.json')
