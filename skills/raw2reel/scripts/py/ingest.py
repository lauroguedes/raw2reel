"""Ingest the raw recording: one clean, constant-frame-rate working copy plus the audio for transcription.

usage: ingest.py <video> [<video2> ...] [--start s] [--dur s] [--max 1920] [--fps 30]
-> r2r/source/source.mp4   H.264 CRF 16, at most --max px on the long side, constant frame rate (at most --fps),
                           rotation applied, audio AAC 48 kHz mono
   r2r/source/audio.wav    16 kHz mono PCM for the speech-to-text step
   r2r/source/probe.json   what came in and what was made
Several videos (e.g. part 1 and part 2 of a recording) are joined in the order given; the later ones are scaled and
padded to the first one's frame. --start / --dur take a window of a single recording (handy for a quick test).
"""
import argparse
import os
import subprocess
import tempfile

from common import TMP, W, die, log, probe, write_json

ap = argparse.ArgumentParser()
ap.add_argument('videos', nargs='+')
ap.add_argument('--start', type=float, default=0)
ap.add_argument('--dur', type=float)
ap.add_argument('--max', type=int, default=1920, help='longest side in px')
ap.add_argument('--fps', type=float, default=30, help='frame-rate ceiling')
a = ap.parse_args()

for v in a.videos:
    if not os.path.exists(v):
        die(f'no such file: {v}')
if len(a.videos) > 1 and (a.start or a.dur):
    die('--start / --dur work on a single video')
w, h, fps, n, dur = probe(a.videos[0])
fps_out = round(fps) if fps <= a.fps + 0.5 else a.fps
scale = min(1.0, a.max / max(w, h))
TW, TH = int(w * scale) // 2 * 2, int(h * scale) // 2 * 2
src = W('source', 'source.mp4')
ENC = ['-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-pix_fmt', 'yuv420p',
       '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '1']


def norm(video, out, win=()):
    vw, vh, vfps, _, vdur = probe(video)
    log(f'ingest: {os.path.basename(video)} {vw}x{vh} {vfps:.2f} fps {vdur:.1f} s -> {TW}x{TH} {fps_out} fps')
    vf = (f'fps={fps_out},scale={TW}:{TH}:force_original_aspect_ratio=decrease:flags=lanczos,'
          f'pad={TW}:{TH}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1')
    # a clip without sound gets silence, so the join keeps the picture and the voice in step
    has_audio = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', video],
                               capture_output=True, text=True).stdout.strip() != ''
    inputs = list(win) + ['-i', video] + ([] if has_audio else ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono'])
    maps = ['-map', '0:v:0', '-map', '0:a:0' if has_audio else '1:a:0'] + ([] if has_audio else ['-shortest'])
    subprocess.run(['ffmpeg', '-v', 'error', '-y'] + inputs + maps + ['-vf', vf] + ENC + ['-movflags', '+faststart', out], check=True)


if len(a.videos) == 1:
    win = (['-ss', str(a.start)] if a.start else []) + (['-t', str(a.dur)] if a.dur else [])
    norm(a.videos[0], src, win)
else:
    with tempfile.TemporaryDirectory(dir=TMP) as td:
        parts = []
        for k, v in enumerate(a.videos):
            p = os.path.join(td, f'part{k:02d}.mp4')
            norm(v, p)
            parts.append(p)
        lst = os.path.join(td, 'list.txt')
        with open(lst, 'w') as f:
            f.writelines(f"file '{p}'\n" for p in parts)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', src], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le',
                W('source', 'audio.wav')], check=True)
w2, h2, f2, n2, d2 = probe(src)
write_json(W('source', 'probe.json'), {
    'inputs': [os.path.abspath(v) for v in a.videos], 'input_size': [w, h], 'input_fps': round(fps, 3),
    'window': [a.start, a.dur], 'size': [w2, h2], 'fps': f2, 'frames': n2, 'duration': round(d2, 3)})
log(f'-> r2r/source/source.mp4 {w2}x{h2} {f2:g} fps {d2:.2f} s, r2r/source/audio.wav')
