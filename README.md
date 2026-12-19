# Andaaz Se

A family archive for winter recipes, knitting lessons and stories. Built for Winter Hacks 2026.

**Phase 3 • Offline Rasoi** turns a recording into an editable recipe. Upload a Rasoi clip, choose **Open recipe**, then transcribe locally or paste instructions. Review measurements, cooking cues and source frames before saving. Bunaai and Kahaani currently organize recordings. [AWS transcription](docs/aws.md) is optional and disabled unless configured.

## Run locally

Use Node 22.12+ and Python 3.13 (recommended for local speech). From the repository root on macOS or Linux run

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
(cd frontend && npm ci && npm run build)
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8146
```

Open http://127.0.0.1:8146. Rebuild the frontend after edits. Run tests with `.venv/bin/python -m unittest -v`. Tests generate temporary WAV files.

The app accepts WAV, MP3, M4A, MP4 and WebM files up to 50 MiB. It checks file headers. Playback depends on browser codec support. Use trusted clips with consent. Local files and the SQLite index live in the ignored .data directory. This single-user prototype has no accounts or encryption at rest. Keep it on loopback. Local mode needs no cloud credentials. Cloud tests use simulated AWS responses.

## Offline recipe walkthrough

For local speech recognition, download the [multilingual Whisper base model](https://huggingface.co/ggerganov/whisper.cpp) once from the project root. The file stays outside Git. Skip this for manual transcripts.

```sh
mkdir -p .models
curl -fL https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin -o .models/ggml-base.bin
echo '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe  .models/ggml-base.bin' | shasum -a 256 -c -
```

1. Save a **Rasoi** recording. Open its recipe. For 1–60 seconds of audio, select English, Hindi or language detection and click **Transcribe locally**. You can also paste instructions. Existing Phase 2 word times are used when available without contacting AWS.
2. Correct any misheard words. Optional timestamps accept seconds or minutes and seconds. Try this example with your own matching clip.

   ```text
   [00:00] Grate 500 g carrots.
   [00:04] Add thoda sa ghee.
   [00:08] Pour in 1 cup milk.
   [00:12] Stir until golden brown.
   ```

3. Choose **Make recipe**. Replay a timestamp to check a quantity. Video shows frames from around that moment. The person reviewing the recipe interprets the gesture. Audio-only clips have no frames.
4. Fill in missing amounts only when known. Edit steps and cues, then **Save recipe** before refreshing. Rebuilding replaces draft edits. Deleting the recording also deletes its recipe.

Local speech uses [pywhispercpp](https://github.com/absadiki/pywhispercpp) on CPU. Speech recognition can be wrong. Extraction uses a small English, Hindi and Hinglish vocabulary and preserves narration order. It can miss ingredients or merge repeated amounts. Review the draft and add missing ingredients by hand. No automatic gesture measurement, cloud inference or step reordering is performed in this version.

## Six phases

| Phase | Deliverable | Completion test |
|---|---|---|
| 1 • Complete | Local library with React, FastAPI and SQLite | Upload to all three collections, reload, seek and delete |
| 2 • Implemented, live verification pending | Private S3 and Transcribe | Check credit balance and service access, transcribe one consented short clip and replay a timestamp. Show job errors and clean up cloud copies. |
| 3 • Local implementation | Rasoi with Whisper, rule-based extraction and FFmpeg | Match “thoda sa” to nearby frames, keep unknown amounts blank and save a confirmed correction in the recipe. |
| 4 | Bunaai | Extract spoken stitch counts and catch seven four-stitch repeats when only 24 working stitches fit. |
| 5 | Kahaani | Turn one recording into three illustrated pages with traceable quotes, selected frames and print export. |
| 6 | Demo and submission | Test with a new user, show real AWS processing, verify public links and submit a video under three minutes with a writeup. |

## Credits

Audio extraction uses [imageio-ffmpeg](https://github.com/imageio/imageio-ffmpeg) and [FFmpeg](https://ffmpeg.org/legal.html). Built with assistance from OpenAI Codex. Icons from [Lucide](https://lucide.dev/license). Frontend dependencies are listed in frontend/package-lock.json and backend dependencies in backend/requirements.txt.
