"""Person matte: you, cut out of every frame of the cut, stable from frame to frame.

usage: matte.py [--engine auto|sam2|rvm] [--src r2r/cut/cut.mp4] [--out r2r/media/matte] [--sam small|base_plus|large] [--chunk 200] [--head-only]
-> r2r/media/matte/m00000.png ...  your matte as the alpha channel (RGB black), one per frame of the cut. The engine
   cuts you out of the frame with it, to draw you over text ("text behind me") and over a replaced background.
-> r2r/analysis/head.json  the top of your head in every frame (from the matte), so text-behind sits right on it.
   --head-only recomputes it from existing mattes.
Two engines. rvm: Robust Video Matting on the CPU, ~0.25 s a frame, nothing but onnxruntime (the light setup).
sam2: SAM 2.1 on a GPU, the firmer mask when other people or busy backgrounds are in shot. auto = sam2 when it is
installed and there is a GPU, else rvm.
SAM 2: the prompt is a BEN2 cut-out of the first frame (the largest subject); SAM 2 then tracks it through the clip, in
chunks seeded with the previous chunk's last mask, so memory stays flat on long takes. Edges are SAM 2's mask
probability refined by a guided filter on the frame (hair, soft edges). Runs in half precision on Apple GPUs and
bfloat16 on CUDA (3x faster than float32, same masks); post-processing and PNG writes overlap with the GPU.
"""
import argparse
import contextlib
import os
import shutil
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np

from common import TMP, W, device, guided_filter, log, probe, read_frames, read_json, write_json

MODELS = {   # Hugging Face repo, pinned commit, checkpoint, config inside the sam2 package
    'small': ('facebook/sam2.1-hiera-small', 'ee5bba1d82bb8749febdf90f45e84b687142ba03', 'sam2.1_hiera_small.pt', 'configs/sam2.1/sam2.1_hiera_s.yaml'),
    'base_plus': ('facebook/sam2.1-hiera-base-plus', 'b7320756a13354e7530a63935656d35b2f91a290', 'sam2.1_hiera_base_plus.pt', 'configs/sam2.1/sam2.1_hiera_b+.yaml'),
    'large': ('facebook/sam2.1-hiera-large', '665f8e2ad61cf5f53d65644ff27c8ee525124610', 'sam2.1_hiera_large.pt', 'configs/sam2.1/sam2.1_hiera_l.yaml'),
}

ap = argparse.ArgumentParser()
ap.add_argument('--engine', default='auto', choices=['auto', 'sam2', 'rvm'])
ap.add_argument('--src', default=W('cut', 'cut.mp4'))
ap.add_argument('--out', default=os.path.dirname(W('media', 'matte', 'x')))
ap.add_argument('--sam', default='small', choices=list(MODELS), help='SAM 2.1 size: small is fast and enough for one person')
ap.add_argument('--chunk', type=int, default=200)
ap.add_argument('--edge', default='3,6,1e-4', help='soft edge: logit gain, guided-filter radius px, eps')
ap.add_argument('--fp32', action='store_true', help='full precision (slower; only if the half-precision matte looks wrong)')
ap.add_argument('--head-only', action='store_true', help='only recompute analysis/head.json from the existing mattes')
a = ap.parse_args()

FACE = (read_json(W('analysis', 'face.json'), {}) or {}).get('smooth') or []


def head_top(idx, m8):
    """The silhouette's top row above the face (source px), -1 if none: where your head ends."""
    x0, x1 = 0, m8.shape[1]
    if idx < len(FACE):
        cx, _, fs = FACE[idx]
        x0, x1 = int(max(0, cx - fs * 0.45)), int(min(m8.shape[1], cx + fs * 0.45 + 1))
    rows = np.flatnonzero(m8[:, x0:x1].max(axis=1) > 127)
    return int(rows[0]) if rows.size else -1


def save_heads(tops):
    write_json(W('analysis', 'head.json'), {'top': tops})
    ok = [t for t in tops if t >= 0]
    if ok:
        log(f'head: top of the head at {min(ok)}-{max(ok)} px in {len(ok)}/{len(tops)} frames -> r2r/analysis/head.json')


if a.head_only:
    names = sorted(f for f in os.listdir(a.out) if f.endswith('.png'))
    if not names:
        raise SystemExit('no mattes yet: run `r2r matte`')
    with ThreadPoolExecutor(max_workers=8) as ex:
        save_heads(list(ex.map(lambda k: head_top(k, cv2.imread(os.path.join(a.out, names[k]), cv2.IMREAD_UNCHANGED)[..., 3]), range(len(names)))))
    raise SystemExit(0)

def pick_engine():
    if a.engine != 'auto':
        return a.engine
    try:
        import sam2  # noqa: F401
        import torch
        return 'sam2' if torch.backends.mps.is_available() or torch.cuda.is_available() else 'rvm'
    except Exception:
        return 'rvm'


if pick_engine() == 'rvm':
    from common import rvm
    total, matte, rec, tops, areas = probe(a.src)[3], rvm(os.cpu_count() or 4), None, [], []
    os.makedirs(a.out, exist_ok=True)
    for f in os.listdir(a.out):
        if f.endswith('.png'):
            os.remove(os.path.join(a.out, f))
    t0 = time.time()
    for i, fr in enumerate(read_frames(a.src)):
        _, al, rec = matte(fr, rec, 1 if i else 4)
        z = np.zeros_like(al)
        cv2.imwrite(os.path.join(a.out, f'm{i:05d}.png'), np.dstack([z, z, z, al]), [cv2.IMWRITE_PNG_COMPRESSION, 1])
        tops.append(head_top(i, al))
        areas.append(float((al > 127).mean()))
        if (i + 1) % 200 == 0:
            log(f'Robust Video Matting: {i + 1}/{total} frames ({(time.time() - t0) / (i + 1):.2f} s/frame)')
    log(f'Robust Video Matting: {len(tops)} frames in {time.time() - t0:.0f} s, subject {100 * min(areas):.0f}-{100 * max(areas):.0f}% of the frame -> {os.path.relpath(a.out)}/')
    save_heads(tops)
    raise SystemExit(0)

import torch
from PIL import Image


def first_mask(frame):
    from ben import load as ben_load, cutout
    m = ben_load()
    al = np.array(cutout(m, Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))).getchannel('A'))
    del m
    mk = (al > 127).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(mk)
    if n > 1:
        mk = (lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
    log(f'prompt: BEN2 cut-out of the first frame ({100 * mk.mean():.1f}% of the frame)')
    return mk > 0


total = probe(a.src)[3]
frames = read_frames(a.src)
first = next(frames)
seed0 = first_mask(first)   # BEN2 runs and is freed before SAM 2 loads (on MPS, a BEN2 pass after init_state broke tracking)
if torch.backends.mps.is_available():
    torch.mps.empty_cache()
from huggingface_hub import hf_hub_download
from sam2.build_sam import build_sam2_video_predictor
repo, rev, ck, cfg = MODELS[a.sam]
dev = device()
pred = build_sam2_video_predictor(cfg, hf_hub_download(repo, ck, revision=rev), device=dev)
if a.fp32 or dev.type == 'cpu':
    amp = contextlib.nullcontext()
else:
    amp = torch.autocast(dev.type, dtype=torch.float16 if dev.type == 'mps' else torch.bfloat16)
os.makedirs(a.out, exist_ok=True)
for f in os.listdir(a.out):
    if f.endswith('.png'):
        os.remove(os.path.join(a.out, f))
work = tempfile.mkdtemp(prefix='matte-', dir=TMP)
gain, rad, eps = map(float, a.edge.split(','))


def finish(idx, frame, lg):
    """Soft edge on the frame, then the matte as a PNG alpha channel. Runs in a worker thread (OpenCV drops the GIL)."""
    g = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    al = np.clip(guided_filter(g, 0.5 + 0.5 * np.tanh(lg * gain / 2), r=int(rad), eps=eps), 0, 1)
    m8 = (al * 255 + .5).astype(np.uint8)
    z = np.zeros_like(m8)
    cv2.imwrite(os.path.join(a.out, f'm{idx:05d}.png'), np.dstack([z, z, z, m8]), [cv2.IMWRITE_PNG_COMPRESSION, 1])
    return float((m8 > 127).mean()), head_top(idx, m8)


seed, done, carry, futures = None, 0, None, []
t0 = time.time()
pool = ThreadPoolExecutor(max_workers=4)
try:
    while True:
        for f in os.listdir(work):
            os.remove(os.path.join(work, f))
        batch = [carry] if carry is not None else [first]
        for fr in frames:
            batch.append(fr)
            if len(batch) >= a.chunk:
                break
        if carry is not None and len(batch) <= 1:
            break
        for i, fr in enumerate(batch):
            cv2.imwrite(os.path.join(work, f'{i:05d}.jpg'), fr, [cv2.IMWRITE_JPEG_QUALITY, 95])
        with torch.inference_mode(), amp:
            st = pred.init_state(video_path=work, offload_video_to_cpu=True, offload_state_to_cpu=dev.type == 'cuda')
            pred.add_new_mask(st, frame_idx=0, obj_id=1, mask=seed0 if seed is None else seed)
            for fi, _, logits in pred.propagate_in_video(st):
                if carry is not None and fi == 0:
                    continue   # written by the previous chunk
                lg = logits[0, 0].float().cpu().numpy()
                if fi == len(batch) - 1:
                    seed = lg > 0
                futures.append(pool.submit(finish, done, batch[fi], lg))
                done += 1
            pred.reset_state(st)
        carry = batch[-1]
        log(f'SAM 2.1 {a.sam}: {done}/{total} frames ({(time.time() - t0) / max(1, done):.2f} s/frame)')
        if len(batch) < a.chunk:
            break
    res = [f.result() for f in futures]
    area = np.array([r[0] for r in res])
finally:
    pool.shutdown(wait=True)
    shutil.rmtree(work, ignore_errors=True)
log(f'SAM 2.1 {a.sam}: {done} frames in {time.time() - t0:.0f} s, subject {100 * area.min():.0f}-{100 * area.max():.0f}% of the frame -> {os.path.relpath(a.out)}/')
save_heads([r[1] for r in res])
if area.max() - area.min() > 0.35:
    log('warning: the matte area swings a lot; check r2r/review stills (another person or object may have been picked up)')
