# Andaaz Se • Keep their voice

A student trying to recreate a winter favourite may have a family video but no written recipe. When Dadi says “thoda sa,” her hand often tells the rest of the story. Andaaz Se keeps the lesson close to the instructions so the family can resolve the details together.

## What we built

- **Rasoi** extracts common ingredients, measurements and cooking cues. When an amount is missing, the cook can replay the source, review nearby video frames and record a correction.
- **Bunaai** converts knitting instructions into editable rows. It checks whether a repeat fits the available stitches and carries confirmed counts into the next row.
- **Kahaani** makes a three-page storybook from the reviewed transcript. Each page keeps a source excerpt. Families can select an illustration or video frame, mark fictional retellings and export a self-contained HTML book.

A cooking or knitting lesson can also become a storybook. Both drafts stay connected to the same local recording.

## Implementation and AWS status

React and FastAPI provide the interface and local API. SQLite stores drafts. Whisper.cpp supports local speech recognition. FFmpeg extracts audio and timestamped frames. The editors use rule-based extraction, stitch arithmetic and original SVG illustrations. A local frame comparison highlights nearby movement. A person interprets the gesture, pins a useful moment and checks transcription errors. Guided modes show one cooking step or knitting row at a time.

The optional Boto3 integration stages short audio clips in private Amazon S3 storage, requests Amazon Transcribe batch jobs and imports word times for replay. We verified live S3 uploads, Amazon Transcribe word timestamps, local draft persistence and removal of temporary objects and jobs for three synthetic English recordings in Mumbai. [Test results](live-results.md) include observed recognition errors. Amazon Bedrock Nova Lite returned review suggestions in all three editors. We also tested a synthetic recipe video frame. Users verify the suggestions before saving. Final billed costs remain unconfirmed. See the [setup guide](aws.md).

## Verification and credits

The offline checks cover 35 backend and five frontend tests. The microphone test uses a simulated device. The three interactive text examples exercise the editors without private family recordings.

OpenAI Codex assisted with planning, code, tests and documentation. [React](https://react.dev/), [Vite](https://vite.dev/), [Lucide](https://lucide.dev/license), [FastAPI](https://fastapi.tiangolo.com/), [Boto3](https://github.com/boto/boto3), [pywhispercpp](https://github.com/absadiki/pywhispercpp), [Whisper](https://github.com/openai/whisper) and [FFmpeg](https://ffmpeg.org/legal.html) are credited alongside the repository dependency manifests. The three sample transcripts are illustrative examples.

[Source repository](https://github.com/Parth-Dande/andaaz-se)
