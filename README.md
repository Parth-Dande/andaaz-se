# Andaaz Se

**Keep the voice behind a winter recipe or family story.** A student away from home can replay the moment Dadi says *thoda sa*, check the amount with her and cook from an English recipe. A family can turn a spoken memory into a book and listen together.

[Open the interactive demo](https://parth-dande.github.io/andaaz-se/) · [Watch the walkthrough (2:56)](https://parth-dande.github.io/andaaz-se/video/aws-hackathon.mp4) · [Winter Hacks writeup](docs/submission.md)

[![Half Built Bridge — click to watch the narrated project walkthrough](frontend/public/bridge/1.jpg)](https://parth-dande.github.io/andaaz-se/video/aws-hackathon.mp4)

## Try it in 90 seconds

1. Open **Half Built Bridge** and press play. Follow six illustrated scenes in English alongside the original Hindi and English narration.
2. Jump to page five to hear the flood, then page six to hear Kaka's response. The page controls seek the recording.
3. Close the reader and choose **Connect AWS** to set up your own editor. The public reader bundles the approved recording and six supplied illustrations. Anyone with the link can access those files.

The [walkthrough MP4](frontend/public/video/aws-hackathon.mp4) shows the recording, transcript review, story generation and export. Playback runs at 1.15×. Explanatory cards replace private desktop and account views.

## What you can make

| Collection | Input and review | Result |
| --- | --- | --- |
| **Rasoi** | Record, upload or type a cooking lesson. Correct the transcript, replay a cue or pin a video frame. | An English recipe with ingredients, cooking cues, editable amounts, cook-along mode and HTML or PDF export. |
| **Kahaani** | Review the narration, edit page text and compare it with the original quotes. | A three- or six-page book with illustrations, replay links and standalone HTML or print export. |

For a first offline recipe, enter “Grate 500 g carrots. Cook in ghee until fragrant. Add 1 cup milk.” Check the missing ghee quantity before saving.

## How AWS fits

```mermaid
flowchart LR
    A[Recording] --> B[FFmpeg audio]
    B --> C[Private S3 staging]
    C --> D[Amazon Transcribe]
    D --> E[Review words and times]
    F[Typed notes] --> E
    E --> G[Bedrock · Nova Pro translation]
    G --> H[English recipe or story]
    H --> I[React editor and illustrations]
    I --> J[SQLite and offline export]
    I --> K[Private S3 story backup]
```

| Service or tool | Role in the app | Implementation |
| --- | --- | --- |
| [Amazon S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html) | Private encrypted staging under `jobs/`, cleanup after transcription and durable story snapshots under `stories/`. | [Cloud](backend/cloud.py) · [Backups](backend/story_backup.py) |
| [Amazon Transcribe](https://docs.aws.amazon.com/transcribe/latest/dg/how-input.html) | Batch speech recognition, Hindi or English selection, language detection and word timestamps for replay. | [Jobs](backend/jobs.py) |
| [Amazon Bedrock Converse](https://docs.aws.amazon.com/bedrock/latest/userguide/conversation-inference.html) and [Amazon Nova](https://docs.aws.amazon.com/nova/latest/userguide/what-is-nova.html) | Nova Pro via Mumbai translates the reviewed text and edits it in a second pass. Nova Lite supports optional review, including a selected recipe frame. | [Bedrock](backend/bedrock.py) · [Recipes](backend/english_recipe.py) · [Stories](backend/english_drafts.py) |
| Bedrock tool use | Nova Pro describes a story cover or finished dish. Validated shapes become SVG in React. Optional redraws use page or step context. | [Drawing schema](backend/art.py) · [Story art](frontend/src/StoryArt.jsx) · [Recipe art](frontend/src/CookingArt.jsx) |
| [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html), [Boto3](https://boto3.amazonaws.com/v1/documentation/api/latest/index.html) and AWS STS | Named local profiles, SDK requests and account ownership checks. | [Launcher](scripts/start-trial.sh) |
| [AWS Free Tier](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html) and AWS Billing | Check plan state and eligible promotional credits before cloud use. | [Credit check](backend/trial.py) · [Budget](backend/budget.py) |

Each project starts with fresh model instructions. **Half Built Bridge** uses a dedicated six-scene layout and supplied artwork. New original books use one generated cover and local art for later pages. Each optional custom picture can trigger one recovery request if Nova rejects its tool output. Saved books reopen locally.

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

## Connect your own AWS account

Use the **Connect AWS** button for the short guide. Complete these steps on your own computer. Your browser never needs an access key. The public demo works independently of AWS.

### A. Prepare your account

Complete [How to run](#how-to-run), then stop the offline launcher with Ctrl+C. Install a current [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html). Check the [required permissions and eligible credits](docs/aws.md#trial-workflow) with your administrator. The launcher checks for an active plan and at least USD 1 in eligible credits. Mumbai uses Amazon S3, Amazon Transcribe and Amazon Bedrock with the APAC Nova Pro profile. Usage can incur charges.

### B. Sign in from your terminal

Use a named profile you control. The example uses `my-story-app`. Sign in using the AWS browser window and confirm the account privately. [AWS CLI sign-in instructions](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html).

```sh
export AWS_PROFILE=my-story-app AWS_REGION=ap-south-1
aws login --profile "$AWS_PROFILE" --region "$AWS_REGION"
aws sts get-caller-identity --profile "$AWS_PROFILE"
```

For an existing IAM Identity Center profile, set `AWS_PROFILE` to its name and use `aws sso login --profile "$AWS_PROFILE"` instead of `aws login`. Keep tokens, keys, profiles and account output private. Never put credentials in browser fields, frontend environment variables or Git.

### C. Start and verify

In the same terminal, from the repository root, run

```sh
scripts/start-trial.sh
```

Open [the local AWS app](http://127.0.0.1:8147) and look for **AWS enabled**. The first launch may create a private S3 bucket and save its region, owner and name in the ignored `.data/aws-local.json`. Use a separate local checkout and library for each user. If sign-in expires, repeat B. If the credit check fails, run `scripts/start-offline.sh` to use the library locally.

To disconnect, stop the server with Ctrl+C. For an AWS CLI login, run `aws logout --profile "$AWS_PROFILE"`, then `unset AWS_PROFILE AWS_REGION`. Start the offline launcher. S3 backups persist in the account until the owner removes them.

**Private S3 backups** — Books first saved in AWS mode get an encrypted JSON backup under `stories/<clip-id>.json` in the configured S3 bucket. The library shows backup status. **Save book** updates the same object or retries a pending backup. The local library retains recordings, reviewed transcripts and source quotes. Backups include the finished pages, times, artwork instructions and scene references, with embedded JPEGs for bridge scenes. Video frames require the original recording. Removing a local book keeps the S3 copy. Existing books and books first saved offline stay local.


## AI startup prompt

The same prompt appears under **Connect AWS → Set up with an AI assistant**. Copy it into a coding assistant with terminal access.

```text
Help me run and verify Andaaz Se, a React and FastAPI app for turning family recordings into English recipes and illustrated storybooks. Work in a terminal on my computer. Use the current checkout or clone https://github.com/Parth-Dande/andaaz-se.git into a new directory. Read README.md, FINAL.md and docs/aws.md. Preserve user changes, recordings, SQLite history and the local spending ledger.

1. Check Git, Python 3.13 with venv, Node.js 22.12+ and npm. On macOS or Linux, create .venv with python3.13 -m venv .venv if needed. Reuse .venv313 when present. Install backend/requirements.txt with that environment's python -m pip install -r backend/requirements.txt. Run npm ci inside frontend. Run scripts/check-offline.sh from the repository root, diagnose failures and report the actual result.

2. Start scripts/start-offline.sh on 127.0.0.1:8146. Check /api/cloud reports disabled. Open /#demo, check all six Half Built Bridge pages, voice playback, seeking and page navigation. Try a synthetic English recipe in Type notes, save, reopen and verify HTML export. Use an isolated ANDAAZ_DATA folder for test content. Stop only servers you started before switching modes.

3. Ask whether I want AWS processing and which named AWS CLI profile I own. If I choose local mode, leave the offline editor running. Never ask for keys, tokens or passwords in chat. Keep credentials, account IDs and bucket names out of logs, Git and browser code. If I choose AWS, check AWS CLI v2, set AWS_PROFILE to my chosen profile and AWS_REGION=ap-south-1. Have me complete AWS browser sign-in privately via aws login --profile "$AWS_PROFILE" --region "$AWS_REGION" or aws sso login for an existing Identity Center profile. Verify identity privately. Explain S3 provisioning, retention and possible charges before launching. Preserve the credit checks and local $10 ledger.

4. After authorization run scripts/start-trial.sh, verify /api/cloud and /api/budget on 127.0.0.1:8147 and open the editor. If permissions or credits fail, explain the specific blocker and restore offline mode. For approved synthetic testing, transcribe once, review the words, then use Nova Pro to translate and structure the book or recipe. Check timestamps, quantities, save and reopen, S3 backup status and staging cleanup. Reopening should make zero inference calls. Use the bundled art for Half Built Bridge. Other projects use one generated cover with optional individual redraws. Preserve draft data on any error. Avoid repeated paid calls.

5. For a public demo build run npm run build:demo in frontend. Verify demo-dist includes the six images, narration and walkthrough, works at a project subpath, and makes no editor API requests. Publish only these static files when I explicitly request deployment. Keep the FastAPI server private. Report the URLs, active mode, checks performed, costs observed, remaining blockers and how to stop or disconnect.
```

## AWS budget

The local library reserves estimated processing costs against a persistent $10 allowance. Check [the local budget](http://127.0.0.1:8147/api/budget) while AWS mode is running. AWS billing, retained storage and usage outside the app can differ from the ledger. Review [metering and cleanup](docs/aws.md) and [AWS Billing](https://console.aws.amazon.com/billing/home/).

## Deploy the public demo

From the repository root run `cd frontend && npm ci && npm run build:demo`. Publish only the contents of `frontend/demo-dist/` to the root of the `gh-pages` branch. The static site opens the story immediately. The editor supports the same reader via `/#demo`. Keep the single-user FastAPI editor on loopback. The static site requires no AWS credentials.

## Tested

Run `scripts/check-offline.sh` to reproduce 65 backend tests, 14 frontend tests and the production build. These checks simulate cloud responses. The demo regression test checks all six pages, seeking, reopening and zero editor API calls. Live checks include Transcribe word timings, S3 cleanup, Bedrock processing and reading back an encrypted three-page S3 snapshot. [Verification notes](docs/live-results.md)

## Credits

Built for [Winter Hacks](https://www.wemakedevs.org/aws/winter) with React, Vite, SQLite, FastAPI, Pydantic, Boto3, [Lucide](https://lucide.dev/license), [imageio-ffmpeg](https://github.com/imageio/imageio-ffmpeg) and [FFmpeg](https://ffmpeg.org/legal.html). The demo uses the team's supplied narration, Gemini illustrations and screen recording. OpenAI Codex assisted with development, testing and documentation. See the [frontend dependencies](frontend/package-lock.json) and [backend requirements](backend/requirements.txt).
