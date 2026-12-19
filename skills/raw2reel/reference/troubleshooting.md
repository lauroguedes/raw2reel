# Troubleshooting

Start with `r2r doctor` and `r2r status`: they say what is missing and what comes next.

## Setup

| Symptom | Fix |
|---|---|
| `needs Python 3.10-3.12` | install [uv](https://docs.astral.sh/uv/) (it fetches Python 3.12 itself) or `brew install python@3.12`, then `r2r setup` again |
| `cannot import name '_C' from 'sam2'` during setup or analyze | harmless: SAM 2's optional CUDA post-processing isn't built on Macs; masks are the same |
| torch fails to install on an Intel Mac | PyTorch no longer ships Intel-Mac wheels for 2.5+; use an Apple-silicon Mac, Linux or Windows |
| renderer: Chromium won't launch | `node ~/.raw2reel/node/node_modules/playwright/cli.js install chromium`, or point `R2R_CHROMIUM` at a Chrome binary |
| disk | `~/.raw2reel` holds ~3.5 GB (Python env + models); delete it to uninstall. A project's `r2r/` holds frames and mattes (~150 KB per frame): delete `r2r/media` after the final render |

## Transcript and cut

| Symptom | Fix |
|---|---|
| names come out wrong (`Bantu` for BEN2) | add them to `glossary` before transcribing and to `fixes` after; `r2r cut` applies the fixes to the cut and the captions |
| many words wrong, or not English | `r2r transcribe --model medium` (slower), set `language` in the brief, or set `ELEVENLABS_API_KEY` for Scribe |
| a retake survived the cut | read `r2r/cut/transcript.md`; drop the phrase in `edl.json` or the words with `drop_words`; `r2r cut` again |
| a word is clipped at a joint | the phrase's neighbour is too close: keep a range that ends one word later, or raise `--post 0.2` on `r2r cut` |
| the cut feels rushed | raise `"pause"` in `edl.json` (0.1 -> 0.2 s) |

## Analysis

| Symptom | Fix |
|---|---|
| matte follows the wrong subject | the first frame seeds it with the largest subject: start the cut on a frame where you're alone, or `r2r matte --sam base_plus` |
| matte edges flicker or look too hard | `r2r matte --edge 3,8,1e-4` (wider soft edge); `--fp32` if half precision looks wrong on your GPU |
| matte is slow on CPU | skip it: `r2r analyze --no-matte` (no background swaps, text-behind goes in front) |
| no face found | YuNet needs a visible face; the engine then centres the frame. Light the face, avoid strong backlight |

## Build, look, render

| Symptom | Fix |
|---|---|
| `word N does not exist` | the cut changed: open `r2r/cut/transcript.md` and move the anchors to the new word numbers |
| `cannot read anchor` | anchors are `"w12"`, `"w12e"`, `"w12+0.3"`, `"end"` or seconds |
| text too small or outside the safe area in `check` | shorten the text, fewer items, or `layout: "panel"` for the scene |
| a panel looks empty | the scene's content is revealed later than the sheet frame: check the items' `at`, or the scene is too short |
| render is slow | previews: `r2r render --sub 1`; finals keep the default 2 subframes |
| no sound in the final | `r2r mix` reads `r2r/cut/cut.mp4` for the voice and `r2r/audio/`: run `r2r analyze` (music, beats, sfx) first |
