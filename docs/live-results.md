# Live verification • 19 December 2026

The test used synthetic English speech, a dedicated private S3 bucket in ap-south-1 and live Amazon Transcribe batch jobs. Two passes through the three editors and a follow-up HTTP check created seven jobs. No family media was used. The account reported active promotional credits eligible for both services. Final billing was not measured.

| Second pass | Seconds | Observed output |
|---|---:|---|
| Rasoi | 10.6 | 500 g carrots, 1 cup milk and the golden brown cue. The synthetic voice's “butter” was misheard as “baldeur.” |
| Bunaai | 12.4 | The parser interpreted “pearl 2” in a numbered knitting instruction as P2. Seven K2 P2 repeats need 28 stitches. Only 24 were available, so the checker suggested six. |
| Kahaani | 10.0 | Three illustrated pages with source links at 0.04, 2.68 and 5.44 seconds. |

Timings cover one run per editor from transcription request through saved draft verification. They include polling and cleanup. They are not a latency guarantee.

The follow-up test exercised the running localhost server. It checked byte-range playback, duplicate transcription requests, the review warning for an unrecognized ingredient, a scripted correction, recipe and storybook persistence, and deletion. The test runner checked for missing WAV and JSON objects and deleted job metadata. A final audit found a zero-byte Transcribe write-check marker. We removed it with an ETag condition, confirmed zero remaining objects and added a regression test for guarded cleanup. The empty private bucket remains available for future runs.

The automated suite separately covers simulated AWS errors, credit checks and offline behavior. No live Hindi transcription, Bedrock inference, physical microphone or external-user evaluation was performed in this run.

## Bedrock follow-up

A separate three-clip trial verified live S3 and Transcribe processing and cleanup. All three Amazon Nova Lite requests returned “Operation not allowed.” The model availability API returned NOT_AUTHORIZED. **Live Bedrock reviews succeeded in 0 of 3 cases.** All three fallback drafts saved and reopened, and the staging bucket contained zero objects after the run.

The automated suite uses simulated Bedrock responses to check output shape, preservation of source fields, explicit review, photo submission, denied access and credit eligibility. These tests do not demonstrate live model output quality.
