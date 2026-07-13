from typing import Any

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from openai import OpenAI
from storage3.exceptions import StorageApiError

from backend.config import GROQ_API_KEY
from backend.supabase_client import supabase_admin

router = APIRouter()

groq_client = OpenAI(api_key=GROQ_API_KEY, base_url="https://api.groq.com/openai/v1")

MAX_WORDS_PER_CHUNK = 4
MAX_SECONDS_PER_CHUNK = 2.0


def build_chunk(words: list[Any]) -> dict:
    return {
        "start": words[0].start,
        "end": words[-1].end,
        "text": " ".join(word.word for word in words).strip(),
    }


# Groups word-level timestamps into short caption chunks.
# A chunk closes whenever it hits MAX_WORDS_PER_CHUNK words
# OR its duration would exceed MAX_SECONDS_PER_CHUNK — whichever first.
def group_words_into_chunks(words: list[Any]) -> list[dict]:
    chunks: list[dict] = []
    current: list[Any] = []

    for word in words:
        would_start = current[0].start if current else word.start
        would_exceed_duration = word.end - would_start > MAX_SECONDS_PER_CHUNK
        would_exceed_count = len(current) >= MAX_WORDS_PER_CHUNK

        if current and (would_exceed_duration or would_exceed_count):
            chunks.append(build_chunk(current))
            current = []
        current.append(word)

    if current:
        chunks.append(build_chunk(current))

    return chunks


@router.post("/api/transcribe")
def transcribe(body: dict):
    try:
        filename = body.get("filename")

        if not filename:
            return JSONResponse(
                {"success": False, "error": "filename is required"}, status_code=400
            )

        # 0. CACHE CHECK
        cached = (
            supabase_admin.table("transcriptions")
            .select("text, segments")
            .eq("filename", filename)
            .maybe_single()
            .execute()
        )
        if cached and cached.data:
            return {
                "success": True,
                "cached": True,
                "text": cached.data["text"],
                "segments": cached.data["segments"],
            }

        # 1. Pull the file from Supabase Storage
        video_bytes = supabase_admin.storage.from_("videos").download(filename)

        # 2. Transcribe via Groq — requesting WORD-level timestamps
        transcription = groq_client.audio.transcriptions.create(
            file=(filename, video_bytes),
            model="whisper-large-v3-turbo",
            response_format="verbose_json",
            timestamp_granularities=["word"],
        )

        # 3. Group words into short caption chunks
        segments = group_words_into_chunks(transcription.words)

        # 4. Save to cache
        try:
            supabase_admin.table("transcriptions").insert(
                {
                    "filename": filename,
                    "status": "completed",
                    "text": transcription.text,
                    "segments": segments,
                }
            ).execute()
        except Exception as insert_err:
            print(f"Failed to cache transcription: {insert_err}")

        # 5. Return
        return {
            "success": True,
            "cached": False,
            "text": transcription.text,
            "segments": segments,
        }
    except StorageApiError as err:
        print(f"Transcription failed: {err.message}")
        return JSONResponse({"success": False, "error": err.message}, status_code=500)
    except Exception as err:
        print(f"Transcription failed: {err}")
        return JSONResponse({"success": False, "error": str(err)}, status_code=500)
