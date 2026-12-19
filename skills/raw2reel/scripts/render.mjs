// raw2reel renderer: Playwright opens r2r/film/index.html, calls window.prep(t) + window.seek(t) for every
// subframe and pipes the canvas to ffmpeg, which blends subframes (motion blur) and encodes H.264.
//   render.mjs --format vertical [--fps 30] [--sub 2] [--crf 18] [--out r2r/renders/silent-vertical.mp4]
//   render.mjs --format vertical --still 1.2,4,9.5 [--out r2r/review/stills]
//   render.mjs --format vertical --sheet            one frame per scene + cover + end -> r2r/review/sheet-<format>.png
//   render.mjs --format vertical --cues             sound cues -> r2r/audio/cues-<format>.json
//   render.mjs --format vertical --audit [--step 0.2]  text outside the safe area, too small, or overlapping
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { homedir } from 'node:os';

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const has = k => argv.includes(`--${k}`);
const WORK = resolve(process.env.R2R_WORK || 'r2r');
const SRC = join(WORK, 'film', 'index.html');
const FORMAT = arg('format', 'vertical');
const FPS = +arg('fps', 30), SUB = Math.max(1, +arg('sub', 2)), CRF = arg('crf', '18');
if (!existsSync(SRC)) { console.error('error: no r2r/film/index.html, run `r2r build` first'); process.exit(1); }

const HOME = (process.env.R2R_HOME || join(homedir(), '.raw2reel'));
let chromium;
for (const base of [join(HOME, 'node'), process.cwd()]) {
  try { ({ chromium } = createRequire(join(base, 'package.json'))('playwright')); break; } catch {}
}
if (!chromium) { console.error('error: Playwright is missing, run `r2r setup`'); process.exit(1); }
async function launch() {
  const args = ['--allow-file-access-from-files'];   // the film reads its own frames from disk
  if (process.env.R2R_CHROMIUM) return chromium.launch({ executablePath: process.env.R2R_CHROMIUM, args });
  try { return await chromium.launch({ args }); } catch (e) {
    try { return await chromium.launch({ channel: 'chrome', args }); } catch { throw e; }
  }
}
const browser = await launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
page.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
await page.goto(`${pathToFileURL(SRC).href}?format=${FORMAT}&fps=${FPS}`);
await page.waitForFunction(() => window.__ready !== undefined);
await page.evaluate(() => window.__ready);
const { W, H, DUR, COVER } = await page.evaluate(() => { const c = document.getElementById('c'); return { W: c.width, H: c.height, DUR: window.DURATION, COVER: window.COVER }; });
await page.setViewportSize({ width: W, height: H });
const shot = async (t, png = false) => {
  const b64 = await page.evaluate(async ([tt, p]) => { await window.prep(tt); window.seek(tt); const u = document.getElementById('c').toDataURL(p ? 'image/png' : 'image/jpeg', 0.94); return u.slice(u.indexOf(',') + 1); }, [t, png]);
  return Buffer.from(b64, 'base64');
};
const done = async code => { await browser.close(); process.exit(code ?? process.exitCode ?? 0); };

if (has('cues')) {
  const cues = await page.evaluate(() => window.CUES());
  const out = resolve(arg('out', join(WORK, 'audio', `cues-${FORMAT}.json`)));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(cues, null, 1));
  console.log(`cues ${FORMAT}: ${cues.cues.length} cues, ${cues.duration} s -> ${out.replace(process.cwd() + '/', '')}`);
  await done();
}

if (has('still') || has('sheet')) {
  const tl = await page.evaluate(() => window.TIMELINE());
  let times;
  if (has('sheet')) {
    times = [COVER / 2, ...tl.scenes.map(s => s.reveal)];
    if (tl.end != null) times.push(tl.endReveal);
  } else times = String(arg('still')).split(',').map(Number);
  const dir = resolve(has('sheet') ? join(WORK, 'review', `sheet-${FORMAT}`) : arg('out', join(WORK, 'review', 'stills')));
  if (has('sheet')) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const files = [];
  for (const [k, t] of times.entries()) {
    const f = join(dir, has('sheet') ? `${String(k).padStart(3, '0')}.png` : `${FORMAT}_${t.toFixed(2)}.png`);
    writeFileSync(f, await shot(t, true)); files.push(f);
    if (!has('sheet')) console.log(f.replace(process.cwd() + '/', ''));
  }
  if (has('sheet')) {
    const cols = FORMAT === 'landscape' ? 4 : 6, tw = FORMAT === 'landscape' ? 480 : 270, th = Math.round(tw * H / W);
    const rows = Math.ceil(files.length / cols), out = join(WORK, 'review', `sheet-${FORMAT}.png`);
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '1', '-i', join(dir, '%03d.png'), '-vf',
      `scale=${tw}:${th},pad=${tw + 8}:${th + 8}:4:4:color=0x333333,tile=${cols}x${rows}`, '-frames:v', '1', out]);
    if (r.status !== 0) { console.error(String(r.stderr)); await done(1); }
    console.log(`sheet ${FORMAT}: ${files.length} frames (cover, one per scene, end) -> ${out.replace(process.cwd() + '/', '')}`);
    times.forEach((t, k) => console.log(`  ${String(k + 1).padStart(2)}  ${t.toFixed(2)} s`));
  }
  await done();
}

if (has('audit')) {
  const step = +arg('step', 0.2), probs = [];
  for (let t = 0; t < DUR; t += step) {
    const a = await page.evaluate(tt => window.AUDIT(tt), t);
    const sx0 = a.safe.x - 1, sy0 = a.safe.y - 1, sx1 = a.safe.x + a.safe.w + 1, sy1 = a.safe.y + a.safe.h + 1;
    for (const b of a.boxes) {
      if (b.x0 < sx0 || b.y0 < sy0 || b.x1 > sx1 || b.y1 > sy1) probs.push({ t, kind: 'outside safe area', text: b.text, group: b.group, by: Math.round(Math.max(sx0 - b.x0, sy0 - b.y0, b.x1 - sx1, b.y1 - sy1)) });
      if (b.size < a.min - 0.5) probs.push({ t, kind: `text ${b.size.toFixed(0)} px (min ${a.min})`, text: b.text, group: b.group });
    }
    for (let i = 0; i < a.boxes.length; i++) for (let j = i + 1; j < a.boxes.length; j++) {
      const p = a.boxes[i], q = a.boxes[j];
      if (p.group === q.group && p.group !== 'captions') continue;
      const ow = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), oh = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
      if (ow > 4 && oh > 4) {
        const ar = ow * oh, small = Math.min((p.x1 - p.x0) * (p.y1 - p.y0), (q.x1 - q.x0) * (q.y1 - q.y0));
        if (ar > 0.12 * small) probs.push({ t, kind: 'overlap', text: `${p.text} <> ${q.text}`, group: `${p.group}/${q.group}` });
      }
    }
  }
  // group consecutive samples of the same problem
  const groups = [];
  for (const p of probs) {
    const g = groups.find(x => x.kind === p.kind && x.text === p.text && Math.abs(x.t1 - p.t) < step * 1.5);
    if (g) { g.t1 = p.t; g.by = Math.max(g.by || 0, p.by || 0); } else groups.push({ ...p, t0: p.t, t1: p.t });
  }
  const out = join(WORK, 'review', `audit-${FORMAT}.json`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(groups, null, 1));
  console.log(`audit ${FORMAT}: ${Math.round(DUR / step)} frames checked, ${groups.length} problem(s)` + (groups.length ? ':' : ''));
  for (const g of groups.slice(0, 40)) console.log(`  ${g.t0.toFixed(1)}-${g.t1.toFixed(1)} s  ${g.kind}${g.by ? ` by ${g.by} px` : ''}  [${g.group}] "${String(g.text).slice(0, 60)}"`);
  await done();
}

// full render
const OUT = resolve(arg('out', join(WORK, 'renders', `silent-${FORMAT}.mp4`)));
mkdirSync(dirname(OUT), { recursive: true });
const vf = (SUB > 1 ? `tmix=frames=${SUB}:weights='${Array(SUB).fill(1).join(' ')}',select='eq(mod(n\\,${SUB})\\,${SUB - 1})',setpts=N/${FPS}/TB` : `setpts=N/${FPS}/TB`)
  + ',scale=in_range=pc:out_range=tv,format=yuv420p';
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS * SUB), '-i', '-', '-vf', vf, '-r', String(FPS),
  '-c:v', 'libx264', '-preset', 'medium', '-crf', CRF, '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-movflags', '+faststart', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });
const ffDone = new Promise((ok, bad) => ff.on('close', c => c === 0 ? ok() : bad(new Error(`ffmpeg exited ${c}`))));
const frames = Math.round(DUR * FPS), total = frames * SUB, t0 = Date.now();
for (let i = 0; i < total; i++) {
  const jpg = await shot(i / (FPS * SUB));
  if (!ff.stdin.write(jpg)) await new Promise(r => ff.stdin.once('drain', r));
  if (i % (FPS * SUB) === 0) process.stdout.write(`\r${FORMAT} ${(i / total * 100).toFixed(0)}%  `);
}
ff.stdin.end();
await ffDone;
console.log(`\r${FORMAT}: ${OUT.replace(process.cwd() + '/', '')} (${W}x${H}, ${frames} frames at ${FPS} fps, ${SUB} subframes, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
await done();
