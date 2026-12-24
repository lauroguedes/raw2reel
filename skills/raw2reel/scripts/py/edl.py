"""Propose an edit decision list from the take sheet: the agent reviews and corrects it before `cut`.

usage: edl.py [--out r2r/edl.json] [--force]
Keeps every phrase except earlier takes of a line that is said again later and phrases that are only fillers;
inside kept phrases it drops fillers (um, uh, er...) and cut-off words ("mo--"). The result is a starting point:
read r2r/transcript/raw.md, then fix r2r/edl.json by hand (see SKILL.md, step 3 "Edit").
edl.json: {"keep": ["P1", "P3-P5", [40, 52]], "drop_words": [17], "pause": 0.1}
  keep       phrase ids, phrase ranges or [first, last] word numbers, played in this order
  drop_words word numbers removed inside kept pieces (stutters, a repeated word)
  pause      breathing room added after each piece, seconds
  tail       optional: seconds of picture kept after the last word (default 0.24; the split styles get 0.6)
"""
import argparse
import os
import re

from common import W, brief, log, norm_word, read_json, write_json

ap = argparse.ArgumentParser()
ap.add_argument('--out', default=W('edl.json'))
ap.add_argument('--force', action='store_true')
a = ap.parse_args()

T = read_json(W('transcript', 'words.json'))
words, P = T['words'], T['phrases']
FILLERS = {'um', 'uh', 'umm', 'uhm', 'erm', 'er', 'ah', 'hmm', 'mm', 'eh'}
keep, drop, dropped = [], [], []
for p in P:
    ws = words[p['from']:p['to'] + 1]
    real = [x for x in ws if norm_word(x['w']) not in FILLERS]
    if not real or any(h.startswith('retake?') for h in p['hints']):
        dropped.append(p['id'])
        continue
    keep.append(p['id'])
    for x in ws:
        if norm_word(x['w']) in FILLERS or re.search(r'(--|—)$', x['w']) or (x['w'].endswith('-') and len(x['w']) > 1):
            drop.append(x['i'])
if os.path.exists(a.out) and not a.force:
    raise SystemExit(f'{os.path.relpath(a.out)} exists (use --force to overwrite)')
split = brief().get('style', 'classic') != 'classic'
write_json(a.out, {'keep': keep, 'drop_words': drop, 'pause': 0.1, **({'tail': 0.6} if split else {}),
                   'note': f'auto proposal: dropped phrases {", ".join(dropped) or "none"}; review against r2r/transcript/raw.md'})
log(f'edl: keep {len(keep)} of {len(P)} phrases, drop {len(drop)} words -> {os.path.relpath(a.out)}')
