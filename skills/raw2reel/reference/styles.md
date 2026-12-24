# The split styles: you in one half, the explanation in the other

Five looks drawn from one file, `r2r/story.json`, so any look can be tried on any recording. Vertical 1080x1920, 60 fps,
every graphic timed to a word. (The sixth look, `classic`, is the panels engine with both formats:
[storyboard.md](storyboard.md).)

![The five styles on the same clip](styles.jpg)

| Style | Pick it for | The look |
|---|---|---|
| `paper` Paper desk | beginner topics, how-to, stories, tips, a warm or funny tone | cut paper in stop motion (12 fps on purpose), a torn edge your head overlaps, mustard, tomato and navy |
| `toy` Toy machine | processes, pipelines, "how X works", product tours | a glossy 3D production line, one station per idea, one unbroken camera move, candy colours |
| `footage` Your own footage | opinions, numbers, news, video and code topics, one-liners | your picture turned into code, stills and grids; huge condensed type; white, black and signal red; hard cuts |
| `orbit` Orbit | products, launches, SaaS, design, business | dark glass and cool light, a ribbon that runs behind your head and in front of your chest; the split can turn over |
| `swarm` Swarm | AI, agents, data, security, infrastructure, science | 132,000 points of light that become every idea; near-black, ice white, laser orange; the split can turn over |

Set it in `r2r/brief.json` (`"style": "orbit"`) **before `r2r edl`**: the split styles keep a short tail after the last
word. `--style <name>` on any command tries another one without touching the brief.

## The story

```json
{
  "cover": ["Text goes", "behind me"],
  "handle": "@yourhandle",
  "scenes": [
    { "type": "code", "code": ["r2r cut", "r2r analyze", "person: found"], "word": "GONE", "wordAt": "w4" },
    { "type": "hub", "at": "w5", "hit": "w7", "title": "SAM 2", "tools": ["frames", "mask", "edges", "hair"] },
    { "type": "panel", "at": "w12", "split": "above", "title": "Layers",
      "items": [{ "text": "You", "at": "w12" }, { "text": "The text", "at": "w13" }, { "text": "The room", "at": "w16" }] },
    { "type": "photo", "at": "w18", "hit": "w20" }
  ]
}
```

| Top level | |
|---|---|
| `cover` | 1-3 short lines (≤ 16 characters each): the hook, set big over a still first frame for `coverSeconds` (1 s). Frame 0 is the thumbnail everywhere |
| `handle` | shown small in the top corner on every frame, and big in an `ask` panel. Leave it out for none (default: `handle` in the brief) |
| `hold` | seconds the last picture stays after the clip ends (0.3) |
| `captionChars`, `captions` | longest caption in characters (15; groups never end on "the", "of", "my"…); or your own groups as word ranges, `[[0,2],[3,4], …]`, covering every word |
| `ring` | the text on orbit's ribbon, a list of short pieces (default: the `code` lines) |

Every scene has `type` and `at` (the word it starts on; the first scene starts with the clip). `hit` is the word of its
big moment: set it whenever a word carries the idea. Times are anchors as everywhere in raw2reel: `"w12"`, `"w12e"`,
`"w12+0.3"`, `"end"`, or seconds of the cut.

| `type` | What happens | Fields |
|---|---|---|
| `code` | your picture turns into the code behind it on `hit` | `code`: 2-5 short lines about what you say (≤ 24 characters read best; footage draws its own source instead); `word` + `wordAt`: one big word (paper, footage) |
| `clock` | time runs and stops dead on `hit`; the music holds its breath with it | `label`; `"run": true` never stops |
| `photo` | a picture of that very moment is taken on `hit` | `label` (paper, toy; until the picture is taken in footage) |
| `frames` | stills line up and become live video on `hit` | `label` (paper, toy) |
| `question` | big type behind you while the room goes away (footage, orbit, swarm; toy shows the caption only) | `lines`: 1-3 short ones, each a string or `{text, at}`; in orbit and swarm the third line goes behind the head |
| `hub` | the thing that runs it all, with its parts around it; the title lands on `hit` and takes the place of the captions until the scene ends (not in toy), so keep it short | `title`, `tools`: up to 4 (3 in footage) |
| `panel` | everything else, on the style's own surface | `title` + exactly one of `image` (+ `caption`; it appears on `hit` when you set one), `number: {from, to, unit, decimals}` (+ `label`), `items` (numbered; `"plain": true` for no numbers), `lines` (big type), `ask: true` (+ `chips`) |

`"split": "above"` on a scene puts you on top and the graphics below (orbit and swarm only, not in `question`).

## Directing it

- **One idea every 1.5-4 s**, and the picture shows *that* idea: a film about databases gets a `panel` with the tables,
  not another stopwatch. `code`, `clock`, `photo` and `frames` play with the footage, so they suit video, time, camera
  and "how this is made" topics; for most subjects `hub` and `panel` carry the story.
- **Restate, never invent**: titles, items and tools come from what is said.
- `hit` needs room: `frames` and `photo` show their picture *after* it, so leave 0.6 s or more before the next scene.
- **You as a sticker**: `r2r sticker --at 3.2` writes `r2r/media/sticker.png` for an `image` panel.
- Real logos, screens and pictures go in as `image` (a path from the project folder); never redraw a logo.
- **Turn the split over once or twice in 20 s**, for a scene of 1.5 s or more; never on every scene.
- **Ending**: the closing ask gets `panel` with `ask: true` when the speaker says it; otherwise end on the idea.
- The styles are vertical only. If landscape is wanted too, make it with `classic`.

## Checking it

1. `r2r look` and `r2r strip` (a frame every 0.5 s): face clear, no text over text, the last frame composed.
2. **Every flip and every fast move** at 0.1 s: `r2r strip --from 5 --to 6.5 --every 0.1`. Nothing may cross the eyes or
   the mouth, not even for one frame.
3. The word that lands matches the graphic that lands: fix `at` and `hit`.
4. Read the cover at phone size.
5. `r2r check` measures captions, titles, labels and the handle (min 24 px, safe area). Text *inside* a 3D board isn't
   measured: look at it.

## How the clip is prepared

`r2r analyze` frames every take the same way (face centre, top of the hair and chin on fixed points), cuts you out with
Robust Video Matting, and rebuilds the empty room from the parts you uncover, so graphics can pass between you and the
wall. The camera must stand still. Its warnings matter: "the face is small" = the picture will be soft; "framed very
tightly" = the sides are filled in, look at the stills. If it measures the face wrong:
`r2r clip --face "360,40,560"` (centre x, top of the hair, chin, in pixels of `r2r/cut/cut.mp4`).

## A scene the types don't cover

Write it: each look is one file in `styles/`, a pure function of time. `paper.js`, `footage.js`: a function in `D`.
`toy.js`: a station in `ST` and its width in `WIDE`. `orbit.js`: a mesh in `init`, or a path for the ribbon in `pathOf`.
`swarm.js`: one `shape()` in `init`, one line in `SEQ`, one in `place`. A scene comes with its times `s.a` (start), `s.k`
(hit) and `s.b` (end). Add its sounds to `SOUND` and its fields to `FIELDS` in `scripts/build-style.mjs`. `r2r build`
copies `styles/` over `r2r/film/`, so edit the copy in the skill folder.
