// raw2reel build, split styles (paper, toy, footage, orbit, swarm): r2r/story.json + the clip -> r2r/film/.
//   build-style.mjs --style orbit
// Resolves every anchor to seconds of the cut, checks the story against what the styles can draw and prints the
// timeline. Exit code 1 on errors; warnings are advice for the review pass. Fields: reference/styles.md.
import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { anchors } from './anchors.mjs';

export const STYLES = ['paper', 'toy', 'footage', 'orbit', 'swarm'];
const HERE = dirname(fileURLToPath(import.meta.url));
const WORK = resolve(process.env.R2R_WORK || 'r2r'), ROOT = dirname(WORK), FILM = join(WORK, 'film');
const style = process.argv[process.argv.indexOf('--style') + 1];
const errors = [], warns = [];
const fail = m => { console.error(`error: ${m}`); process.exit(1); };
const read = (p, hint) => { const f = join(WORK, p); if (!existsSync(f)) fail(`missing r2r/${p}: ${hint}`); try { return JSON.parse(readFileSync(f, 'utf8')); } catch (e) { fail(`r2r/${p} is not valid JSON: ${e.message}`); } };
if (!STYLES.includes(style)) fail(`unknown style "${style}" (one of classic, ${STYLES.join(', ')})`);

const words = read('cut/words.json', 'run `r2r cut`').words;
const clip = read('media/clip/clip.json', 'run `r2r analyze` (it prepares the clip for the split styles)');
const cut = read('cut/cut.json', 'run `r2r cut`');
const S = read('story.json', 'write it (reference/styles.md)');
const brief = existsSync(join(WORK, 'brief.json')) ? read('brief.json') : {};
if (clip.cut !== undefined && Math.abs(clip.cut - cut.duration) > 0.02) fail('the cut changed after the clip was prepared: run `r2r analyze` again');
const at = anchors(words, 0, errors), dur = clip.n / clip.fps;

const FIELDS = {   // what each scene type reads (besides type, at, hit, split)
  code: ['code', 'word', 'wordAt'], clock: ['label', 'run'], photo: ['label'], frames: ['label'], question: ['lines'], hub: ['title', 'tools'],
  panel: ['title', 'image', 'caption', 'number', 'label', 'items', 'plain', 'lines', 'ask', 'chips'],
};
const long = (what, s, n) => { if (String(s ?? '').length > n) warns.push(`${what}: "${s}" is long (over ${n} characters); it will be drawn small`); };
if (!Array.isArray(S.scenes) || !S.scenes.length) fail('story.json needs "scenes"');
const scenes = S.scenes.map((q, n) => {
  const what = `scene ${n + 1} (${q.type})`, F = FIELDS[q.type];
  if (!F) { errors.push(`${what}: unknown type (one of ${Object.keys(FIELDS).join(', ')})`); return { kind: q.type, at: 0 }; }
  for (const k of Object.keys(q)) if (!['type', 'at', 'hit', 'split', 'note', ...F].includes(k)) warns.push(`${what}: "${k}" does nothing here (${q.type} reads ${F.join(', ')})`);
  const s = { ...q, kind: q.type, at: n ? at(q.at, `${what} at`) : 0 };
  delete s.type; delete s.note;
  if (n && q.at == null) errors.push(`${what}: needs "at", the word it starts on`);
  if (q.hit != null) s.hit = at(q.hit, `${what} hit`); else delete s.hit;
  if (q.wordAt != null) { s.wordT = at(q.wordAt, `${what} wordAt`); delete s.wordAt; }
  for (const key of ['items', 'lines']) if (q[key]) s[key] = q[key].map((x, j) => {
    const o = typeof x === 'string' ? { text: x } : { ...x };
    if (o.at != null) o.t = at(o.at, `${what} ${key} ${j + 1}`);
    delete o.at; long(what, o.text, q.type === 'question' ? 16 : 28);
    return o;
  });
  if (q.tools) s.tools = q.tools.map(x => typeof x === 'string' ? { text: x } : x);
  if (q.split && q.split !== 'above') errors.push(`${what}: "split" is "above" or left out`);
  if (q.split && (!['orbit', 'swarm'].includes(style) || q.type === 'question')) warns.push(`${what}: "split": "above" is ignored ${q.type === 'question' ? 'in a question' : `in ${style} (only orbit and swarm turn the split over)`}`);
  if (q.type === 'code' && style === 'footage' && !q.word) warns.push(`${what}: footage builds the picture from its own source and shows no "code" lines; give it a "word"`);
  if (q.type === 'code' && style !== 'footage' && !q.code?.length) warns.push(`${what}: no "code" lines, generic ones are drawn; write 2-5 short lines about what is said`);
  for (const l of q.code || []) long(what, l, 34);
  if (q.type === 'photo' && q.label && ['orbit', 'swarm'].includes(style)) warns.push(`${what}: ${style} draws no "label" here`);
  if (q.type === 'question' && (!q.lines?.length || q.lines.length > 3)) errors.push(`${what}: needs 1-3 short "lines"`);
  if (q.type === 'hub') { if (!q.title) errors.push(`${what}: needs "title"`); const m = style === 'footage' ? 3 : 4; if ((q.tools || []).length > m) warns.push(`${what}: ${style} shows ${m} tools, the rest are left out`); if (!q.tools?.length) errors.push(`${what}: needs "tools" (the parts around it)`); long(what, q.title, 18); }
  if (q.type === 'panel') {
    const main = ['image', 'number', 'items', 'lines', 'ask'].filter(k => q[k]);
    if (main.length !== 1) errors.push(`${what}: needs exactly one of image, number, items, lines, ask (has ${main.join(', ') || 'none'})`);
    if ((q.items || []).length > 5) warns.push(`${what}: ${q.items.length} items; more than 5 will not read on a phone`);
    if (q.number && typeof q.number.to !== 'number') errors.push(`${what}: "number" needs a numeric "to"`);
    if (q.ask && !(S.handle ?? brief.handle)) warns.push(`${what}: an ask panel shows your handle big; set "handle"`);
    if (q.image) { const abs = resolve(ROOT, q.image); if (!existsSync(abs)) errors.push(`${what}: no file at ${q.image} (paths are relative to the project folder)`); s.image = relative(FILM, abs).split('\\').join('/'); }
  }
  long(what, q.label, 16); long(what, q.type === 'panel' ? q.title : '', 30);
  return s;
});
scenes.forEach((s, n) => {   // starts, hits and lengths, with the same 0.1 s lead the styles use
  const what = `scene ${n + 1} (${s.kind})`, a = n ? s.at - 0.1 : 0, b = scenes[n + 1] ? scenes[n + 1].at - 0.1 : dur + (S.hold ?? 0.3);
  if (b <= a) { errors.push(`${what}: starts at ${a.toFixed(2)} s, after the next scene (${b.toFixed(2)} s): scenes go in time order`); return; }
  if (s.hit != null && (s.hit < a || s.hit > b)) errors.push(`${what}: "hit" is at ${s.hit.toFixed(2)} s, outside its scene (${a.toFixed(2)}-${b.toFixed(2)} s)`);
  if (b - a < 0.9) warns.push(`${what}: lasts ${(b - a).toFixed(2)} s; give it at least 1 s or merge it with its neighbour`);
  if (['frames', 'photo'].includes(s.kind) && s.hit != null && b - s.hit < 0.6) warns.push(`${what}: its picture arrives on "hit" (${s.hit.toFixed(2)} s) and the scene ends ${(b - s.hit).toFixed(2)} s later; hit an earlier word or let it last 0.6 s more`);
  if (b - a > 5) warns.push(`${what}: lasts ${(b - a).toFixed(1)} s; something new every 2-4 s keeps people watching`);
  const land = [...(s.items || []), ...(s.lines || [])].filter(x => x.t != null && (x.t < a || x.t > b - 0.15));
  for (const x of land) warns.push(`${what}: "${x.text}" appears at ${x.t.toFixed(2)} s, outside its scene (${a.toFixed(2)}-${b.toFixed(2)} s)`);
  if (s.split === 'above' && scenes[n - 1]?.split !== 'above' && b - a < 1.4) warns.push(`${what}: the split turns over in 0.8 s; a flipped scene needs 1.5 s or more`);
});
const flips = scenes.filter((s, n) => s.split === 'above' && scenes[n - 1]?.split !== 'above').length;
if (['orbit', 'swarm'].includes(style) && flips > Math.max(2, dur / 12)) warns.push(`the split turns over ${flips} times: once or twice per 20 s is enough`);
if (!S.cover) warns.push('no "cover": frame 0 is the thumbnail on every platform, give it the hook in two short lines');
else { if (!Array.isArray(S.cover) || S.cover.length > 3) errors.push('"cover" is a list of 1-3 short lines'); else S.cover.forEach(l => long('cover', l, 16)); }
if (S.captions !== undefined) {   // hand-made caption groups must still say every word, in order
  let next = 0; const ok = Array.isArray(S.captions) && S.captions.length && S.captions.every(g => Array.isArray(g) && g[0] === next && g[1] >= g[0] && (next = g[1] + 1)) && next === words.length;
  if (!ok) errors.push(`"captions" is only for your own grouping: [[first word, last word], ...] covering words 0-${words.length - 1} without gaps; leave it out for automatic captions`);
}
if (errors.length) { for (const e of errors) console.error(`error: ${e}`); for (const w of warns) console.error(`warn: ${w}`); process.exit(1); }

const story = { style, cover: S.cover || null, coverSec: S.coverSeconds ?? 1, handle: S.handle ?? brief.handle ?? '', hold: S.hold ?? 0.3, ...(S.captions ? { captions: S.captions } : {}), ...(S.captionChars ? { captionChars: S.captionChars } : {}), ...(S.ring ? { ring: S.ring } : {}), scenes };
mkdirSync(FILM, { recursive: true });
cpSync(join(HERE, '..', 'styles'), FILM, { recursive: true });
writeFileSync(join(FILM, 'data.js'), `window.CLIP = ${JSON.stringify({ n: clip.n, fps: clip.fps, cuts: clip.cuts })};\nwindow.WORDS = ${JSON.stringify(words.map(w => [w.w, w.s, w.e]))};\nwindow.STORY = ${JSON.stringify(story, null, 1)};\n`);
const C = story.cover ? story.coverSec : 0, fmt = t => `${(C + t).toFixed(2).padStart(6)}s`;
console.log(`build: ${style}, ${scenes.length} scenes, ${(C + dur + story.hold).toFixed(2)} s (cover ${C} s), ${words.length} words -> r2r/film/`);
const q0 = n => S.scenes[n].image;
scenes.forEach((s, n) => console.log(`  ${fmt(n ? s.at - 0.1 : 0)} - ${fmt(scenes[n + 1] ? scenes[n + 1].at - 0.1 : dur)}  ${s.kind.padEnd(9)}${s.split === 'above' ? 'you above  ' : '           '}${String(s.title || s.label || s.word || (s.lines || s.items || []).map(x => x.text).join(' / ') || q0(n) || (s.ask ? 'ask' : '')).slice(0, 60)}`));
for (const w of warns) console.log(`warn: ${w}`);
