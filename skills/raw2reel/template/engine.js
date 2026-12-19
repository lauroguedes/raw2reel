/* raw2reel engine: a talking-head video with motion-graphics panels, drawn as a pure function of time.

   ?format=vertical (1080x1920) | landscape (1920x1080)
   window.seek(t)   draws frame t (seconds of film time); no clocks, no timers, no state carried between frames
   window.prep(t)   loads the images seek(t) needs (the renderer awaits it before every seek)
   window.CUES()    sound cues for the mix: {duration, cover, cues: [{t, type, gain, pan}]}
   window.AUDIT(t)  every text box drawn at t, for the safe-zone / size / overlap check
   Data: window.R2R from data.js (written by `r2r build` from r2r/storyboard.json and the analysis files).
   Film time = cover + cut time: the cover holds still first, then your recording plays from its start. */
(function () {
  'use strict';
  const D = window.R2R;
  const Q = new URLSearchParams(location.search);
  const OUT_FPS = +Q.get('fps') || 30;   // the video's frame rate: captions switch on whole frames (no ghosting between subframes)
  const LAND = Q.get('format') === 'landscape';
  const W = LAND ? 1920 : 1080, H = LAND ? 1080 : 1920, U = Math.min(W, H) / 1080;
  const cv = document.getElementById('c');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const S = D.story, COVER = D.cover, FPS = D.src.fps, NFR = D.src.n, SW = D.src.w, SH = D.src.h;
  const DURATION = D.dur;
  // platform-safe area: text and graphics stay inside it (TikTok / Reels / Shorts buttons and captions sit outside)
  const SAFE = LAND ? { x: 96, y: 76, w: 1728, h: 896 } : { x: 65, y: 211, w: 864, h: 1325 };
  const SX1 = SAFE.x + SAFE.w, SY1 = SAFE.y + SAFE.h;
  const TH = Object.assign({ bg: '#0B0C0F', card: '#15171C', card2: '#1E2128', line: '#2C3039', ink: '#F2EFE8', mute: '#8E94A0', accent: '#C8FF2E', accentInk: '#0B0C0F' }, D.theme || {});
  const DISP = '"R2R Display"', MONO = '"R2R Mono"';
  const MIN_TEXT = 36;   // px at 1080 on the short side

  /* ---------- maths ---------- */
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, p) => a + (b - a) * p;
  const inv = (a, b, x) => clamp((x - a) / (b - a));
  const ease = {
    out: p => 1 - Math.pow(1 - clamp(p), 3),
    inOut: p => (p = clamp(p)) < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2,
    expo: p => (p = clamp(p)) === 1 ? 1 : 1 - Math.pow(2, -10 * p),
  };
  function spring(t, k = 240, d = 22) {    // closed-form damped spring 0 -> 1, a little overshoot
    if (t <= 0) return 0;
    const w0 = Math.sqrt(k), z = d / (2 * w0);
    if (z >= 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
    const wd = w0 * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + (z * w0 / wd) * Math.sin(wd * t));
  }
  const pop = (t, t0, k, d) => spring(t - t0, k, d);
  const fadeIn = (t, t0, d = 0.25) => ease.out(inv(t0, t0 + d, t));
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]/g, '');

  /* ---------- text (every text box is recorded for AUDIT) ---------- */
  let REC = null, GROUP = '';
  const CENTRE = new Map();
  const font = (size, fam = DISP, w = 700) => `${w} ${size}px ${fam}`;
  function tw(str, size, fam = DISP, w = 700, track = 0) {
    ctx.save(); ctx.font = font(size, fam, w); ctx.letterSpacing = `${track * size}px`;
    const m = ctx.measureText(str).width; ctx.restore(); return m;
  }
  function wrap(str, maxW, size, fam = DISP, w = 700, track = 0) {
    const words = String(str).split(/\s+/).filter(Boolean), lines = [];
    let cur = '';
    for (const word of words) {
      const next = cur ? cur + ' ' + word : word;
      if (cur && tw(next, size, fam, w, track) > maxW) { lines.push(cur); cur = word; } else cur = next;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  // same number of lines at the narrowest width: "Know tools, / direct better", never "Know tools, direct / better"
  const BAL = new Map();
  function balance(str, maxW, size, n, fam, w, track) {
    if (n < 2) return wrap(str, maxW, size, fam, w, track);
    const key = [str, maxW, size, n, fam, w, track].join('|');
    if (!BAL.has(key)) {
      let lo = 0, hi = maxW;
      for (let k = 0; k < 14; k++) {
        const mid = (lo + hi) / 2, l = wrap(str, mid, size, fam, w, track);
        if (l.length <= n && l.every(x => tw(x, size, fam, w, track) <= mid)) hi = mid; else lo = mid;
      }
      BAL.set(key, wrap(str, hi, size, fam, w, track));
    }
    return BAL.get(key);
  }
  // biggest size from max down to min that fits in maxLines lines of maxW, lines balanced
  function fit(str, maxW, maxLines, max, min, fam = DISP, w = 700, track = 0) {
    for (let size = max; size >= min; size -= 2) {
      const lines = wrap(str, maxW, size, fam, w, track);
      if (lines.length <= maxLines && lines.every(l => tw(l, size, fam, w, track) <= maxW)) return { size, lines: balance(str, maxW, size, lines.length, fam, w, track) };
    }
    let size = min, lines = wrap(str, maxW, size, fam, w, track);
    const widest = Math.max(...lines.map(l => tw(l, size, fam, w, track)));
    if (widest > maxW) size = Math.max(min * 0.8, size * maxW / widest);   // a single long word: shrink to fit
    return { size, lines: wrap(str, maxW, size, fam, w, track) };
  }
  function record(x0, y0, x1, y1, size, str) {
    if (!REC || ctx.globalAlpha < 0.3) return;
    const m = ctx.getTransform(); let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      const px = m.a * x + m.c * y + m.e, py = m.b * x + m.d * y + m.f;
      a = Math.min(a, px); b = Math.min(b, py); c = Math.max(c, px); d = Math.max(d, py);
    }
    REC.push({ x0: a, y0: b, x1: c, y1: d, size: size * Math.hypot(m.a, m.b) / U, text: str, group: GROUP });
  }
  // draws one line; y = baseline. returns its width
  function text(str, x, y, size, o = {}) {
    const fam = o.fam || DISP, w = o.w || 700, track = o.track || 0;
    ctx.save();
    ctx.font = font(size, fam, w); ctx.letterSpacing = `${track * size}px`; ctx.textBaseline = 'alphabetic';
    const width = ctx.measureText(str).width;
    const x0 = o.align === 'center' ? x - width / 2 : o.align === 'right' ? x - width : x;
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    if (o.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = o.stroke; ctx.strokeStyle = o.strokeColor || 'rgba(0,0,0,.55)'; ctx.strokeText(str, x0, y); }
    if (o.shadow) { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = o.shadow; }
    ctx.fillStyle = o.color || TH.ink;
    ctx.fillText(str, x0, y);
    if (o.audit !== false) record(x0, y - size * 0.78, x0 + width, y + size * 0.24, size, str);
    ctx.restore();
    return width;
  }
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function box(x, y, w, h, r, fill, stroke, lw = 3) {
    rr(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }
  // pill label: x = left edge (or centre with align), y = top. returns {w, h}
  function chip(str, x, y, size, o = {}) {
    const fam = o.fam || MONO, padX = size * 0.62, h = size * 1.5, w = tw(str, size, fam, 700, o.track || 0.02) + padX * 2;
    const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
    box(x0, y, w, h, o.radius ?? h / 2, o.fill || TH.card2, o.stroke || null, o.lw || 3);
    text(str, x0 + w / 2, y + h / 2 + size * 0.36, size, { fam, w: 700, align: 'center', color: o.color || TH.ink, track: o.track || 0.02 });
    return { w, h };
  }

  /* ---------- time helpers ---------- */
  const words = D.words.map(w => ({ w: w.w, s: w.s + COVER, e: w.e + COVER }));
  const joints = (D.joints || []).map(j => j + COVER);
  const beats = D.beats || [];
  // 1 on a beat, decaying to 0 before the next: what makes lit things breathe with the music
  const beatPulse = t => { let last = -9; for (const b of beats) { if (b > t) break; last = b; } return Math.exp(-(t - last) * 9); };
  const snapBeat = (t, win = 0.18) => {
    let best = t, bd = win;
    for (const b of beats) { const d = Math.abs(b - t); if (d < bd) { bd = d; best = b; } }
    return best;
  };

  /* ---------- layouts ---------- */
  const SEAM = LAND ? 1000 : 1000;
  const GEO = {
    full: { pres: [0, 0, W, H], face: [0.5, LAND ? 0.42 : 0.37], panel: 0, cap: LAND ? [W / 2, 948, 1500] : [W / 2, 1420, SAFE.w] },
    split: LAND
      ? { pres: [SEAM, 0, W - SEAM, H], face: [0.5, 0.42], panel: 1, cap: [SEAM + (W - SEAM) / 2, 948, W - SEAM - 110] }
      : { pres: [0, SEAM, W, H - SEAM], face: [0.5, 0.4], panel: 1, cap: [W / 2, SEAM - 40, SAFE.w] },
    panel: { pres: LAND ? [W + 40, 0, W - SEAM, H] : [0, H + 40, W, H - SEAM], face: [0.5, 0.4], panel: 1, cap: LAND ? [W / 2, 948, 1500] : [W / 2, 1420, SAFE.w] },
  };
  // text behind you: pull back (when the matte allows) so there is room above your head for the words
  const FILL = Math.max(W / SW, H / SH);
  const BZ = D.matte ? clamp(LAND ? 0.72 : Math.min(0.72, (W * 2 / SW) / FILL), 0.3, 1) : 1;
  GEO.behind = Object.assign({}, GEO.full, { z: BZ });
  // badge: the graphics take the whole frame and you keep talking in a round window in the corner
  const BADGE = LAND ? { x: SAFE.x + 150, y: SAFE.y + SAFE.h - 150, r: 150 } : { x: SAFE.x + 140, y: SAFE.y + SAFE.h - 150, r: 140 };
  {
    const cx0 = BADGE.x + BADGE.r + 40;
    GEO.badge = { pres: GEO.panel.pres, face: [0.5, 0.4], panel: 1, cap: [(cx0 + SAFE.x + SAFE.w) / 2, BADGE.y + 20, SAFE.x + SAFE.w - cx0] };
  }
  const PANEL = {   // where a panel scene draws its content, per layout
    split: LAND ? { x: SAFE.x, y: SAFE.y + 24, w: SEAM - SAFE.x - 72, h: SAFE.h - 48 } : { x: SAFE.x, y: SAFE.y, w: SAFE.w, h: SEAM - 128 - SAFE.y },
    panel: LAND ? { x: SAFE.x + 80, y: SAFE.y + 24, w: SAFE.w - 160, h: SAFE.h - 48 } : { x: SAFE.x, y: SAFE.y, w: SAFE.w, h: SAFE.h },
    badge: LAND ? { x: SAFE.x + 80, y: SAFE.y + 24, w: SAFE.w - 160, h: SAFE.h - 48 - 330 } : { x: SAFE.x, y: SAFE.y, w: SAFE.w, h: SAFE.h - 350 },
  };
  const TR = 0.42;   // layout transition length
  // layout timeline: cover = full, each scene its layout, gaps = full, end card = panel
  const SCENES = S.scenes.map((s, k) => Object.assign({ k }, s));
  const segs = [{ t: 0, layout: 'full', scene: null }];
  {
    let cur = 0;
    for (const sc of SCENES) {
      const t0 = sc.snap === false ? sc.t0 : snapBeat(sc.t0);
      if (t0 > cur + 0.05 && segs[segs.length - 1].layout !== 'full') segs.push({ t: cur, layout: 'full', scene: null });
      segs.push({ t: t0, layout: sc.layout, scene: sc });
      sc.ts = t0;
      cur = sc.t1;
    }
    if (S.end) {
      if (S.end.t0 > cur + 0.05 && segs[segs.length - 1].layout !== 'full') segs.push({ t: cur, layout: 'full', scene: null });
      segs.push({ t: S.end.t0, layout: 'panel', scene: 'end' });
    } else if (segs[segs.length - 1].layout !== 'full') segs.push({ t: cur, layout: 'full', scene: null });
    for (let i = segs.length - 1; i > 0; i--) if (segs[i].layout === segs[i - 1].layout && segs[i].scene === null) segs.splice(i, 1);
  }
  const segAt = t => { let k = 0; for (let i = 0; i < segs.length; i++) if (t >= segs[i].t) k = i; return k; };
  function geoOf(layout) { return GEO[layout] || GEO.full; }
  function geometry(t) {
    const k = segAt(t), cur = geoOf(segs[k].layout);
    const prev = k > 0 ? geoOf(segs[k - 1].layout) : cur;
    const p = k > 0 ? ease.inOut(inv(segs[k].t, segs[k].t + TR, t)) : 1;
    const ps = k > 0 ? spring(t - segs[k].t, 170, 19) : 1;   // positions: a spring, so the frame lands with a little life
    const L = (a, b, q = ps) => a.map((v, i) => lerp(v, b[i], q));
    return { layout: segs[k].layout, p, ps, t0: segs[k].t, pres: L(prev.pres, cur.pres), face: L(prev.face, cur.face, p), cap: L(prev.cap, cur.cap, p), panel: lerp(prev.panel, cur.panel, p),
      z: lerp(prev.z || 1, cur.z || 1, p), from: segs[k - 1] ? segs[k - 1].layout : segs[k].layout };
  }

  /* ---------- images ---------- */
  const IMG = {};
  const pad5 = i => String(i).padStart(5, '0');
  const FR = i => `../media/frames/f${pad5(i)}.jpg`, CUT = i => `../media/matte/m${pad5(i)}.png`;
  // you, cut out: the matte (alpha) drawn first, the frame drawn 'source-in' on it; one canvas, fully redrawn per frame
  const OFF = document.createElement('canvas'); OFF.width = SW; OFF.height = SH;
  const octx = OFF.getContext('2d');
  function cutout(fimg, mimg) {
    octx.globalCompositeOperation = 'copy'; octx.drawImage(mimg, 0, 0, SW, SH);
    octx.globalCompositeOperation = 'source-in'; octx.drawImage(fimg, 0, 0, SW, SH);
    octx.globalCompositeOperation = 'source-over';
    return OFF;
  }
  const loadImg = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  async function need(src) { if (!(src in IMG)) IMG[src] = await loadImg(src); return IMG[src]; }
  const STATIC = [];
  if (S.assets) for (const v of Object.values(S.assets)) STATIC.push(v);
  const frameAt = t => clamp(Math.floor((t - COVER) * FPS + 1e-6), 0, NFR - 1);

  /* ---------- background styles (need the matte) ---------- */
  const BG = (S.background || []).slice().sort((a, b) => a.t - b.t);
  function bgAt(t) {   // [current style, previous style, crossfade 0..1]
    let cur = { style: 'original' }, prev = cur, start = -1;
    for (const b of BG) if (t >= b.t) { prev = cur; cur = b; start = b.t; }
    return [cur, prev, start < 0 ? 1 : ease.inOut(inv(start, start + 0.5, t))];
  }
  let matteOK = true;
  const behindAt = t => SCENES.find(sc => sc.layout === 'behind' && t >= sc.ts - 0.05 && t < sc.t1 + 0.3);
  const OVL = S.overlays || [];
  const ovlAt = (t, type) => OVL.filter(o => (!type || o.type === type) && t >= o.t0 - 0.05 && t < o.t1 + 0.4);
  const needsMatte = t => D.matte && (t < COVER ? !LAND : bgAt(t)[0].style !== 'original' || bgAt(t)[2] < 1 || !!behindAt(t) || geometry(t).z < 0.999
    || ovlAt(t).some(o => o.type === 'outline' || o.type === 'pulse'));

  /* ---------- the presenter ---------- */
  const REVEALS = [];   // moments something lands in a panel (filled once the panel helpers exist)
  function zoomAt(t) {
    let z = 1;
    for (const zz of S.zooms || []) {
      const e = ease.out(inv(zz.t0, zz.t0 + 0.28, t)) * (1 - ease.inOut(inv(zz.t1, zz.t1 + 0.32, t)));
      z *= 1 + (zz.scale - 1) * e;
    }
    let n = 0, shot = COVER;
    for (const j of joints) if (t >= j) { n++; shot = j; }
    if (S.punch !== false && n % 2 === 1) z *= 1.09;   // jump cuts become punch-ins: every other take is framed 9 % tighter
    if (S.camera !== false) {
      for (const sg of segs) if (sg.t <= t && sg.t > shot) shot = sg.t;
      z *= 1 + 0.035 * ease.inOut(inv(shot, shot + 7, t));     // a slow push inside every shot: the frame never sits dead
      for (const r of REVEALS) if (t > r && t < r + 0.45) z *= 1 + 0.018 * Math.sin(Math.PI * (t - r) / 0.45);   // the panel lands, the camera nods
    }
    return z;
  }
  function placement(t, rect, faceT, z = 1) { return placeFace(D.face[frameAt(t)], rect, faceT, zoomAt(t) * z); }
  function placeFace(f, rect, faceT, z) {
    const [x, y, w, h] = rect;
    f = f || [SW / 2, SH / 2, SH / 4];
    const s = Math.max(w / SW, h / SH) * z, dw = SW * s, dh = SH * s;
    let ox = x + faceT[0] * w - f[0] * s, oy = y + faceT[1] * h - f[1] * s;
    ox = dw >= w ? clamp(ox, x + w - dw, x) : x + w / 2 - f[0] * s;    // smaller than the frame: face centred
    oy = dh >= h ? clamp(oy, y + h - dh, y) : y + h - dh;              // ...and standing on the bottom edge
    const covers = ox <= x + 0.5 && oy <= y + 0.5 && ox + dw >= x + w - 0.5 && oy + dh >= y + h - 0.5;
    return { ox, oy, s, fx: ox + f[0] * s, fy: oy + f[1] * s, fs: f[2] * s, covers };
  }
  function blurFill(rect, fimg) {   // the frame, scaled to fill and blurred: what shows around a pulled-back cut-out
    const [x, y, w, h] = rect, k = Math.max(w / SW, h / SH) * 1.08;
    ctx.save(); ctx.filter = 'blur(28px) brightness(0.45)';
    ctx.drawImage(fimg, x + w / 2 - SW * k / 2, y + h / 2 - SH * k / 2, SW * k, SH * k);
    ctx.restore();
  }
  function drawBackdrop(style, t, rect, P, fimg) {
    const [x, y, w, h] = rect;
    if (style.style === 'original' && P.covers) { if (fimg) ctx.drawImage(fimg, P.ox, P.oy, SW * P.s, SH * P.s); return; }
    if (style.style === 'blur') {   // (original + pulled back falls through to studio: your room can't fill the frame)
      if (fimg && P.covers) { ctx.save(); ctx.filter = 'blur(16px) brightness(0.72)'; ctx.drawImage(fimg, P.ox - 20, P.oy - 20, SW * P.s + 40, SH * P.s + 40); ctx.restore(); }
      else if (fimg) blurFill(rect, fimg);
      return;
    }
    if (style.style === 'image' && IMG[style.src]) {
      const im = IMG[style.src], k = Math.max(w / im.width, h / im.height) * 1.06;
      const dx = (P.fx - (x + w / 2)) * 0.04;   // a touch of parallax with the face
      ctx.save(); ctx.filter = 'brightness(0.85)';
      ctx.drawImage(im, x + w / 2 - im.width * k / 2 - dx, y + h / 2 - im.height * k / 2, im.width * k, im.height * k);
      ctx.restore(); return;
    }
    // studio: a dark seamless backdrop with a soft accent glow behind the head
    const g = ctx.createRadialGradient(P.fx, P.fy - P.fs * 0.2, 0, P.fx, P.fy, Math.max(w, h) * 0.75);
    g.addColorStop(0, '#2A2F3A'); g.addColorStop(0.55, '#14171D'); g.addColorStop(1, '#08090B');
    ctx.fillStyle = style.style === 'color' ? (style.color || TH.bg) : g; ctx.fillRect(x, y, w, h);
    if (style.style !== 'color') {
      const gl = ctx.createRadialGradient(P.fx, P.fy, 0, P.fx, P.fy, P.fs * 2.4);
      gl.addColorStop(0, TH.accent + '1F'); gl.addColorStop(1, TH.accent + '00');
      ctx.fillStyle = gl; ctx.fillRect(x, y, w, h);
    }
  }
  function drawPresenter(t, rect, faceT, z = 1) {
    const [x, y, w, h] = rect;
    if (w < 2 || h < 2 || x >= W || y >= H) return null;
    const i = frameAt(t), fimg = IMG[FR(i)], cimg = IMG[CUT(i)];
    const P = placement(t, rect, faceT, cimg ? z : 1);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = TH.bg; ctx.fillRect(x, y, w, h);
    if ((needsMatte(t) || !P.covers) && cimg && fimg) {
      const [cur, prev, p] = bgAt(t);
      if (p < 1) drawBackdrop(prev, t, rect, P, fimg);
      ctx.save(); ctx.globalAlpha *= p; drawBackdrop(cur, t, rect, P, fimg); ctx.restore();
      const bh = behindAt(t);
      if (bh) drawBehindText(bh, t);
      for (const o of ovlAt(t, 'pulse')) drawPulse(o, t, P);
      ctx.drawImage(cutout(fimg, cimg), P.ox, P.oy, SW * P.s, SH * P.s);
      for (const o of ovlAt(t, 'outline')) drawOutline(o, t, P, cimg);
    } else if (fimg) {
      ctx.drawImage(fimg, P.ox, P.oy, SW * P.s, SH * P.s);
      const bh = behindAt(t);
      if (bh) { matteOK = false; drawBehindText(bh, t); matteOK = true; }   // no matte: the words go in front
    }
    for (const o of ovlAt(t, 'facebox')) drawFacebox(o, t, P, rect);
    ctx.restore();
    for (const o of ovlAt(t, 'callout')) drawCallout(o, t, P, rect);
    return P;
  }

  /* ---------- overlays: the tools at work, drawn on the footage ---------- */
  const ovA = (o, t) => clamp(Math.min(fadeIn(t, o.t0, 0.15), 1 - inv(o.t1, o.t1 + 0.3, t)));
  const SIL = document.createElement('canvas'); SIL.width = SW; SIL.height = SH;
  const sctx = SIL.getContext('2d');
  function drawOutline(o, t, P, cimg) {   // segmentation: you, tinted in the accent, swept in top to bottom like a scan
    const a = ovA(o, t); if (a <= 0.01) return;
    sctx.globalCompositeOperation = 'copy'; sctx.drawImage(cimg, 0, 0, SW, SH);
    sctx.globalCompositeOperation = 'source-in'; sctx.fillStyle = TH.accent; sctx.fillRect(0, 0, SW, SH);
    sctx.globalCompositeOperation = 'source-over';
    const sw = ease.inOut(inv(o.t0, o.t0 + 0.9, t)), y0 = P.oy, h = SH * P.s, ys = y0 + h * sw;
    ctx.save(); ctx.globalAlpha *= a;
    ctx.save(); ctx.beginPath(); ctx.rect(P.ox, y0, SW * P.s, ys - y0); ctx.clip();
    ctx.globalAlpha *= 0.16 + 0.24 * (1 - inv(o.t0 + 0.9, o.t0 + 1.6, t)) + 0.08 * beatPulse(t);
    ctx.drawImage(SIL, P.ox, P.oy, SW * P.s, SH * P.s);
    ctx.restore();
    if (sw > 0 && sw < 1) { ctx.fillStyle = TH.accent; ctx.globalAlpha *= 0.9; ctx.fillRect(P.ox, ys - 3, SW * P.s, 6); }
    ctx.restore();
  }
  function drawPulse(o, t, P) {   // the beat, as rings spreading out from behind you
    const a = ovA(o, t); if (a <= 0.01) return;
    ctx.save(); ctx.strokeStyle = TH.accent;
    for (const b of beats) {
      if (b < o.t0 - 0.05 || b > Math.min(t, o.t1)) continue;
      const e = (t - b) / 1.1; if (e > 1) continue;
      ctx.globalAlpha = a * 0.55 * (1 - e); ctx.lineWidth = 10 * (1 - e) + 2;
      ctx.beginPath(); ctx.arc(P.fx, P.fy, P.fs * (0.9 + 2.6 * ease.out(e)), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
  function drawFacebox(o, t, P, rect) {   // face tracking: brackets locked on the face, with its position read out
    const a = ovA(o, t); if (a <= 0.01) return;
    const e = pop(t, o.t0, 260, 20), hw = P.fs * 0.44 * (1 + 0.6 * (1 - clamp(e))), hh = hw * 1.25;
    const cx = P.fx, cy = P.fy - P.fs * 0.05, L = hw * 0.36;
    ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = TH.accent; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = cx + sx * hw, y = cy + sy * hh;
      ctx.beginPath(); ctx.moveTo(x, y - sy * L); ctx.lineTo(x, y); ctx.lineTo(x - sx * L, y); ctx.stroke();
    }
    ctx.globalAlpha *= 0.6; ctx.lineWidth = 3;   // crosshair
    ctx.beginPath(); ctx.moveTo(cx - 18, cy); ctx.lineTo(cx + 18, cy); ctx.moveTo(cx, cy - 18); ctx.lineTo(cx, cy + 18); ctx.stroke();
    ctx.restore();
    const f = D.face[frameAt(t)] || [SW / 2, SH / 2];
    const lab = String(o.label || 'FACE').toUpperCase(), xy = `x ${(f[0] / SW).toFixed(2)}  y ${(f[1] / SH).toFixed(2)}`;
    // label and live position on one row above the box (never down where the captions are)
    const cwid = tw(lab, 36, MONO, 700, 0.02) + 36 * 1.24, xw = tw(xy, 36, MONO, 500);
    const lx = clamp(cx - hw + (cy - hh - 78 < SAFE.y + (LAND ? 70 : 0) ? 24 : 0), SAFE.x, SAFE.x + SAFE.w - cwid - 16 - xw);
    let ly = cy - hh - 78;
    const lmin = Math.max(SAFE.y + (LAND ? 70 : 0), rect[1] + 24);   // inside the frame you are in, clear of the watermark
    if (ly < lmin) ly = Math.max(lmin, cy - hh + 22);   // no room above: inside the box, under its top edge
    ctx.save(); ctx.globalAlpha *= a * fadeIn(t, o.t0 + 0.15, 0.2);
    chip(lab, lx, ly, 36, { fill: TH.accent, color: TH.accentInk });
    ctx.restore();
    text(xy, lx + cwid + 16, ly + 40, 36, { fam: MONO, w: 500, color: TH.ink, alpha: a * fadeIn(t, o.t0 + 0.25, 0.2), stroke: 6 });
  }
  function drawCallout(o, t, P, rect) {   // a label pinned beside your face, on a leader line
    const a = ovA(o, t); if (a <= 0.01 || !o.text) return;
    const [x, y, w, h] = rect, size = 44;
    const tw0 = tw(String(o.text), size, DISP, 700) + 56;
    const roomR = Math.min(x + w, SAFE.x + SAFE.w) - (P.fx + P.fs * 0.9), roomL = (P.fx - P.fs * 0.9) - Math.max(x, SAFE.x);
    let side = o.side || (roomR >= roomL ? 'right' : 'left');
    if (Math.max(roomR, roomL) < 280 && !o.side) side = 'top';   // no room beside the face: above the head
    const top = SAFE.y + (LAND || !S.watermark ? 0 : 0) + (LAND && S.watermark ? 60 : 0);
    const bw = side === 'top' ? Math.min(tw0, SAFE.w) : Math.min(tw0, Math.max(roomR, roomL) - 20, SAFE.w);
    const bx = side === 'top' ? clamp(P.fx - bw / 2, SAFE.x, SAFE.x + SAFE.w - bw)
      : side === 'right' ? Math.min(SAFE.x + SAFE.w - bw, P.fx + P.fs * 0.75) : Math.max(SAFE.x, P.fx - P.fs * 0.75 - bw);
    const by = side === 'top' ? clamp(P.fy - P.fs * 1.25 - 76, Math.max(y, top), Math.min(y + h, SAFE.y + SAFE.h) - 80)
      : clamp(P.fy - 38 - P.fs * 0.35, Math.max(y, top), Math.min(y + h, SAFE.y + SAFE.h) - 80);
    const e = pop(t, o.t0, 280, 20), line = ease.out(inv(o.t0, o.t0 + 0.25, t));
    const ax = side === 'top' ? P.fx : side === 'right' ? P.fx + P.fs * 0.4 : P.fx - P.fs * 0.4, ay = side === 'top' ? P.fy - P.fs * 0.75 : P.fy - P.fs * 0.15;
    const ex = side === 'top' ? bx + bw / 2 : side === 'right' ? bx : bx + bw, ey = side === 'top' ? by + 76 : by + 38;
    ctx.save(); ctx.globalAlpha *= a;
    ctx.strokeStyle = TH.accent; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(lerp(ax, ex, line), lerp(ay, ey, line)); ctx.stroke();
    ctx.beginPath(); ctx.arc(ax, ay, 8, 0, Math.PI * 2); ctx.fillStyle = TH.accent; ctx.fill();
    if (e > 0.001) {
      ctx.translate(ex, ey); ctx.scale(e, e); ctx.translate(-ex, -ey);
      const f = fit(String(o.text), bw - 56, 1, size, 36);
      box(bx, by, bw, 76, 38, TH.card, TH.accent, 3);
      text(f.lines[0], bx + bw / 2, by + 38 + f.size * 0.36, f.size, { align: 'center', audit: e > 0.9 });
    }
    ctx.restore();
  }
  function drawBadge(t, G) {   // badge layout: you, in a round window, still talking
    const into = G.layout === 'badge', from = G.from === 'badge';
    if (!into && !from) return;
    const s = into ? spring(t - G.t0 - 0.12, 220, 17) : 1 - ease.inOut(inv(G.t0, G.t0 + 0.25, t));
    if (s <= 0.01) return;
    const i = frameAt(t), fimg = IMG[FR(i)]; if (!fimg) return;
    const f = D.face[i] || [SW / 2, SH / 2, SH / 4], cw = Math.min(SW, SH, f[2] * 2.7);
    const sx = clamp(f[0] - cw / 2, 0, SW - cw), sy = clamp(f[1] - cw * 0.45, 0, SH - cw), R = BADGE.r;
    GROUP = 'badge';
    ctx.save(); ctx.translate(BADGE.x, BADGE.y); ctx.scale(s, s);
    const bp = beatPulse(t);   // a ring that breathes on the beat
    ctx.save(); ctx.globalAlpha *= 0.35 * bp; ctx.strokeStyle = TH.accent; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, R + 10 + 16 * (1 - bp), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fillStyle = TH.card; ctx.fill();
    ctx.save(); ctx.clip(); ctx.drawImage(fimg, sx, sy, cw, cw, -R, -R, 2 * R, 2 * R); ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.strokeStyle = TH.accent; ctx.lineWidth = 6; ctx.stroke();
    ctx.restore();
  }
  function behindLayout(sc) {   // computed once per scene: the words hold still while you move in front of them
    if (sc._bl) return sc._bl;
    // where the top of your head gets to during the scene (highest point), framed as the settled text-behind layout
    const G = GEO.behind, z0 = G.z || 1;
    let headTop = Infinity;
    for (let t = sc.ts + 0.45; t <= Math.max(sc.ts + 0.45, sc.t1); t += 1 / FPS) {
      const i = frameAt(t), P = placeFace(D.face[i], G.pres, G.face, zoomAt(t) * z0);
      const ht = D.head && D.head[i] >= 0 ? P.oy + D.head[i] * P.s : P.fy - P.fs * 1.05;   // measured, or estimated from the face
      headTop = Math.min(headTop, ht);
    }
    const [x, , w] = G.pres, maxW = Math.min(w, SAFE.w) * 0.96;
    const paras = String(sc.text).toUpperCase().split('\n');
    const top = SAFE.y + 8 + (!LAND && S.watermark ? 64 : 0);          // clear of the watermark (top right here)
    const sink = 0.22;                                                  // the last line's foot sinks 22 % behind your head
    let size = LAND ? 240 : 220, lines = [];
    for (; size >= 84; size -= 6) {
      lines = paras.flatMap(p => wrap(p, maxW, size, DISP, 700, -0.03));
      if (lines.length > 3 || lines.some(l => tw(l, size, DISP, 700, -0.03) > maxW)) continue;
      if (headTop + size * sink - (lines.length - 1) * size * 0.9 - size * 0.78 >= top) break;
    }
    const lh = size * 0.9;
    let base = headTop + size * sink;                                   // baseline of the last line
    base = Math.max(base, top + size * 0.78 + (lines.length - 1) * lh);   // no room above the head: slide down
    base = Math.min(base, SY1 - size * 0.24);
    return (sc._bl = { x: x + w / 2, lines, size, lh, base });
  }
  function drawBehindText(sc, t) {
    const a = fadeIn(t, sc.ts, 0.3) * (1 - inv(sc.t1, sc.t1 + 0.3, t));
    if (a <= 0) return;
    GROUP = 'behind' + sc.k;
    const { x, lines, size, lh, base } = behindLayout(sc);
    ctx.save(); ctx.globalAlpha *= a;
    lines.forEach((ln, r) => {
      const rise = (1 - ease.out(inv(sc.ts + r * 0.08, sc.ts + r * 0.08 + 0.4, t))) * 60;
      const y = base - (lines.length - 1 - r) * lh + rise;
      text(ln, x, y, size, { align: 'center', color: r === lines.length - 1 ? TH.accent : TH.ink, track: -0.03, shadow: matteOK ? 0 : 30 });
    });
    ctx.restore();
  }

  /* ---------- captions: short phrases, the spoken word lit ---------- */
  const CHUNKS = [];
  {
    const maxC = LAND ? 26 : 22;
    let cur = [];
    const flush = () => { if (cur.length) CHUNKS.push(cur); cur = []; };
    words.forEach((w, i) => {
      const prev = words[i - 1];
      if (cur.length && (w.s - prev.e > 0.35 || cur.length >= 3 || (cur.map(x => x.w).join(' ') + ' ' + w.w).length > maxC || joints.some(j => Math.abs(j - w.s) < 0.2 && j > prev.e - 0.05))) flush();
      cur.push(w);
      if (/[.?!,;:]$/.test(w.w)) flush();
    });
    flush();
    CHUNKS.forEach((c, k) => { const nx = CHUNKS[k + 1]; c.t0 = c[0].s - 0.05; c.t1 = nx && nx[0].s - c[c.length - 1].e < 0.6 ? nx[0].s - 0.05 : c[c.length - 1].e + 0.35; });
  }
  function drawCaptions(t, G, alpha) {
    if (alpha <= 0.01) return;
    t = Math.floor(t * OUT_FPS + 1e-4) / OUT_FPS;
    const c = CHUNKS.find(ch => t >= ch.t0 && t < ch.t1);
    if (!c) return;
    GROUP = 'captions';
    // a layout change moves the caption line: fade out where it was, fade in where it goes (never slide)
    const Gq = geometry(t);
    let cap = geoOf(Gq.layout).cap;
    if (Gq.p < 1 && Gq.from !== Gq.layout) {
      if (Gq.p < 0.5) { cap = geoOf(Gq.from).cap; alpha *= 1 - 2 * Gq.p; } else alpha *= 2 * Gq.p - 1;
      if (alpha <= 0.01) return;
    }
    const [cx, cy, maxW] = cap;
    let size = LAND ? 54 : 60;
    const span = sz => c.reduce((a, w) => a + tw(w.w, sz), 0) + tw(' ', sz) * 1.35 * (c.length - 1);   // spaces widened: room for the pop
    const wid = span(size);
    if (wid > maxW) size = Math.max(44, size * maxW / wid);
    const sp = tw(' ', size) * 1.35, total = span(size);
    const k = 0.92 + 0.08 * ease.out(inv(c.t0, c.t0 + 0.12, t)), rise = (1 - ease.out(inv(c.t0, c.t0 + 0.16, t))) * 18;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(cx, cy - rise); ctx.scale(k, k);   // drops in from just above
    let x = -total / 2;
    c.forEach((w, i) => {
      const on = t >= w.s - 0.03 && (i === c.length - 1 || t < c[i + 1].s - 0.03);
      const ww = tw(w.w, size), bump = t >= w.s - 0.03 ? 0.07 * Math.sin(Math.PI * inv(w.s - 0.03, w.s + 0.2, t)) : 0;   // the spoken word pops
      ctx.save(); ctx.translate(x + ww / 2, 0); ctx.scale(1 + bump, 1 + bump);
      text(w.w, -ww / 2, 0, size, { color: on ? TH.accent : TH.ink, stroke: 10 * U, shadow: 16 });
      ctx.restore();
      x += ww + sp;
    });
    ctx.restore();
  }

  /* ---------- panel scenes ---------- */
  const itemTimes = (sc, n) => (sc.items || []).map((it, k) => it.t != null ? it.t : sc.ts + 0.35 + k * Math.min(0.7, Math.max(0.3, (sc.t1 - sc.ts - 0.8) / Math.max(1, n))));
  for (const sc of SCENES) {
    if (sc.layout === 'behind') continue;
    const n = (sc.items || []).length;
    if (n) itemTimes(sc, n).forEach(x => REVEALS.push(x));
    if (sc.at != null) REVEALS.push(sc.at);
  }
  if (S.progress) S.progress.times.forEach(x => REVEALS.push(x));
  function header(sc, t, b, y) {   // kicker + title at the top of a panel; returns the y below it
    if (sc.kicker) {
      const a = fadeIn(t, sc.ts + 0.05);
      text(String(sc.kicker).toUpperCase(), b.x, y + 36, 36, { fam: MONO, color: TH.accent, track: 0.08, alpha: a });
      y += 36 + 26;
    }
    if (sc.title) {
      const f = fit(sc.title, b.w, 2, LAND ? 76 : 72, 48);
      f.lines.forEach((ln, r) => {
        const p = ease.out(inv(sc.ts + 0.05 + r * 0.06, sc.ts + 0.45 + r * 0.06, t));
        text(ln, b.x, y + f.size * 0.86 + r * f.size * 1.08 + (1 - p) * 34, f.size, { alpha: p });
      });
      y += f.lines.length * f.size * 1.08 + 34;
    }
    return y;
  }
  const DRAW = {
    title(sc, t, b) {
      const f = fit(sc.text || sc.title, b.w, 3, LAND ? 110 : 104, 56);
      const sub = sc.sub ? fit(sc.sub, b.w, 2, 48, 38, DISP, 500) : null;
      const kh = sc.kicker ? 62 : 0, lh = f.size * 1.04;
      const hgt = kh + f.lines.length * lh + (sub ? 28 + sub.lines.length * sub.size * 1.2 : 0);
      let y = b.y + Math.max(0, (b.h - hgt) / 2);
      if (sc.kicker) { text(String(sc.kicker).toUpperCase(), b.x, y + 36, 36, { fam: MONO, color: TH.accent, track: 0.08, alpha: fadeIn(t, sc.ts) }); y += kh; }
      let wi = 0;
      f.lines.forEach((ln, r) => {
        let x = b.x;
        const ws = ln.split(' ');
        ctx.save(); ctx.beginPath(); ctx.rect(b.x - 10, y + r * lh - 10, b.w + 20, lh + 24); ctx.clip();
        ws.forEach(word => {
          const t0 = sc.ts + 0.06 + wi++ * 0.07, p = ease.out(inv(t0, t0 + 0.4, t));
          const hot = (sc.accent || []).map(norm).includes(norm(word));
          x += text(word, x, y + r * lh + f.size * 0.84 + (1 - p) * f.size, f.size, { color: hot ? TH.accent : TH.ink, track: -0.02, audit: p > 0.9 }) + tw(' ', f.size);
        });
        ctx.restore();
      });
      if (sub) {
        const y2 = y + f.lines.length * lh + 28, a = fadeIn(t, sc.ts + 0.5, 0.35);
        sub.lines.forEach((ln, r) => text(ln, b.x, y2 + sub.size * (0.9 + r * 1.2), sub.size, { w: 500, color: TH.mute, alpha: a }));
      }
    },
    list(sc, t, b) {
      let y = header(sc, t, b, b.y);
      const items = sc.items || [], T = itemTimes(sc, items.length), n = items.length;
      const room = b.y + b.h - y, gap = 18;
      let size = LAND ? 50 : 48;
      const rows = items.map(it => fit(it.text, b.w - 110, 2, size, 38));
      size = Math.min(...rows.map(r => r.size));
      const rh = rows.map(r => Math.max(78, r.lines.length * size * 1.12 + 24));
      const totalH = rh.reduce((a, v) => a + v, 0) + gap * (n - 1);
      if (totalH < room) y += (room - totalH) / 2 * 0.6;
      const lastOn = T.filter(x => t >= x).length - 1;
      items.forEach((it, k) => {
        const p = pop(t, T[k], 260, 24);
        if (p <= 0.001) { y += rh[k] + gap; return; }
        const dim = k < lastOn ? 1 - 0.45 * ease.out(inv(T[k + 1], T[k + 1] + 0.3, t)) : 1;
        ctx.save(); ctx.globalAlpha *= clamp(p * 1.5) * dim; ctx.translate((1 - Math.min(1, p)) * -40, 0);
        chip(String(k + 1).padStart(2, '0'), b.x, y + rh[k] / 2 - 27, 36, { fill: k === lastOn ? TH.accent : TH.card2, color: k === lastOn ? TH.accentInk : TH.mute });
        const ls = fit(it.text, b.w - 110, 2, size, 38).lines;
        ls.forEach((ln, r) => text(ln, b.x + 110, y + rh[k] / 2 - (ls.length - 1) * size * 0.56 + size * 0.36 + r * size * 1.12, size));
        ctx.restore();
        y += rh[k] + gap;
      });
    },
    steps(sc, t, b) {
      let y = header(sc, t, b, b.y);
      const items = sc.items || [], n = items.length, T = itemTimes(sc, n);
      const room = b.y + b.h - y, gap = LAND ? 34 : 30;
      const nh = Math.min(LAND ? 118 : 104, (room - gap * (n - 1)) / n);
      const size = Math.min(LAND ? 46 : 44, nh * 0.42);
      const tot = n * nh + (n - 1) * gap;
      y += Math.max(0, (room - tot) / 2);
      const x0 = b.x + 4, bw = b.w - 8;
      items.forEach((it, k) => {
        const yk = y + k * (nh + gap), on = t >= T[k], p = pop(t, T[k], 260, 24), shown = fadeIn(t, sc.ts + 0.1 + k * 0.05, 0.3);
        if (k > 0) {   // connector, filled with the accent as the step lights
          const cx = x0 + 52, ya = yk - gap, fill = ease.inOut(inv(T[k] - 0.25, T[k] + 0.05, t));
          ctx.save(); ctx.globalAlpha *= shown;
          ctx.fillStyle = TH.line; ctx.fillRect(cx - 3, ya, 6, gap);
          ctx.fillStyle = TH.accent; ctx.fillRect(cx - 3, ya, 6, gap * fill);
          ctx.restore();
        }
        ctx.save(); ctx.globalAlpha *= shown;
        const sc2 = on ? 1 + 0.04 * Math.sin(Math.PI * clamp(p)) : 1;
        ctx.translate(x0 + bw / 2, yk + nh / 2); ctx.scale(sc2, sc2); ctx.translate(-(x0 + bw / 2), -(yk + nh / 2));
        box(x0, yk, bw, nh, 22, on ? TH.card2 : TH.card, on ? TH.accent : TH.line, on ? 4 : 2);
        ctx.beginPath(); ctx.arc(x0 + 52, yk + nh / 2, 20, 0, Math.PI * 2); ctx.fillStyle = on ? TH.accent : TH.line; ctx.fill();
        const ls = fit(it.text, bw - 130, 2, size, 36).lines, sz = fit(it.text, bw - 130, 2, size, 36).size;
        ls.forEach((ln, r) => text(ln, x0 + 100, yk + nh / 2 - (ls.length - 1) * sz * 0.55 + sz * 0.36 + r * sz * 1.1, sz, { color: on ? TH.ink : TH.mute }));
        ctx.restore();
      });
    },
    stat(sc, t, b) {
      const t0 = sc.at != null ? sc.at : sc.ts + 0.2;
      const v = Number(sc.value) || 0, p = ease.out(inv(t0, t0 + 0.9, t));
      const dec = String(sc.value).includes('.') ? String(sc.value).split('.')[1].length : 0;
      const val = `${sc.prefix || ''}${(v * p).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}${sc.suffix || ''}`;
      const big = fit(`${sc.prefix || ''}${v.toLocaleString('en-US', { minimumFractionDigits: dec })}${sc.suffix || ''}`, b.w, 1, LAND ? 240 : 230, 90).size;
      const lab = sc.label ? fit(sc.label, b.w, 2, 52, 38, DISP, 500) : null;
      const hgt = (sc.kicker ? 62 : 0) + big * 0.9 + (lab ? 30 + lab.lines.length * lab.size * 1.2 : 0);
      let y = b.y + Math.max(0, (b.h - hgt) / 2);
      if (sc.kicker) { text(String(sc.kicker).toUpperCase(), b.x, y + 36, 36, { fam: MONO, color: TH.accent, track: 0.08, alpha: fadeIn(t, sc.ts) }); y += 62; }
      const s2 = 0.9 + 0.1 * pop(t, t0, 200, 18);
      ctx.save(); ctx.translate(b.x, y + big * 0.82); ctx.scale(s2, s2);
      text(val, 0, 0, big, { color: TH.accent, track: -0.03, alpha: fadeIn(t, sc.ts, 0.2) });
      ctx.restore();
      if (lab) lab.lines.forEach((ln, r) => text(ln, b.x, y + big * 0.9 + 30 + lab.size * (0.9 + r * 1.2), lab.size, { w: 500, color: TH.ink, alpha: fadeIn(t, t0 + 0.3) }));
    },
    quote(sc, t, b) {
      const f = fit(sc.text, b.w - 20, 5, LAND ? 68 : 64, 40);
      const hgt = 120 + f.lines.length * f.size * 1.18 + (sc.by ? 70 : 0);
      let y = b.y + Math.max(0, (b.h - hgt) / 2);
      text('\u201C', b.x - 6, y + 150, 200, { color: TH.accent, alpha: fadeIn(t, sc.ts), audit: false });
      y += 120;
      // light the quote word by word as it is spoken (matched to the transcript), else across the scene
      const qw = f.lines.join(' ').split(' ');
      const spoken = words.filter(w => w.s >= sc.ts - 0.3 && w.s < sc.t1);
      let j = 0;
      const lit = qw.map((w, k) => {
        for (let m = j; m < spoken.length; m++) if (norm(spoken[m].w) === norm(w)) { j = m + 1; return spoken[m].s; }
        return sc.ts + (sc.t1 - sc.ts) * k / qw.length;
      });
      let k = 0;
      f.lines.forEach((ln, r) => {
        let x = b.x;
        ln.split(' ').forEach(w => {
          const on = t >= lit[k++];
          x += text(w, x, y + f.size * (0.9 + r * 1.18), f.size, { color: on ? TH.ink : TH.mute, alpha: fadeIn(t, sc.ts + 0.1) }) + tw(' ', f.size);
        });
      });
      if (sc.by) text(`\u2014 ${sc.by}`, b.x, y + f.lines.length * f.size * 1.18 + 56, 38, { fam: MONO, color: TH.mute, alpha: fadeIn(t, sc.ts + 0.4) });
    },
    compare(sc, t, b) {
      let y = header(sc, t, b, b.y);
      const gap = 24, cw = (b.w - gap) / 2, cols = [sc.left || {}, sc.right || {}];
      const n = Math.max(...cols.map(c => (c.items || []).length), 1);
      const all = [...(cols[0].items || []), ...(cols[1].items || [])];
      const T = itemTimes({ items: all, ts: sc.ts, t1: sc.t1 }, all.length);
      const size = LAND ? 44 : 40, rowH = size * 2.4;
      const ch = Math.min(b.y + b.h - y, 100 + n * rowH + 30);
      cols.forEach((c, ci) => {
        const x = b.x + ci * (cw + gap), a = fadeIn(t, sc.ts + 0.1 + ci * 0.15, 0.3);
        ctx.save(); ctx.globalAlpha *= a;
        box(x, y, cw, ch, 26, ci ? TH.card2 : TH.card, ci ? TH.accent : TH.line, ci ? 4 : 2);
        text(String(c.label || (ci ? 'After' : 'Before')).toUpperCase(), x + 30, y + 64, 36, { fam: MONO, color: ci ? TH.accent : TH.mute, track: 0.06 });
        (c.items || []).forEach((it, k) => {
          const tk = T[ci * (cols[0].items || []).length + k], p = pop(t, tk, 260, 24);
          if (p <= 0.001) return;
          const f = fit(it.text || it, cw - 60, 2, size, 36);
          ctx.save(); ctx.globalAlpha *= clamp(p * 1.5);
          f.lines.forEach((ln, r) => text(ln, x + 30, y + 120 + k * rowH + f.size * (0.8 + r * 1.1), f.size, { color: ci ? TH.ink : TH.mute }));
          ctx.restore();
        });
        ctx.restore();
      });
    },
    chips(sc, t, b) {
      let y = header(sc, t, b, b.y);
      const items = sc.items || [], T = itemTimes(sc, items.length);
      const size = LAND ? 44 : 42, h = size * 1.5, gx = 18, gy = 20;
      const rows = [[]]; let rw = 0;
      items.forEach((it, k) => {
        const w = tw(String(it.text).toUpperCase(), size, MONO, 700, 0.02) + size * 1.24;
        if (rw + w > b.w && rows[rows.length - 1].length) { rows.push([]); rw = 0; }
        rows[rows.length - 1].push({ k, w, s: String(it.text).toUpperCase() }); rw += w + gx;
      });
      const tot = rows.length * h + (rows.length - 1) * gy;
      y += Math.max(0, (b.y + b.h - y - tot) / 2);
      rows.forEach((row, r) => {
        let x = b.x;
        row.forEach(c => {
          const shown = fadeIn(t, sc.ts + 0.1 + c.k * 0.04, 0.25), lit = pop(t, T[c.k], 300, 20);
          ctx.save(); ctx.globalAlpha *= shown;
          const s2 = 1 + 0.08 * Math.sin(Math.PI * clamp(lit));
          ctx.translate(x + c.w / 2, y + r * (h + gy) + h / 2); ctx.scale(s2, s2);
          chip(c.s, 0, -h / 2, size, { align: 'center', fill: lit > 0.5 ? TH.accent : TH.card2, color: lit > 0.5 ? TH.accentInk : TH.mute });
          ctx.restore();
          x += c.w + gx;
        });
      });
    },
    terminal(sc, t, b) {
      let y = header(sc, t, b, b.y);
      const lines = sc.lines || [], n = lines.length;
      const size = LAND ? 40 : 38, lh = size * 1.55;
      const T = lines.map((l, k) => l.t != null ? l.t : sc.ts + 0.3 + k * 0.9);
      const rows = lines.reduce((acc, l) => acc + wrap(String(l.text).replace(/^>\s*/, ''), b.w - 110, size, MONO, 500).length, 0);
      const hgt = Math.min(b.y + b.h - y, 70 + Math.max(2, rows) * lh + 34);
      const a = fadeIn(t, sc.ts, 0.25);
      ctx.save(); ctx.globalAlpha *= a;
      box(b.x, y, b.w, hgt, 24, '#07080A', TH.line, 2);
      ['#FF5F57', '#FEBC2E', '#28C840'].forEach((c, k) => { ctx.beginPath(); ctx.arc(b.x + 36 + k * 30, y + 34, 9, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); });
      let yy = y + 70 + size;
      lines.forEach((l, k) => {
        if (t < T[k]) return;
        const isOut = String(l.text).startsWith('>');
        const str = isOut ? String(l.text).slice(1).trim() : String(l.text);
        const chars = isOut ? str.length : Math.floor((t - T[k]) * 34);
        const shownStr = str.slice(0, chars);
        const ls = wrap(shownStr || ' ', b.w - 110, size, MONO, 500);
        ls.forEach((ln, r) => {
          if (!isOut && r === 0) text('$', b.x + 32, yy, size, { fam: MONO, color: TH.accent });
          text(ln, b.x + (isOut ? 32 : 76), yy, size, { fam: MONO, w: 500, color: isOut ? TH.mute : TH.ink, audit: chars >= str.length });
          if (r < ls.length - 1) yy += lh;
        });
        const typing = !isOut && chars < str.length;
        const last = k === lines.filter((_, j) => t >= T[j]).length - 1;
        if ((typing || last) && Math.floor(t * 2.4) % 2 === 0) {
          const cx = b.x + (isOut ? 32 : 76) + tw(ls[ls.length - 1], size, MONO, 500) + 6;
          ctx.fillStyle = TH.accent; ctx.fillRect(cx, yy - size * 0.8, size * 0.55, size * 0.95);
        }
        yy += lh;
      });
      ctx.restore();
    },
    image(sc, t, b) {
      let y = header(sc, t, b, b.y);
      const im = IMG[sc.src];
      const capH = sc.caption ? 70 : 0, h = b.y + b.h - y - capH, p = pop(t, sc.ts + 0.05, 200, 22);
      ctx.save(); ctx.globalAlpha *= clamp(p * 1.4);
      ctx.translate(b.x + b.w / 2, y + h / 2); ctx.scale(0.94 + 0.06 * p, 0.94 + 0.06 * p); ctx.translate(-(b.x + b.w / 2), -(y + h / 2));
      rr(b.x, y, b.w, h, 28); ctx.save(); ctx.clip();
      if (im) {
        const k = Math.max(b.w / im.width, h / im.height) * (1 + 0.06 * inv(sc.ts, sc.t1, t));
        ctx.drawImage(im, b.x + b.w / 2 - im.width * k / 2, y + h / 2 - im.height * k / 2, im.width * k, im.height * k);
      } else { ctx.fillStyle = TH.card2; ctx.fillRect(b.x, y, b.w, h); }
      ctx.restore();
      rr(b.x, y, b.w, h, 28); ctx.strokeStyle = TH.line; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
      if (sc.caption) text(sc.caption, b.x, y + h + 56, 40, { w: 500, color: TH.mute, alpha: fadeIn(t, sc.ts + 0.3) });
    },
    sticker(sc, t, b) {
      let y = header(sc, t, b, b.y);
      const im = IMG[sc.src];
      if (!im) return;
      const lab = sc.label ? 90 : 0, room = b.y + b.h - y - lab;
      const k = Math.min(room * 0.95 / im.height, b.w * 0.8 / im.width);
      const p = pop(t, sc.at != null ? sc.at : sc.ts + 0.1, 220, 16);
      if (p <= 0.001) return;
      const cx = b.x + b.w / 2, cy = y + room / 2;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate((-6 + 6 * (1 - Math.min(1, p))) * Math.PI / 180); ctx.scale(p, p);
      ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
      ctx.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k);
      ctx.restore();
      if (sc.label) { ctx.save(); ctx.globalAlpha *= fadeIn(t, sc.ts + 0.4); chip(String(sc.label).toUpperCase(), cx, y + room + 12, 40, { align: 'center', fill: TH.accent, color: TH.accentInk }); ctx.restore(); }
    },
  };
  DRAW.behind = () => {};   // drawn behind the presenter (drawBehindText)

  /* ---------- progress strip (optional): "TOOLS 03 / 10" and a lit chip per item ---------- */
  const PG = S.progress;
  function drawProgress(t, b, alpha) {
    if (!PG || alpha <= 0.01 || t < PG.times[0] - 0.4) return 0;
    GROUP = 'progress';
    const n = PG.items.length, done = PG.times.filter(x => t >= x).length;
    const label = `${String(PG.label || '').toUpperCase()} ${String(done).padStart(2, '0')}/${String(n).padStart(2, '0')}`.trim();
    const lw = tw(label, 36, MONO, 700, 0.04), gap = 10, ch = 52;
    let cw = Math.min(84, (b.w - lw - 28 - gap * (n - 1)) / n), x0 = b.x + lw + 28, y0 = b.y, h = ch + 34;
    if (cw < 66) { cw = Math.min(84, (b.w - gap * (n - 1)) / n); x0 = b.x; y0 = b.y + 58; h = 58 + ch + 34; }   // long lists: chips on their own row
    ctx.save(); ctx.globalAlpha *= alpha * fadeIn(t, PG.times[0] - 0.4, 0.3);
    text(label, b.x, b.y + ch / 2 + 13, 36, { fam: MONO, color: TH.mute, track: 0.04 });
    for (let k = 0; k < n; k++) {
      const lit = pop(t, PG.times[k], 300, 20), on = t >= PG.times[k], newest = on && k === done - 1;
      const x = x0 + k * (cw + gap);
      ctx.save(); const s2 = 1 + 0.12 * Math.sin(Math.PI * clamp(lit)) + (newest ? 0.05 * beatPulse(t) : 0); ctx.translate(x + cw / 2, y0 + ch / 2); ctx.scale(s2, s2);
      box(-cw / 2, -ch / 2, cw, ch, 12, on ? TH.accent : TH.card2, null);
      text(String(k + 1).padStart(2, '0'), 0, 13, 36, { fam: MONO, align: 'center', color: on ? TH.accentInk : TH.mute });
      ctx.restore();
    }
    ctx.restore();
    return h;
  }

  /* ---------- cover and end card ---------- */
  function drawCover(P) {   // P: where you are in the cover frame; the title goes where your face is not
    const c = S.coverCard || {};
    GROUP = 'cover';
    const title = c.title || D.title || '', kh = c.kicker ? 36 * 1.5 + 30 : 0;
    const head = D.head && D.head[0] >= 0 ? P.oy + D.head[0] * P.s : P.fy - P.fs * 1.05;   // top of your head
    const chin = P.fy + P.fs * 0.75, faceL = P.fx - P.fs * 0.7, faceR = P.fx + P.fs * 0.7;
    let x = SAFE.x, y, f, side;
    if (LAND) {   // the side of the frame with more room beside your face
      const roomL = faceL - 40 - SAFE.x, roomR = SX1 - (faceR + 40);
      side = roomR > roomL * 1.15 ? 'right' : 'left';
      const bw = clamp(side === 'left' ? roomL : roomR, SAFE.w * 0.3, SAFE.w * 0.48);
      f = fit(title, bw, 3, 104, 56);
      if (side === 'right') x = SX1 - bw;
      y = SAFE.y;
    } else {      // above your head if it fits there, else below your chin
      const roomT = head - 40 - SAFE.y, roomB = SY1 - (chin + 40);
      const hOf = ff => kh + ff.lines.length * ff.size * 1.04;
      let pick = null;
      for (let size = 120; size >= 60 && !pick; size -= 8) {
        const ff = fit(title, SAFE.w, 3, size, 60);
        if (hOf(ff) <= roomT) pick = { ff, side: 'top' };
        else if (hOf(ff) <= roomB) pick = { ff, side: 'bottom' };
      }
      if (!pick) { const ff = fit(title, SAFE.w, 3, 72, 60); pick = { ff, side: roomT >= roomB ? 'top' : 'bottom' }; }
      f = pick.ff; side = pick.side;
      y = side === 'top' ? SAFE.y : SY1 - hOf(f) - 8;
    }
    // a soft scrim behind the words, from the frame edge on their side
    const sc = { left: [0, 0, W * 0.62, 0], right: [W, 0, W * 0.38, 0], top: [0, 0, 0, H * 0.62], bottom: [0, H, 0, H * 0.4] }[side];
    const g = ctx.createLinearGradient(...sc);
    g.addColorStop(0, 'rgba(8,9,11,.88)'); g.addColorStop(0.6, 'rgba(8,9,11,.55)'); g.addColorStop(1, 'rgba(8,9,11,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (c.kicker) { const r = chip(String(c.kicker).toUpperCase(), x, y, 36, { fill: TH.accent, color: TH.accentInk }); y += r.h + 30; }
    f.lines.forEach((ln, r) => text(ln, x, y + f.size * (0.86 + r * 1.04), f.size, { track: -0.025, shadow: 24 }));
  }
  function drawEnd(t) {
    const E = S.end;
    GROUP = 'end';
    const a = fadeIn(t, E.t0 + 0.1, 0.3);
    const bw = LAND ? 1240 : SAFE.w, cx = W / 2;
    const tf = E.title ? fit(E.title, bw, 3, LAND ? 120 : 116, 56) : null;
    const lines = (E.lines || []).map(l => fit(l, bw, 2, LAND ? 58 : 56, 40, DISP, 500));
    const btn = E.buttons || [];
    const hgt = (tf ? tf.lines.length * tf.size * 1.06 + 50 : 0) + lines.reduce((s, l) => s + l.lines.length * l.size * 1.2 + 18, 0) + (btn.length ? 46 * 1.5 + 64 : 0) + (E.handle ? 130 : 0);
    let y = (LAND ? H / 2 : (SAFE.y + SY1) / 2) - hgt / 2;
    ctx.save(); ctx.globalAlpha *= a;
    if (tf) {
      tf.lines.forEach((ln, r) => { const p = ease.out(inv(E.t0 + 0.1 + r * 0.07, E.t0 + 0.5 + r * 0.07, t)); text(ln, cx, y + tf.size * (0.86 + r * 1.06) + (1 - p) * 40, tf.size, { align: 'center', track: -0.02, alpha: p }); });
      y += tf.lines.length * tf.size * 1.06 + 50;
    }
    lines.forEach((l, k) => {
      const t0 = E.lineTimes && E.lineTimes[k] != null ? E.lineTimes[k] : E.t0 + 0.4 + k * 0.3, p = ease.out(inv(t0, t0 + 0.35, t));
      l.lines.forEach((ln, r) => text(ln, cx, y + l.size * (0.9 + r * 1.2) + (1 - p) * 24, l.size, { align: 'center', alpha: p, w: 500 }));
      y += l.lines.length * l.size * 1.2 + 18;
    });
    if (btn.length) {
      let size = 46, gap = 20, ws = btn.map(b => tw(String(b).toUpperCase(), size, MONO, 700, 0.02) + size * 1.24);
      const tot = ws.reduce((s, v) => s + v, 0) + gap * (btn.length - 1);
      if (tot > bw) { size = Math.max(36, size * bw / tot); ws = btn.map(b => tw(String(b).toUpperCase(), size, MONO, 700, 0.02) + size * 1.24); }
      let x = cx - (ws.reduce((s, v) => s + v, 0) + gap * (btn.length - 1)) / 2;
      btn.forEach((b, k) => {
        const tb = E.btnTimes && E.btnTimes[k] != null ? E.btnTimes[k] : E.t0 + 0.7 + k * 0.25;
        const shown = pop(t, E.t0 + 0.5 + k * 0.06, 300, 22), lit = pop(t, tb, 360, 20);
        if (shown > 0.001) {
          ctx.save(); ctx.globalAlpha *= clamp(shown * 1.4);
          const s2 = 1 + 0.1 * Math.sin(Math.PI * clamp(lit)); ctx.translate(x + ws[k] / 2, y + 30 + size * 0.75); ctx.scale(s2, s2);
          chip(String(b).toUpperCase(), 0, -size * 0.75, size, { align: 'center', fill: lit > 0.5 ? TH.accent : TH.card2, color: lit > 0.5 ? TH.accentInk : TH.ink });
          ctx.restore();
        }
        x += ws[k] + gap;
      });
      y += size * 1.5 + 64;
    }
    if (E.handle) {
      const p = pop(t, E.handleT != null ? E.handleT : E.t0 + 0.3, 260, 20);
      ctx.save(); ctx.globalAlpha *= clamp(p * 1.4); ctx.translate(cx, y + 50); ctx.scale(0.7 + 0.3 * p, 0.7 + 0.3 * p);
      chip(E.handle, 0, -38, 52, { align: 'center', fill: TH.accent, color: TH.accentInk });
      ctx.restore();
    }
    ctx.restore();
  }

  /* ---------- the frame ---------- */
  function seek(t) {
    t = clamp(t, 0, DURATION);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = TH.bg; ctx.fillRect(0, 0, W, H);
    if (t < COVER) {
      // vertical with a matte: pulled back like text-behind, so the title sits above your head, not on your face
      const CG = !LAND && D.matte ? GEO.behind : GEO.full;
      drawCover(drawPresenter(0, CG.pres, CG.face, CG.z || 1));
      return;
    }
    const G = geometry(t);
    const endOn = S.end && t >= S.end.t0;
    // panel background texture: a faint grid, so the panel reads as a surface, not a hole
    if (G.panel > 0.01) {
      ctx.save(); ctx.globalAlpha = G.panel * 0.5; ctx.strokeStyle = TH.card; ctx.lineWidth = 2;
      const gy = (t * 14) % 60;   // the grid drifts slowly: the panel is never a still
      for (let x = 60; x < W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 60 - gy; y < H; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.restore();
    }
    // the presenter
    GROUP = 'presenter';
    drawPresenter(t, G.pres, G.face, G.z);
    if (G.layout === 'split' || G.from === 'split') {   // seam line between panel and presenter, with a light running along it
      ctx.save(); ctx.globalAlpha = G.layout === 'split' ? G.p : 1 - G.p; ctx.fillStyle = TH.accent;
      if (LAND) ctx.fillRect(G.pres[0] - 2, 0, 4, H); else ctx.fillRect(0, G.pres[1] - 2, W, 4);
      const run = inv(G.t0, G.t0 + 0.7, t);
      if (G.layout === 'split' && run < 1) {
        const L0 = LAND ? H : W, c = L0 * ease.out(run), g = LAND ? ctx.createLinearGradient(0, c - 300, 0, c) : ctx.createLinearGradient(c - 300, 0, c, 0);
        g.addColorStop(0, TH.accent + '00'); g.addColorStop(1, '#FFFFFF');
        ctx.fillStyle = g; ctx.globalAlpha *= 1 - run;
        if (LAND) ctx.fillRect(G.pres[0] - 5, c - 300, 10, 300); else ctx.fillRect(c - 300, G.pres[1] - 5, 300, 10);
      }
      ctx.restore();
    }
    drawBadge(t, G);
    // the panel scene(s)
    // how far down to move a scene so its finished content sits in the middle of its box. A pure function of the
    // scene and the box (memoised, not state between frames): the scene is drawn once, fully revealed, with nothing painted
    function centreOff(sc, b) {
      const key = `${sc.k}|${b.y}|${b.h}`;
      if (CENTRE.has(key)) return CENTRE.get(key);
      const keep = REC, g = GROUP; REC = [];
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 0, 0); ctx.clip(); ctx.globalAlpha = 1;
      try { (DRAW[sc.type] || (() => {}))(sc, Math.max(sc.ts, sc.t1 - 0.02), Object.assign({}, b)); } catch (e) { /* measuring only */ }
      ctx.restore();
      const bottom = REC.length ? Math.max(...REC.map(r => r.y1)) + (sc.type === 'terminal' ? 40 : 12) : b.y + b.h;
      REC = keep; GROUP = g;
      const off = clamp((b.y + b.h - bottom) / 2, 0, b.h * 0.35);
      CENTRE.set(key, off);
      return off;
    }
    const pgSpace = layout => {
      const b = Object.assign({}, PANEL[layout] || PANEL.split);
      return b;
    };
    if (!endOn) {
      for (const sc of SCENES) {
        if (sc.layout === 'behind' || sc.layout === 'full') continue;
        if (t < sc.ts || t > sc.t1 + 0.16) continue;
        if (sc.layout === 'badge' && t < sc.ts + 0.05) continue;
        const b = pgSpace(sc.layout);
        const pa = G.panel;
        const hud = drawProgress(t, b, pa * (1 - inv(sc.t1, sc.t1 + 0.3, t)));
        if (hud) { b.y += hud; b.h -= hud; }
        const out = ease.out(inv(sc.t1, sc.t1 + 0.16, t));
        ctx.save(); ctx.globalAlpha = clamp(pa) * (1 - out); ctx.translate(0, -out * 60);
        // the content keeps moving while it is on screen: a slow push (inset, so it never grows past the safe area)
        b.x += 10; b.y += 10; b.w -= 20; b.h -= 20;
        const push = 1 + 0.02 * ease.inOut(inv(sc.ts, sc.t1, t)), pcx = b.x + b.w / 2, pcy = b.y + b.h / 2;
        ctx.translate(pcx, pcy); ctx.scale(push, push); ctx.translate(-pcx, -pcy);
        GROUP = `scene${sc.k}`;
        // full-frame panels (badge, panel): centre the content in the space instead of leaving the bottom empty
        if ((sc.layout === 'badge' || sc.layout === 'panel') && !['image', 'sticker'].includes(sc.type)) {
          const off = centreOff(sc, b);
          b.y += off;
        }
        (DRAW[sc.type] || (() => {}))(sc, t, b);
        ctx.restore();
      }
    } else drawEnd(t);
    // captions over the presenter
    const sc = SCENES.find(s => t >= s.ts && t < s.t1);
    let capA = G.layout === 'panel' ? 0 : 1;
    if (G.from === 'panel' && G.p < 1) capA *= G.p;
    if (G.layout === 'panel' && G.p < 1) capA = 1 - G.p;
    if (G.layout === 'behind') capA = 1 - G.p;           // the big words are the caption
    if (G.from === 'behind' && G.p < 1) capA *= G.p;
    if (sc && sc.captions === false) capA = 0;
    if (sc && sc.captions === true) capA = 1;
    if (endOn) capA = 0;
    drawCaptions(t, G, capA * (S.captions === false ? 0 : 1));
    // watermark
    if (S.watermark && !endOn) {
      GROUP = 'watermark';
      // vertical: bottom right, except in text-behind (you stand lower there): top right
      const up = LAND ? 0 : G.layout === 'behind' ? G.p : G.from === 'behind' ? 1 - G.p : 0;
      const wm = (y, a) => a > 0.01 && text(S.watermark, SX1, y, 36, { fam: MONO, align: 'right', color: TH.ink, alpha: 0.6 * a, stroke: 6, strokeColor: 'rgba(0,0,0,.35)' });
      if (LAND) wm(SAFE.y + 36, 1);
      else { wm(SY1 - 10, 1 - up); wm(SAFE.y + 36, up); }
    }
  }

  /* ---------- assets, cues, audit ---------- */
  window.prep = async t => {
    const i = frameAt(t < COVER ? 0 : t), want = [FR(i)];
    if (needsMatte(t)) want.push(CUT(i));
    await Promise.all(want.map(need));
    for (const k of Object.keys(IMG)) if (!want.includes(k) && !STATIC.includes(k)) delete IMG[k];
  };
  window.CUES = () => {
    const c = [], add = (t, type, gain, pan = 0) => { if (t >= 0 && t < DURATION) c.push({ t: +t.toFixed(3), type, gain, pan }); };
    if (COVER > 0) add(COVER, 'hit', 0.8);
    segs.slice(1).forEach(s => add(s.t, 'whoosh', 0.55, LAND ? 0.3 : 0));
    for (const b of BG) add(b.t, 'whoosh', 0.5);
    for (const sc of SCENES) {
      if (sc.layout === 'behind') { add(sc.ts, 'pop', 0.5); continue; }
      add(sc.ts + 0.06, 'pop', 0.4);
      const n = (sc.items || []).length;
      if (['list', 'steps', 'compare'].includes(sc.type)) itemTimes(sc, n).forEach(x => add(x, 'pop', 0.32));
      if (sc.type === 'chips') itemTimes(sc, n).forEach(x => add(x, 'tick', 0.35));
      if (sc.type === 'terminal') (sc.lines || []).forEach((l, k) => { if (!String(l.text).startsWith('>')) add(l.t != null ? l.t : sc.ts + 0.3 + k * 0.9, 'type', 0.35); });
      if (sc.type === 'stat') add((sc.at != null ? sc.at : sc.ts + 0.2) + 0.9, 'pop', 0.45);
      if (sc.type === 'sticker') add(sc.at != null ? sc.at : sc.ts + 0.1, 'pop', 0.7);
    }
    if (PG) PG.times.forEach(x => add(x, 'tick', 0.3));
    for (const o of OVL) add(o.t0, { outline: 'whoosh', facebox: 'tick', callout: 'pop' }[o.type] || 'tick', 0.38);
    if (S.end) {
      add(S.end.t0, 'riser', 0.45);
      (S.end.btnTimes || []).forEach(x => add(x, 'tick', 0.35));
      if (S.end.handle) add(S.end.handleT != null ? S.end.handleT : S.end.t0 + 0.3, 'pop', 0.45);
    }
    add(DURATION - 0.75, 'hit', 0.5);
    return { duration: DURATION, cover: COVER, cues: c.sort((a, b) => a.t - b.t) };
  };
  window.AUDIT = t => { REC = []; seek(t); const r = { W, H, safe: SAFE, min: MIN_TEXT, boxes: REC }; REC = null; return r; };
  // the moment a scene is complete (everything revealed): what the contact sheet shows
  const revealAt = sc => {
    const ts = [sc.ts + 0.8];
    if (sc.items) itemTimes(sc, sc.items.length).forEach(x => ts.push(x + 0.45));
    for (const side of ['left', 'right']) for (const it of (sc[side] && sc[side].items) || []) if (it.t != null) ts.push(it.t + 0.45);
    for (const l of sc.lines || []) if (l.t != null) ts.push(l.t + 0.6);
    if (sc.at != null) ts.push(sc.at + (sc.type === 'stat' ? 1.0 : 0.5));
    return Math.max(sc.ts + 0.1, Math.min(sc.t1 - 0.05, Math.max(...ts)));
  };
  window.TIMELINE = () => ({ segs, scenes: SCENES.map(s => ({ k: s.k, type: s.type, layout: s.layout, t0: s.ts, t1: s.t1, reveal: revealAt(s) })), end: S.end ? S.end.t0 : null, endReveal: S.end ? Math.min(DURATION - 0.05, Math.max(S.end.t0 + 1.4, ...(S.end.btnTimes || []).map(x => x + 0.5), S.end.handleT != null ? S.end.handleT + 0.5 : 0)) : null, duration: DURATION });
  window.seek = seek;
  window.DURATION = DURATION;
  window.COVER = COVER;
  window.__ready = Promise.all([
    document.fonts.load(font(100, DISP, 700)), document.fonts.load(font(40, DISP, 500)),
    document.fonts.load(font(40, MONO, 700)), document.fonts.load(font(40, MONO, 500)),
    ...STATIC.map(need),
  ]).then(() => document.fonts.ready);
})();
