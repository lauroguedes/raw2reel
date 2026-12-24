# The tools, and the problem each one solves

raw2reel is a director's harness around open tools. None of them makes a video alone; each removes one specific
problem between a raw take and a reel. Everything runs locally except the optional Scribe call.

| Step | Tool | Problem it solves | How raw2reel uses it | License |
|---|---|---|---|---|
| Ingest | **ffmpeg** | phone and webcam files arrive with variable frame rates, rotations and odd sizes | one constant-frame-rate H.264 working copy (several parts joined), 16 kHz audio for transcription | LGPL/GPL (installed by you) |
| Transcribe | **ElevenLabs Scribe** (optional) | you need the exact time of every word to cut and to caption | word timestamps from the API when `ELEVENLABS_API_KEY` is set | commercial API |
| Transcribe | **faster-whisper** (Whisper small, CTranslate2) | the same without an account or a network call | local word timestamps with voice-activity detection, biased by your glossary | MIT (code and model) |
| Transcribe | **PocketSphinx** (CMU) | the exact words are already known (an avatar clip, a read script) and only their times are missing | `transcribe --script`: aligns your script to the audio, offline, no model download, English | BSD-2-Clause |
| Edit | **take sheet + EDL** (raw2reel) | a raw take is full of pauses, false starts and retakes | phrases with retake and restart hints; the agent keeps the best take of each line in `edl.json` | Apache 2.0 |
| Cut | **ffmpeg** | jump cuts click and clip words | sample-accurate trims padded to word edges, 6 ms fades, one continuous file, every word re-timed to the cut | |
| Face | **YuNet** (OpenCV Zoo) | zooms and reframes must keep the face in shot, in both 9:16 and 16:9 | per-frame face box, smoothed, drives every crop, punch-in and zoom | MIT (model), Apache 2.0 (OpenCV) |
| Matte | **SAM 2.1** (Meta) | per-frame background removal flickers at the edges | video segmentation tracked through time, seeded by BEN2 on the first frame, soft edges with a guided filter, half precision on the GPU; powers text-behind-you (the top of your head is measured from it) and background swaps | Apache 2.0 |
| Matte | **Robust Video Matting** (Lin et al., ByteDance) with **ONNX Runtime** | SAM 2 needs PyTorch and a graphics card to be quick | the cut-out of the split styles, and of `classic` and the stickers with `--matte rvm` or a light setup: hair-soft edges, a memory from frame to frame, runs on any CPU | **GPL-3.0** (model; downloaded by `setup`, not part of this repository), MIT (ONNX Runtime) |
| Room | **OpenCV + numpy** (raw2reel) | graphics can only pass *between* you and the wall if there is a wall without you | the empty room rebuilt from the parts you uncover while you move, blurred in where it was never seen | Apache 2.0 |
| Cut-outs | **BEN2** (Prama) | a sticker or a seed mask needs hair-level edges from one frame | still-image matting for the die-cut sticker and the SAM 2 seed | MIT |
| Music | **numpy synth** (raw2reel) | stock music is a licence problem and never fits the cut | a bed in your mood (driving, chill, tension) the length of the cut; or bring your own track | Apache 2.0 |
| Beats | **librosa** | cuts and reveals that land between beats feel sloppy | beat and downbeat times; scene changes snap to the nearest beat | ISC |
| Sound effects | **numpy synth** or **CLAP** (LAION) | every reveal needs a sound, and searching a sound library by hand is slow | whoosh, pop, tick, hit, type, riser synthesized; or the closest match from your own sound folder by text description (`r2r sfx --library dir`, `setup --clap`) | Apache 2.0 |
| Design | **Canvas engine** (raw2reel) | timeline editors don't let an agent iterate, and CSS animations aren't frame-exact | the film is a pure function of time `seek(t)`: split screen, panels, captions, text behind you, cover, end card; both formats from one storyboard | Apache 2.0 |
| Split styles | **Canvas 2D + [three.js](https://threejs.org)** (bundled) | a panel can only list an idea; a scene can act it out | five looks (`styles/`) from one `story.json`: paper and footage in 2D, toy, orbit and swarm in WebGL with the speaker as a layer in the scene | MIT (three.js), Apache 2.0 (the styles) |
| Render | **Playwright + Chromium** | a browser animation has to become a frame-exact video | every frame drawn at its exact time, two subframes blended for motion blur (60 clean frames a second in the split styles), several pages at once, piped to ffmpeg | Apache 2.0 / BSD |
| Mix | **numpy + ffmpeg loudnorm** | voice, music and effects at random levels sound amateur and get turned down by the platforms | voice compressed, music ducked under speech, effects on the engine's cues, two-pass loudness to -14 LUFS, -1 dBTP | |
| Check | **audit** (raw2reel) | TikTok/Reels/Shorts buttons and captions cover the edges of the frame | every text box measured every 0.2 s against the safe area, a 36 px minimum and overlaps | Apache 2.0 |
| Direct | **your agent** (Claude Code, Codex, Cursor...) | none of the above knows what the video should say | reads the take sheet, picks the takes, writes the storyboard, looks at the frames and fixes them | |

## Models (downloaded once by `r2r setup`, cached in `~/.raw2reel`)

| Model | Size | Source (pinned) |
|---|---|---|
| Whisper small (CTranslate2) | ~480 MB | `Systran/faster-whisper-small` |
| SAM 2.1 Hiera small | ~180 MB | `facebook/sam2.1-hiera-small` @ `ee5bba1` |
| BEN2 Base | ~380 MB | `PramaLLC/BEN2` @ `e48a207` |
| Robust Video Matting MobileNetV3 (ONNX) | 14 MB | GitHub release `PeterL1n/RobustVideoMatting` v1.0.0, sha256 `88d45312…` |
| YuNet 2023mar | 0.2 MB | opencv_zoo, sha256 `8f2383e4…` |
| CLAP larger_clap_general (optional) | ~780 MB | `laion/larger_clap_general` @ `ada0c23` |

`setup --light` downloads only YuNet, Robust Video Matting and Whisper.

Git sources are pinned to commits too (`scripts/requirements.txt`). The PyPI package named `sam2` is an unrelated
fork; raw2reel installs Meta's repository.
