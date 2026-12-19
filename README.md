# Andaaz Se

A family archive for winter recipes, knitting lessons and stories. Built for Winter Hacks 2026.

**Phase 1 works locally.** Select Rasoi, Bunaai or Kahaani, enter a title and upload a recording. Replay it after restarting the server or delete it from the library. These collections currently organize recordings. Transcription and generation are planned below.

## Run locally

Use Node 22.12+ and Python 3.9–3.12. From the repository root on macOS or Linux run

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
(cd frontend && npm ci && npm run build)
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8146
```

Open http://127.0.0.1:8146. Rebuild the frontend after edits. Run tests with `.venv/bin/python -m unittest backend.test_main -v`. Tests generate temporary WAV files.

The app accepts WAV, MP3, M4A, MP4 and WebM files up to 50 MiB. It checks file headers. Playback depends on browser codec support. Use trusted clips with consent. Local files and the SQLite index live in the ignored .data directory. This single-user prototype has no accounts or encryption at rest. Keep it on loopback. No cloud credentials required.

## Six phases

| Phase | Deliverable | Completion test |
|---|---|---|
| 1 • Complete | Local library with React, FastAPI and SQLite | Upload to all three collections, reload, seek and delete |
| 2 | Private S3 and Transcribe | Check credit balance and service access, transcribe one consented short clip and replay a timestamp. Show job errors and clean up cloud copies. |
| 3 | Rasoi with Strands, Bedrock and FFmpeg | Match “thoda sa” to nearby frames, keep unknown amounts blank and save a confirmed correction in the recipe. |
| 4 | Bunaai | Extract spoken stitch counts and catch seven four-stitch repeats when only 24 working stitches fit. |
| 5 | Kahaani | Turn one recording into three illustrated pages with traceable quotes, selected frames and print export. |
| 6 | Demo and submission | Test with a new user, show real AWS processing, verify public links and submit a video under three minutes with a writeup. |

## Credits

Built with assistance from OpenAI Codex. Icons from [Lucide](https://lucide.dev/license). Frontend dependencies are listed in frontend/package-lock.json and backend dependencies in backend/requirements.txt.
