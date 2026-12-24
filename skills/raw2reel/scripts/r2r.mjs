#!/usr/bin/env node
// raw2reel CLI: one entry point for every step. Run it from the project folder (where your recording is).
//   node <skill>/scripts/r2r.mjs <command> [options]     `node <skill>/scripts/r2r.mjs help` lists the commands
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir, platform } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const PY_DIR = join(HERE, 'py');
const HOME = resolve(process.env.R2R_HOME || join(homedir(), '.raw2reel'));
const WORK = resolve(process.env.R2R_WORK || 'r2r');
const VENV = join(HOME, 'venv');
const PY = join(VENV, platform() === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const NODE_DIR = join(HOME, 'node');
const PLAYWRIGHT = '1.56.1';
const ENV = {
  ...process.env, R2R_HOME: HOME, R2R_WORK: WORK, HF_HOME: join(HOME, 'hf'), TORCH_HOME: join(HOME, 'torch'),
  HF_HUB_DISABLE_TELEMETRY: '1', TOKENIZERS_PARALLELISM: 'false', PYTORCH_ENABLE_MPS_FALLBACK: '1', PYTHONUNBUFFERED: '1',
  // caches that libraries write on their own (numba for librosa, matplotlib, fontconfig) go in the project's work folder,
  // so a sandboxed agent (Codex: writes only inside the project) can run every step
  NUMBA_CACHE_DIR: join(WORK, '.cache', 'numba'), MPLCONFIGDIR: join(WORK, '.cache', 'mpl'), XDG_CACHE_HOME: join(WORK, '.cache'),
  PYTHONDONTWRITEBYTECODE: '1',
};
const [cmd = 'help', ...rest] = process.argv.slice(2);
// after setup the models are on disk: no network needed (sandboxes block it), except setup and a new Whisper model
if (existsSync(join(HOME, 'hf', 'hub')) && !['setup', 'doctor'].includes(cmd) && !rest.includes('--model')) ENV.HF_HUB_OFFLINE = '1';
const opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i >= 0 && rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[i + 1] : d; };
const flag = k => rest.includes(`--${k}`);
const say = m => console.log(m);
const die = m => { console.error(`r2r: ${m}`); process.exit(1); };
const rel = p => p.startsWith(homedir() + '/') && !p.startsWith(process.cwd()) ? '~' + p.slice(homedir().length) : relative(process.cwd(), p) || '.';
const W = (...p) => join(WORK, ...p);
const run = (exe, args, o = {}) => {
  const r = spawnSync(exe, args, { stdio: 'inherit', env: ENV, ...o });
  if (r.error) die(`${exe}: ${r.error.message}`);
  if (r.status !== 0 && !o.soft) process.exit(r.status || 1);
  return r.status === 0;
};
const which = exe => { const r = spawnSync(platform() === 'win32' ? 'where' : 'which', [exe], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.split('\n')[0].trim() : null; };
const py = (script, args = [], o) => { if (!existsSync(PY)) die('the Python environment is missing: run `r2r setup` first'); return run(PY, ['-E', '-s', join(PY_DIR, script), ...args], o); };
const node = (script, args = [], o) => run(process.execPath, [join(HERE, script), ...args], o);
const SPLIT = ['paper', 'toy', 'footage', 'orbit', 'swarm'];
const STYLE = opt('style', null) || readJSON(W('brief.json'), {}).style || 'classic';   // classic = panels beside you, both formats
if (STYLE !== 'classic' && !SPLIT.includes(STYLE)) die(`unknown style "${STYLE}" (one of classic, ${SPLIT.join(', ')})`);
const split = STYLE !== 'classic';
const formats = () => {
  if (split) return ['vertical'];   // the split styles are drawn for 9:16 only
  const f = opt('format', null) || readJSON(W('brief.json'), {}).formats?.join(',') || 'vertical,landscape'; return (f === 'both' ? 'vertical,landscape' : f).split(',').map(s => s.trim()).filter(Boolean);
};
function readJSON(p, d) { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return d; } }
const pass = (...keys) => keys.flatMap(k => { const i = rest.indexOf(`--${k}`); if (i < 0) return []; const v = rest[i + 1]; return v && !v.startsWith('--') ? [`--${k}`, v] : [`--${k}`]; });
const count = (d, ext) => existsSync(d) ? readdirSync(d).filter(f => f.endsWith(ext)).length : 0;

const HELP = `raw2reel: raw talking-head recording + a theme -> a finished split-screen reel (vertical and landscape)

setup [--light] [--clap] [--python 3.11]   one-time: Python env, models and the renderer in ${rel(HOME)}
                                 (~3.5 GB; --light ~1 GB: no PyTorch, SAM 2 or BEN2, runs well without a graphics card)
doctor                           check ffmpeg, Python env, models, renderer
status                           what is done in ./r2r and what comes next

ingest <video> [<part2> ...] [--start s] [--dur s] [--crop auto|none|w:h:x:y]   normalise (and join) -> r2r/source/
transcribe [--engine auto|scribe|whisper|align] [--model small] [--lang en] [--script script.txt]
                                       word-timed transcript + take sheet -> r2r/transcript/raw.md
edl [--force]                          first edit list (drops retakes, fillers, false starts) -> r2r/edl.json
cut                                    cut the recording by r2r/edl.json -> r2r/cut/ (transcript.md has the word ids)
analyze [--no-matte] [--matte auto|sam2|rvm]   classic: frames, face track, matte, music + beats, sound effects
                                       split styles: the clip framed and cut out, music, sound effects
music [--mood driving|chill|tension | --file track.mp3]   beats   sfx [--library dir]
sticker --at <seconds> [--name sticker]   die-cut sticker of you (BEN2) from the cut at that moment

The style is "style" in r2r/brief.json (classic, ${SPLIT.join(', ')}); --style on any command below overrides it.
build                                  r2r/storyboard.json (classic) or r2r/story.json (split styles) -> r2r/film/
styles [--styles paper,orbit] [--at 1,4,8]   your story in every split style, one row each -> r2r/review/styles.png
strip [--from 4 --to 6] [--every 0.5]  a frame every N seconds: how a move really goes -> r2r/review/strip.png
look [--format vertical]               contact sheet: cover, one frame per scene, end card -> r2r/review/
still --at 1.2,4.5 [--format vertical] full-size stills -> r2r/review/stills/
check [--format both]                  text outside the safe area, too small or overlapping
render [--format both] [--fps 30] [--jobs 4]   silent masters -> r2r/renders/ (split styles: 60 fps)
mix [--format both]                    voice + music + sound effects at -14 LUFS -> out/<slug>-<format>.mp4
make [--format both]                   build + check + render + mix in one go`;

/* ---------------- setup / doctor ---------------- */
function findPython() {
  const want = opt('python', null);
  for (const exe of want ? [want] : ['python3.11', 'python3.12', 'python3.10', 'python3', 'python']) {
    const p = which(exe); if (!p) continue;
    const r = spawnSync(p, ['-c', 'import sys;print("%d.%d"%sys.version_info[:2])'], { encoding: 'utf8' });
    const v = (r.stdout || '').trim();
    if (['3.10', '3.11', '3.12'].includes(v)) return p;
  }
  return null;
}
function setup() {
  for (const t of ['ffmpeg', 'ffprobe', 'git']) if (!which(t)) die(`${t} is missing: install it first (macOS: brew install ${t === 'ffprobe' ? 'ffmpeg' : t})`);
  mkdirSync(HOME, { recursive: true });
  const uv = which('uv') || [join(homedir(), '.local/bin/uv'), join(homedir(), '.cargo/bin/uv')].find(existsSync);
  const light = flag('light') && !readJSON(join(HOME, 'setup.json'), {}).full;   // a full setup never shrinks
  const req = join(HERE, light ? 'requirements-light.txt' : 'requirements.txt');
  const buildEnv = { ...ENV, SAM2_BUILD_CUDA: '0', SAM2_BUILD_ALLOW_ERRORS: '1' };
  if (!existsSync(PY)) {
    if (uv) { say(`python: creating ${rel(VENV)} with uv (Python ${opt('python', '3.11')})`); run(uv, ['venv', '--python', opt('python', '3.11'), VENV]); }
    else {
      const p = findPython();
      if (!p) die('needs Python 3.10-3.12 (or uv: https://docs.astral.sh/uv/). macOS: brew install python@3.12');
      say(`python: creating ${rel(VENV)} with ${p}`); run(p, ['-m', 'venv', VENV]);
    }
  }
  say(`python: installing ${light ? '' : 'torch, SAM 2, BEN2, '}faster-whisper, OpenCV, ONNX Runtime, librosa (first time takes a few minutes)`);
  const extra = flag('clap') ? ['transformers>=4.45,<5'] : [];
  if (uv) run(uv, ['pip', 'install', '--python', PY, '-r', req, ...extra], { env: buildEnv });
  else { run(PY, ['-m', 'pip', 'install', '-q', '--upgrade', 'pip']); run(PY, ['-m', 'pip', 'install', '-r', req, ...extra], { env: buildEnv }); }
  // the script aligner is optional: no ready-made build for some Pythons
  const extraOK = uv ? run(uv, ['pip', 'install', '--python', PY, 'pocketsphinx>=5.1,<6'], { soft: true }) : run(PY, ['-m', 'pip', 'install', '-q', 'pocketsphinx>=5.1,<6'], { soft: true });
  if (!extraOK) say('note: PocketSphinx did not install, so `transcribe --engine align` is off; Whisper and Scribe work as usual');
  // renderer: Playwright in its own folder, Chromium only if no browser can be launched
  mkdirSync(NODE_DIR, { recursive: true });
  if (!existsSync(join(NODE_DIR, 'package.json'))) writeFileSync(join(NODE_DIR, 'package.json'), JSON.stringify({ name: 'raw2reel-runtime', private: true }, null, 1));
  const npm = which('npm') || die('npm is missing (it ships with Node.js 18+)');
  say(`renderer: installing Playwright ${PLAYWRIGHT}`);
  run(npm, ['install', '--prefix', NODE_DIR, '--no-audit', '--no-fund', '--silent', `playwright@${PLAYWRIGHT}`]);
  if (!browserOK()) {
    say('renderer: downloading Chromium for Playwright');
    run(process.execPath, [join(NODE_DIR, 'node_modules/playwright/cli.js'), 'install', 'chromium']);
  }
  say(`models: downloading and checking (YuNet, Robust Video Matting, ${light ? '' : 'SAM 2.1, BEN2, '}Whisper${flag('clap') ? ', CLAP' : ''})`);
  py('warmup.py', [...(light ? ['--light'] : []), ...(flag('clap') ? ['--clap'] : [])]);
  writeFileSync(join(HOME, 'setup.json'), JSON.stringify({ full: !light }));
  say(`\nsetup done. Everything lives in ${HOME}; delete that folder to uninstall.`);
}
function browserOK() {
  const probe = `const {chromium}=require('playwright');(async()=>{for(const o of [...(process.env.R2R_CHROMIUM?[{executablePath:process.env.R2R_CHROMIUM}]:[]),{},{channel:'chrome'}]){try{const b=await chromium.launch(o);await b.close();console.log(o.channel||(o.executablePath?'R2R_CHROMIUM':'chromium'));return}catch{}}process.exit(1)})()`;
  const r = spawnSync(process.execPath, ['-e', probe], { cwd: NODE_DIR, encoding: 'utf8', env: ENV });
  return r.status === 0 ? r.stdout.trim() : null;
}
function doctor() {
  let ok = true;
  const line = (good, what, hint = '') => { if (!good) ok = false; say(`${good ? 'ok  ' : 'MISS'}  ${what}${!good && hint ? `  -> ${hint}` : ''}`); };
  const nodeMajor = +process.versions.node.split('.')[0];
  line(nodeMajor >= 18, `node ${process.versions.node}`, 'Node.js 18+');
  for (const t of ['ffmpeg', 'ffprobe', 'git']) line(!!which(t), t, `install ${t}`);
  line(existsSync(PY), `python env ${rel(VENV)}`, 'r2r setup');
  const light = readJSON(join(HOME, 'setup.json'), { full: true }).full === false;
  if (existsSync(PY)) {
    const r = spawnSync(PY, ['-E', '-s', '-c', light ? 'import cv2,librosa,onnxruntime,faster_whisper;print("(light setup: no SAM 2, BEN2 or CLAP)")' : 'import torch,cv2,sam2,ben2,librosa,onnxruntime,faster_whisper;print(torch.__version__, "mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu")'], { encoding: 'utf8', env: ENV });
    const err = (r.stderr || '').trim().split('\n').pop() || '';
    const sandboxed = /Xbyak|Operation not permitted|Permission denied/.test(err);
    line(r.status === 0, `python packages ${(r.stdout || '').trim()}`, sandboxed ? `blocked by the agent's sandbox (${err.slice(0, 60)}): run this step with approval outside the sandbox` : 'r2r setup');
  }
  const b = existsSync(join(NODE_DIR, 'node_modules/playwright')) ? browserOK() : null;
  line(!!b, `renderer ${b ? `(playwright + ${b})` : ''}`, 'r2r setup');
  line(existsSync(join(HOME, 'models/face_detection_yunet_2023mar.onnx')), 'YuNet model', 'r2r setup');
  line(existsSync(join(HOME, 'models/rvm_mobilenetv3_fp32.onnx')), 'Robust Video Matting model', 'r2r setup');
  if (!existsSync(join(HOME, 'models/whisper'))) say('info  Whisper is not on this machine: `r2r setup` online downloads it');
  const key = process.env.ELEVENLABS_API_KEY || (existsSync('.env') && /^\s*ELEVENLABS_API_KEY\s*=\s*\S+/m.test(readFileSync('.env', 'utf8')));
  say(`info  transcription: ${key ? 'ElevenLabs Scribe (ELEVENLABS_API_KEY found)' : existsSync(join(HOME, 'models/whisper')) ? 'local Whisper (set ELEVENLABS_API_KEY for Scribe)' : 'your script only (--engine align): no Whisper model and no ELEVENLABS_API_KEY'}`);
  process.exit(ok ? 0 : 1);
}

/* ---------------- status ---------------- */
function status() {
  const b = readJSON(W('brief.json'), null);
  const steps = [
    ['brief', existsSync(W('brief.json')), 'write r2r/brief.json (SKILL.md, step 1)'],
    ['ingest', existsSync(W('source/source.mp4')), 'r2r ingest <your video>'],
    ['transcribe', existsSync(W('transcript/words.json')), 'r2r transcribe'],
    ['edit list', existsSync(W('edl.json')), 'r2r edl, then read r2r/transcript/raw.md and fix r2r/edl.json'],
    ['cut', existsSync(W('cut/cut.mp4')), 'r2r cut'],
    ['analyze', existsSync(W(split ? 'media/clip/clip.json' : 'analysis/face.json')) && existsSync(W('analysis/beats.json')), 'r2r analyze'],
    split ? ['story', existsSync(W('story.json')), 'write r2r/story.json from r2r/cut/transcript.md (reference/styles.md)'] : ['storyboard', existsSync(W('storyboard.json')), 'write r2r/storyboard.json from r2r/cut/transcript.md'],
    ['build', existsSync(W('film/data.js')), 'r2r build'],
    ['render', formats().every(f => existsSync(W('renders', `silent-${f}.mp4`))), 'r2r look, r2r check, then r2r render'],
    ['mix', existsSync('out') && formats().every(f => readdirSync('out').some(x => x.endsWith(`-${f}.mp4`))), 'r2r mix'],
  ];
  say(b ? `project: ${b.title || b.slug || '(untitled)'}  style: ${STYLE}  formats: ${formats().join(', ')}` : 'project: no brief yet');
  let next = null;
  for (const [name, done, hint] of steps) { say(`${done ? '[x]' : '[ ]'} ${name}`); if (!done && !next) next = hint; }
  if (existsSync(W('media/frames'))) say(`frames ${count(W('media/frames'), '.jpg')}, matte ${count(W('media/matte'), '.png')}`);
  say(next ? `next: ${next}` : 'all done: the videos are in ./out');
}

/* ---------------- analysis ---------------- */
function frames() {
  const src = W('cut/cut.mp4');
  if (!existsSync(src)) die('no r2r/cut/cut.mp4: run `r2r cut` first');
  const dir = W('media/frames');
  const meta = readJSON(W('cut/cut.json'), {});
  const want = Math.round((meta.duration || 0) * (meta.fps || 30));
  if (count(dir, '.jpg') >= want - 1 && statSync(join(dir, readdirSync(dir).find(f => f.endsWith('.jpg')))).mtimeMs >= statSync(src).mtimeMs) { say(`frames: ${count(dir, '.jpg')} up to date`); return; }
  mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(dir)) if (f.endsWith('.jpg')) rmFile(join(dir, f));
  say('frames: extracting the cut');
  run('ffmpeg', ['-v', 'error', '-y', '-i', src, '-q:v', '3', '-start_number', '0', join(dir, 'f%05d.jpg')]);
  say(`frames: ${count(dir, '.jpg')} -> ${rel(dir)}`);
}
function rmFile(p) { try { unlinkSync(p); } catch {} }
const matteArgs = (...k) => [...(opt('matte', null) || opt('engine', null) ? ['--engine', opt('matte', null) || opt('engine', null)] : []), ...pass(...k)];
function analyze() {
  if (split) py('clip.py', pass('face'));
  else {
    frames();
    py('face.py');
    if (!flag('no-matte')) py('matte.py', matteArgs('sam', 'chunk', 'fp32'));
  }
  if (!existsSync(W('audio/music.wav'))) py('music.py', pass('mood', 'file', 'bpm'));
  py('beats.py');
  py('sfx.py', pass('library', 'style'));
}

/* ---------------- film ---------------- */
const build = () => split ? node('build-style.mjs', ['--style', STYLE]) : node('build.mjs');
const renderArgs = f => ['--format', f, ...(split && !opt('fps') ? ['--fps', '60'] : []), ...(split && !opt('sub') ? ['--sub', '1'] : []), ...pass('fps', 'sub', 'crf', 'jobs')];
function make() {
  build();
  for (const f of formats()) { node('render.mjs', ['--format', f, '--audit']); }
  for (const f of formats()) {
    node('render.mjs', ['--format', f, '--cues']);
    node('render.mjs', renderArgs(f));
    py('mix.py', ['--format', f, ...pass('music-db', 'duck', 'sfx-db', 'lufs', 'name')]);
  }
}

switch (cmd) {
  case 'help': case '--help': case '-h': say(HELP); break;
  case 'setup': setup(); break;
  case 'doctor': doctor(); break;
  case 'status': status(); break;
  case 'ingest': {
    const vals = new Set(['start', 'dur', 'max', 'fps', 'crop'].map(k => opt(k, null)).filter(Boolean));
    const vids = rest.filter(x => !x.startsWith('--') && !vals.has(x));
    if (!vids.length) die('usage: r2r ingest <video> [<video2> ...] [--start s] [--dur s]');
    for (const v of vids) if (!existsSync(v)) die(`no such file: ${v}`);
    py('ingest.py', [...vids, ...pass('start', 'dur', 'max', 'fps', 'crop')]); break;
  }
  case 'transcribe': py('transcribe.py', pass('engine', 'model', 'lang', 'glossary', 'gap', 'script', 'say')); break;
  case 'edl': py('edl.py', pass('force')); break;
  case 'cut': py('cut.py', pass('maxgap', 'lead', 'pre', 'post')); break;
  case 'frames': frames(); break;
  case 'face': py('face.py'); break;
  case 'matte': py('matte.py', matteArgs('sam', 'chunk', 'edge', 'fp32', 'head-only')); break;
  case 'clip': py('clip.py', pass('face')); break;
  case 'analyze': analyze(); break;
  case 'music': py('music.py', pass('mood', 'file', 'bpm', 'dur')); py('beats.py'); break;
  case 'beats': py('beats.py'); break;
  case 'sfx': py('sfx.py', pass('library', 'min', 'style')); break;
  case 'sticker': py('sticker.py', pass('at', 'name', 'border')); break;
  case 'build': build(); break;
  case 'styles': if (!split) die('`styles` compares the split styles: put one of them in the brief first ("style": "orbit")'); build(); node('render.mjs', ['--compare', ...pass('styles', 'at')]); break;
  case 'strip': for (const f of formats()) node('render.mjs', ['--format', f, '--strip', ...pass('from', 'to', 'every')]); break;
  case 'look': for (const f of formats()) node('render.mjs', ['--format', f, '--sheet']); break;
  case 'still': for (const f of formats()) node('render.mjs', ['--format', f, '--still', opt('at', '1')]); break;
  case 'check': for (const f of formats()) node('render.mjs', ['--format', f, '--audit', ...pass('step')]); break;
  case 'cues': for (const f of formats()) node('render.mjs', ['--format', f, '--cues']); break;
  case 'render': for (const f of formats()) node('render.mjs', renderArgs(f)); break;
  case 'mix': for (const f of formats()) { node('render.mjs', ['--format', f, '--cues']); py('mix.py', ['--format', f, ...pass('music-db', 'duck', 'sfx-db', 'lufs', 'name')]); } break;
  case 'make': make(); break;
  default: die(`unknown command "${cmd}" (r2r help)`);
}
