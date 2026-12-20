# Andaaz Se

A family archive for winter recipes and stories. Built for Winter Hacks 2026.

Turn a recording or written notes into a **Rasoi** recipe or a **Kahaani** illustrated storybook. Save drafts locally and export them for family members.

[How to run](#how-to-run) · [Four-run demo](#three-rehearsals-and-a-final-story) · [Copy the AI startup prompt](#ai-startup-prompt) · [What passed](#tested) · [What still needs testing](#still-to-test)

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

Open [http://127.0.0.1:8146](http://127.0.0.1:8146). Choose **Recipe → Type notes**, enter English cooking instructions, then press **Make recipe**. Written notes work offline without a speech model. Offline recordings require manual transcripts.

Run `scripts/check-offline.sh` for backend tests, frontend tests and a production frontend build. The launchers and test script prefer `.venv313` if present, then `.venv`. Set `PYTHON=.venv/bin/python` explicitly to override this.

[AI handoff and verification](FINAL.md#prompt-for-the-next-ai-session) · [Demo checklist](docs/demo.md) · [Test evidence](docs/live-results.md)

## AI startup prompt

Copy this into a coding assistant with terminal access. Leave the first line as written for a local run. To use the cloud features, change it to “Run Andaaz Se in AWS mode using my configured profile” and specify your profile name.

```text
Run Andaaz Se in offline mode and open the running app in my browser.

Use the existing checkout if present. Otherwise clone
https://github.com/Parth-Dande/andaaz-se.git and enter the andaaz-se folder.
Read README.md and FINAL.md. Preserve local work, recordings and saved drafts.
Check for an existing app on ports 8146 and 8147 before launching anything.
Reuse a healthy instance in the requested mode. Run only one mode per library.

On macOS or Linux, check for Python 3.13, Node.js 22.12+ and npm.
Reuse .venv313 or .venv if configured. For a fresh checkout run
  python3.13 -m venv .venv
  .venv/bin/python -m pip install -r backend/requirements.txt
  (cd frontend && npm ci)

Run scripts/check-offline.sh once and report any failures.
For offline mode run scripts/start-offline.sh on port 8146.
Typed English notes work without downloading a speech model.

Only if I requested AWS mode, read docs/aws.md, use my named AWS CLI profile
by exporting AWS_PROFILE with the supplied name and AWS_REGION=ap-south-1.
Check authentication privately with aws sts get-caller-identity. Run
scripts/start-trial.sh on port 8147. It checks credits and may create a
private staging bucket. Keep the checks enabled. Do not upload recordings,
run paid inference or print credentials or account identifiers during startup.

If I specifically request the four-run AWS demo, start the server with
ANDAAZ_FOUR_RUNS=1 scripts/start-trial.sh instead. Check that /api/cloud
reports fourRuns=true and read /api/demo-budget. Report remaining counts.
Never reset counters or spend a rehearsal when checking startup.

Verify that the home page loads and GET /api/cloud on the same port
reports the requested mode. For AWS, also check that bedrock is configured.
Open the working URL in my browser, leave the server running and tell me
the URL, active mode, test result and how to stop it. If blocked, report
the failing step and the smallest action needed to resolve it.
```

## Optional AWS mode

After local installation, follow the [AWS setup and permissions guide](docs/aws.md#trial-workflow). With AWS CLI v2 and a configured profile, run

```sh
export AWS_PROFILE=andaaz-se AWS_REGION=ap-south-1
aws sts get-caller-identity
scripts/start-trial.sh
```

Open [http://127.0.0.1:8147](http://127.0.0.1:8147). The launcher checks credits and can create a private staging bucket. Usage can incur charges. Run one mode at a time when sharing the same library.

**English drafts** — The Mumbai configuration uses two guarded calls to Amazon Nova Pro via APAC. The first translates the transcript. The second edits that English text into a recipe or three- or six-page storybook. In Mumbai, a new story also requests all page illustrations in one additional call. Normal mode counts all attempts, including failures, toward a local limit of 40 calls in a rolling 24-hour window. The app checks for two slots before translation and shows the earliest local retry time when blocked. Illustration generation checks its own slot after the text is ready. Original words remain available for editing. Recipe playback links are omitted when translation changes the segment count. Story quotes and times come from the original passages. Other configured regions use Nova Lite.

**Optional review** uses Nova Lite for both collections. Choose **Suggest edits with Bedrock**, confirm processing, inspect the proposal and apply or discard it. Save separately. See [AWS setup and model access](docs/aws.md#optional-bedrock-review).

## Three rehearsals and a final story

After [AWS setup](docs/aws.md#trial-workflow), start the Mumbai demo from the repository root. Stop any other server using the same library first.

```sh
ANDAAZ_FOUR_RUNS=1 scripts/start-trial.sh
```

Open [Andaaz Se](http://127.0.0.1:8147) and select **Story**. The header shows the remaining allowances. If the counter is missing after switching modes, save your work and refresh the page.

| Action | Allowance for the whole demo |
| --- | --- |
| Transcribe a recording | 4 attempts. Typed notes skip this step. |
| Create or rebuild an English draft | 4 translations and 4 editing passes shared by recipes and stories |
| Illustrate a whole book | 4 requests, one per uncached book regardless of page count |
| Redraw one page or request a Bedrock review | 3 requests shared across both actions |

**Keep the last transcription, draft and illustration set for the final recording.** The app counts attempts, including failed requests. Restarting preserves the counters. Opening a saved book or downloading it uses no allowance. To change one image, use **Regenerate illustration** on that page and save the book again.

The [four-run estimate](docs/aws.md#four-run-mode) is about $0.50 for four four-minute recordings, four illustrated books and three redraws under the documented assumptions. S3, taxes and earlier activity are separate. The $10 target is a planning budget. AWS charges can vary.

English stories get six pages when the transcript has 180 or more words, or at least 60 words and a timestamp at or beyond two minutes. Short and local books keep three pages. For a 3–4 minute narration, tell six connected moments, pausing between them. Name the characters, describe a recurring object and close with a concrete image or action.

## Tested

| Check | Result |
| --- | --- |
| Automated suite | `scripts/check-offline.sh` passed 56 backend tests, 12 frontend tests and the production build. AWS responses are simulated in this suite. |
| Six-page demo · simulated | Verified transcript timing, generation, save and reopen, HTML export, persistent counters and rejection of a fifth draft. Verified the counter in the running browser without a paid generation. |
| Recipe · live Nova Pro | A saved two-minute Hindi transcript produced a five-step English recipe. It kept both ghee additions, optional sugar in the method and the final two-minute roast. |
| Story · live Nova Pro | Synthetic Hindi notes produced an English title and three illustrated pages. The original Hindi quotes and timestamps survived saving and reopening. |
| Custom art | A synthetic English recording passed S3, Transcribe, review, Nova Pro, illustrated export and reopening. Hinglish notes passed. Hindi art passed local replay after a hairstyle correction. See [run details](FINAL.md#verification). |
| Earlier AWS integration | [Earlier live tests](docs/live-results.md) covered S3 staging, Transcribe, cleanup and optional Nova Lite review. See [verification details](FINAL.md#verification) for the scope of each run. |

## Still to test

The highest priority is checking the complete recording flow on real devices. Use consented clips and an approved AWS budget.

- [ ] **Six-page rehearsal** — Use one approved 3–4 minute recording. Check all six illustrations against the narration, compare character appearance across pages and verify the ending in HTML and PDF.
- [ ] **Recipe and Story** — Record or upload fresh audio for each. Confirm that Transcribe completes, staging data is cleaned up, and the app waits for transcript review before creating the English draft. Save, reload and compare with the recording.
- [ ] **Language and accuracy** — Try spoken English, mixed Hindi and English, and another supported language. Check names, recipe quantities and page order. Include repeated amounts and pauses between numbers and units.
- [ ] **Mobile and desktop** — Check microphone permission, progress, source correction, rebuilding and replay. Confirm that merged segments do not produce misleading playback links.
- [ ] **Exports** — Verify cook-along, story illustrations, selected video frames, print/PDF and standalone HTML. Open downloaded files offline and check for unintended private content.
- [ ] **Failure recovery** — In an isolated test library, simulate an interrupted transcription, denied model access and exhausted limits. Confirm that existing drafts survive, cleanup can resume and reopening does not trigger inference.

## Offline edition

The launcher rebuilds the frontend, binds only to localhost and disables AWS transcription.

Select **Type notes** for a new entry in any collection. Notes work without a recording or a speech model. A saved recipe can also provide the source for a separate book.

- **Rasoi** lets you add, remove and move steps. The numbered selector beside each ingredient links it to a step. Move a step and its ingredient links move with it. For timestamped video, replay the phrase and inspect the largest visual change within three seconds on either side. Pin the current frame and save. The original speech time remains available. Motion can come from camera movement or a cut. Check the gesture yourself.
- **Cook along** shows one instruction at a time. Use original playback for timed recordings or read aloud using a compatible local English or Hindi system voice. The system voice does not imitate the speaker.
- Download a standalone HTML recipe, or print it to PDF via the browser. Exports retain missing quantity warnings. They exclude the original media and raw transcript. Storybooks can include selected frames.

## Make an English recipe

1. Select **Recipe**. Record and stop, choose **Upload file**, or select **Type notes**. The app assigns a temporary title automatically.
2. For audio in AWS mode, select **Hindi / Hinglish · AWS** for mostly Hindi speech with English words. English (India), English (US) and automatic language detection are also available. In AWS mode, typed recipe notes go directly to Bedrock.
3. Press **Transcribe audio**. Review and correct the timestamped words from Amazon Transcribe, then press **Make recipe**. Bedrock translates the text into English, then edits the translation into a title, ingredients, method and cooking cues. The editor removes greetings, filler and unrelated stories while asking the model to preserve warnings and optional additions.
4. Review **Recipe** and expand **English script** for the read-aloud version built from the ingredients and steps. Check quantities and units against the recording. An unspecified spoon size stays a spoonful. Check any missing amount before cooking.
5. Choose **Edit → Review transcript** to fix a transcription error. **Rebuild from transcript** replaces current recipe edits and makes fresh model calls in AWS mode. A failed conversion leaves the recording available, so you can correct the text without recording again.
6. Choose **Save recipe** before refreshing. The library displays the saved recipe title and supports title search once it has five entries. Print and standalone HTML include the English script.

## Create an English storybook

Choose **Story**. The library title is optional. Record, upload or use **Type notes**. In AWS mode, choose a spoken language and select **Transcribe audio**. Review and correct the transcript before choosing the creation button. Typed notes skip transcription.

- **Create English storybook** translates the reviewed text and writes an English title and three or six pages. Expand the page source to compare original words and timestamps. Select an illustration or a video frame, then choose **Save book**. **More options** on a recipe entry opens its companion book.

### Custom illustrations

In AWS mode via Mumbai, **Create English storybook** automatically illustrates every page. Nova Pro designs the cast and setting together, then places the characters and props in each scene. React draws each validated plan as an 800 × 600 SVG. Watch the progress message and review each page against its source.

- To revise one page, enter up to 200 characters in **Illustration changes** and press **Regenerate illustration**. Each revision uses one paid request. Choose **Save book** to keep the result.
- For older drafts, use **Illustrate all pages** or **Illustrate this page**. If a drawing fails, the text remains editable. Use the illustration selector or a video frame instead. Offline books use local art.
- **Download offline book** embeds the drawings in HTML. **Print / PDF** includes them too. Check images before sharing. Unusual props and poses can be approximate.
- The three drawings for our English sample cost an estimated $0.00442 together, below the $0.03 target. Actual usage varies. Transcription, text generation and revisions are separate. See [metering and limits](docs/aws.md#storybook-art).

Opening a saved book is local. Expand **Review or correct source words** to edit the transcript, regenerate in English or **Build locally**. Regeneration requires new calls. For fully offline work, start the offline launcher and choose **Save & open**.

Record with permission. Recordings stop just before 10 minutes. Transcription accepts 1 second to 10 minutes, up to 50 MiB. Longer transcripts may need shortening to fit 12,000 characters or 200 recipe steps. The separate Bedrock review accepts up to 30 entries and 4,500 serialized characters. Deleting a library entry removes its local drafts.

[Demo script and checklist](docs/demo.md) · [Submission draft](docs/submission.md) · [Optional AWS setup](docs/aws.md)

## Storage and privacy

The app accepts WAV, MP3, M4A, MP4 and WebM files up to 50 MiB. It checks file headers. Playback depends on browser codec support. Use trusted clips with consent. Local files and the SQLite index live in the ignored .data directory. This single-user prototype has no accounts or encryption at rest. Keep it on loopback. Local mode needs no cloud credentials. The automated suite simulates AWS. The [live checks](docs/live-results.md) separately exercised S3 and Transcribe.

## Offline recipe walkthrough

1. Choose **Type notes** or enter a transcript manually alongside a saved recording. Automatic speech recognition requires Amazon Transcribe in AWS mode.
2. Correct any misheard words. Optional timestamps accept seconds or minutes and seconds. Try this example with your own matching clip.

   ```text
   [00:00] Grate 500 g carrots.
   [00:04] Add a little ghee.
   [00:08] Pour in 1 cup milk.
   [00:12] Stir until golden brown.
   ```

3. After changing the transcript, choose **Rebuild from transcript**. Replay a timestamp to check a quantity. Video shows frames from around that moment. The person reviewing the recipe interprets the gesture. Audio-only clips have no frames.
4. Fill in missing amounts only when known. Edit steps and cues, then **Save recipe** before refreshing. Rebuilding replaces draft edits. Deleting the recording also deletes its recipe.

Speech recognition can be wrong. Extraction uses a small English, Hindi and Hinglish vocabulary and preserves narration order. It can miss ingredients or merge repeated amounts. Review the draft and add missing ingredients by hand. Offline mode does not measure gestures, call cloud models or reorder steps automatically.

## Offline storybook walkthrough

1. Save a **Story** recording and open its storybook. A recipe recording can also have its own companion book.
2. Type or paste a memory. Review the transcript, especially names. Optional [mm:ss] markers let you replay page sources.
3. Select **Create three pages**. The app groups excerpts in narration order, then picks one of three original SVG illustrations using keywords. It does not invent new events. You can replace the art with a frame by pausing a video and choosing **Use current frame**.
4. Edit the title and captions. Each source quote is taken from the reviewed transcript, which may differ from the original audio. Mark fictional additions using the retelling checkbox. Rebuilding from source replaces page edits.
5. **Save book** stores the draft locally. **Print / PDF** uses browser printing. Long passages can span additional sheets. **Download offline book** creates a standalone HTML file with page text and embedded illustrations. Check consent before sharing selected video frames. The download excludes source media and transcript metadata. Deleting a clip removes its local drafts but leaves downloaded copies.

Example transcript

```text
[00:00] The first snow came before sunrise.
[00:04] Dadi gave me her warmest scarf.
[00:08] We watched the stars together.
```

## Five phases

| Phase | Deliverable | Completion test |
|---|---|---|
| 1 • Complete | Local library with React, FastAPI and SQLite | Upload to both collections, reload, seek and delete |
| 2 • Live S3 and Transcribe verified | Private S3 and Transcribe | Check credit balance and service access, transcribe one consented short clip and replay a timestamp. Show job errors and clean up cloud copies. |
| 3 • Local implementation | Rasoi with Amazon Transcribe, local extraction, FFmpeg and two-stage Bedrock generation | Match “thoda sa” to nearby frames, keep unknown amounts blank and save a confirmed correction in the recipe. |
| 4 • Local implementation | Kahaani with Nova Pro SVG art, local illustrations and frame selection | Turn one recording into illustrated pages with traceable quotes, selected frames and print export. |
| 5 | Demo and submission | Test with a new user, show real AWS processing, verify public links and submit a video under three minutes with a writeup. |

## Credits

Audio extraction uses [imageio-ffmpeg](https://github.com/imageio/imageio-ffmpeg) and [FFmpeg](https://ffmpeg.org/legal.html). Built with assistance from OpenAI Codex. Icons from [Lucide](https://lucide.dev/license). Frontend dependencies are listed in frontend/package-lock.json and backend dependencies in backend/requirements.txt.
