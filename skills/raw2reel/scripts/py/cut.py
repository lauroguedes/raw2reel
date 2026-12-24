"""Rough cut: play the kept takes back to back, pauses removed, and remap every word to the cut's clock.

usage: cut.py [--lead 0.08] [--pre 0.08] [--post 0.14] [--maxgap 0.45] [--dry]
in : r2r/source/source.mp4, r2r/transcript/words.json, r2r/edl.json, "fixes" in r2r/brief.json
out: r2r/cut/cut.mp4        the edit (same size and frame rate as the source, audio 48 kHz mono)
     r2r/cut/cut.json       pieces (source in/out -> cut time), joints, duration
     r2r/cut/words.json     the spoken words on the cut's clock, glossary fixes applied: what the captions show
     r2r/cut/transcript.md  numbered words of the cut, the anchors the storyboard uses (w12 = word 12)
A piece never reaches into a word that is not part of it. A pause longer than --maxgap inside a kept span is cut out.
"""
import argparse
import json
import re
import subprocess

from common import W, brief, log, probe, read_json, write_json

ap = argparse.ArgumentParser()
ap.add_argument('--pre', type=float, default=0.08)
ap.add_argument('--lead', type=float, help='the same before the very first word only: another first frame (the cover)')
ap.add_argument('--post', type=float, default=0.14)
ap.add_argument('--maxgap', type=float, default=0.45)
ap.add_argument('--dry', action='store_true')
a = ap.parse_args()

T = read_json(W('transcript', 'words.json'))
words, P = T['words'], {p['id']: p for p in T['phrases']}
E = read_json(W('edl.json'))
order = [p['id'] for p in T['phrases']]
drop = set(E.get('drop_words', []))
pause = float(E.get('pause', 0.1))
end_tail = E.get('tail')   # seconds of picture kept after the very last word (a split-style film finishes on it)


def expand(item):
    if isinstance(item, list):
        return list(range(int(item[0]), int(item[1]) + 1))
    if isinstance(item, str) and '-' in item and item.count('P') == 2:
        a_, b_ = item.split('-')
        ids = order[order.index(a_.strip()):order.index(b_.strip()) + 1]
        return [i for pid in ids for i in range(P[pid]['from'], P[pid]['to'] + 1)]
    if isinstance(item, str) and item in P:
        return list(range(P[item]['from'], P[item]['to'] + 1))
    if isinstance(item, (int, float)):
        return [int(item)]
    raise SystemExit(f'edl.json: cannot read keep item {item!r} (use "P3", "P3-P5" or [first, last])')


src_end = probe(W('source', 'source.mp4'))[4]
runs = []
for item in E['keep']:
    idx = [i for i in expand(item) if 0 <= i < len(words) and i not in drop]
    run = []
    for i in idx:
        if run and (i != run[-1] + 1 or words[i]['s'] - words[run[-1]]['e'] > a.maxgap):
            runs.append(run)
            run = []
        run.append(i)
    if run:
        runs.append(run)
if not runs:
    raise SystemExit('edl.json keeps nothing')

pieces, t = [], 0.0
for k, run in enumerate(runs):
    s, e = words[run[0]]['s'], words[run[-1]]['e']
    inside = set(run)
    before = [x['e'] for x in words if x['i'] not in inside and x['e'] <= s + 1e-3]
    after = [x['s'] for x in words if x['i'] not in inside and x['s'] >= e - 1e-3]
    nxt = runs[k + 1][0] if k + 1 < len(runs) else None
    tail = a.post + (pause if nxt is None or nxt != run[-1] + 1 else max(0, pause - 0.1))   # inside one take only what "pause" asks beyond the default
    if nxt is None and end_tail is not None:
        tail = float(end_tail)
    a2 = max(s - (a.lead if a.lead is not None and not pieces else a.pre), (max(before) + 0.03) if before else 0.0)
    if pieces and pieces[-1]['in'] < a2 < pieces[-1]['out']:   # neighbours in the take: no frame twice
        a2 = pieces[-1]['out']
    b2 = min(e + tail, (min(after) - 0.03) if after else e + tail, src_end)
    if b2 - a2 < 0.08:
        continue
    pieces.append({'in': round(a2, 3), 'out': round(b2, 3), 'at': round(t, 3), 'words': run})
    t += b2 - a2
dur = round(t, 3)

# glossary fixes, word by word ("Santu": "SAM 2") or across words ("Eleven Labs": "ElevenLabs")
fixes = brief().get('fixes', {})
cw = []
for p in pieces:
    for i in p['words']:
        x = words[i]
        cw.append({'w': x['w'], 's': round(p['at'] + x['s'] - p['in'], 3), 'e': round(p['at'] + x['e'] - p['in'], 3), 'src': i})
core = lambda w: re.sub(r'^[^\w]+|[^\w]+$', '', w, flags=re.U).lower()
for key, val in sorted(fixes.items(), key=lambda kv: -len(kv[0].split())):
    parts = [core(k) for k in key.split()]
    n, j = len(parts), 0
    while j + n <= len(cw):
        if [core(cw[j + m]['w']) for m in range(n)] == parts:
            lead = re.match(r'^[^\w]*', cw[j]['w'], flags=re.U).group(0)
            trail = re.search(r'[^\w]*$', cw[j + n - 1]['w'], flags=re.U).group(0)
            cw[j] = dict(cw[j], w=lead + val + trail, e=cw[j + n - 1]['e'])
            del cw[j + 1:j + n]
        j += 1
for i, x in enumerate(cw):
    x['i'] = i

joints = [p['at'] for p in pieces[1:]]
src = W('source', 'source.mp4')
_, _, fps, _, _ = probe(src)
write_json(W('cut', 'cut.json'), {'duration': dur, 'fps': fps, 'pieces': pieces, 'joints': joints})
write_json(W('cut', 'words.json'), {'duration': dur, 'words': cw})
fmt = lambda s: f'{s:6.2f}'
lines = [f'# Cut transcript: {len(cw)} words, {dur:.2f} s, {len(pieces)} pieces', '',
         'Anchor storyboard events to these word numbers: "w12" = when word 12 starts, "w12e" = when it ends.',
         'A line starts at every joint (a cut between two takes).', '']
cur, start = [], None
for x in cw:
    if cur and (x['s'] in joints or re.search(r'[.?!]$', cur[-1]['w'])):
        lines.append(f'{fmt(start)}s  ' + ' '.join(f'[{y["i"]}]{y["w"]}' for y in cur))
        cur = []
    if not cur:
        start = x['s']
    cur.append(x)
if cur:
    lines.append(f'{fmt(start)}s  ' + ' '.join(f'[{y["i"]}]{y["w"]}' for y in cur))
open(W('cut', 'transcript.md'), 'w').write('\n'.join(lines) + '\n')
log(f'cut: {len(pieces)} pieces, {dur:.2f} s (from {words[-1]["e"]:.1f} s of raw speech) -> r2r/cut/transcript.md')
if a.dry:
    raise SystemExit(0)

F = 0.006
parts, labels = [], ''
for i, p in enumerate(pieces):
    d = p['out'] - p['in']
    parts.append(f"[0:v]trim=start={p['in']}:end={p['out']},setpts=PTS-STARTPTS[v{i}];"
                 f"[0:a]atrim=start={p['in']}:end={p['out']},asetpts=PTS-STARTPTS,aresample=48000,"
                 f"afade=t=in:d={F},afade=t=out:st={max(0, d - F):.4f}:d={F}[a{i}];")
    labels += f'[v{i}][a{i}]'
fc = ''.join(parts) + f'{labels}concat=n={len(pieces)}:v=1:a=1[vc][ac];[vc]fps={fps:g}[v]'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-filter_complex', fc, '-map', '[v]', '-map', '[ac]',
                '-c:v', 'libx264', '-crf', '14', '-preset', 'medium', '-pix_fmt', 'yuv420p',
                '-c:a', 'aac', '-b:a', '192k', '-ac', '1', '-movflags', '+faststart', W('cut', 'cut.mp4')], check=True)
w, h, f2, n, d2 = probe(W('cut', 'cut.mp4'))
log(f'-> r2r/cut/cut.mp4 {w}x{h} {f2:g} fps {n} frames {d2:.2f} s')
