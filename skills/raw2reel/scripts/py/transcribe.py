"""A time for every word: ElevenLabs Scribe when a key is set, else Whisper locally, or your own script aligned to the voice.

usage: transcribe.py [--engine auto|scribe|whisper|align] [--model small] [--lang en] [--glossary "SAM 2, YuNet, BEN2"]
                     [--script script.txt] [--say "YuNet=Y UW N EH T;ffmpeg=EH F EH F EH M P EH G"]
in : r2r/source/audio.wav (from `ingest`)
out: r2r/transcript/words.json  {engine, language, duration, words: [{i, w, s, e}], phrases: [...]}
     r2r/transcript/raw.md      the take sheet the agent reads to write r2r/edl.json: phrases split at pauses,
                                word numbers, and hints for retakes and cut-off words
auto = Scribe if ELEVENLABS_API_KEY is in the environment or ./.env, else faster-whisper (no key, runs on the CPU).
align = the script is known word for word (an avatar clip, a teleprompter read): PocketSphinx only finds when each word is
said, so names are always spelled right. English, offline, a second of work. Not for takes with stumbles or ad-libs.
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
ap.add_argument('--engine', default='auto', choices=['auto', 'scribe', 'whisper', 'align'])
ap.add_argument('--script', help='text file with exactly what is said (align)')
ap.add_argument('--say', default='', help='pronunciations the aligner does not know, ARPAbet: "YuNet=Y UW N EH T;..." (also "say" in the brief)')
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
engine = a.engine if a.engine != 'auto' else 'align' if a.script else ('scribe' if key else 'whisper')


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


# ARPAbet for what the dictionary lacks: digits and names from this trade. Add yours in the brief ("say").
SAY = {'0': 'Z IH R OW', '1': 'W AH N', '2': 'T UW', '3': 'TH R IY', '4': 'F AO R', '5': 'F AY V', '6': 'S IH K S', '7': 'S EH V AH N',
       '8': 'EY T', '9': 'N AY N', '10': 'T EH N', '11': 'IH L EH V AH N', '12': 'T W EH L V', '15': 'F IH F T IY N', '20': 'T W EH N T IY',
       '30': 'TH ER T IY', '50': 'F IH F T IY', '60': 'S IH K S T IY', '100': 'W AH N HH AH N D R AH D',
       'AI': 'EY AY', 'API': 'EY P IY AY', 'GPT': 'JH IY P IY T IY', 'MCP': 'EH M S IY P IY', 'SAM': 'S AE M', 'BEN2': 'B EH N T UW', 'SAM2': 'S AE M T UW',
       'YuNet': 'Y UW N EH T', 'ElevenLabs': 'IH L EH V AH N L AE B Z', 'librosa': 'L IH B R OW Z AH', 'ffmpeg': 'EH F EH F EH M P EH G',
       'Claude': 'K L AO D', 'Codex': 'K OW D EH K S', 'ChatGPT': 'CH AE T JH IY P IY T IY', 'OpenAI': 'OW P AH N EY AY', 'Anthropic': 'AE N TH R AA P IH K',
       'GitHub': 'G IH T HH AH B', 'TikTok': 'T IH K T AA K', 'YouTube': 'Y UW T UW B', 'cut-outs': 'K AH T AW T S', 'cutouts': 'K AH T AW T S', 'emoji': 'IH M OW JH IY'}


def align():
    path = a.script or B.get('script')
    if not path or not os.path.exists(path):
        raise SystemExit('align needs the script: --script script.txt (exactly what is said, plain text)')
    try:
        from pocketsphinx import Decoder
    except ImportError:
        raise SystemExit('align needs PocketSphinx, which did not install on this machine: use --engine whisper')
    import soundfile as sf
    pcm, sr = sf.read(audio, dtype='int16')
    dec = Decoder(lm=None, loglevel='FATAL')
    say = {**SAY, **B.get('say', {}), **dict(q.split('=', 1) for q in a.say.split(';') if '=' in q)}
    plain = lambda w: re.sub(r"[^a-z0-9']", '', w.lower().replace('\u2019', "'"))
    shown = [w for w in open(path, encoding='utf-8').read().split() if plain(w)]
    for w, p in say.items():
        if dec.lookup_word(plain(w)) is None:
            dec.add_word(plain(w), p.strip(), True)
    miss = sorted({plain(w) for w in shown if dec.lookup_word(plain(w)) is None})
    if miss:
        raise SystemExit('the aligner cannot pronounce: ' + ', '.join(miss) + '\nadd them in ARPAbet to "say" in r2r/brief.json, e.g. {"say": {"Kubernetes": "K UW B ER N EH T IY Z"}}, and run it again')
    dec.set_align_text(' '.join(plain(w) for w in shown))
    dec.start_utt()
    dec.process_raw(pcm.tobytes(), full_utt=True)
    dec.end_utt()
    seg = [q for q in dec.seg() or [] if q.word[0] not in '<[']
    if len(seg) != len(shown):
        raise SystemExit(f'the script and the voice do not match ({len(seg)} of {len(shown)} words found): fix the script to what is really said, or use --engine whisper')
    out = [{'w': w, 's': round(q.start_frame / 100, 3), 'e': round((q.end_frame + 1) / 100, 3)} for w, q in zip(shown, seg)]
    # the aligner stretches words over short pauses: end each one where the voice really stops
    x = pcm.astype('float32') / 32768
    hop = sr // 100
    lev = [float((x[i:i + hop] ** 2).mean() ** .5) for i in range(0, len(x) - hop, hop)]
    quiet = max(0.004, 0.08 * sorted(lev)[int(len(lev) * .95)])
    for q in out:
        i, j = int(q['s'] * 100), min(int(q['e'] * 100), len(lev))
        while j - i > 8 and max(lev[max(i, j - 3):j] or [0]) < quiet:
            j -= 1
        while j - i > 8 and lev[i] < quiet:
            i += 1
        q['s'], q['e'] = i / 100, j / 100
    return out, 'en'


words, language = {'scribe': scribe, 'whisper': whisper, 'align': align}[engine]()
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
write_json(W('transcript', 'words.json'), {'engine': engine, 'model': {'whisper': a.model, 'scribe': 'scribe_v1', 'align': 'pocketsphinx'}[engine],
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
