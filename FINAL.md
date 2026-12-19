# Andaaz Se — final prototype and AI handoff

**Checkpoint · 19 December 2026** — Use the offline app for a reliable demo. AWS S3 and Transcribe also work with the configured account. Live Bedrock suggestions are blocked. An AWS Support case is open.

## Run the app

From the repository root on macOS or Linux, use Python 3.13 and Node.js 22.12+ with npm. Skip installation on an already configured checkout.

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
(cd frontend && npm ci)
scripts/start-offline.sh
```

- Open [the library](http://127.0.0.1:8146). Stop with Ctrl+C. For another port, run `PORT=8150 scripts/start-offline.sh`.
- Try **Winter halwa** to review a vague quantity, **Red scarf** to correct seven repeats to six, and **First snow** to edit three illustrated pages. Save and reopen a draft. Samples and written notes need no microphone, credentials or model.
- To transcribe local audio, install [Whisper base](README.md#offline-recipe-walkthrough) once. Use 1–60 seconds of speech. The React build is served by FastAPI on loopback.
- Run `scripts/check-offline.sh` to test and build. Scripts select `.venv313` before `.venv`. Set `PYTHON` to override.

## What is implemented

| Area | Implementation and entry points |
| --- | --- |
| Library | React in `frontend/src`, FastAPI in `backend/main.py`, SQLite and media under ignored `.data/`. Upload, voice capture, written notes, search, replay and draft persistence. |
| Rasoi | `backend/recipes.py` extracts ingredients, instructions and cues. Review uncertain amounts against timestamps and selected frames. Cook along, print or download HTML. |
| Bunaai | `backend/knitting.py` extracts rows and checks repeats, edges and stitch arithmetic. Follow rows and export a pattern. |
| Kahaani | `backend/stories.py` builds three pages with source quotes, local SVG art or chosen frames. Download a standalone book or print to PDF. |
| Cloud transcription | `backend/cloud.py`, `jobs.py` and `trial.py` handle credit checks, private S3 staging, Transcribe jobs, word times and cleanup. |
| Optional AI | `backend/bedrock.py` uses Boto3 Converse with Nova Lite. The editor confirms the destination and sends draft lines, optional stitch checks or one selected recipe frame. Validate, preview, apply or discard, then save separately. |

Local extraction uses rules. People interpret gestures and verify measurements. The app does not run Strands, infer quantities automatically from video or clone voices. Keep this single-user prototype on localhost. Get consent before sharing family content. Never commit media, local configuration, credentials, support correspondence or account identifiers.

## AWS mode

Follow [permissions and setup](docs/aws.md#trial-workflow). Use an authenticated AWS CLI v2 profile. Substitute your own profile if needed. Stop the offline process before using the same library.

```sh
export AWS_PROFILE=andaaz-se AWS_REGION=ap-south-1
aws sts get-caller-identity
scripts/start-trial.sh
```

Open [the guarded app](http://127.0.0.1:8147). The first run may create a private bucket. The launcher checks credits before setup. Select **Transcribe audio** and keep the page open until cleanup finishes. Use **Check status** after interruptions. Bedrock is separately opt-in. This account uses a paid plan with eligible promotional credits. Credit checks cannot guarantee zero charges.

## Evidence and blocker

- **43 automated tests passed** including 38 Python and 5 frontend tests. The frontend production build passed. A separate localhost smoke test saved and reopened all three sample drafts. Automated Bedrock responses are simulated.
- **Live S3 and Transcribe passed 3/3** with synthetic English clips in Mumbai. All fallback drafts persisted, test jobs were removed, and the bucket audit found zero objects. See [live results](docs/live-results.md).
- **Live Bedrock reviews passed 0/3**. Mumbai reported NOT_AUTHORIZED. Tokyo reported AUTHORIZED but throttled even a minimal prompt. The applied Nova Lite daily quota L-45E0AD92 was zero and non-adjustable across [eight regions](docs/live-results.md#regional-bedrock-checks). AWS also reported pending verification earlier. The reason for zero quotas remains unconfirmed.
- **AWS Support Center accepted an account case** titled “Account verification and zero daily token quota for Amazon Bedrock Nova Lite”. It was unassigned at submission. Check [case history](https://console.aws.amazon.com/support/home#/case/history) for updates. Reply on that case instead of creating duplicates. The verification email inbox is unmonitored. Keep IDs private.

## After AWS responds

1. Read the existing case and complete any requested account verification through the official console. Keep identity documents, payment changes and account upgrades with the owner.
2. Recheck access and applied quotas with the authenticated profile. This example checks direct Tokyo inference while leaving S3 and Transcribe in Mumbai.

   ```sh
   export AWS_PROFILE=andaaz-se AWS_REGION=ap-south-1
   export ANDAAZ_BEDROCK_REGION=ap-northeast-1
   aws bedrock get-foundation-model-availability --region "$ANDAAZ_BEDROCK_REGION" --model-id amazon.nova-lite-v1:0 --query authorizationStatus
   for code in L-45E0AD92 L-E386A278 L-70423BF8; do
     aws service-quotas get-service-quota --region "$ANDAAZ_BEDROCK_REGION" --service-code bedrock --quota-code "$code" --query 'Quota.[QuotaName,Value,Adjustable]'
   done
   ```

3. If access remains denied or required quotas remain zero, update the case privately. Avoid repeated inference attempts. Once enabled, confirm eligible credits and use a tiny synthetic prompt before testing real workflows. No automatic region switching occurs.
4. Run the guarded launcher once with the selected region, then stop it. In the same shell choose three [synthetic English clips](docs/aws.md#live-end-to-end-test) of 1–15 seconds. Replace the paths below. This test uses AWS and can incur charges.

   ```sh
   PYTHON=.venv/bin/python
   if [ -x .venv313/bin/python ]; then PYTHON=.venv313/bin/python; fi
   "$PYTHON" -m backend.live_check --bedrock /path/recipe.wav /path/scarf.wav /path/story.wav
   ```

5. Require **3/3 genuine proposals**, saved and reopened drafts, preserved quotes and times, and confirmed cleanup. Review proposed text for factual accuracy and stitch counts. Separately verify the optional recipe frame with a synthetic video and confirm discard leaves the draft intact.
6. Update the README, this handoff and live results only with verified outcomes. Rerun the offline suite. Remaining demo work includes a new-user walkthrough, public link checks and the final submission video. See the [demo guide](docs/demo.md) and [submission draft](docs/submission.md).
