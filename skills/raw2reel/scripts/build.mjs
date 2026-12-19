// raw2reel build: storyboard + analysis -> r2r/film/ (index.html, engine.js, fonts, data.js).
// Resolves every anchor ("w12", "w12e", "w12+0.3", seconds, "end") to film time, checks the storyboard and prints
// the timeline. Exit code 1 on errors; warnings are advice for the agent's review pass.
import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync, readdirSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WORK = resolve(process.env.R2R_WORK || 'r2r');
const ROOT = dirname(WORK);
const FILM = join(WORK, 'film');
const read = (p, d) => { const f = join(WORK, p); if (!existsSync(f)) { if (d !== undefined) return d; fail(`missing r2r/${p}`); } return JSON.parse(readFileSync(f, 'utf8')); };
const errors = [], warns = [];
function fail(m) { console.error(`error: ${m}`); process.exit(1); }

const SB = read('storyboard.json');
const words = read('cut/words.json').words;
const cut = read('cut/cut.json');
const face = read('analysis/face.json');
const head = existsSync(join(WORK, 'analysis/head.json')) ? read('analysis/head.json').top : null;   // top of your head per frame (from the matte)
const beats = read('analysis/beats.json', { bpm: 0, beats: [] });
const brief = read('brief.json', {});
const nFrames = existsSync(join(WORK, 'media/frames')) ? readdirSync(join(WORK, 'media/frames')).filter(f => f.endsWith('.jpg')).length : 0;
const nCut = existsSync(join(WORK, 'media/matte')) ? readdirSync(join(WORK, 'media/matte')).filter(f => f.endsWith('.png')).length : 0;
if (!nFrames) fail('no frames in r2r/media/frames: run `r2r analyze` first');
const matte = nCut >= nFrames - 1;
if (nCut && !matte) warns.push(`matte has ${nCut} of ${nFrames} frames: re-run \`r2r analyze\` (text behind you and background styles are off until then)`);

const COVER = SB.cover?.duration ?? 0.8;
const lastEnd = words[words.length - 1].e;
function at(v, what) {
  if (v == null) return null;
  if (typeof v === 'number') return COVER + v;
  const m = String(v).trim().match(/^(w(\d+)(e?)|end)\s*([+-]\s*[\d.]+)?$/);
  if (!m) { errors.push(`${what}: cannot read anchor "${v}" (use "w12", "w12e", "w12+0.3", "end" or seconds)`); return COVER; }
  let base;
  if (m[1] === 'end') base = lastEnd;
  else {
    const i = +m[2];
    if (i >= words.length) { errors.push(`${what}: word ${i} does not exist (the cut has ${words.length} words)`); return COVER; }
    base = m[3] ? words[i].e : words[i].s;
  }
  return COVER + base + (m[4] ? parseFloat(m[4].replace(/\s/g, '')) : 0);
}
const asset = (p, what) => {
  if (!p) return null;
  const abs = resolve(ROOT, p);
  if (!existsSync(abs)) { errors.push(`${what}: no file at ${p} (paths are relative to the project folder)`); return null; }
  return relative(FILM, abs).split('\\').join('/');
};

const TYPES = ['title', 'list', 'steps', 'stat', 'quote', 'compare', 'chips', 'terminal', 'image', 'sticker', 'behind'];
const LAYOUTS = ['split', 'panel', 'badge', 'behind'];   // the gaps between scenes are full-frame you
const assets = {};
const scenes = (SB.scenes || []).map((s, k) => {
  const what = `scene ${k + 1} (${s.type})`;
  if (!TYPES.includes(s.type)) errors.push(`${what}: unknown type (one of ${TYPES.join(', ')})`);
  const layout = s.type === 'behind' ? 'behind' : (s.layout || 'split');
  if (!LAYOUTS.includes(layout)) errors.push(`${what}: layout "${layout}" is not one of split, panel, badge (full-frame you is simply the time between scenes)`);
  const o = { ...s, layout, t0: at(s.at, what), t1: at(s.until, what) };
  delete o.at; delete o.until;
  if (o.t0 == null || o.t1 == null) errors.push(`${what}: needs "at" and "until"`);
  if (o.items) o.items = o.items.map((it, j) => {
    const x = typeof it === 'string' ? { text: it } : { ...it };
    if (x.at != null) x.t = at(x.at, `${what} item ${j + 1}`);
    return x;
  });
  if (o.lines) o.lines = o.lines.map((l, j) => { const x = typeof l === 'string' ? { text: l } : { ...l }; if (x.at != null) x.t = at(x.at, `${what} line ${j + 1}`); return x; });
  for (const side of ['left', 'right']) if (o[side]?.items) o[side] = { ...o[side], items: o[side].items.map((x, j) => {
    const y = typeof x === 'string' ? { text: x } : { ...x };
    if (y.at != null) y.t = at(y.at, `${what} ${side} item ${j + 1}`);
    return y;
  }) };
  if (s.type === 'stat') o.at = s.countAt != null ? at(s.countAt, what) : null;      // the count starts here
  if (s.type === 'sticker') o.at = s.popAt != null ? at(s.popAt, what) : null;       // the sticker lands here
  if (s.type === 'image' || s.type === 'sticker') {
    const src = s.src || (s.type === 'sticker' ? 'r2r/media/sticker.png' : null);
    const rel = asset(src, what);
    if (rel) { o.src = rel; assets[rel] = rel; }
  }
  const req = { title: ['text'], list: ['items'], steps: ['items'], stat: ['value'], quote: ['text'], compare: ['left', 'right'], chips: ['items'], terminal: ['lines'], image: ['src'], behind: ['text'] }[s.type] || [];
  for (const f of req) if (s[f] == null && !(f === 'text' && s.title)) errors.push(`${what}: needs "${f}"`);
  if ((o.items || []).length > 6) warns.push(`${what}: ${o.items.length} items; more than 6 will not read on a phone`);
  for (const it of o.items || []) if (String(it.text).length > 48) warns.push(`${what}: item "${it.text}" is long; keep items under ~6 words`);
  if (String(s.text || s.title || '').length > 70) warns.push(`${what}: text is long (${String(s.text || s.title).length} chars); keep a panel to one short line of thought`);
  if (layout === 'behind' && !matte) warns.push(`${what}: text behind you needs the matte (run \`r2r analyze\` without --no-matte)`);
  {   // an empty panel waiting for its first reveal reads as a mistake
    const first = Math.min(...[o.at, ...(o.items || []).map(it => it.t)].filter(v => v != null), Infinity);
    const empty = s.type === 'sticker' ? !s.title && !s.kicker : ['list', 'steps', 'chips'].includes(s.type) && !s.title && !s.kicker;
    if (empty && first - o.t0 > 0.8) warns.push(`${what}: the panel stays empty for ${(first - o.t0).toFixed(1)} s until its first reveal; start the scene on that word, or give it a title`);
  }
  return o;
}).sort((a, b) => a.t0 - b.t0);

for (let k = 0; k < scenes.length; k++) {
  const s = scenes[k], n = scenes[k + 1];
  if (s.t1 - s.t0 < 1.0) warns.push(`scene at ${s.t0.toFixed(2)} s lasts ${(s.t1 - s.t0).toFixed(2)} s; give a panel at least 1 s`);
  if (n && s.t1 > n.t0 + 0.02) { warns.push(`scene at ${s.t0.toFixed(2)} s runs into the next one; trimmed to ${n.t0.toFixed(2)} s`); s.t1 = n.t0; }
}
if (!scenes.length || scenes[0].t0 > COVER + 3) warns.push('hook: no panel in the first 3 s after the cover');

const background = (SB.background || []).map((b, k) => ({ t: at(b.at, `background ${k + 1}`), style: b.style || 'original', color: b.color, src: b.src ? asset(b.src, `background ${k + 1}`) : null }));
for (const b of background) {
  if (b.src) assets[b.src] = b.src;
  if (b.style !== 'original' && !matte) warns.push(`background "${b.style}" needs the matte; it stays original until then`);
}
const zooms = (SB.zooms || []).map((z, k) => ({ t0: at(z.at, `zoom ${k + 1}`), t1: at(z.until, `zoom ${k + 1}`), scale: z.scale || 1.2 }));
{   // a full-frame vertical shot of a landscape source is already a blow-up; a zoom on top of it goes soft
  const fillV = Math.max(1080 / face.W, 1920 / face.H);
  for (const z of zooms) if (fillV * z.scale * 1.09 > 3.4)
    warns.push(`zoom at ${z.t0?.toFixed(2)} s: x${z.scale} on a ${face.W}x${face.H} source is a ${(fillV * z.scale).toFixed(1)}x blow-up in vertical (soft); keep it under x${Math.max(1, 3.4 / fillV / 1.09).toFixed(2)}`);
}
const OTYPES = ['facebox', 'outline', 'callout', 'pulse'];
const overlays = (SB.overlays || []).map((o, k) => {
  const what = `overlay ${k + 1} (${o.type})`;
  if (!OTYPES.includes(o.type)) errors.push(`${what}: unknown type (one of ${OTYPES.join(', ')})`);
  if ((o.type === 'outline' || o.type === 'pulse') && !matte) warns.push(`${what}: needs the matte; it will not show`);
  if (o.type === 'callout' && !o.text) errors.push(`${what}: needs "text"`);
  if (o.type === 'callout' && String(o.text || '').length > 28) warns.push(`${what}: "${o.text}" is long for a callout; keep it to 1-4 words`);
  const r = { type: o.type, t0: at(o.at, what), t1: at(o.until, what), label: o.label || null, text: o.text || null, side: o.side || null };
  if (r.t0 == null || r.t1 == null) errors.push(`${what}: needs "at" and "until"`);
  return r;
});
let progress = null;
if (SB.progress) {
  const p = SB.progress;
  if (!p.items || !p.at || p.items.length !== p.at.length) errors.push('progress: "items" and "at" need the same length');
  else progress = { label: p.label || '', items: p.items, times: p.at.map((x, k) => at(x, `progress ${k + 1}`)) };
}
let end = null;
if (SB.end) {
  const e = SB.end;
  end = { t0: at(e.at ?? 'end+0.25', 'end'), title: e.title, lines: e.lines || [], buttons: e.buttons || [], handle: e.handle || null,
    btnTimes: (e.buttonsAt || []).map((x, k) => at(x, `end button ${k + 1}`)), lineTimes: (e.linesAt || []).map((x, k) => at(x, `end line ${k + 1}`)),
    handleT: e.handleAt != null ? at(e.handleAt, 'end handle') : null, hold: e.hold ?? 2.2 };
}
const lastWordFilm = COVER + lastEnd;
let dur = end ? Math.max(end.t0 + end.hold, lastWordFilm + 1.2) : lastWordFilm + 0.9;
dur = Math.min(dur, COVER + cut.duration + (end ? end.hold + 2 : 1));
dur = +dur.toFixed(2);

{   // something new on screen every 2-4 s: find the dead stretches
  const ev = [COVER];
  for (const s of scenes) { ev.push(s.t0); for (const it of s.items || []) if (it.t != null) ev.push(it.t); for (const l of s.lines || []) if (l.t != null) ev.push(l.t); if (s.at != null) ev.push(s.at);
    for (const side of ['left', 'right']) for (const it of s[side]?.items || []) if (it.t != null) ev.push(it.t);
    if (!(s.items || []).some(it => it.t != null) && (s.items || []).length > 1) for (let j = 1; j < s.items.length; j++) ev.push(s.t0 + 0.35 + j * 0.6);
    ev.push(s.t1); }
  for (const z of zooms) ev.push(z.t0, z.t1);
  for (const b of background) ev.push(b.t);
  for (const o of overlays) ev.push(o.t0);
  for (const j of cut.joints || []) if (SB.punch !== false) ev.push(COVER + j);
  if (progress) ev.push(...progress.times);
  ev.push(end ? end.t0 : COVER + lastEnd);
  const xs = ev.filter(v => v != null).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > 4 && xs[i - 1] < (end ? end.t0 : COVER + lastEnd))
    warns.push(`dead air: nothing new on screen from ${xs[i - 1].toFixed(1)} to ${xs[i].toFixed(1)} s (${(xs[i] - xs[i - 1]).toFixed(1)} s); add an overlay, a zoom, an item or a scene`);
}
if (errors.length) { for (const e of errors) console.error(`error: ${e}`); for (const w of warns) console.error(`warn: ${w}`); process.exit(1); }

const theme = Object.assign({}, typeof brief.colors === 'object' ? brief.colors : {}, SB.theme || {});
const data = {
  title: SB.title || brief.title || '', slug: SB.slug || brief.slug || 'video', cover: COVER, dur,
  src: { w: face.W, h: face.H, fps: cut.fps, n: nFrames }, face: face.smooth, head: matte ? head : null, matte,
  words: words.map(w => ({ w: w.w, s: w.s, e: w.e })), joints: cut.joints, beats: beats.beats, bpm: beats.bpm, theme,
  story: { scenes, zooms, background, overlays, progress, end, camera: SB.camera !== false, captions: SB.captions !== false, punch: SB.punch !== false,
    watermark: SB.watermark || null, coverCard: { title: SB.cover?.title || SB.title || '', kicker: SB.cover?.kicker || '' }, assets },
};
mkdirSync(FILM, { recursive: true });
cpSync(join(HERE, '..', 'template'), FILM, { recursive: true });
writeFileSync(join(FILM, 'data.js'), `window.R2R = ${JSON.stringify(data)};\n`);
const fmt = t => `${t.toFixed(2).padStart(6)}s`;
console.log(`build: ${scenes.length} scenes, ${dur.toFixed(2)} s (cover ${COVER} s), ${words.length} words, matte ${matte ? 'on' : 'off'} -> r2r/film/`);
for (const s of scenes) console.log(`  ${fmt(s.t0)} - ${fmt(s.t1)}  ${s.layout.padEnd(6)} ${s.type.padEnd(8)} ${String(s.text || s.title || s.label || (s.items || []).map(i => i.text).join(' / ') || s.value || '').replace(/\n/g, ' / ').slice(0, 70)}`);
if (end) console.log(`  ${fmt(end.t0)} - ${fmt(dur)}  end     ${end.title || ''}`);
for (const w of warns) console.log(`warn: ${w}`);
