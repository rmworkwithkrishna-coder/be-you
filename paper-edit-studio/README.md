# Paper Edit Studio

One dashboard for the whole footage-to-paper-edit workflow that used to take TurboScribe, a Gemini
script, ChatGPT and a pile of documents:

| Step | What happens | Replaces |
|---|---|---|
| **1 · Footage** | Point at a folder (or drop files in). Every clip is probed (duration, fps, resolution, camera timecode) and thumbnailed. | Sorting the dump by hand |
| **2 · Transcribe & sort** | Speech-to-text on every clip, with timestamps and speakers. Clips with real speech become **A-roll**, the rest **B-roll**. Override any clip with one click. | TurboScribe + making two folders |
| **3 · Analyse** | Gemini watches each B-roll clip and logs a summary, shot type, camera movement, setting, subjects, actions, mood, quality problems, tags and timestamped *moments*. | Your Gemini agent |
| **4 · Paper edit** | Paste the script (and a brief). The model matches every beat to A-roll soundbites (with in/out points from the transcript) and B-roll moments, and lists coverage gaps. | ChatGPT + copy-pasting documents |
| **Export** | Markdown, CSV (opens in Sheets/Excel), and **EDL** files you import into Premiere Pro or DaVinci Resolve to get a rough assembly on the timeline. Also the classic *A-roll transcripts* and *B-roll log* documents. | Building the timeline by hand |

**For a team:** every person signs in with their own account. Admins manage teammates and the API keys;
editors do everything else. To put it online at an address like `studio.yourcompany.com`, see **[DEPLOY.md](DEPLOY.md)**.

Everything runs on **your own computer or server**. Raw footage never leaves it. Only small derived files are sent out:
a 16 kHz mono audio track (~0.4 MB per minute) to the transcription service, and a 480p proxy (a few MB per minute)
to Gemini. Multi-GB camera files don't have to be uploaded anywhere.

---

## Install (once)

You need **Python 3.10+** and **ffmpeg**.

```bash
# macOS
brew install python ffmpeg
```

```bash
# Windows (PowerShell)
winget install Python.Python.3.12 Gyan.FFmpeg
```

Then, in this folder:

```bash
python3 -m venv .venv
```

```bash
source .venv/bin/activate        # Windows: .venv\Scripts\activate
```

```bash
pip install -r requirements.txt
```

## Run

```bash
python run.py
```

It opens **http://localhost:8765**. The first time, you create the admin account. Then open **Settings**,
paste your API keys, add teammates under **Team**, and create a project.

To try it without any keys, set every provider in Settings to **Mock**. You get fake transcripts and
descriptions, but the whole flow, the exports and the EDLs all work.

## API keys: what to buy

| Service | Used for | Get a key |
|---|---|---|
| **Gemini** (required) | Step 3, and by default step 4 | aistudio.google.com → *Get API key*. Turn on billing: the free tier's rate limits are far too low for 200 clips. |
| **Deepgram** (recommended) | Step 2. Fast (a 200-clip dump in minutes), cheap, word timestamps and speakers | console.deepgram.com |
| AssemblyAI (alternative) | Step 2. Very good with Indian English, Hindi and mixed-language speech | assemblyai.com |
| OpenAI (alternative) | Step 2 (Whisper) or step 4 | platform.openai.com |
| Anthropic (optional) | Step 4. Claude is strong at long, structured matching tasks | console.anthropic.com |
| none: **Local** | Step 2, free, on your machine (`pip install faster-whisper`). Slower without a GPU. | — |

Prices change, so check each provider's pricing page. For a typical dump, transcription and the paper edit
cost little. Most of the spend is step 3 (Gemini watching the footage), and it scales with total B-roll duration.
A Flash model is plenty for logging footage. Use a Pro-class model (or Claude) for the paper edit.

**Model names.** Gemini model IDs change often. In Settings, press **List the Gemini models my key can use**
and pick current ones from the Model boxes. If a step fails with *model not found*, that's the fix.

## How to get the best paper edits

- **Script:** mark intent if you can: `[INTERVIEW]` for lines someone says on camera, `[VO]` for voice-over.
  Paraphrased interview lines are fine; the model finds the closest real soundbite.
- **Brief:** length, platform, tone, must-use shots ("open on the drone sunrise"), shots to avoid.
- **Clip notes:** anything you type into a clip's *notes* box is shown to the model ("client's favourite take", "don't use, logo visible").
- **Fix the sort first:** check the A-roll / B-roll split in the Library before generating. Errant clips confuse matching.
- Generate several versions (e.g. with different briefs or models). Every version is kept.
- Click any shot in a paper edit to play the clip from its in-point.

## Importing into your editor

Download **EDL · V1** and **EDL · V2** from the paper edit.

- **V1** is the spine: A-roll soundbites, with B-roll filling voice-over beats.
- **V2** holds the B-roll cutaways laid over the A-roll at the right times.

**Premiere Pro:** *File → Import* the V1 EDL, then relink to your footage folder. Import V2 and paste its
clips onto track V2 of the same sequence.
**DaVinci Resolve:** put the footage in the Media Pool, then *File → Import → Timeline → Import AAF/EDL/XML*
and choose the V1 EDL (and V2 as a second timeline, or onto V2).

Source timecodes use the camera's embedded timecode when the file has one, so relinking matches frames exactly.

## Large dumps

- Point the project at the folder rather than uploading through the browser. Nothing is copied.
- Subfolders are scanned. Re-running **Scan folder** only adds new files.
- Every step is **resumable**. Stop it, close the app, come back: it continues with the clips that still need
  work. Tick *Retry clips that failed* to give failed clips another go.
- Speed: raise *Clips at once* in Settings (transcription: 6–16, Gemini: 4–8) if your API tier allows it.
  Rate-limit errors are retried automatically.
- Reach it from other machines on your network: `python run.py --host 0.0.0.0` (everyone still signs in).
  For access over the internet, use the HTTPS setup in DEPLOY.md.

## Where things live

- `data/settings.json`: your keys and settings (never commit this; it's git-ignored)
- `data/studio.db`: accounts, projects, transcripts, logs and paper edits (SQLite)
- `data/projects/<id>/`: thumbnails and browser uploads. Temporary audio and proxies are deleted after use.
- Deleting a project deletes only this data, **never** your footage folder.

## Code map

```
run.py                  start the server
studio/server.py        HTTP API + serves the dashboard
studio/auth.py          accounts, passwords, sessions, roles
studio/pipeline.py      background jobs: ingest → transcribe & sort → analyse; paper-edit generation
studio/media.py         ffmpeg/ffprobe: probe, thumbnails, audio extraction, proxies
studio/transcribe.py    Deepgram / AssemblyAI / OpenAI Whisper / local Whisper / mock
studio/ai.py            Gemini clip analysis; Gemini / Claude / OpenAI paper-edit calls
studio/paperedit.py     prompt, schema, validation (drops invented clips, clamps times), exports
studio/static/          the dashboard (plain HTML/CSS/JS, no build step)
tests/test_pipeline.py  end-to-end test on generated clips with mock providers
```

Run the tests with `python tests/test_pipeline.py`.

## Ideas for next steps

- FCPXML / Premiere XML export (multi-track in one file, with audio)
- Face/speaker naming across clips ("Founder", "Customer 2")
- Semantic search across the library ("someone laughing outdoors")
- Selects reel: auto-pick the best moments per topic
- Import footage straight from Google Drive / Dropbox links
- Comments and approvals on paper edits
