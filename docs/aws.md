# Optional AWS transcription and Bedrock review

Saving a recording always stays local. Transcription requires a configured bucket and clicking **Transcribe audio**. Get permission to process the recording first. Transcription sends only the decoded audio track. [Bedrock review](#optional-bedrock-review) separately sends draft content and optionally one recipe frame. Language choices are Hindi, Indian English and US English.

## Account and spending

Check the [AWS Billing console](https://console.aws.amazon.com/billing/home/) for the signed-in account, remaining credits, expiry and eligible services. Check [Transcribe pricing](https://aws.amazon.com/transcribe/pricing/) and [S3 pricing](https://aws.amazon.com/s3/pricing/) in your region. Stop if your plan does not cover the services. AWS applies eligible credits automatically. There is no credit-only switch in the app.

The local database allows 20 start attempts, including failed attempts, and 1–60 seconds of decoded audio per attempt. These limits do not cap the AWS bill. Reopening a saved transcript or checking job status never starts a new transcription.

## Enable on your computer

Use a recent AWS CLI v2, install dependencies and build the frontend as in the README. Authenticate with a scoped developer identity. Keep all credentials out of the repository.

```sh
export AWS_PROFILE=andaaz-se
export AWS_REGION=ap-south-1
aws login --profile "$AWS_PROFILE" --region "$AWS_REGION"
aws sts get-caller-identity
aws freetier get-account-plan-state --region us-east-1
```

If using another working profile, select it instead. After checking account eligibility, run this once to create a new single-purpose private bucket in the selected region.

```sh
.venv/bin/python -m backend.cloud
```

Use the printed export command in the same terminal. Keep the bucket name for subsequent launches. Restart the local server from this shell.

```sh
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8146
```

The provisioning identity needs S3 CreateBucket, PutBucketPublicAccessBlock and PutLifecycleConfiguration. Runtime needs GetBucketPublicAccessBlock and GetBucketVersioning on that bucket, PutObject, GetObject and DeleteObject on jobs/*, and Transcribe StartTranscriptionJob, GetTranscriptionJob and DeleteTranscriptionJob for andaaz-* jobs. Keep the bucket unversioned, in the same account and region, with public access fully blocked.

## Verify and clean up

1. Upload a short, non-sensitive spoken WAV. Select the spoken language, click **Transcribe audio** and confirm.
2. The server decodes mono 16 kHz audio with FFmpeg and stages an encrypted WAV in S3. [Amazon Transcribe](https://docs.aws.amazon.com/transcribe/latest/APIReference/API_StartTranscriptionJob.html) writes JSON to the same private bucket.
3. Keep the page open while it polls. After a timeout or reload, click **Check status**. The transcript is saved in local SQLite before removing both objects and the AWS job. Choose **Jump to a word** to seek to the source audio.
4. Check the bucket and Transcribe console for leftovers. If cleanup failed, restore access to the original bucket and retry status. Active jobs must finish before deletion. The bucket lifecycle rule schedules staging objects for expiration after one day, so finish syncing promptly. Closing the app stops polling and delays cleanup. The rule does not remove job metadata.
5. After all jobs are synced and the dedicated bucket is empty, remove the bucket in the S3 console if finished. Unset ANDAAZ_BUCKET and restart to return to local mode. Delete a library entry to remove its local media and transcript.

## Trial workflow

Use the guarded launcher for an active Free plan or a paid plan with qualifying promotional credits. The manual environment variable instructions above are a separate path without the trial guard. The guarded launcher checks caller identity and the Free Tier plan before setup and again before every new upload. It stops on inactive or unverifiable plans and requires at least USD 1 in reported credit. For a paid plan it also checks billing:GetCredits for at least USD 1 in enabled, unexpired USD promotions explicitly listing both Amazon Simple Storage Service and Amazon Transcribe. Billing data can lag and this check cannot guarantee zero charges. The reserve is a precaution, not an AWS spending limit. No account upgrade is performed. AWS controls which services your plan allows.

Run from the repository root after installing dependencies. Set PYTHON to the virtual environment's Python executable if needed.

```sh
export AWS_PROFILE=andaaz-se AWS_REGION=ap-south-1
aws login --profile "$AWS_PROFILE" --region "$AWS_REGION"
.venv/bin/python -m backend.trial
.venv/bin/python -m backend.trial --setup
```

If the SDK reports ExpiredToken, refresh the CLI session with `aws sts get-caller-identity --query Account` in a private terminal or sign in again. Restart the guarded app afterward. Use a scoped identity for regular operation. The first Python command is read-only. Setup reuses a dedicated bucket recorded under the ignored .data/aws-local.json file. It requires the provisioning and runtime permissions above, plus freetier:GetAccountPlanState and, on paid plans, billing:GetCredits. Keep the configuration local. For marker cleanup and live verification allow s3:ListBucket on this dedicated bucket so HEAD on a deleted object can return 404.

### Live end-to-end test

Use only synthetic, English-language clips of 1–15 seconds each. The command sends audio to AWS. It requests one transcription per clip, polls for up to four minutes each, imports timestamps and checks that both staged objects and the transcription job are gone. It then builds, saves, reloads and removes each test draft. It leaves the private bucket available for app use. Keep test files outside Git.

```sh
.venv/bin/python -m backend.live_check /path/recipe.wav /path/scarf.wav /path/story.wav
scripts/start-trial.sh
```

The recipe clip should mention carrots and milk. The scarf clip should include a row number, knit and purl instructions, and a repeat count. Use three short sentences for the story. Test data is isolated in .data/live-check. If interrupted, run `ANDAAZ_DATA=.data/live-check scripts/start-trial.sh` to check pending jobs, finish cleanup and remove test entries before retrying. Start normally with the default library afterward.

Open http://127.0.0.1:8147 and select **Transcribe audio** on a recording to request AWS processing. The separate **Transcribe locally** button uses Whisper. The interface does not send a recording to AWS just because it was saved. The test covers S3 and Transcribe with local editors. There is no Bedrock inference in this path.

## Optional Bedrock review

Launch with `scripts/start-trial.sh`. Create a draft and choose **Suggest edits with Bedrock**. The app shows the destination and asks before sending draft lines to Amazon Nova Lite. The default is the APAC profile via Mumbai. A pattern also includes the local stitch checks. For recipe videos only, selecting the frame checkbox sends one JPEG of the current moment. Review all content and get consent first. Saving or opening an editor alone does not request inference.

The model suggests instructions, stitch notation or page captions. Inspect and apply or discard the changes, then save separately. Source transcript, quotes, timestamps and measurement fields stay local to the editor and are not replaced by the model. Instruction text may itself contain names or quantities. Check model output against the source. No Bedrock image generation is included.

The existing payment guard additionally checks both Amazon Bedrock and AmazonBedrockFoundationModels on paid-plan promotions. There are at most 40 attempts per rolling day per local database, including failed inference attempts. Each request is limited to 30 lines, 4,500 serialized text characters, one optional image and 1,000 output tokens. This does not cap the AWS bill.

Set `ANDAAZ_BEDROCK_REGION` when starting the server to select one route. For example, `ANDAAZ_BEDROCK_REGION=ap-northeast-1 scripts/start-trial.sh` uses Tokyo for review and leaves S3 and Transcribe in their configured region. Reload the editor after changing routes. The app never retries in a different region.

| Bedrock endpoint | Model or profile |
| --- | --- |
| ap-south-1, ap-southeast-1 | apac.amazon.nova-lite-v1:0 |
| eu-central-1, eu-west-1 | eu.amazon.nova-lite-v1:0 |
| ap-northeast-1, ap-southeast-2, us-east-1, us-west-2 | amazon.nova-lite-v1:0 (direct) |

Use a scoped principal with bedrock:InvokeModel access to the selected model or the inference profile and its backing models. Account-level access is also required. To check status with the chosen profile, run:

```sh
region=${ANDAAZ_BEDROCK_REGION:-ap-south-1}
aws bedrock get-foundation-model-availability --region "$region" --model-id amazon.nova-lite-v1:0
aws service-quotas get-service-quota --region "$region" --service-code bedrock --quota-code L-45E0AD92 --query 'Quota.[QuotaName,Value,Adjustable]'
```

An AUTHORIZED result alone cannot verify runtime access. Check the applied Nova Lite request and daily token limits in AWS Service Quotas for the same endpoint. If a required quota is zero and cannot be adjusted, contact AWS Support before rerunning. Include the region, model, quota code and private request IDs. For pending verification, follow up in [AWS Support Center](https://console.aws.amazon.com/support/home#/case/history). The email address in the original verification error returned an unmonitored mailbox notice. Do not publish account details or request IDs. The live runner exits unsuccessfully if any model review fails, even if the local fallback saves correctly.

```sh
.venv/bin/python -m backend.live_check --bedrock /path/recipe.wav /path/scarf.wav /path/story.wav
```
