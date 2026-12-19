# Andaaz Se

A family archive for winter recipes, knitting lessons and stories. Built for Winter Hacks 2026.

**Phase 3 • Offline Rasoi** turns a recording into an editable recipe. Upload a Rasoi clip, choose **Open recipe**, then transcribe locally or paste instructions. Review measurements, cooking cues and source frames before saving. **Phase 4 • Offline Bunaai** turns spoken knitting lessons into editable rows with stitch-count checks. **Phase 5 • Offline Kahaani** turns a family memory into a three-page illustrated storybook. [AWS transcription](docs/aws.md) is optional and disabled unless configured.

## Trial-backed AWS testing

Use [the trial workflow](docs/aws.md#trial-workflow) for a credit check, private staging and a repeatable test through all three editors. Run `scripts/start-trial.sh` for the guarded AWS app on port 8147. Local mode remains available separately.

[Bedrock review](docs/aws.md#optional-bedrock-review) offers opt-in draft edits in all three editors and an optional video frame for recipes. The [regional tests](docs/live-results.md) found authorization and token quota blocks. The offline workflows and Transcribe remain usable.

## Offline edition

After the initial dependency installation below, launch with `scripts/start-offline.sh`. The launcher rebuilds the frontend, binds only to localhost and disables AWS transcription. [Watch the 55-second illustrated preview](frontend/public/preview.mp4) or play it from the family library. It illustrates sample outputs with silent captions.

Select **Written notes** for a new entry in any collection. Notes work without a recording or a speech model. A saved recipe or pattern can also provide the source for a separate book.

- **Rasoi** lets you add, remove and move steps. The numbered selector beside each ingredient links it to a step. Move a step and its ingredient links move with it. For timestamped video, replay the phrase and inspect the largest visual change within three seconds on either side. Pin the current frame and save. The original speech time remains available. Motion can come from camera movement or a cut. Check the gesture yourself.
- **Cook along** and **Follow rows** show one instruction at a time. Use original playback for timed recordings or read aloud using a compatible local English or Hindi system voice. The system voice does not imitate the speaker.
- Download a standalone HTML recipe or pattern, or print it to PDF via the browser. Exports retain missing quantity and stitch-count warnings. They exclude the original media and raw transcript. Storybooks can include selected frames.

## Try it in a minute

Once the app is running, choose **Winter halwa**, **Red scarf** or **First snow** in the family library. Each opens an editable text example without needing credentials, a model download or a microphone. Try changing seven scarf repeats to six. Saved examples reopen with your edits.

To use a personal recording, choose a collection, enter a title and upload media or click **Record a voice note**. Recording requires browser permission and stops automatically after about 59 seconds. Listen to the preview and choose **Save & open**. Search the library by title or collection. Deleting an item removes all its local drafts.

[Demo script and checklist](docs/demo.md) · [Submission draft](docs/submission.md) · [Optional AWS setup](docs/aws.md)

## Run locally

Use Node 22.12+ and Python 3.13 (recommended for local speech). From the repository root on macOS or Linux run

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
(cd frontend && npm ci && npm run build)
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8146
```

Open http://127.0.0.1:8146. Rebuild the frontend after edits. Run tests with `.venv/bin/python -m unittest -v`. Run the frontend tests with `(cd frontend && npm test)`. Backend tests use temporary media files.

The app accepts WAV, MP3, M4A, MP4 and WebM files up to 50 MiB. It checks file headers. Playback depends on browser codec support. Use trusted clips with consent. Local files and the SQLite index live in the ignored .data directory. This single-user prototype has no accounts or encryption at rest. Keep it on loopback. Local mode needs no cloud credentials. The automated suite simulates AWS. The [live checks](docs/live-results.md) separately exercised S3 and Transcribe.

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

## Offline knitting walkthrough

1. Save a **Bunaai** audio or video recording and click **Open knitting pattern**. Use the same local Whisper model described above for 1–60 seconds of speech. Alternatively, type a transcript or try the sample scarf lesson.
2. Check the transcript and click **Create pattern**. Each timestamped row has a replay button. Review the yarn, needle size, gauge, cast-on count, total edges and finishing instructions. Leave unspoken details blank.
3. For the sample, change seven repeats to six. With 26 cast-on stitches and two edges, 24 working stitches fit exactly six repeats of K2 P2. The second row can now be checked against the first row's output.
4. Edit, add or remove individual rows. Click **Save pattern draft** to keep changes locally, including any unresolved counts. Rebuilding from the transcript replaces draft edits. Deleting a recording also removes its pattern.

```text
Use wool yarn.
Use 4 mm needles.
Cast on 26 stitches.
Leave one edge stitch on each side.
[00:04] Row 1: knit two, purl two. Repeat seven times.
[00:10] Row 2: K2, P2 x 6.
Bind off loosely.
```

**Scope.** The parser recognizes common English phrases and a limited set of Hindi and Hinglish phrases. The checker expects a single repeated sequence per row, excluding fixed edges. Enter zero for no edges. K and P require counts, such as K1 or P2. K2tog and SSK each decrease by one, KFB and YO each increase by one. A count match checks arithmetic only. Review garment fit, gauge and technique yourself. Split ranges into individual rows and manually review unsupported instructions. The app does not infer stitches from hand movements.

## Offline storybook walkthrough

1. Save a **Kahaani** recording and open its storybook. Existing Rasoi and Bunaai recordings can also have an independent book alongside their recipe or knitting pattern.
2. Use local Whisper on 1–60 seconds of speech or paste a memory. Review the transcript, especially names. Optional [mm:ss] markers let you replay page sources.
3. Select **Create three pages**. The app groups excerpts in narration order, then picks one of four original SVG illustrations using keywords. It does not invent new events. You can replace the art with a frame by pausing a video and choosing **Use current frame**.
4. Edit the title and captions. Each source quote is taken from the reviewed transcript, which may differ from the original audio. Mark fictional additions using the retelling checkbox. Rebuilding from source replaces page edits.
5. **Save book** stores the draft locally. **Print / PDF** uses browser printing. Long passages can span additional sheets. **Download offline book** creates a standalone HTML file with page text and embedded illustrations. Check consent before sharing selected video frames. The download excludes source media and transcript metadata. Deleting a clip removes its local drafts but leaves downloaded copies.

Example transcript

```text
[00:00] The first snow came before sunrise.
[00:04] Dadi gave me her warmest scarf.
[00:08] We watched the stars together.
```

## Six phases

| Phase | Deliverable | Completion test |
|---|---|---|
| 1 • Complete | Local library with React, FastAPI and SQLite | Upload to all three collections, reload, seek and delete |
| 2 • Live S3 and Transcribe verified | Private S3 and Transcribe | Check credit balance and service access, transcribe one consented short clip and replay a timestamp. Show job errors and clean up cloud copies. |
| 3 • Local implementation | Rasoi with Whisper, rule-based extraction and FFmpeg | Match “thoda sa” to nearby frames, keep unknown amounts blank and save a confirmed correction in the recipe. |
| 4 • Local implementation | Bunaai with Whisper and stitch arithmetic | Extract spoken stitch counts and catch seven four-stitch repeats when only 24 working stitches fit. |
| 5 • Local implementation | Kahaani with local illustrations and frame selection | Turn one recording into three illustrated pages with traceable quotes, selected frames and print export. |
| 6 | Demo and submission | Test with a new user, show real AWS processing, verify public links and submit a video under three minutes with a writeup. |

## Credits

Audio extraction uses [imageio-ffmpeg](https://github.com/imageio/imageio-ffmpeg) and [FFmpeg](https://ffmpeg.org/legal.html). Built with assistance from OpenAI Codex. Icons from [Lucide](https://lucide.dev/license). Frontend dependencies are listed in frontend/package-lock.json and backend dependencies in backend/requirements.txt.
