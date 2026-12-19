# Andaaz Se

A family archive for winter recipes, knitting lessons and stories. Built for Winter Hacks 2026.

Turn a recording or written notes into a **Rasoi** recipe, a **Bunaai** knitting pattern with stitch checks, or a **Kahaani** illustrated storybook. Save drafts locally and export them for family members.

## How to run

**Already set up?** From the repository root run `scripts/start-offline.sh`, then open [the family library](http://127.0.0.1:8146). Stop with Ctrl+C. If the port is busy, use `PORT=8150 scripts/start-offline.sh` and open port 8150 instead.

**First run on macOS or Linux** requires Git, Python 3.13 with venv and Node.js 22.12+ with npm. Skip the first two commands if you are already in the repository.

```sh
git clone https://github.com/Parth-Dande/andaaz-se.git
cd andaaz-se
python3.13 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
(cd frontend && npm ci)
scripts/start-offline.sh
```

Open [http://127.0.0.1:8146](http://127.0.0.1:8146). Choose **Red scarf**, change seven repeats to six, save and reopen. Samples and written notes work without AWS or a speech model. For local audio recognition, follow the [Whisper instructions](#offline-recipe-walkthrough).

Run `scripts/check-offline.sh` for backend tests, frontend tests and a production frontend build. The launchers and test script prefer `.venv313` if present, then `.venv`. Set `PYTHON=.venv/bin/python` explicitly to override this.

[Final handoff and remaining work](FINAL.md) · [Demo checklist](docs/demo.md) · [Test evidence](docs/live-results.md)

## Optional AWS mode

After local installation, follow the [AWS setup and permissions guide](docs/aws.md#trial-workflow). With AWS CLI v2 and a configured profile, run

```sh
export AWS_PROFILE=andaaz-se AWS_REGION=ap-south-1
aws sts get-caller-identity
scripts/start-trial.sh
```

Open [http://127.0.0.1:8147](http://127.0.0.1:8147). The launcher checks credits and can create a private staging bucket. Usage can incur charges. Run one mode at a time when sharing the same library.

**Live status** — S3, Transcribe and Bedrock passed for all three collections using Nova Lite via Mumbai’s APAC profile. Choose **Suggest edits with Bedrock** in a draft, confirm processing, inspect the proposal and apply or discard it. Save separately. Check names, amounts, units and row counts against the recording. See [live results](docs/live-results.md) and [retest instructions](FINAL.md#retest-bedrock).

## Offline edition

The launcher rebuilds the frontend, binds only to localhost and disables AWS transcription. [Watch the 55-second illustrated preview](frontend/public/preview.mp4) or play it from the family library. It illustrates sample outputs with silent captions.

Select **Written notes** for a new entry in any collection. Notes work without a recording or a speech model. A saved recipe or pattern can also provide the source for a separate book.

- **Rasoi** lets you add, remove and move steps. The numbered selector beside each ingredient links it to a step. Move a step and its ingredient links move with it. For timestamped video, replay the phrase and inspect the largest visual change within three seconds on either side. Pin the current frame and save. The original speech time remains available. Motion can come from camera movement or a cut. Check the gesture yourself.
- **Cook along** and **Follow rows** show one instruction at a time. Use original playback for timed recordings or read aloud using a compatible local English or Hindi system voice. The system voice does not imitate the speaker.
- Download a standalone HTML recipe or pattern, or print it to PDF via the browser. Exports retain missing quantity and stitch-count warnings. They exclude the original media and raw transcript. Storybooks can include selected frames.

## Try it in a minute

Once the app is running, choose **Winter halwa**, **Red scarf** or **First snow** in the family library. Each opens an editable text example without needing credentials, a model download or a microphone. Try changing seven scarf repeats to six. Saved examples reopen with your edits.

**Voice to recipe** — Choose Rasoi, record or upload audio, then click **Make recipe**. The title is optional. Use **Hindi / Hinglish · AWS** for mostly Hindi speech with English words. For another supported language try **Other language · Detect with AWS**. The guarded launcher sends audio to Transcribe and the transcript to Bedrock to remove filler, translate ingredients and steps into English and retain cooking cues. Charges may apply. Review the recipe before saving. Expand **Review or edit transcript** for the original words. Rebuilding in AWS mode sends the edited transcript to Bedrock again.

Use **English · Offline** for a local draft without cloud processing. Offline mode cannot translate. If the English check fails, correct the transcript and try again. Always verify amounts and units.

Record with permission. Recordings stop just before 10 minutes. Transcription accepts 1 second to 10 minutes, up to 50 MiB. Longer transcripts may need shortening to fit 12,000 characters or 200 recipe steps. The separate Bedrock review accepts up to 30 entries and 4,500 serialized characters. Use **Save & open** for knitting, stories and notes. Deleting a library entry removes its local drafts.

[Demo script and checklist](docs/demo.md) · [Submission draft](docs/submission.md) · [Optional AWS setup](docs/aws.md)

## Storage and privacy

The app accepts WAV, MP3, M4A, MP4 and WebM files up to 50 MiB. It checks file headers. Playback depends on browser codec support. Use trusted clips with consent. Local files and the SQLite index live in the ignored .data directory. This single-user prototype has no accounts or encryption at rest. Keep it on loopback. Local mode needs no cloud credentials. The automated suite simulates AWS. The [live checks](docs/live-results.md) separately exercised S3 and Transcribe.

## Offline recipe walkthrough

For local speech recognition, download the [multilingual Whisper base model](https://huggingface.co/ggerganov/whisper.cpp) once from the project root. The file stays outside Git. Skip this for manual transcripts.

```sh
mkdir -p .models
curl -fL https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin -o .models/ggml-base.bin
echo '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe  .models/ggml-base.bin' | shasum -a 256 -c -
```

1. Select **English · Offline** for a Rasoi recording and press **Make recipe**. For manual input use **Written notes** or **Enter transcript manually**. Local Whisper can mistake Hindi for Urdu script. For multilingual translation use the guarded AWS launcher.
2. Correct any misheard words. Optional timestamps accept seconds or minutes and seconds. Try this example with your own matching clip.

   ```text
   [00:00] Grate 500 g carrots.
   [00:04] Add a little ghee.
   [00:08] Pour in 1 cup milk.
   [00:12] Stir until golden brown.
   ```

3. After changing the transcript, choose **Rebuild from transcript**. Replay a timestamp to check a quantity. Video shows frames from around that moment. The person reviewing the recipe interprets the gesture. Audio-only clips have no frames.
4. Fill in missing amounts only when known. Edit steps and cues, then **Save recipe** before refreshing. Rebuilding replaces draft edits. Deleting the recording also deletes its recipe.

Local speech uses [pywhispercpp](https://github.com/absadiki/pywhispercpp) on CPU. Speech recognition can be wrong. Extraction uses a small English, Hindi and Hinglish vocabulary and preserves narration order. It can miss ingredients or merge repeated amounts. Review the draft and add missing ingredients by hand. Offline mode does not measure gestures, call cloud models or reorder steps automatically.

## Offline knitting walkthrough

1. Save a **Bunaai** audio or video recording and click **Open knitting pattern**. Use the same local Whisper model described above for 1 second to 10 minutes of speech. Alternatively, type a transcript or try the sample scarf lesson.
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
2. Use local Whisper on 1 second to 10 minutes of speech or paste a memory. Review the transcript, especially names. Optional [mm:ss] markers let you replay page sources.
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
