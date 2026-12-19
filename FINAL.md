# Andaaz Se — AI handoff

[Copy the AI startup prompt](README.md#ai-startup-prompt) · [Current test checklist](README.md#still-to-test)

## Prompt for the next AI session

Maintain the single-action **Make recipe** flow. Start with the [verification notes](#verification) and [remaining work](#remaining-work). The reported Hindi conversion errors were reproduced and fixed. Preserve the original transcript for corrections and keep it separate from the English reading view. Use offline tests first. A live conversion spends AWS credits and requires consent for the input.

## Run the app

Use Python 3.13, Node.js 22.12+ and npm on macOS or Linux. From the repository root, install dependencies once.

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
(cd frontend && npm ci)
```

### Offline mode

Run `scripts/start-offline.sh` and open [the local app](http://127.0.0.1:8146). Choose **Recipe → Type notes**, enter English instructions, select **Make recipe**, review and save. Install [Whisper base](README.md#offline-recipe-walkthrough) for local audio. Offline recipe extraction uses rules and requires English. Stop with Ctrl+C before switching modes. Launchers prefer `.venv313` over `.venv` when both exist. Set `PYTHON` to override.

### AWS mode

Configure AWS CLI v2 and follow the [permissions guide](docs/aws.md#trial-workflow). Substitute your own named profile if necessary.

```sh
export AWS_PROFILE=andaaz-se AWS_REGION=ap-south-1
aws sts get-caller-identity
scripts/start-trial.sh
```

Open [the AWS-enabled app](http://127.0.0.1:8147). The launcher checks credit eligibility and may provision a private staging bucket. Mumbai generation for all three collections needs access to the APAC Nova Pro inference profile and its backing models. Optional reviews need Nova Lite. A successful conversion uses two of the 40 Bedrock attempts allowed per local database in 24 hours. Failed model attempts also count. The limits and credit checks cannot guarantee a zero bill.

Choose **Recipe**, record or upload a clip, select **Hindi / Hinglish · AWS**, then press **Make recipe**. Recordings support up to 10 minutes and 50 MiB. Keep the app open during transcription and cloud cleanup. Typed notes skip audio processing. Review **Ingredients**, **Method** and **English script**. Save before refreshing. To correct a recognition error, open **Edit → Correct source words** and rebuild. Rebuilding replaces current edits and uses Bedrock again.

## Implementation

| Area | Behavior and code |
| --- | --- |
| Studio and library | React in `frontend/src/main.jsx` and `studio.css` shows Recipe, Knitting and Story without sample cards. Recipe titles are automatic. FastAPI in `backend/main.py` exposes saved recipe titles for display and search. |
| Speech | `backend/cloud.py`, `jobs.py` and `trial.py` handle credit checks, private S3 staging, Transcribe, word times and cleanup. Completed transcripts can be reused. The original media stays in the local library. |
| English recipe | `backend/bedrock.py` routes the English recipe endpoint through two guarded Converse calls. `backend/english_recipe.py` translates numbered speech segments, then sends English segments and a measurement checklist to the cookbook editor. Mumbai uses `apac.amazon.nova-pro-v1:0`. Other configured endpoints use Nova Lite. |
| Review and export | `Recipe.jsx` separates the finished recipe from editable source words. `recipeFlow.js` checks for untranslated content. `guideData.js` and `Guide.jsx` build the English script from the current ingredients and steps for reading, printing and HTML export. |
| Knitting | `backend/knitting.py` extracts rows and checks repeats, edges and stitch arithmetic. Review, follow rows and export a pattern. |
| Story | `backend/stories.py` creates three pages with quotes and local SVG art or selected frames. Print or export a standalone book. Recipe and knitting entries offer companion books under **More options**. |
| Optional review | **Suggest edits with Bedrock** uses Nova Lite for all collections. Review draft lines, optional stitch checks or one selected recipe frame before sharing. Apply or discard suggestions, then save separately. |

## English knitting and storybook generation

The studio offers **Create English pattern** and **Create English storybook** in AWS mode. The optional title labels the library item. `frontend/src/EnglishDraft.jsx` handles transcription, progress, generation and rebuilding. Existing drafts open locally. A companion book can be generated from a recipe or knitting entry.

The guarded endpoints `/api/clips/{uid}/english-pattern` and `/api/clips/{uid}/english-story` share the recipe translator with specialized prompts. `backend/english_drafts.py` sends only the translated sections to the second pass. Patterns keep repeats separate from stitch notation. The local checker flags mismatches for review. Stories use the same three source passages as the offline editor. The model must supply three distinct page fields. Quotes, playback times and illustration selection are controlled locally. Verify names, stitch counts and source fidelity before sharing.

## Conversion fixes

- The previous single call translated and formatted simultaneously. One response merged adjacent speech segments and returned a blank step. Schema validation rejected the entire draft. The editor now removes empty placeholders before validation and remaps ingredient links. An entirely empty method still fails.
- Hindi and English number words, decimal digits, common fractions and unit variants are normalized for comparison. A count split across a pause can rejoin its unit. Unspecified spoonfuls stay unsized. Explicit teaspoons and tablespoons remain distinct.
- Translation can combine phrases. When segment counts differ, the app omits step playback links to avoid seeking to the wrong speech. Original words and recording remain available.
- The editor requests concise instructions, conditional additions, cooking times, sensory cues and warnings. The app checks language and quantities before returning a draft. Correct source words if recognition changed a number. A failed conversion does not overwrite a saved recipe.

## Verification

- `scripts/check-offline.sh` passed 50 backend tests, 10 frontend tests and the production frontend build. AWS calls are mocked in the automated suite.
- Regression coverage includes translation handoff, blank steps, ingredient links, merged segments, split kilograms, ambiguous spoons, fractions, invalid quantities and untranslated output.
- A live Bedrock test via Mumbai reused a saved two-minute Hindi transcript. Nova Pro returned a five-step English recipe with two ghee additions, optional extra sugar in the method and a final two-minute roast. The test exercised the conversion endpoint without re-uploading audio or overwriting a user draft. Local wording cleanup and the merged-segment regression test followed that run.
- Live Mumbai tests with synthetic Hindi notes generated a two-row scarf pattern and a three-page book. Both rows preserved 26 stitches. Source quotes and times survived saving and reopening. The frontend tests simulate audio upload and Transcribe for knitting and typed notes for stories. New live recordings were not uploaded for these checks.
- Earlier [live service checks](docs/live-results.md) cover S3, Transcribe and optional Nova Lite review. These are separate from the Nova Pro conversion test.

## Remaining work

1. Start with fresh, consented knitting and story recordings through the full AWS flow. Check the updated flow on mobile and desktop, including save, reopen, cook-along, print and HTML export. Verify spoken English, mixed Hindi and English, and another supported language with consented recordings.
2. Improve quantity checks for repeated amounts. Current checks compare sets of values and units. They can miss a duplicated time or an amount assigned to the wrong ingredient. Compare the optional ingredient list against the method before cooking.
3. Improve alignment when translation combines segments. Language detection is heuristic and can miss untranslated Latin-script words. Verify the original recording when the model omits detail.
4. Review the [demo checklist](docs/demo.md) against the current controls before recording the submission. No Strands orchestration, automatic gesture measurement or voice cloning is implemented.

Keep this single-user prototype on localhost. Record with consent. Keep media, transcripts, SQLite data, credentials, account details and support correspondence out of GitHub.
