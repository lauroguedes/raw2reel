"""Speech to text with a time for every word: ElevenLabs Scribe when a key is set, else Whisper locally.

usage: transcribe.py [--engine auto|scribe|whisper] [--model small] [--lang en] [--glossary "SAM 2, YuNet, BEN2"]
in : r2r/source/audio.wav (from `ingest`)
out: r2r/transcript/words.json  {engine, language, duration, words: [{i, w, s, e}], phrases: [...]}
     r2r/transcript/raw.md      the take sheet the agent reads to write r2r/edl.json: phrases split at pauses,
                                word numbers, and hints for retakes and cut-off words
auto = Scribe if ELEVENLABS_API_KEY is in the environment or ./.env, else faster-whisper (no key, runs on the CPU).
The glossary biases Whisper towards your names and terms; Scribe gets them right more often on its own. Words that
still come out wrong are fixed later with "fixes" in r2r/brief.json (applied by `cut`), never by editing words.json.
"""
import argparse
import difflib
import json
import os
import re
import urllib.request
import uuid

from common import HOME, W, brief, env_key, log, norm_word, write_json

ap = argparse.ArgumentParser()
ap.add_argument('--engine', default='auto', choices=['auto', 'scribe', 'whisper'])
ap.add_argument('--model', default=os.environ.get('R2R_WHISPER', 'small'))
ap.add_argument('--lang')
ap.add_argument('--glossary')
ap.add_argument('--gap', type=float, default=0.6, help='a pause this long (s) starts a new phrase')
ap.add_argument('--no-vad', action='store_true', help='Whisper without voice-activity detection (keeps very quiet words)')
a = ap.parse_args()

B = brief()
lang = a.lang or B.get('language') or 'en'
gloss = a.glossary or ', '.join(B.get('glossary', []))
audio = W('source', 'audio.wav')
if not os.path.exists(audio):
    raise SystemExit('run `r2r ingest <video>` first')

key = env_key('ELEVENLABS_API_KEY')
engine = a.engine if a.engine != 'auto' else ('scribe' if key else 'whisper')


def scribe():
    if not key:
        raise SystemExit('Scribe needs ELEVENLABS_API_KEY (environment or .env)')
    bnd = uuid.uuid4().hex
    fields = {'model_id': 'scribe_v1', 'timestamps_granularity': 'word', 'tag_audio_events': 'false', 'diarize': 'false'}
    if lang:
        fields['language_code'] = lang
    body = b''
    for k, v in fields.items():
        body += f'--{bnd}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
    body += f'--{bnd}\r\nContent-Disposition: form-data; name="file"; filename="audio.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode()
    body += open(audio, 'rb').read() + f'\r\n--{bnd}--\r\n'.encode()
    req = urllib.request.Request('https://api.elevenlabs.io/v1/speech-to-text', data=body, method='POST',
                                 headers={'xi-api-key': key, 'Content-Type': f'multipart/form-data; boundary={bnd}'})
    with urllib.request.urlopen(req, timeout=600) as r:
        j = json.load(r)
    return [{'w': x['text'].strip(), 's': round(x['start'], 3), 'e': round(x['end'], 3)}
            for x in j.get('words', []) if x.get('type') == 'word' and x['text'].strip()], j.get('language_code', lang)


def whisper():
    from faster_whisper import WhisperModel
    log(f'whisper {a.model} on the CPU (first run downloads the model)')
    m = WhisperModel(a.model, device='cpu', compute_type='int8', download_root=os.path.join(HOME, 'models', 'whisper'))
    prompt = f'Glossary: {gloss}.' if gloss else None
    import soundfile as sf   # decode the 16 kHz wav ourselves: no dependency on the PyAV version
    pcm, sr = sf.read(audio, dtype='float32')
    if pcm.ndim > 1:
        pcm = pcm.mean(axis=1)
    if sr != 16000:
        import librosa
        pcm = librosa.resample(pcm, orig_sr=sr, target_sr=16000)
    segs, info = m.transcribe(pcm, language=lang, word_timestamps=True, initial_prompt=prompt, beam_size=5,
                              condition_on_previous_text=False, vad_filter=not a.no_vad,
                              vad_parameters={'min_silence_duration_ms': 300, 'speech_pad_ms': 150})
    out = []
    for s in segs:
        for x in s.words or []:
            t = x.word.strip()
            if t:
                out.append({'w': t, 's': round(x.start, 3), 'e': round(x.end, 3)})
    return out, info.language


words, language = scribe() if engine == 'scribe' else whisper()
if not words:
    raise SystemExit('no speech found')
for i, x in enumerate(words):
    x['i'] = i

# phrases: split at pauses, then hints for retakes (a later phrase saying the same thing) and cut-off words
phrases, cur = [], [words[0]]
for prev, x in zip(words, words[1:]):
    gap = x['s'] - prev['e']
    if gap >= a.gap or (gap >= 0.25 and re.search(r'[.?!]["\')]?$', prev['w'])):
        phrases.append(cur)
        cur = []
    cur.append(x)
phrases.append(cur)
P = []
for k, ws in enumerate(phrases):
    text = ' '.join(x['w'] for x in ws)
    P.append({'id': f'P{k + 1}', 'from': ws[0]['i'], 'to': ws[-1]['i'], 's': ws[0]['s'], 'e': ws[-1]['e'], 'text': text,
              'gap': round(ws[0]['s'] - (phrases[k - 1][-1]['e'] if k else 0), 2)})
norm = lambda s: ' '.join(norm_word(w) for w in s.split() if norm_word(w))
for k, p in enumerate(P):
    hints = []
    if any(re.search(r'(--|—|-)$', x['w']) for x in phrases[k]):
        hints.append('cut-off word')
    # a restart inside the phrase: the same two words again within the next 12 ("the zoom stays it stays")
    ws = [norm_word(x['w']) for x in phrases[k]]
    for i in range(len(ws) - 1):
        hit = next((j for j in range(i + 1, min(len(ws) - 1, i + 12)) if ws[j:j + 2] == ws[i:i + 2] and ws[i]), None)
        if hit is not None:
            hints.append(f'restarts at [{phrases[k][hit]["i"]}] (words [{phrases[k][i]["i"]}]-[{phrases[k][hit - 1]["i"]}] are the first try)')
            break
    mine = norm(p['text'])
    for q in P[k + 1:k + 9]:
        other = norm(q['text'])
        if not mine or not other:
            continue
        r = difflib.SequenceMatcher(None, mine, other).ratio()
        if r >= 0.72 or (len(mine) >= 8 and (other.startswith(mine[:max(8, len(mine) // 2)]))):
            hints.append(f'retake? said again in {q["id"]}')
            break
    p['hints'] = hints

dur = words[-1]['e']
write_json(W('transcript', 'words.json'), {'engine': engine, 'model': a.model if engine == 'whisper' else 'scribe_v1',
                                          'language': language, 'duration': dur, 'words': words, 'phrases': P})
fmt = lambda t: f'{int(t // 60)}:{t % 60:05.2f}'
lines = [f'# Take sheet: {len(words)} words, {len(P)} phrases ({engine})', '',
         'Each phrase is a sentence or a stretch of speech between pauses. Write r2r/edl.json from this sheet: keep the best take of each',
         'line, drop false starts, cut-off words and repeated takes (SKILL.md, step 3). Word numbers are [i].', '']
for p in P:
    ws = ' '.join(f'[{x["i"]}]{x["w"]}' for x in words[p['from']:p['to'] + 1])
    hint = f'  <- {"; ".join(p["hints"])}' if p['hints'] else ''
    lines.append(f'{p["id"]:>4}  {fmt(p["s"])}-{fmt(p["e"])}  (pause before {p["gap"]:.1f}s){hint}')
    lines.append(f'      {ws}')
open(W('transcript', 'raw.md'), 'w').write('\n'.join(lines) + '\n')
log(f'{engine}: {len(words)} words in {len(P)} phrases ({dur:.1f} s of speech) -> r2r/transcript/raw.md')
