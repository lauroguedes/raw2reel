# Storyboard reference (`r2r/storyboard.json`)

The storyboard is the only creative file you write. `r2r build` checks it, resolves every anchor to film time and
prints the timeline. One storyboard drives both formats: the engine lays each scene out for vertical (1080x1920) and
landscape (1920x1080) and keeps every text inside the platform safe area.

## Time anchors

Every time is a word of `r2r/cut/transcript.md` (the cut you made), so the picture stays locked to the voice even
if you re-cut and the numbers shift (rebuild and the anchors follow the words' new times; only re-check the numbers).

| Anchor | Means |
|---|---|
| `"w12"` | when word 12 starts |
| `"w12e"` | when word 12 ends |
| `"w12+0.3"`, `"w12e-0.2"` | offset in seconds |
| `"end"`, `"end+0.25"` | when the last word ends |
| `7.5` (a number) | seconds on the cut's clock (avoid: breaks when you re-cut) |

Film time = cover + cut time. Scene starts snap to the nearest music beat within 0.18 s (`"snap": false` to keep the
exact word).

## Top level

```json
{
  "title": "10 tools are making this video",
  "slug": "ten-tools",
  "cover": { "title": "10 tools are making this video", "kicker": "Behind the scenes", "duration": 0.8 },
  "theme": { "accent": "#C8FF2E" },
  "watermark": "@yourhandle",
  "captions": true,
  "punch": true,
  "progress": { "label": "Tools", "items": ["SAM 2", "YuNet", "BEN2"], "at": ["w16", "w37", "w55"] },
  "background": [ { "at": "w14", "style": "studio" }, { "at": "w29", "style": "original" } ],
  "zooms": [ { "at": "w32", "until": "w44e", "scale": 1.3 } ],
  "scenes": [ ... ],
  "end": { ... }
}
```

| Key | Default | What it does |
|---|---|---|
| `title`, `slug` | from the brief | title for the cover; slug names the output files (`out/<slug>-vertical.mp4`) |
| `cover` | `{duration: 0.8}` | the first frame of the cut, held still with `kicker` (a pill) and `title`. Platforms use frame 0 as the thumbnail. The title goes where your face is not: in vertical (with the matte) you stand in the lower part on a studio backdrop and the title sits above your head; in landscape it takes the side beside your face |
| `theme` | dark + `#C8FF2E` | colours: `bg`, `card`, `card2`, `line`, `ink` (text), `mute` (secondary text), `accent`, `accentInk` (text on accent) |
| `watermark` | none | small handle on every frame except the end card |
| `captions` | `true` | word-synced captions (2-3 words, the spoken word in the accent colour) |
| `punch` | `true` | every other jump cut is framed 9 % tighter, so cuts read as intentional |
| `progress` | none | a counter strip on the panels ("TOOLS 02 / 05" + lit chips); each item lights at its `at` |
| `background` | original | swaps the background behind your cut-out (needs the matte): `original`, `studio` (dark seamless + accent glow), `blur`, `color` (+ `"color": "#112233"`), `image` (+ `"src": "assets/bg.jpg"`) |
| `zooms` | none | push in on the face from `at` to `until` (`scale` 1.1-1.4); stacks with the punch-ins |
| `scenes` | | the panels, in time order (below) |
| `end` | none | the end card (below) |

## Layouts

| Layout | Vertical | Landscape | Use for |
|---|---|---|---|
| (no scene) | you, full frame | you, full frame | eye contact, emotion, jokes; captions on |
| `split` (default) | panel on top, you below the seam | panel left, you right | explaining while you talk |
| `badge` | panel fills the frame, you in a round window bottom-left, captions beside it | same | graphics-heavy moments (steps, terminal, chips) while you keep talking |
| `panel` | panel fills the frame, you slide out | same | dense lists, a diagram that needs room; your voice continues |
| `behind` (type `behind`) | big words behind you | same | the punchline, a section title |

Transitions between layouts are springs (they land with a little overshoot), on the beat, with a light running along the
split seam. Consecutive scenes in one layout swap content in place: the old one rolls up and out, the new one rises in.
While a panel is on screen its content keeps a slow push, the grid behind it drifts and lit items breathe on the beat.

## Overlays (the tools at work, on your footage)

`overlays` is a top-level list of effects drawn on the presenter, each with `at` / `until` anchors. They follow your
face (YuNet track) and your silhouette (SAM 2 matte) frame by frame, in every layout where you are on screen.

| `type` | What it draws | Fields | Needs |
|---|---|---|---|
| `facebox` | corner brackets locked on your face, a crosshair, a label chip and the live x/y position | `label` (default `FACE`) | |
| `outline` | your silhouette tinted in the accent, swept in top to bottom like a scan, then held faintly | | matte |
| `pulse` | rings spreading out from behind you on every beat | | matte |
| `callout` | a pill pinned beside your face on a leader line (above your head when there is no room beside it) | `text` (1-4 words), `side` | |

```json
"overlays": [
  { "type": "outline", "at": "w11", "until": "w15e" },
  { "type": "facebox", "at": "w31", "until": "w44e", "label": "YuNet" },
  { "type": "pulse", "at": "w77", "until": "w89e" },
  { "type": "callout", "at": "w62", "until": "w67e", "text": "every word timed" }
]
```

Use them when the words are about the picture: tracking, cutting out, the beat, a name. One at a time reads best.

## Camera

Your face is tracked in every layout. On top of that the camera pushes in slowly inside every shot (3.5 % over 7 s,
reset at each cut), nods when something lands in a panel, and every other take after a jump cut is framed 9 % tighter
(`"punch": false` turns that off). `"camera": false` turns the slow push and the nod off. `zooms` add deliberate
push-ins on key lines.

## Scene types

Every scene: `type`, `at`, `until`, optional `layout`, `kicker` (small accent label), `snap`, `captions`
(force captions on/off during the scene). List-like types take `items` as strings or `{ "text": "...", "at": "w20" }`;
items without `at` are revealed evenly through the scene.

**title**: the hook and section titles. Words rise in one by one.
```json
{ "type": "title", "at": "w0", "until": "w10e", "kicker": "Behind the scenes", "text": "10 tools are making this video", "accent": ["10", "tools"], "sub": "optional smaller line" }
```

**list**: up to 6 short items with numbers; the newest is highlighted.
```json
{ "type": "list", "at": "w20", "until": "w40e", "title": "What it does", "items": [ { "text": "Cuts the retakes", "at": "w22" }, { "text": "Tracks your face", "at": "w30" } ] }
```

**steps**: a sequence; each step lights in turn with a connector filling between them.
```json
{ "type": "steps", "at": "w41", "until": "w60e", "title": "The pipeline", "items": [ { "text": "Record", "at": "w42" }, { "text": "Cut", "at": "w48" }, { "text": "Design", "at": "w55" } ] }
```

**stat**: one big number that counts up.
```json
{ "type": "stat", "at": "w61", "until": "w66e", "kicker": "Raw take", "value": 373, "suffix": " s", "label": "of footage became a 70 s reel", "countAt": "w62" }
```

**quote**: a sentence lit word by word as you say it (matched to the transcript).
```json
{ "type": "quote", "at": "w70", "until": "w82e", "text": "The prompt is ten percent of the video", "by": "optional source" }
```

**compare**: before/after or without/with, two columns.
```json
{ "type": "compare", "at": "w90", "until": "w104e", "title": "One take, two edits", "left": { "label": "Raw", "items": ["6 min", "42 pauses"] }, "right": { "label": "Cut", "items": [ { "text": "70 s", "at": "w98" }, { "text": "0 pauses", "at": "w101" } ] } }
```

**chips**: names, tools, tags as pills that light on their word.
```json
{ "type": "chips", "at": "w110", "until": "w120e", "title": "The stack", "items": [ { "text": "SAM 2", "at": "w111" }, { "text": "YuNet", "at": "w113" }, { "text": "BEN2", "at": "w116" } ] }
```

**terminal**: a command typed on its word, output lines (start with `>`) appear at once.
```json
{ "type": "terminal", "at": "w68", "until": "w76e", "title": "Word timings", "lines": [ { "text": "r2r transcribe", "at": "w69" }, { "text": "> each  34.02 - 34.21 s", "at": "w75" } ] }
```

**image**: a picture from the project folder (screenshots, logos, product shots), with a slow push.
```json
{ "type": "image", "at": "w130", "until": "w140e", "src": "assets/screenshot.png", "title": "The result", "caption": "optional line under it" }
```

**sticker**: you as a die-cut sticker (`r2r sticker --at <seconds>` makes `r2r/media/sticker.png`), popping on a word.
```json
{ "type": "sticker", "at": "w45", "until": "w54e", "label": "Now it's a sticker", "popAt": "w53" }
```

**behind**: big words between the background and your cut-out (needs the matte; without it they go in front). The
camera pulls back so you stand in the lower part of the frame; the words hold still and the last line (in the accent
colour) stands on the top of your head, measured from the matte, its foot hidden behind you. Captions step aside
while the words are up, so make them the line being said. 1-3 short lines, `\n` between them, 2-4 s on screen.
```json
{ "type": "behind", "at": "w23", "until": "w28e", "text": "TEXT\nBEHIND ME" }
```

## End card

```json
"end": {
  "at": "w140", "title": "Want the skill?", "lines": ["If you liked this video, please", "follow, share and comment"],
  "linesAt": ["w141", "w146"], "buttons": ["Follow", "Share", "Comment"], "buttonsAt": ["w146", "w147", "w149"],
  "handle": "@yourhandle", "handleAt": "w140+0.3", "hold": 2.2
}
```

The end card takes the whole frame from `at` (default `"end+0.25"`); your voice continues under it, captions stop.
The film ends `hold` seconds after `at` or 1.2 s after the last word, whichever is later. Light each button on the
word that says it.

## Limits the build warns about

- **dead air**: more than 4 s with nothing new on screen (a scene, an item, an overlay, a zoom, a background swap, a
  jump-cut punch-in).

- a scene shorter than 1 s, scenes that overlap (the earlier one is trimmed), more than 6 s with nothing new
- no panel in the first 3 s after the cover (weak hook)
- more than 6 items, items longer than ~6 words, panel text longer than ~70 characters
- `behind` or `background` without the matte

`r2r check` then measures every text box on every 0.2 s of both formats: outside the safe area, under 36 px,
or overlapping another text. Get it to zero.
