# Andaaz Se · Winter Hacks 2026

[Read and listen](https://parth-dande.github.io/andaaz-se/) · [Watch the 2:56 walkthrough](https://parth-dande.github.io/andaaz-se/video/aws-hackathon.mp4) · [Source and setup](../README.md)

## A winter lesson worth keeping

A student away from home wants to make the carrot halwa their grandmother cooks each winter. The recipe lives in voice notes, gestures and phrases like “thoda sa.” Replaying a whole recording with a hot pan on the stove is awkward. A written recipe alone loses the voice that taught it.

## What we built

Rasoi ties editable recipe steps to the recording. The cook can replay a line, inspect a nearby video frame, confirm a missing quantity and follow the method one step at a time. Kahaani turns a spoken memory into a book with editable English pages. The public reader pairs the original 92-second narration of Half Built Bridge with six supplied illustrations. Jump to a page and the audio follows. Play the voice note and the page turns with it.

## Where AWS fits

The local editor stages audio in private Amazon S3 storage. Amazon Transcribe returns words and timestamps for review. Amazon Bedrock runs Nova Pro in two passes, translating the corrected narration and then structuring it. We preserve the source excerpts separately so the family can check the output. A third call can produce validated drawing instructions for an original cover. The bridge story uses its six existing pictures. New AWS-mode books get encrypted JSON backups in S3. GitHub Pages serves the reader independently.

## Evidence and credits

The automated suite covers 65 backend and 14 frontend tests. Live checks included timestamped transcription, cleanup, Bedrock requests and an encrypted S3 write and readback. The [technical guide](aws.md) describes costs, permissions and recovery. A family member reviews measurements and interpretations before sharing.

OpenAI Codex assisted with code, tests and documentation. The team supplied the narration, Gemini illustrations and recording. [Libraries and license references](../README.md#credits)
