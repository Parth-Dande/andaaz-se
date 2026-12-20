# Andaaz Se — AI handoff

[Copy the AI startup prompt](README.md#ai-startup-prompt) · [Current test checklist](README.md#still-to-test)

## Prompt for the next AI session

For rehearsals, follow the [four-run demo](#four-run-demo). Check counters before any cloud test and leave the final run available for the user. Keep transcript review before Bedrock generation for all recordings. Start with the [verification notes](#verification) and [remaining work](#remaining-work). The reported Hindi conversion errors were reproduced and fixed. Preserve the original transcript for corrections and keep it separate from the English reading view. Use offline tests first. A live conversion spends AWS credits and requires consent for the input.

## Run the app

Use Python 3.13, Node.js 22.12+ and npm on macOS or Linux. From the repository root, install dependencies once.

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
(cd frontend && npm ci)
```

### Offline mode

Run `scripts/start-offline.sh` and open [the local app](http://127.0.0.1:8146). Choose **Recipe → Type notes**, enter English instructions, select **Make recipe**, review and save. Offline recordings require a manual transcript. Offline recipe extraction uses rules and requires English. Stop with Ctrl+C before switching modes. Launchers prefer `.venv313` over `.venv` when both exist. Set `PYTHON` to override.

### AWS mode

Configure AWS CLI v2 and follow the [permissions guide](docs/aws.md#trial-workflow). Substitute your own named profile if necessary.

```sh
export AWS_PROFILE=andaaz-se AWS_REGION=ap-south-1
aws sts get-caller-identity
scripts/start-trial.sh
```

Open [the AWS-enabled app](http://127.0.0.1:8147). The launcher checks credit eligibility and may provision a private staging bucket. Mumbai generation for both collections needs access to the APAC Nova Pro inference profile and its backing models. Optional reviews need Nova Lite. In normal mode, text generation uses two of the 40 Bedrock attempts allowed per local database in 24 hours. A new illustrated story in Mumbai normally uses three total. Failed model attempts also count. The limits and credit checks cannot guarantee a zero bill.

Choose **Recipe**, record or upload a clip, select **Hindi / Hinglish · AWS**, then press **Transcribe audio**. Check the transcript and press **Make recipe** to authorize the two generation calls. Recordings support up to 10 minutes and 50 MiB. Keep the app open during transcription and cloud cleanup. Typed notes skip audio processing. Review **Ingredients**, **Method** and **English script**. Save before refreshing. To correct a recognition error, open **Edit → Correct source words** and rebuild. Rebuilding replaces current edits and uses Bedrock again.

## Implementation

| Area | Behavior and code |
| --- | --- |
| Studio and library | React in `frontend/src/main.jsx` and `studio.css` shows Recipe and Story without sample cards. Recipe titles are automatic. FastAPI in `backend/main.py` exposes saved recipe titles for display and search. |
| Speech | `backend/cloud.py`, `jobs.py` and `trial.py` handle credit checks, private S3 staging, Transcribe, word times and cleanup. Completed transcripts can be reused. The original media stays in the local library. |
| English recipe | `backend/bedrock.py` routes the English recipe endpoint through two guarded Converse calls. `backend/english_recipe.py` translates numbered speech segments, then sends English segments and a measurement checklist to the cookbook editor. Mumbai uses `apac.amazon.nova-pro-v1:0`. Other configured endpoints use Nova Lite. |
| Review and export | `Recipe.jsx` separates the finished recipe from editable source words. `recipeFlow.js` checks for untranslated content. `guideData.js` and `Guide.jsx` build the English script from the current ingredients and steps for reading, printing and HTML export. |
| Story | `backend/stories.py` creates three local pages or splits longer English projects into six. Each page keeps a source quote and can show generated art, local art or a selected frame. Print or export a standalone book. Recipe entries offer companion books under **More options**. |
| Optional review | **Suggest edits with Bedrock** uses Nova Lite for all collections. Review draft lines or one selected recipe frame before sharing. Apply or discard suggestions, then save separately. |

## English storybook generation

The studio offers **Create English storybook** after transcript review. A saved recipe can also become a companion book. The guarded endpoint `/api/clips/{uid}/english-story` uses two Nova Pro passes in Mumbai. The first translates the original passages. The second edits the English text for reading aloud. If editing loses the page boundaries, the app uses the translated passages. Original quotes and playback times stay local.

Both editors use background generation and poll for results. A dropped response can be retrieved without repeating the paid request. Results are available for 15 minutes on the running server. Save drafts before refreshing.

## Four-run demo

Use `ANDAAZ_FOUR_RUNS=1 scripts/start-trial.sh` for the guarded Mumbai demo. Check `GET /api/cloud` for `fourRuns: true` and [read the current counters](http://127.0.0.1:8147/api/demo-budget). A fresh allowance has four audio jobs, four draft translations, four edits, four illustration sets and three revisions. Recipes share draft slots. Page redraws and Nova Lite reviews share revision slots.

- **Why the change matters** — The normal 40-call window could run out between translation and editing. Normal mode now checks for two available slots before starting and reports the earliest retry time in the server’s local time zone. Artwork needs a separate slot after editing.
- **Persistence** — `backend/demo_budget.py` reserves each operation in SQLite `demo_attempts` alongside the existing attempt log. Demo mode replaces the rolling Bedrock check. Credit verification and the original 20-transcription ceiling still apply. Returning to normal mode counts recent demo calls. Never clear the library to restore slots.
- **Budget** — The [four-run estimate](docs/aws.md#four-run-mode) is about $0.50 before S3, taxes and prior activity. Request counts cannot enforce the $10 target across AWS. Check the account bill for actual charges.
- **Book length** — `backend/stories.py` selects six pages for at least 180 words or at least 60 words with a timestamp of 120 seconds or more. It balances section lengths by word count and keeps the first source quote and time for each section. Short stories and offline generation use three pages. Saving an older book preserves its original page count.
- **Prompts** — `backend/english_drafts.py` asks Nova Pro to preserve names, voice, dialogue and chronology while trimming filler. `backend/art.py` asks for one visible action per page, varied framing and consistent props. A whole book uses one illustration request with up to 4,400 output tokens for three pages or 6,000 for six. A page revision allows 2,400.

The running app displayed all four draft slots at startup. Automated checks simulated six-page generation, export, persistence, the ordinary 40-call limit and rejection of a fifth demo draft or audio job. Earlier live tests used three pages. The next approved rehearsal should verify a real six-page book, especially the timestamps, character continuity, final scene and printed page breaks.

## Storybook art

1. After the reviewed transcript becomes three or six English pages, `Story.jsx` posts the page bodies to `/api/clips/{uid}/illustrations`. The guarded Mumbai route uses `apac.amazon.nova-pro-v1:0`. The model returns one shared cast and environment followed by one numbered scene plan per page. Each plan includes a description, light, setting, poses, objects and optional point arrays.
2. `backend/art.py` rejects unknown fields, missing pages, unknown actors, repeated drawings, invalid sizes, out-of-bounds coordinates and non-hex colors. Each scene allows six actors, 24 objects and 12 paths of up to 32 points. React builds trusted SVG components in `StoryArt.jsx`, including texture, shadows, landscape layers and local clip paths. No model markup, URLs or arbitrary SVG commands are interpreted.
3. The server serializes cache misses. SQLite `art_cache` keys plans by clip and request digest. **Save book** stores the selected artwork with the draft. Reopening uses that snapshot. A revision sends the selected passage, previous scene description, optional change request and existing cast and setting. The server keeps the cast and other scene plans. Source quotes and timestamps remain linked to the original.
4. If validation or credit checks fail, keep existing art or choose local art or a frame. Review the scene visually. Stylized figures and a limited object vocabulary can approximate unfamiliar subjects, overlap or miss a detail. A locked cast limits adding new characters in a revision. Rebuilding the whole book can redesign them.

See [AWS metering](docs/aws.md#storybook-art). Keep knitting removed. Historical recordings remain on disk and retired entries stay out of the active library.

## Conversion fixes

- The previous single call translated and formatted simultaneously. One response merged adjacent speech segments and returned a blank step. Schema validation rejected the entire draft. The editor now removes empty placeholders before validation and remaps ingredient links. An entirely empty method still fails.
- Hindi and English number words, decimal digits, common fractions and unit variants are normalized for comparison. A count split across a pause can rejoin its unit. Unspecified spoonfuls stay unsized. Explicit teaspoons and tablespoons remain distinct.
- Translation can combine phrases. When segment counts differ, the app omits step playback links to avoid seeking to the wrong speech. Original words and recording remain available.
- The editor requests concise instructions, conditional additions, cooking times, sensory cues and warnings. The app checks language and quantities before returning a draft. Correct source words if recognition changed a number. A failed conversion does not overwrite a saved recipe.

## Verification

- `scripts/check-offline.sh` passed 56 backend tests, 12 frontend tests and the production frontend build. AWS calls are mocked in the automated suite.
- Regression coverage includes translation handoff, blank steps, ingredient links, merged segments, split kilograms, ambiguous spoons, fractions, invalid quantities and untranslated output.
- A live Bedrock test via Mumbai reused a saved two-minute Hindi transcript. Nova Pro returned a five-step English recipe with two ghee additions, optional extra sugar in the method and a final two-minute roast. The test exercised the conversion endpoint without re-uploading audio or overwriting a user draft. Local wording cleanup and the merged-segment regression test followed that run.
- Live Mumbai tests generated three English pages from a saved Hindi transcript. The original quotes and timestamps were retained. Frontend tests simulate transcript review and creation from typed notes.
- Earlier [live service checks](docs/live-results.md) cover S3, Transcribe and optional Nova Lite review. These are separate from the Nova Pro conversion test.

### Synthetic illustration run

- A synthetic English recording passed live S3 staging, Transcribe, cleanup, transcript handoff, Nova Pro translation and editing, then one request for three drawings. Verified the SQLite cache, save and reopen. Browser checks covered desktop and mobile layouts. Maya kept her yellow coat across sunrise with the kite, the river and boat, and the lantern at night. A page-two revision added a rainbow and enlarged the boat. The standalone HTML printed to three illustrated pages in Chromium.
- Live Hinglish notes produced an umbrella, a bridge with a boat, then tea with grandmother. Hindi notes translated successfully, but the model returned “short bob” outside the allowed vocabulary. After normalization, the captured response passed offline replay for the flower, cup and bird scenes. One invalid revision was rejected safely. A separate live revision succeeded.
- The English illustration call used 742 input and 991 output tokens, about $0.00442. All 12 Nova Pro responses in this isolated run, including probes and rejected outputs, totaled an estimated $0.02430. S3 and Transcribe are separate. Final billing remains unverified.

## Remaining work

Repeat the Hindi flow with fresh audio when authorized. Check uncommon characters, crowded scenes, long books, physical printers and mobile Safari. Review any new AWS spending before testing.


1. Start with fresh, consented recipe and story recordings through the full AWS flow. Check the updated flow on mobile and desktop, including save, reopen, cook-along, print and HTML export. Verify spoken English, mixed Hindi and English, and another supported language with consented recordings.
2. Improve quantity checks for repeated amounts. Current checks compare sets of values and units. They can miss a duplicated time or an amount assigned to the wrong ingredient. Compare the optional ingredient list against the method before cooking.
3. Improve alignment when translation combines segments. Language detection is heuristic and can miss untranslated Latin-script words. Verify the original recording when the model omits detail.
4. Review the [demo checklist](docs/demo.md) against the current controls before recording the submission. No Strands orchestration, automatic gesture measurement or voice cloning is implemented.

Keep this single-user prototype on localhost. Record with consent. Keep media, transcripts, SQLite data, credentials, account details and support correspondence out of GitHub.
