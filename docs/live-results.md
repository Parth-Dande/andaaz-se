# Live verification

## 20 December 2026

A synthetic three-page story saved through the app was read back from private S3 storage. The JSON contained all three page bodies and used AES256 server-side encryption. The raw transcript and source quotes were excluded. The synthetic test entry and object were removed after verification. The staging expiration rule covered only jobs/.

A separate Hindi onion recipe produced English instructions and two illustrated steps in the earlier per-step workflow. The local estimate was $0.00655 including translation and editing. Current builds generate one finished-dish cover by default.

## 19 December 2026

## Hindi voice check

A synthetic Hindi cooking clip with an English loanword was submitted to Amazon Transcribe using hi-IN. The timestamped Devanagari transcript produced carrots (1 kg), milk (दो कप) and ghee (quantity left blank). Save, reload, job deletion and staging cleanup passed. A further live test sent the transcript through the English recipe prompt and verified four English steps with preserved timestamps, a blank amount for ghee, and a successful save and reload. Synthetic Hinglish and Spanish text also returned English steps. A separate frontend test simulated the single-click flow. Accuracy for arbitrary mixed-language speech is unverified.

## Nova Lite review run

The guarded app received **live Bedrock proposals** through `apac.amazon.nova-lite-v1:0` in Mumbai. Daily Nova Lite quotas were positive in Mumbai and Tokyo. A separate minimal global Nova 2 Lite prompt also worked. The app retained its APAC route.

| Synthetic clip | End-to-end time | Review result |
| --- | ---: | --- |
| Rasoi | 14.4 s | The model omitted 500 g. After adding a numeric safeguard, a separate live replay of the same draft preserved 500 g and 1 cup. The misheard ingredient “baldeur” still needs correction. |
| Kahaani | 14.1 s | The model edited punctuation and retained all three source quotes and times. |

Each API workflow used S3, Transcribe and Bedrock, checked non-editable fields, saved and reloaded the draft, and verified staging and job cleanup. A final audit found zero bucket objects. A separate synthetic red video frame was accepted with recipe text. This checks image transport and save behavior only. Gesture interpretation and model accuracy remain unverified. Model output can vary, so the app validates it and keeps the original draft available.

## Earlier transcription tests

The test used synthetic English speech, a dedicated private S3 bucket in ap-south-1 and live Amazon Transcribe batch jobs. Two passes through the editors and a follow-up HTTP check created seven jobs. No family media was used. The account reported active promotional credits eligible for both services. Final billing was not measured.

| Second pass | Seconds | Observed output |
|---|---:|---|
| Rasoi | 10.6 | 500 g carrots, 1 cup milk and the golden brown cue. The synthetic voice's “butter” was misheard as “baldeur.” |
| Kahaani | 10.0 | Three illustrated pages with source links at 0.04, 2.68 and 5.44 seconds. |

Timings cover one run per editor from transcription request through saved draft verification. They include polling and cleanup. They are not a latency guarantee.

The follow-up test exercised the running localhost server. It checked byte-range playback, duplicate transcription requests, the review warning for an unrecognized ingredient, a scripted correction, recipe and storybook persistence, and deletion. The test runner checked for missing WAV and JSON objects and deleted job metadata. A final audit found a zero-byte Transcribe write-check marker. We removed it with an ETag condition, confirmed zero remaining objects and added a regression test for guarded cleanup. The empty private bucket remains available for future runs.

The automated suite separately covers simulated AWS errors, credit checks and offline behavior. No live Hindi transcription, Bedrock inference, physical microphone or external-user evaluation was performed in this run.

## Earlier Bedrock failures

A separate three-clip trial verified live S3 and Transcribe processing and cleanup. All three Amazon Nova Lite requests returned “Operation not allowed.” The model availability API returned NOT_AUTHORIZED. **Live Bedrock reviews succeeded in 0 of 3 cases.** All three fallback drafts saved and reopened, and the staging bucket contained zero objects after the run.

The automated suite uses simulated Bedrock responses to check output shape, preservation of source fields, explicit review, photo submission, denied access and credit eligibility. These tests do not demonstrate live model output quality.

## Regional Bedrock checks

AWS Service Quotas reported **zero daily Nova Lite tokens** (L-45E0AD92, Adjustable=false) in all eight regions checked for the test account. Credit eligibility passed. These observations apply to this account at test time.

| Regions | Nova Lite availability authorization | Runtime observation |
| --- | --- | --- |
| Mumbai | NOT_AUTHORIZED | Earlier APAC request returned Operation not allowed |
| Northern Virginia, Oregon | NOT_AUTHORIZED | No inference attempted in this regional check |
| Tokyo, Sydney | AUTHORIZED | Direct inference initially reported pending verification, then a daily token limit |
| Singapore, Ireland | AUTHORIZED | Regional profiles initially reported pending verification, then a daily token limit |
| Frankfurt | AUTHORIZED | EU profile reported pending verification |

With Mumbai S3 and Transcribe and Tokyo Bedrock, all three synthetic English recordings produced timestamped transcripts. All three reviews returned throttling errors. All fallback drafts saved and reopened, all test jobs were removed, and the bucket audit found zero objects. No live model response or live image review was validated.
