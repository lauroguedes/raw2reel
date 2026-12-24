"""The cut, prepared for the split styles (paper, toy, footage, orbit, swarm): every frame framed the same way.

usage: clip.py [--face "cx,hairTop,chin"]
in : r2r/cut/cut.mp4, r2r/cut/cut.json (the joints)
out: r2r/media/clip/f/0000.jpg  the frame, mapped to 1280x720 with the face centre at x 680, hair top y 70, chin y 540
     r2r/media/clip/m/0000.webp you, cut out (Robust Video Matting: clean colours and soft hair, on any CPU)
     r2r/media/clip/s/0000.jpg  a small copy for film strips and grids
     r2r/media/clip/plate-N.jpg the room without you, one per take, so graphics can pass between you and the wall
     r2r/media/clip/clip.json   {n, fps, cuts, cut}
Speakers move between takes, so every piece of the cut is measured and framed on its own; that is why hard-coded layouts
fit any recording: phone or webcam, vertical or landscape. The camera must stand still. One process per piece.
"""
import argparse
import json
import os
import shutil
import warnings
from concurrent.futures import ProcessPoolExecutor, as_completed
from multiprocessing import get_context

import cv2
import numpy as np

from common import W, face_finder, fetch, frames_from, log, probe, read_json, rvm, write_json

TW, TH, CX, TOP, CHIN = 1280, 720, 680, 70, 540
SRC = W('cut', 'cut.mp4')
OUT = os.path.dirname(W('media', 'clip', 'x'))


def measure(parts, fps, size, matte):
    """(face centre x, hair top, hair-to-chin size) of every piece: face box, plus the hair top from the matte."""
    find, r = face_finder(*size), []
    for k, (i0, n) in enumerate(parts):
        for q in sorted({int(n * f) for f in (.1, .5, .85)}):
            im = next(frames_from(SRC, i0 + q, 1, fps, size))
            box = find(im)
            if box is None:
                continue
            x, y, w, h = box
            _, al, _ = matte(im, None, 3)
            col = al[:, int(max(0, x + w * .3)):int(x + w * .7)].mean(1)
            rows = np.where(col[:int(max(1, y + h * .5))] > 90)[0]
            r.append((k, x + w / 2, rows[0] if len(rows) else y - h * .25, y + h))
    if not r:
        raise SystemExit('no face found: run `r2r clip --face "cx,hairTop,chin"` with the numbers in pixels of r2r/cut/cut.mp4')
    r = np.array(r, float)
    span, every = np.median(r[:, 3] - r[:, 2]), np.median(r[:, 1:3], 0)
    return [(*(np.median(r[r[:, 0] == k][:, 1:3], 0) if (r[:, 0] == k).any() else every), span) for k in range(len(parts))]


def outside(M, size):
    """Soft 0..1 mask of what lies beyond the recording's edges in the 1280x720 frame, None when it covers everything."""
    inside = cv2.warpAffine(np.full((size[1], size[0]), 255, np.uint8), M, (TW, TH), flags=cv2.INTER_NEAREST)
    if inside.min() == 255:
        return None
    away = cv2.distanceTransform(255 - inside, cv2.DIST_L2, 3)
    return np.clip((away + 6) / 80, 0, 1)[:, :, None] * (cv2.dilate(255 - inside, np.ones((13, 13))) > 0)[:, :, None]


def beyond(f, edge):
    """A tightly framed recording ends before the picture does: mirror it and let it go soft, instead of a hard edge."""
    if edge is None:
        return f
    b = cv2.resize(cv2.GaussianBlur(cv2.resize(f, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), (0, 0), 6), (TW, TH), interpolation=cv2.INTER_LINEAR)
    return (f * (1 - edge) + b * edge).astype(np.uint8)


def headroom(f, y0):
    """Little or no room above the head: mirroring would hang the hair upside down, so the wall is continued upwards from
    its first rows, and behind the head from both sides of it."""
    if y0 < 1:
        return f
    y0 = min(int(np.ceil(y0)), TH - 20)
    row = f[y0 + 2:y0 + 12].astype(np.float32).mean(0)
    if TOP - y0 < 30:
        x = np.arange(TW)
        keep = np.abs(x - CX) > 270
        row = np.stack([np.interp(x, x[keep], row[keep, c]) for c in range(3)], 1)
    row = cv2.GaussianBlur(row[None], (0, 0), 9)
    a = np.clip((y0 + 10 - np.arange(y0 + 10)) / 10, 0, 1)[:, None, None]
    f[:y0 + 10] = (f[:y0 + 10] * (1 - a) + row * a).astype(np.uint8)
    return f


def piece(job):
    """One piece of the cut in its own process: frames, mattes, and samples of the room in source pixels."""
    (i0, n), (cx, top), k, fps, size, step, threads = job
    cv2.setNumThreads(1)
    matte = rvm(threads)
    M = np.float32([[k, 0, CX - cx * k], [0, k, TOP - top * k]])
    rec, room, s, edge = None, [], min(1, 1280 / size[0]), outside(M, size)
    for q, im in enumerate(frames_from(SRC, i0, n, fps, size)):
        i = i0 + q
        im2, m2 = (cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), np.float32([[1, 0, M[0, 2]], [0, 1, M[1, 2]]])) if k < .7 else (im, M)
        f = beyond(cv2.warpAffine(im2, m2, (TW, TH), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101), edge)
        f = headroom(f, M[1, 2])
        fg, al, rec = matte(f, rec, 1 if q else 4)
        cv2.imwrite(f'{OUT}/f/{i:04d}.jpg', f, [cv2.IMWRITE_JPEG_QUALITY, 95])
        cv2.imwrite(f'{OUT}/m/{i:04d}.webp', np.dstack([fg, al]), [cv2.IMWRITE_WEBP_QUALITY, 95])
        cv2.imwrite(f'{OUT}/s/{i:04d}.jpg', cv2.resize(f[:, CX - 405:CX + 405], (360, 320), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 90])
        if i % step == 0:
            away = cv2.dilate((al > 6).astype(np.uint8), np.ones((41, 41), np.uint8))
            back = cv2.warpAffine(away, cv2.invertAffineTransform(M), size, flags=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=1)
            room.append((cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_AREA), cv2.resize(back, None, fx=s, fy=s, interpolation=cv2.INTER_NEAREST).astype(bool)))
    return M, room


def fill(im, w):
    """Fill holes (weight 0) from their surroundings, coarse to fine."""
    if min(im.shape[:2]) <= 3:
        return im / np.maximum(w, 1e-6)[:, :, None]
    h, x = im.shape[:2]
    half = (max(1, x // 2), max(1, h // 2))
    up = cv2.resize(fill(cv2.resize(im, half, interpolation=cv2.INTER_AREA), cv2.resize(w, half, interpolation=cv2.INTER_AREA)), (x, h), interpolation=cv2.INTER_CUBIC)
    return im + up * (1 - np.clip(w, 0, 1))[:, :, None]


def empty_room(samples):
    """The median of everything that is not you; what you always cover is filled softly (it is only ever seen behind you)."""
    h, w = samples[0][0].shape[:2]
    med, hole = np.zeros((h, w, 3), np.float32), np.zeros((h, w), bool)
    for y in range(0, h, 60):
        F = np.stack([s[0][y:y + 60] for s in samples]).astype(np.float32)
        F[np.stack([s[1][y:y + 60] for s in samples])] = np.nan
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')
            q = np.nanmedian(F, axis=0)
        hole[y:y + 60] = np.isnan(q[:, :, 0])
        med[y:y + 60] = np.nan_to_num(q)
    k = (~hole).astype(np.float32)
    full = fill(med * k[:, :, None], k)
    m = cv2.GaussianBlur(cv2.dilate(hole.astype(np.uint8), np.ones((15, 15))).astype(np.float32), (0, 0), 8)[:, :, None]
    return (full * (1 - m) + cv2.GaussianBlur(full, (0, 0), 14) * m).clip(0, 255).astype(np.uint8), 1 - hole.mean()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--face', help='"cx,hairTop,chin" in pixels of the cut, only when the automatic measure is wrong')
    a = ap.parse_args()
    cut = read_json(W('cut', 'cut.json'))
    sw, sh, fps, total, _ = probe(SRC)
    fetch('rvm')
    marks = [0] + [i for i in (round(j * fps) for j in cut['joints']) if 2 < i < total - 2] + [total]
    marks = sorted(set(marks))
    parts = [(p, q - p) for p, q in zip(marks, marks[1:])]
    if a.face:
        cx, top, chin = map(float, a.face.split(','))
        face = [(cx, top, chin - top)] * len(parts)
    else:
        face = measure(parts, fps, (sw, sh), rvm(os.cpu_count() or 4))
    span, k = face[0][2], (CHIN - TOP) / face[0][2]
    # a tight recording (square avatar clips) doesn't reach the sides of the picture: come up to 12 % closer first
    side = min(min(cx, sw - cx) for cx, _, _ in face)
    k = min(max(k, 360 / side), k * 1.12)
    log(f'clip: hair to chin {span:.0f} px of {sw}x{sh}, scale {k:.2f}, {len(parts)} piece(s)')
    if k > 1.6:
        log('warning: the face is small in the recording; the picture will look soft')
    if side * k < 340 or max(TOP - top * k for _, top, _ in face) > 30 or min(sh - top for _, top, _ in face) * k < TH - TOP - 60:
        log('warning: the recording is framed very tightly; what lies beyond its edges is filled in: look at the stills')
    shutil.rmtree(OUT, ignore_errors=True)
    for d in 'fms':
        os.makedirs(f'{OUT}/{d}')
    cpus = os.cpu_count() or 4
    n = min(len(parts), cpus, 8)
    jobs = [(p, f[:2], k, fps, (sw, sh), max(1, total // 40), max(1, cpus // n)) for p, f in zip(parts, face)]
    order = sorted(range(len(jobs)), key=lambda i: -parts[i][1])   # the long pieces first: every core stays busy
    done, res, t = 0, [None] * len(jobs), __import__('time').time()
    with ProcessPoolExecutor(n, mp_context=get_context('spawn')) as ex:
        fut = {ex.submit(piece, jobs[i]): i for i in order}
        for f in as_completed(fut):
            i = fut[f]
            res[i] = f.result()
            done += parts[i][1]
            log(f'Robust Video Matting: {done}/{total} frames ({__import__("time").time() - t:.0f} s)')
    room, seen = empty_room([s for _, r in res for s in r])
    s = room.shape[1] / sw
    for j, (M, _) in enumerate(res):
        A = M.copy()
        A[:, :2] /= s
        cv2.imwrite(f'{OUT}/plate-{j}.jpg', cv2.warpAffine(room, A, (TW, TH), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), [cv2.IMWRITE_JPEG_QUALITY, 95])
    write_json(f'{OUT}/clip.json', {'n': total, 'fps': fps, 'cuts': [p[0] for p in parts], 'cut': cut['duration'], 'room_seen': round(float(seen), 2)}, indent=None)
    log(f'clip: {total} frames at {fps:g} fps, {100 * seen:.0f} % of the empty room seen -> r2r/media/clip/')


if __name__ == '__main__':
    main()
