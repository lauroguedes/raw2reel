# raw2reel

**Raw talking-head take + a theme → a finished motion-graphics reel.** An open [agent skill](https://skills.sh)
for Claude Code, Codex, Cursor and the other agents that read `SKILL.md` skills. It edits your recording like a motion
designer would: retakes and pauses cut out, ideas shown as animated panels beside you, the tools drawn live on your
footage (face tracking, segmentation scans, beat rings, callouts), word-synced captions, text behind you, a camera that
follows your face, music on a beat grid and sound design, mixed for social.

Pick from **six styles**: `classic`, in vertical 9:16 and landscape 16:9 from one timeline, and five **split-screen**
styles where you talk in one half and paper, toys, your own footage, glass or 132,000 points of light act out what you
say in the other.

[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
![Agent skill](https://img.shields.io/badge/agent-skill-d97757)
![Claude Code · Codex · Cursor](https://img.shields.io/badge/Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Cursor-supported-555)
![Node 18+](https://img.shields.io/badge/node-%E2%89%A518-339933)
![Python 3.10-3.12](https://img.shields.io/badge/python-3.10--3.12-3776ab)
![Runs locally](https://img.shields.io/badge/runs-locally-222)
![Tested with Claude Opus 5.6, high effort](https://img.shields.io/badge/tested%20with-Claude%20Opus%205.6%20%C2%B7%20high%20effort-d97757)

<table>
  <tr>
    <td align="center"><img src="docs/paper.gif" width="240" alt="Paper desk: cut paper in stop motion above the speaker"><br><b>paper</b></td>
    <td align="center"><img src="docs/toy.gif" width="240" alt="Toy machine: a glossy 3D production line above the speaker"><br><b>toy</b></td>
    <td align="center"><img src="docs/footage.gif" width="240" alt="Your own footage: the speaker turned into code and huge type"><br><b>footage</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/orbit.gif" width="240" alt="Orbit: dark glass, a ribbon that runs behind the speaker's head"><br><b>orbit</b></td>
    <td align="center"><img src="docs/swarm.gif" width="240" alt="Swarm: points of light that become every idea"><br><b>swarm</b></td>
    <td align="center"><img src="docs/classic.gif" width="240" alt="Classic: panels, text behind the speaker, face tracking"><br><b>classic</b></td>
  </tr>
</table>

*One avatar clip, six styles, straight out of the skill. The films have sound; GIFs don't.*

You start in an empty folder with your raw video, call the skill with what the video is about, and the agent takes
over: it transcribes, picks the best take of every line, cuts, tracks your face, mattes you out of the background,
writes a storyboard anchored to your words, looks at its own frames, fixes what reads badly, renders and mixes.

```text
/raw2reel raw.mp4 a 60 s reel on the three editing mistakes that make people swipe     # Claude Code
use the raw2reel skill on raw.mp4: a 60 s reel on the three editing mistakes...        # Codex, Cursor, others
```

```text
out/three-mistakes-vertical.mp4    1080x1920, -14 LUFS
out/three-mistakes-landscape.mp4   1920x1080, -14 LUFS
```

## The styles

| `"style"` | The look | Pick it for | Formats |
|---|---|---|---|
| `classic` | panels, live overlays on your footage, text behind you, badge and split layouts | several formats, lists, comparisons, longer talks | 9:16 + 16:9 |
| `paper` | cut paper in stop motion, a torn edge your head overlaps | beginner topics, how-to, stories, a warm or funny tone | 9:16 |
| `toy` | a glossy 3D production line, one station per idea, one camera move | processes, "how X works", product tours | 9:16 |
| `footage` | your picture turned into code, stills and grids, huge condensed type, hard cuts | opinions, numbers, news, code and video topics | 9:16 |
| `orbit` | dark glass, a ribbon behind your head and in front of your chest; the split turns over | products, launches, SaaS, design, business | 9:16 |
| `swarm` | 132,000 points of light that become every idea; the split turns over | AI, data, security, infrastructure, science | 9:16 |

Name one in your request (`/raw2reel talk.mp4 in the orbit style: ...`). If you don't, the agent shows you the looks,
recommends one for your theme and waits for your answer before it builds.

![The same clip and the same story in the five split styles](skills/raw2reel/reference/styles.jpg)

What each scene does and how the story file works: [reference/styles.md](skills/raw2reel/reference/styles.md). The
layouts of `classic`:

![The layouts of the classic style: cover, split screen, text behind you, panel, end card](docs/layouts.svg)

## Tested with

The five split styles were tested with **Claude Opus 5.6 at high effort** in Claude Code: one fresh agent per style, each
in its own empty folder with nothing but the installed skill and a 7-9 second piece of the same avatar clip, following
`SKILL.md` from the raw clip to the finished video. What those runs stumbled over was fixed in the skill, and the five
films were then rendered again with the fixed version and small edits to their stories: those are the GIFs above. The runs used the light setup on a 4-core
Linux machine without a graphics card, with the script given for the word times. Other models, lower effort and other
agents work too, but expect to review more yourself.

## Install

With the open skills CLI ([skills.sh](https://skills.sh), by Vercel), from the folder you will work in:

```bash
npx skills add lauroguedes/raw2reel
```

It asks which agents to install for. To choose up front:

```bash
npx skills add lauroguedes/raw2reel -a claude-code      # .claude/skills/raw2reel
npx skills add lauroguedes/raw2reel -a codex            # .agents/skills/raw2reel (Codex, Cursor and other agents read it too)
npx skills add lauroguedes/raw2reel -g                  # for every project, in your home folder
```

`npx skills update` brings it up to date. The CLI needs Node.js 22 or newer.

**In Codex**: the skill runs inside Codex's sandbox (all its files stay in the project folder), except PyTorch (the
SAM 2 matte, BEN2 stickers) and the Chromium renderer, which macOS doesn't let start in a sandbox. Codex asks you to
approve those few commands outside the sandbox; everything else runs inside it.

The first time you use it, the agent runs the one-off setup: a Python environment with PyTorch, SAM 2, BEN2,
faster-whisper, OpenCV and librosa, plus the models and the renderer, all in `~/.raw2reel` (~3.5 GB, 5-15 minutes).
You can run it yourself beforehand:

```bash
node .agents/skills/raw2reel/scripts/r2r.mjs setup      # or .claude/skills/raw2reel/... for Claude Code
```

No graphics card, or little disk? `setup --light` (~1.5 GB, a couple of minutes) leaves out PyTorch, SAM 2, BEN2 and CLAP.
Every style works with it: the cut-outs come from Robust Video Matting, which runs on any CPU.

Delete `~/.raw2reel` to uninstall the models. The skill itself is the folder [`skills/raw2reel`](skills/raw2reel), a
standard `SKILL.md` skill: copying it into any agent's skills folder by hand works too.

**Requirements**: Node.js 18+, ffmpeg, git, and Python 3.10-3.12 or [uv](https://docs.astral.sh/uv/) (which fetches
Python itself). An Apple-silicon Mac or an NVIDIA GPU makes the SAM 2 matte fast; CPU-only machines use the light one.
Optional: `ELEVENLABS_API_KEY` in your environment or `.env` to transcribe with ElevenLabs Scribe instead of local
Whisper. Have the exact script (an avatar clip, a teleprompter read)? Give it to the agent and only the word times are
measured, offline.

## Quick start

1. Make a folder and put your raw recording in it (one take, or several parts: they are joined in order).
2. Open your agent in that folder and ask for it: `/raw2reel <video> <what the video is about>` in Claude Code, or
   "use the raw2reel skill on <video>: <what it is about>" in Codex, Cursor and others. Add anything that helps:
   the style, a script, names the speech recogniser may get wrong, your handle, the call to action, an accent colour, a music
   mood.
3. Wait. The agent reports each step and ends with the two videos in `out/`, what it cut and the choices it made.
4. Ask for changes in plain words ("make the hook punchier", "use blue", "no text behind me"): it edits the
   storyboard and re-renders.

## What you get

| | |
|---|---|
| **Six styles** | panels in both formats, or five split-screen looks in paper, 3D toys, footage, glass and light, all from words you say |
| **Tight edit** | a take sheet flags retakes, restarts and cut-off words; the agent keeps the best take of each line and cuts with padded, de-clicked joints |
| **Cover** | the first frame held with the title, so every platform's thumbnail is designed |
| **Tools on your footage** | the effects the tools make possible, drawn live on you: face-tracking brackets with the position read out, a segmentation scan of your silhouette, beat rings behind you, callouts pinned beside your face |
| **Badge** | the graphics take the whole frame and you keep talking in a round window that breathes on the beat |
| **Split screen** | the idea you're saying, as a panel above you (9:16) or beside you (16:9): title, list, steps, stat, quote, compare, chips, terminal, image, sticker |
| **Captions** | 2-3 words at a time, the spoken word lit, kept clear of the platform buttons |
| **Text behind you** | big words, ribbons and light between the background and your cut-out |
| **Background swaps** | studio, blur, colour or an image behind you, to mark sections |
| **Camera** | YuNet face tracking keeps you framed in every layout; punch-ins on jump cuts; a slow push inside every shot; a nod when a panel lands; zooms on key lines; layouts that move on springs |
| **Sound** | a music bed in your mood (or your track), beats from librosa, scene changes on the beat, whoosh/pop/tick/riser on every reveal, voice ducking, -14 LUFS / -1 dBTP |
| **Both formats** | (`classic`) one storyboard, laid out natively for 1080x1920 and 1920x1080, never cropped from one to the other |
| **Checked** | every text box measured against the safe area, a 36 px minimum and overlaps before rendering |

## How it works

```mermaid
flowchart LR
  A[raw video] --> B[ingest<br/>ffmpeg]
  B --> C[transcribe<br/>Scribe, Whisper or your script]
  C --> D[take sheet<br/>+ edit list]
  D -->|agent picks takes| E[cut<br/>ffmpeg]
  E --> F[analyze<br/>YuNet · SAM 2 or RVM · BEN2<br/>music · librosa · SFX]
  F --> G[storyboard.json or story.json<br/>written by the agent]
  G --> H[build + look<br/>contact sheets]
  H -->|agent critiques & fixes| G
  H --> I[check<br/>safe area · size · overlap]
  I --> J[render<br/>Playwright → ffmpeg]
  J --> K[mix<br/>-14 LUFS]
  K --> L[out/*.mp4]
```

The film is a pure function of time: a canvas engine draws any frame `t` from your frames, the matte, the face track
and the storyboard. That makes every frame reproducible, lets the agent look at any moment before rendering, and
lets one storyboard produce both formats. The agent's two creative jobs are the edit list (which takes, in what
order) and the storyboard (what appears on which word); everything else is tooling it runs and checks.

## The tools, and the problem each one solves

| Tool | Problem | Role in raw2reel |
|---|---|---|
| [ffmpeg](https://ffmpeg.org) | phone files have variable frame rates, rotations, odd sizes; jump cuts click | normalises and joins the takes, cuts with fades, encodes |
| [ElevenLabs Scribe](https://elevenlabs.io/speech-to-text) (optional) / [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | cutting and captioning need the time of every word | word timestamps; Whisper runs locally with voice-activity detection |
| [PocketSphinx](https://github.com/cmusphinx/pocketsphinx) | the script is known word for word, only its timing is missing | aligns your script to the audio, offline |
| [YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) (OpenCV) | reframing 16:9 to 9:16 and zooming must keep the face in shot | smoothed face track drives every crop and zoom |
| [SAM 2.1](https://github.com/facebookresearch/sam2) (Meta) | per-frame background removal flickers | video segmentation tracked through time: text behind you, background swaps |
| [Robust Video Matting](https://github.com/PeterL1n/RobustVideoMatting) + [ONNX Runtime](https://onnxruntime.ai) | SAM 2 needs PyTorch and a graphics card to be quick | the cut-out of the split styles and of the light setup: soft hair, steady edges, any CPU |
| [BEN2](https://github.com/PramaLLC/BEN2) | a sticker or a seed mask needs hair-level edges from one frame | still cut-outs: the die-cut sticker and SAM 2's first-frame prompt |
| [librosa](https://librosa.org) | cuts between beats feel sloppy | beat grid; scene changes snap to it |
| [CLAP](https://huggingface.co/laion/larger_clap_general) (optional) | finding the right sound in a big library is slow | text search over your own sound folder |
| [three.js](https://threejs.org) | some ideas want a real 3D scene with you inside it | the toy, orbit and swarm styles, with you as a layer between the graphics |
| [Playwright](https://playwright.dev) + Chromium | a browser animation has to become a frame-exact video | draws each frame at its exact time, blends subframes for motion blur |
| your agent (Claude Code, Codex, ...) | none of the above knows what the video should say | edits, directs, writes the storyboard, reviews its own frames |

Licences and pinned versions: [reference/tools.md](skills/raw2reel/reference/tools.md).

## The storyboard

The agent writes `r2r/storyboard.json`; every time in it is a word of your cut (`"w12"` = when word 12 starts,
`"w12e"` = when it ends), so the picture stays locked to your voice:

```json
{
  "cover": { "title": "3 mistakes that kill your reels", "kicker": "Creator tips" },
  "progress": { "label": "Mistake", "items": ["Slow start", "No captions", "Flat sound"], "at": ["w14", "w41", "w78"] },
  "background": [ { "at": "w14", "style": "studio" }, { "at": "w41", "style": "original" } ],
  "scenes": [
    { "type": "title", "at": "w0", "until": "w12e", "text": "3 mistakes that kill your reels", "accent": ["3", "kill"] },
    { "type": "stat", "at": "w14", "until": "w26e", "value": 1.7, "suffix": " s", "label": "is all you get before they swipe" },
    { "type": "behind", "at": "w27", "until": "w29e", "text": "HOOK\nFIRST" }
  ],
  "end": { "title": "Follow for part 2", "buttons": ["Follow", "Share", "Comment"], "buttonsAt": ["w129", "w130", "w132"] }
}
```

The split styles use a shorter file, `r2r/story.json`, with the same word anchors: `at` is the word a scene starts on,
`hit` the word of its big moment.

```json
{
  "cover": ["Text goes", "behind me"],
  "scenes": [
    { "type": "code", "hit": "w4", "code": ["me: found", "background: gone"] },
    { "type": "hub", "at": "w5", "hit": "w5", "title": "SAM 2", "tools": ["me", "every frame"] },
    { "type": "question", "at": "w13", "lines": [{ "text": "Text can go", "at": "w13" }, { "text": "behind me", "at": "w16" }] },
    { "type": "photo", "at": "w18", "hit": "w23", "split": "above" }
  ]
}
```

Full reference with every scene type: [reference/storyboard.md](skills/raw2reel/reference/storyboard.md) (`classic`)
and [reference/styles.md](skills/raw2reel/reference/styles.md) (split styles). Complete examples:
[storyboard.example.json](skills/raw2reel/examples/storyboard.example.json),
[story.example.json](skills/raw2reel/examples/story.example.json).

## The CLI

The skill drives one command, which you can also run yourself: `node <skill folder>/scripts/r2r.mjs <command>` (the
skill folder is `.agents/skills/raw2reel` or `.claude/skills/raw2reel`, or the same under your home folder with `-g`).

| Command | Does |
|---|---|
| `setup [--light] [--clap]`, `doctor`, `status` | install, check, and see what is done and what comes next |
| `ingest <video> [<part2> ...]` | normalise (and join) the recording, crop flat bars off (`--crop none` keeps them) |
| `transcribe [--engine scribe\|whisper] [--script script.txt]` | word-timed transcript and the take sheet `r2r/transcript/raw.md` |
| `edl`, `cut` | first edit list, then the cut and `r2r/cut/transcript.md` with word numbers |
| `analyze [--matte sam2\|rvm] [--no-matte]` | frames, face track, cut-out, music, beats, sound effects |
| `sticker --at <s>`, `music --mood\|--file`, `sfx --library <dir>` | extras |
| `build`, `look`, `still --at 3.2`, `strip --from 5 --to 6 --every 0.1` | build the film, contact sheets, full-size stills, a move frame by frame |
| `styles [--styles orbit,swarm]` | your own story in every split style, one row each |
| `check`, `render`, `mix`, `make` | audit, render, mix, or all of it (`--style <name>` on any command tries another style) |

## Speed

Measured on an Apple M5 Pro with a 100 s raw take cut to 41 s (30 fps):

| Step | Time |
|---|---|
| Transcribe (Whisper small, local) | ~10 s |
| Analyze: face track, SAM 2.1 matte (0.17 s a frame), music, beats, sound effects | ~4 min |
| Render + mix, both formats | ~1.5 min (each format renders about as fast as it plays) |

Everything after the first setup runs offline. An NVIDIA GPU is in the same range; CPU-only machines are much slower
at the SAM 2 matte (`setup --light` avoids it).

The split styles on a 4-core Linux machine **without** a graphics card, light setup, an 8-10 s clip:

| Step | Time |
|---|---|
| Cut-out and framing | ~0.3 s a frame, about a minute |
| Render `paper`, `footage` (30 fps) | ~20 s |
| Render `toy`, `orbit`, `swarm` (30 fps) | 2.5-3.5 min; about twice that at the default 60 fps |

## Privacy

Your footage stays on your machine. The only network calls are the one-time downloads in `setup` and, if you set
`ELEVENLABS_API_KEY`, the audio sent to ElevenLabs Scribe. Nothing is uploaded or posted anywhere.

## Troubleshooting

[reference/troubleshooting.md](skills/raw2reel/reference/troubleshooting.md) covers setup, transcripts, the matte and
rendering.

## Contributing

Issues and pull requests are welcome. The engine (`skills/raw2reel/template/engine.js`) is one file with no
dependencies; a new scene type is a function in `DRAW` plus a line in `reference/storyboard.md`. Each split style is one
file in `skills/raw2reel/styles/`: how to add a scene is at the end of `reference/styles.md`.

## License

[Apache License 2.0](LICENSE). Bundled fonts are under the SIL Open Font License, three.js under MIT; models and libraries
installed by `setup` keep their own licences ([NOTICE](NOTICE)).
