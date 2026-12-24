---
name: raw2reel
description: Turn a raw talking-head recording plus a theme into a finished motion-graphics reel - retakes and pauses cut out, split screen with animated panels, word-synced captions, text behind the speaker (SAM 2 matte), face-tracked punch-ins, a sticker of the speaker (BEN2), music on a beat grid and sound effects, mixed to -14 LUFS, in vertical 9:16 and landscape 16:9; or one of five split-screen styles (paper desk, toy machine, your own footage, orbit, swarm) where 2D and 3D graphics act out what the speaker says. Use when someone hands over a raw video of themselves talking (a phone or webcam take, an avatar clip, one or several parts) and asks for a reel, short, TikTok, explainer, split-screen or edited video about a topic.
---

# raw2reel

You are the editor and motion designer. The user gives you a raw recording and a theme; you hand back finished
videos in `./out/`. Work autonomously from start to finish, with two questions at most: which video, when there is none,
and which style, when the user didn't name one (step 1).
Everything runs on this machine (the only optional cloud call is ElevenLabs Scribe for transcription, when the user has
an `ELEVENLABS_API_KEY`).

All commands go through one CLI, run from the user's project folder (the folder with their video). In this file
`r2r <command>` is short for:

```bash
node <this skill's folder>/scripts/r2r.mjs <command>
```

**Sandboxed agents (Codex and others)**: every step writes only inside the project folder, but two things can't start
inside a macOS command sandbox: PyTorch (`analyze` with the matte, `sticker`; the error mentions `Xbyak`) and Chromium
(`look`, `still`, `check`, `render`, `make`; "Permission denied" on a Mach port). When a step fails like that, run the
same command again with the user's approval to leave the sandbox (in Codex: ask to run it with escalated permissions).
`doctor` flags it the same way. Never work around it by skipping the check.

`<this skill's folder>` is the folder that holds this SKILL.md. Where `npx skills add` puts it: `.agents/skills/raw2reel`
(Codex, Cursor and other agents), `.claude/skills/raw2reel` (Claude Code), or the same under the home folder for a
global install (`~/.agents/skills/raw2reel`, `~/.claude/skills/raw2reel`). Use the path that exists, relative or absolute.

Write the full `node …/r2r.mjs` command every time (a `r2r` shell variable does not split into words in zsh).
`r2r status` tells you what is done and what comes next; `r2r help` lists every command.

Work files live in `./r2r/` (safe to delete when done); the finished videos go to `./out/`.

## The format

One person talking to camera, edited tight, with the ideas they say appearing as designed panels beside them:

- **Cover** (first ~0.8 s): the first frame of the cut, held still, with the title. It is the thumbnail on every platform.
- **Full-frame you** between panels, with captions lighting the spoken word, punch-ins on jump cuts, zooms on key lines.
- **The tools at work, on the footage**: face-tracking brackets, a segmentation scan, beat rings behind the speaker,
  callouts beside the face (`overlays`). This is the motion-graphics layer: it shows what the video is talking about.
- **Badge**: the graphics take the whole frame while the speaker keeps talking in a round window (`layout: "badge"`).
- **Split screen** when an idea needs a picture: panel above you (vertical) or beside you (landscape) for titles, lists,
  steps, stats, quotes, before/after, chips, terminal, images, a sticker.
- **Text behind you**: big words between the background and your cut-out, for the punchline.
- **Background swaps** (studio, blur, colour, image) behind your cut-out to mark a new section.
- **End card** with the call to action, buttons lighting as you say them.

## The styles

`classic` is the format above: the whole tool set, vertical and landscape. The other five are **split styles**: the
speaker in one half, animated graphics that act out every idea in the other, vertical, driven by a shorter file
(`r2r/story.json`). They can turn you into code, stop time, take your picture mid-sentence or run a ribbon behind your
head. What each one is for, how to write the story: [reference/styles.md](reference/styles.md) (read it before step 5
when a split style is chosen); what they look like: [reference/styles.jpg](reference/styles.jpg).

| `"style"` | Look | Good for |
|---|---|---|
| `classic` | panels, overlays and layouts around the speaker | several formats, lists, comparisons, long talks |
| `paper` | cut paper, stop motion | beginners, how-to, stories, warm or funny |
| `toy` | glossy 3D toy factory | processes, "how X works", product tours |
| `footage` | the speaker's own picture as code, stills, grids; huge type | opinions, numbers, news, code and video topics |
| `orbit` | dark glass, a ribbon behind the head, the split turns over | products, launches, SaaS, design, business |
| `swarm` | points of light that become every idea, the split turns over | AI, data, security, infrastructure, science |

## Step by step

### 0. Ready the machine (once)
`r2r doctor`. If anything says MISS, run `r2r setup` (5-15 min the first time: a Python env with SAM 2, BEN2, Whisper,
OpenCV and librosa, ~3.5 GB in `~/.raw2reel`). On a machine without a GPU, or for split styles only, run
`r2r setup --light` instead (~1-1.5 GB, a couple of minutes: no PyTorch, SAM 2, BEN2 or CLAP; cut-outs and stickers come from
Robust Video Matting). Needs Node 18+, ffmpeg and git; Python 3.10-3.12 or `uv`.

### 1. Brief
Find the video(s) in the folder (or the paths the user gave). Read any references they pointed to (notes, a script,
links, brand colours, their handle).

**Choose the style with the user.** If they named one, use it. If they didn't, show them the picture
[reference/styles.jpg](reference/styles.jpg) (or describe the looks in one line each), recommend **one** for their theme
with the reason, name one alternative, and wait for the answer before you build anything; ingest, transcript and cut can
go on meanwhile. If they said "you choose", or nobody can answer (an unattended run), go with your recommendation and
say so at the end. When two split styles are close, `r2r styles --styles orbit,swarm` draws the user's own story in both.

Write `r2r/brief.json` (write the JSON files with your file tool, not a shell heredoc):

```json
{
  "title": "10 tools are making this video",
  "slug": "ten-tools",
  "style": "classic",
  "theme": "What the user wants the video to say, in their words, plus the audience",
  "language": "en",
  "formats": ["vertical", "landscape"],
  "glossary": ["SAM 2", "YuNet", "BEN2", "ElevenLabs", "librosa"],
  "fixes": { "Santu": "SAM 2", "U-Net": "YuNet" },
  "handle": "@theirhandle",
  "cta": "Follow for more",
  "music": { "mood": "driving" },
  "colors": { "accent": "#C8FF2E" }
}
```

`glossary` = names the speech recogniser may get wrong (products, people, jargon); `fixes` = corrections you add after
reading the transcript. `music` is `{"mood": "driving" | "chill" | "tension"}` (synthesized, royalty-free) or
`{"file": "their-track.mp3"}`. Defaults when the user says nothing: both formats, English, mood `driving`, accent
`#C8FF2E`, no handle. `title` is the hook as a short line (≤ 7 words). `formats` and `colors` are for `classic`: the split
styles are vertical and keep their own colours.

### 2. Ingest and transcribe
```bash
r2r ingest raw.mp4                 # several parts: r2r ingest part1.mp4 part2.mp4
r2r transcribe                     # Scribe with ELEVENLABS_API_KEY, else local Whisper (--model small|medium)
r2r transcribe --script script.txt # you have the exact words (avatar clips, a read script): only the times are measured
```
`ingest` removes flat bars around the picture (letterboxed exports, avatar clips on a blank page); `--crop none` keeps
them. The script must be word for word what is said, English, in the order it is said; it tells you which names it can't
pronounce and how to spell them for it (`"say"` in the brief).
Read `r2r/transcript/raw.md`: the **take sheet**. Every phrase has an id (`P1`, `P2`...), its time and hints such as
`retake? said again in P7` or `cut-off word`.

### 3. Edit (the most important step)
`r2r edl` writes a first edit list to `r2r/edl.json`. Review it against the take sheet and the theme, then fix it:

- Keep **one** take of each line: usually the **last complete** one (people restart until it is right).
- Drop false starts, stutters, "um/uh", repeated words, off-script chatter, and phrases that only set up a retake.
- Keep the order of the argument; you may move a phrase only if the theme clearly needs it.
- `keep` lists phrase ids or ranges (`"P3"`, `"P5-P8"`); `drop_words` removes single word indexes inside kept phrases.
- Add recogniser mistakes to `fixes` in the brief (the cut and captions use the corrected words). Fixes only **respell
  what was said** (a misheard name, jargon, a homophone: "Bento" -> "BEN2"). Never change the meaning or put words in
  the speaker's mouth: if you can't tell what they said, keep the recogniser's words or cut the phrase, and say so.

Then `r2r cut` and read `r2r/cut/transcript.md`. It must read as a clean script with no repeats. Fix and re-cut until
it does. Rules of thumb: hook in the first sentence, one idea per sentence, total length that suits the platform
(reels 30-90 s).

The first frame of the cut becomes the cover, so look at it (`ffmpeg -i r2r/cut/cut.mp4 -frames:v 1 r2r/review/first.png`):
eyes half shut or mid-blink? `r2r cut --lead 0.3` starts a little earlier. In a split style check
the last frame the same way: `"tail"` in `edl.json` is how long the picture runs after the last word.

### 4. Analyse
```bash
r2r analyze                        # frames, YuNet face track, SAM 2 matte, music, beats, sound effects
r2r sticker --at 12.4              # optional: you as a die-cut sticker, from the cut at 12.4 s
```
The matte takes ~4 min per minute of 30 fps video on Apple silicon or an NVIDIA GPU (much slower on CPU: there,
`--matte rvm` uses the light cut-out instead, about 0.2-0.7 s a frame; `--no-matte` skips it, background swaps are off and
text-behind goes in front of you). In a split style `analyze` frames and cuts out the clip its own way, light on any CPU. Run long steps in the
background if your tools allow it, and keep the user posted. Music: `--mood driving|chill|tension` or `r2r music --file track.mp3`.

### 5. Storyboard (the creative step)
**Split style?** Write `r2r/story.json` instead, by [reference/styles.md](reference/styles.md) (example:
[examples/story.example.json](examples/story.example.json)), then go to step 6. The rest of this step is for `classic`.

Write `r2r/storyboard.json`. Full reference: [reference/storyboard.md](reference/storyboard.md); a complete example:
[examples/storyboard.example.json](examples/storyboard.example.json).

Every time is an **anchor on a word** of `r2r/cut/transcript.md`: `"w12"` (word 12 starts), `"w12e"` (word 12 ends),
`"w12+0.3"`, `"end"` (the last word ends). Anchoring to words keeps the picture locked to the voice.

How to direct it (motion is the point: a reel that sits still for 4 s feels dead, `build` warns about dead air):
- **Hook (first 2 s)**: a `title` scene from `w0` with the promise of the video, accent on the key words.
- **A change every 2-4 s**: a new panel, a list item, an overlay, a zoom, a background swap or text-behind. Never 4 s of
  nothing on screen.
- **Show, on the footage, what is being said**: when the speaker talks about their face, framing or tracking, a
  `facebox`; about cutting them out or the background, an `outline` scan; about music or rhythm, `pulse` rings; a name
  or a short fact about them, a `callout`. Use one overlay at a time, 1.5-5 s each, anchored to the words.
- **Fill what you show**: a terminal gets 3-5 lines with output lines (`> ...`), a list 3-5 items, chips 4-8; a panel
  with one short line looks empty, so use a `title` or a `callout` instead.
- **Mix the layouts**: full-frame you, `split`, `badge` (graphics-heavy moments: steps, terminal, chips), `behind`
  (punchline) and `panel` (rarely, it hides the speaker). Don't run more than two scenes of the same layout in a row.
- **Panels say the idea, not the transcript**: 2-6 words per line, ≤ 6 items, numbers as `stat`, sequences as `steps`,
  contrasts as `compare`, tools/names as `chips`, a command as `terminal`, the punchline as `behind`.
- **Reveal on the word**: give list items, chips, steps and end buttons an `at` on the word that names them.
- **Breathe**: leave full-frame stretches between panels (emotion, jokes, eye contact), use `zooms` there.
- **Sections**: a `background` swap (studio, blur) at a new section and back to `original` later.
- **Progress strip** (`progress`) when the video counts through items ("10 tools", "5 mistakes").
- **End**: an `end` card on the closing ask, with `buttonsAt` on "follow", "share", "comment" (or their CTA words).

### 6. Build and look (loop until it is good)
```bash
r2r build                          # errors must be fixed; read every warning
r2r look                           # r2r/review/sheet-vertical.png and sheet-landscape.png
r2r still --at 3.2,14 --format vertical    # full-size frames where you need detail
r2r strip --from 5 --to 6.5 --every 0.1    # a move, frame by frame (every flip of a split style)
```
Open the sheets and stills with your image tool and **critique like a picky motion designer**: Is the hook readable at
phone size? Does any text clip, crowd the edge or sit on the face? Is every panel easy to read in one second? Does each
layout suit what is said? Is there a dead stretch (`build` prints "dead air")? Does the video feel alive: overlays on the
footage, layouts that vary, something landing every few seconds? Fix the storyboard (shorter text, different type or layout, timing),
rebuild and look again. Do at least two rounds. In a split style also check that nothing crosses the eyes or the mouth
during a flip, and that each graphic lands on its word.

### 7. Check, render, mix
```bash
r2r check                          # text outside the platform safe area, under 36 px, or overlapping: get to 0
r2r make                           # build + check + render + mix (it does not stop on what check finds) -> out/<slug>-vertical.mp4, -landscape.mp4
```
(`r2r render` and `r2r mix` run the halves separately.) On a recent Mac a format renders about as fast as it plays. On a
CPU-only machine the 3D styles take about 0.5 s a frame: run it in the background, and preview with `--fps 30`.

### 8. Final review and hand-off
Grab a few frames from each final video (`ffmpeg -ss <t> -i out/<file> -frames:v 1 r2r/review/final-<t>.png`) and
look at them; confirm the mix line printed about -14 LUFS. Then tell the user: where the videos are, length, what you
cut, the storyboard choices in two lines, and what they could ask to change (title, a panel's words, music mood, colour).

## When something fails
[reference/troubleshooting.md](reference/troubleshooting.md). The usual ones: `r2r setup` not run; a word anchor out of
range after a re-cut (rebuild prints which scene); a misheard name (add it to `fixes`, re-cut).

## Don'ts
- Don't invent claims the speaker didn't make; panels and captions restate what is said, and a tool or fact they
  didn't name doesn't go on screen.
- Don't put text outside the safe area or below 36 px (split styles: labels down to 24 px); `check` enforces it.
- Don't cover the face with panels; in split layouts the engine keeps the face in its half, keep it that way.
- Don't keep two takes of the same line, and don't leave a stutter in the first 3 seconds.
- Don't upload anything anywhere; the user posts the videos themselves.

Tools and what each one solves: [reference/tools.md](reference/tools.md).
