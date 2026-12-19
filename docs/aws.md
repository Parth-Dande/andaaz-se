# Phase 2 • Optional AWS transcription

Saving a recording always stays local. Cloud processing requires a configured bucket and clicking **Transcribe audio**. Get permission to process the recording first. Only the decoded audio track leaves the computer. Language choices are Hindi, Indian English and US English.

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
