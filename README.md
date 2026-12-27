# Captiv

Upload a video, get word-timed captions, edit and style them, and download the captioned video.

**Live app:** https://captiv-ev6y.onrender.com (it can take a minute or so to wake up)

## Features

- Automatic transcription with word-level timestamps
- Short captions of up to 4 words or 2 seconds, sized for short-form video
- Editable caption text and timings, with a live preview over the video
- Five fonts, plus text color, outline and size controls
- Download as an MP4 with captions burned in, or as an SRT or VTT file

## How it works

```mermaid
flowchart LR
  browser["Browser"] -->|"upload"| api["FastAPI"]
  api --> storage[("Supabase Storage")]
  api -->|"video file"| groq["Groq<br/>Whisper large-v3-turbo"]
  groq -->|"word timestamps"| api
  api --> cache[("Supabase table<br/>cached transcripts")]
  api -->|"captions"| browser
  browser --> ff["FFmpeg in the browser<br/>burns in captions"]
```

- **Captions are rendered in the browser.** FFmpeg runs as WebAssembly, so the server never has to encode video.
- **Transcripts are cached.** Opening the same upload again does not call the transcription API twice.
- **No build step.** FastAPI serves the plain HTML, CSS and JavaScript frontend and the API from one address.

## Run it locally

You need Python 3.12, a [Supabase](https://supabase.com) project and a [Groq](https://console.groq.com) API key.

1. In Supabase, create a public storage bucket named `videos` and a table like this example, which has the columns the app uses:

   ```sql
   create table transcriptions (
     id bigint generated always as identity primary key,
     filename text unique not null,
     status text,
     text text,
     segments jsonb
   );
   ```

2. Add a `.env` file in the project folder:

   ```
   SUPABASE_URL=your-project-url
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   GROQ_API_KEY=your-groq-key
   ```

3. Install and start:

   ```bash
   pip install -r requirements.txt
   uvicorn backend.main:app --reload
   ```

Open `http://localhost:8000`.

## Known limits

- Uploads are limited to 200 MB, and there are no user accounts.
- Uploaded videos are stored in a public bucket, so anyone with a video's link can open it. Do not upload private videos.
- Burning in captions uses your own computer, so long videos can be slow.

## Tech stack

Python, FastAPI, Supabase (storage and Postgres), Groq Whisper, JavaScript, FFmpeg (WebAssembly), Render
