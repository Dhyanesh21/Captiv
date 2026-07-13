import time
from typing import Optional

from fastapi import APIRouter, File, UploadFile
from fastapi.responses import JSONResponse
from storage3.exceptions import StorageApiError

from backend.supabase_client import supabase_admin

router = APIRouter()

# Reject files larger than this before they reach storage.
MAX_FILE_SIZE = 200 * 1024 * 1024  # 200 MB


@router.post("/api/upload")
def upload(file: Optional[UploadFile] = File(None)):
    # Missing field entirely (FastAPI parses the multipart form itself, so
    # there's no "field sent as a plain string" case like the JS version
    # guards against — a non-file field named "file" wouldn't bind here).
    if file is None:
        return JSONResponse(
            {"success": False, "error": "No file uploaded."}, status_code=400
        )

    name = file.filename
    content_type = file.content_type
    # Read via the underlying SpooledTemporaryFile synchronously — this route
    # is a plain `def`, not `async def`, so it runs in FastAPI's threadpool
    # instead of blocking the event loop while the (synchronous) Supabase
    # client makes its own request below.
    contents = file.file.read()
    size = len(contents)

    if not size:
        return JSONResponse(
            {"success": False, "error": "The uploaded file is empty."},
            status_code=400,
        )

    if size > MAX_FILE_SIZE:
        return JSONResponse(
            {
                "success": False,
                "error": f"File is too large. Maximum size is {MAX_FILE_SIZE // (1024 * 1024)} MB.",
            },
            status_code=400,
        )

    if not content_type or not content_type.startswith("video/"):
        return JSONResponse(
            {
                "success": False,
                "error": "Unsupported file type. Please upload a video file.",
            },
            status_code=400,
        )

    unique_name = f"{int(time.time() * 1000)}-{name}"

    try:
        supabase_admin.storage.from_("videos").upload(
            unique_name, contents, {"content-type": content_type}
        )
    except StorageApiError as err:
        return JSONResponse({"success": False, "error": err.message}, status_code=500)
    except Exception as err:
        return JSONResponse({"success": False, "error": str(err)}, status_code=500)

    return {"success": True, "newName": unique_name}
