"""Shared helpers for the raw2reel Python steps.

Every step runs with the raw2reel virtualenv (created by `r2r setup` in $R2R_HOME, default ~/.raw2reel)
and reads/writes the project's work folder ($R2R_WORK, default ./r2r). Models are cached in $R2R_HOME,
never in the project.
"""
import glob
import hashlib
import json
import os
import subprocess
import sys
import urllib.request

HOME = os.path.expanduser(os.environ.get('R2R_HOME', '~/.raw2reel'))
MODELS = os.path.join(HOME, 'models')
WORK = os.path.abspath(os.environ.get('R2R_WORK', 'r2r'))
# scratch files go in the project's work folder, never in $R2R_HOME: agents that sandbox their commands
# (Codex and others) can only write inside the project, and $R2R_HOME stays read-only after setup
TMP = os.path.join(WORK, 'tmp')
os.makedirs(TMP, exist_ok=True)
try:
    os.makedirs(MODELS, exist_ok=True)
except OSError:
    pass

# Files fetched by URL are pinned by sha256. Hugging Face models are pinned by commit in the step that uses them.
FILES = {
    'yunet': ('https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx',
              '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4'),
}


def W(*parts):
    """Path inside the work folder (created on demand)."""
    p = os.path.join(WORK, *parts)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    return p


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def die(msg, code=1):
    log(f'error: {msg}')
    sys.exit(code)


def read_json(path, default=None):
    if not os.path.exists(path):
        if default is not None:
            return default
        die(f'missing {os.path.relpath(path)}')
    with open(path) as f:
        return json.load(f)


def write_json(path, obj, indent=1):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(obj, f, indent=indent, ensure_ascii=False)
    os.replace(tmp, path)


def brief():
    """The project brief written at intake (r2r/brief.json), {} when absent."""
    return read_json(W('brief.json'), {})


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def fetch(key):
    url, digest = FILES[key]
    dst = os.path.join(MODELS, os.path.basename(url))
    if not os.path.exists(dst):
        log(f'downloading {os.path.basename(url)}')
        tmp = dst + '.part'
        urllib.request.urlretrieve(url, tmp)
        os.replace(tmp, dst)
    got = sha256(dst)
    if got != digest:
        os.remove(dst)
        die(f'{key}: sha256 mismatch ({got}), file removed')
    return dst


def device():
    import torch
    if os.environ.get('R2R_DEVICE'):
        return torch.device(os.environ['R2R_DEVICE'])
    if torch.backends.mps.is_available():
        return torch.device('mps')
    if torch.cuda.is_available():
        return torch.device('cuda')
    return torch.device('cpu')


def probe(video):
    """(width, height, fps, frame count, duration) of a video's first stream, via ffprobe."""
    j = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'v:0', '-count_packets',
        '-show_entries', 'stream=width,height,r_frame_rate,nb_read_packets:format=duration', '-of', 'json', video]))
    s = j['streams'][0]
    n, d = map(float, s['r_frame_rate'].split('/'))
    return int(s['width']), int(s['height']), n / d, int(s['nb_read_packets']), float(j['format']['duration'])


def env_key(name):
    """An API key from the environment or the project's .env file (never printed)."""
    if os.environ.get(name):
        return os.environ[name]
    for f in ('.env', os.path.join(WORK, '..', '.env')):
        if os.path.exists(f):
            for line in open(f):
                line = line.strip()
                if line.startswith(name + '='):
                    return line.split('=', 1)[1].strip().strip('"\'')
    return None


def is_video(p):
    return os.path.splitext(p)[1].lower() in ('.mp4', '.mov', '.webm', '.mkv', '.m4v')


def frame_files(d):
    fs = sorted(glob.glob(os.path.join(d, '*.jpg')) + glob.glob(os.path.join(d, '*.png')))
    if not fs:
        die(f'no frames in {d}')
    return fs


def read_frames(src, vf=None):
    """Yield BGR frames from a video (ffmpeg pipe, optional -vf filter)."""
    import numpy as np
    w, h, _, _, _ = probe(src)
    if vf:
        import cv2
        one = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', src, '-vf', vf, '-frames:v', '1',
                                       '-f', 'image2pipe', '-vcodec', 'png', '-'])
        h, w = cv2.imdecode(np.frombuffer(one, np.uint8), cv2.IMREAD_COLOR).shape[:2]
    cmd = ['ffmpeg', '-v', 'error', '-i', src] + (['-vf', vf] if vf else []) + ['-f', 'rawvideo', '-pix_fmt', 'bgr24', '-']
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    n = w * h * 3
    while True:
        b = p.stdout.read(n)
        if len(b) < n:
            break
        yield np.frombuffer(b, np.uint8).reshape(h, w, 3)
    p.wait()


def guided_filter(I, p, r=8, eps=1e-3):
    """Edge-aware refinement (He et al.): soft mask p (0..1) guided by the gray image I (0..1)."""
    import cv2
    box = lambda x: cv2.boxFilter(x, -1, (2 * r + 1, 2 * r + 1))
    mI, mp = box(I), box(p)
    a = (box(I * p) - mI * mp) / (box(I * I) - mI * mI + eps)
    b = mp - a * mI
    return box(a) * I + box(b)


def norm_word(s):
    return ''.join(ch for ch in s.lower() if ch.isalnum())
