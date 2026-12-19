"""Sticker: one frame of you cut out with BEN2, a white die-cut border and a soft shadow, ready to pop onto a panel.

usage: sticker.py --at <seconds on the cut's clock> [--name sticker] [--border 14]
-> r2r/media/<name>.png (RGBA, trimmed to the subject)
"""
import argparse
import subprocess

import cv2
import numpy as np
from PIL import Image

from common import W, log
from ben import load, cutout

ap = argparse.ArgumentParser()
ap.add_argument('--at', type=float, required=True)
ap.add_argument('--name', default='sticker')
ap.add_argument('--border', type=int, default=14)
a = ap.parse_args()

png = subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', str(a.at), '-i', W('cut', 'cut.mp4'), '-frames:v', '1',
                               '-f', 'image2pipe', '-vcodec', 'png', '-'])
im = Image.open(__import__('io').BytesIO(png)).convert('RGB')
rgba = np.array(cutout(load(), im))
al = rgba[:, :, 3]
n, lab, st, _ = cv2.connectedComponentsWithStats((al > 127).astype(np.uint8))
if n > 1:   # keep the largest subject
    keep = (lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA])))
    al = np.where(cv2.dilate(keep.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0, al, 0).astype(np.uint8)
b = a.border
if (al[-3:, :] > 127).any():   # the frame cuts the body: round the bust off above the edge, like a die-cut sticker
    H0, W0 = al.shape
    ys, xs = np.where(al > 127)
    x0, x1, top = max(0, xs.min() - 2 * b), min(W0 - 1, xs.max() + 2 * b), max(0, ys.min() - 2 * b)
    cut = H0 - 1 - 3 * b
    r = int(0.2 * (x1 - x0))
    shape = np.zeros_like(al)
    cv2.rectangle(shape, (x0, top), (x1, cut - r), 255, -1)
    cv2.rectangle(shape, (x0 + r, cut - r), (x1 - r, cut), 255, -1)
    cv2.circle(shape, (x0 + r, cut - r), r, 255, -1)
    cv2.circle(shape, (x1 - r, cut - r), r, 255, -1)
    al = np.minimum(al, cv2.GaussianBlur(shape, (5, 5), 0))
pad = b * 2
al = np.pad(al, pad)
rgb = np.pad(rgba[:, :, :3], ((pad, pad), (pad, pad), (0, 0)))
k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * b + 1, 2 * b + 1))
outline = cv2.GaussianBlur(cv2.dilate(al, k), (3, 3), 0)
out = np.zeros((*al.shape, 4), np.uint8)
out[:, :, :3] = 255
out[:, :, 3] = outline
f = al.astype(np.float32)[:, :, None] / 255
out[:, :, :3] = (rgb * f + 255 * (1 - f)).astype(np.uint8)
ys, xs = np.where(outline > 8)
out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
dst = W('media', f'{a.name}.png')
Image.fromarray(out).save(dst)
log(f'BEN2 sticker from {a.at:.2f} s: {out.shape[1]}x{out.shape[0]} -> r2r/media/{a.name}.png')
