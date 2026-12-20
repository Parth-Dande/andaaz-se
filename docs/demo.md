# Winter Hacks rehearsal • 2 minutes 40 seconds

Use a fresh local library for filming to keep other family titles and recordings out of view. Get permission to record, process and publish any voices and images. A teammate can reenact the lesson. Label reenactments, example transcripts and processing cuts on screen.


## Before recording

- Run `scripts/check-offline.sh` from the repository root after installing dependencies. For a different environment, set PYTHON to its Python executable.
- Launch an isolated rehearsal at `http://127.0.0.1:8147` with `ANDAAZ_BUCKET='' ANDAAZ_DATA=.data/rehearsal .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8147`.
- Check the microphone and permission prompt. For the video walkthrough, use a short clip showing the spoon while the speaker says “thoda sa.” Check the transcript and seek times before recording the screen.
- For a text-only walkthrough, use **Type notes** with a recipe and a short family memory. These use the same editors. They skip audio and video processing.
- The offline rehearsal does not demonstrate live AWS usage. Before submitting, capture the actual AWS contribution required by the [competition rules](https://www.wemakedevs.org/aws/winter/rules). Keep credentials, account IDs and private storage details off screen.

## Shot list and narration

| Time | Show | Say |
|---|---|---|
| 0–15 s | A spoonful of ghee in a consented winter cooking clip | “My first winter away from home, I tried making Dadi’s halwa. I had her voice note. I still had no idea how much ghee she meant by thoda sa.” |
| 15–40 s | Choose Rasoi, add the video, select Transcribe audio and review the text. Show one correction. | “Andaaz Se keeps the original lesson beside a recipe you can edit. Here I check the transcript before turning it into steps.” |
| 40–70 s | Make recipe, click the timestamp beside Ghee, inspect nearby frames, enter a family-confirmed amount, save | “The quantity stays blank. I can replay the gesture, ask Dadi, and write down what she meant. I also keep her cue for when to add milk.” |
| 70–95 s | Open **More options** on the recipe and start a companion storybook. | “The recipe tells us how to make the dish. The storybook helps us remember who taught us.” |
| 95–120 s | Open **Story**. Create three pages, click page two, compare the source quote and download the book. | “This example turns a family memory into three illustrated pages. Changing the caption keeps the original excerpt intact. The book opens offline.” |
| 120–145 s | Reserved for verified AWS evidence | Only after a real run, show the same clip in the application and the matching completed transcription job. Explain the audio upload, timestamps and cleanup actually observed. |
| 145–160 s | Reopen the saved recipe and play the source line | “The next time I make halwa, I can follow the recipe and still hear how Dadi taught it.” |

Adapt first-person narration to a true experience or explicitly introduce it as a dramatization. Add captions for spoken Hindi. Keep the final cut below three minutes.

## Submission checklist

- [ ] Verify team registration, individual eligibility and student verification.
- [ ] Demonstrate real AWS use on screen. Check the [event page](https://www.wemakedevs.org/aws/winter) and signed-in form for final requirements.
- [ ] Review the [writeup](submission.md) against the recorded build, including all AI tools and third-party credits.
- [ ] Verify public repository and public or unlisted YouTube links in a signed-out browser.
- [ ] Have one team member submit through the official form and retain confirmation.
