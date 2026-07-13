from fastapi import APIRouter

from backend.config import SUPABASE_URL

router = APIRouter()


@router.get("/api/config")
def get_config():
    # SUPABASE_URL is not secret — it's just the project's base URL, used by
    # the browser to build public video URLs
    # (https://{project}.supabase.co/storage/v1/object/public/videos/{filename}).
    # This replaces the old NEXT_PUBLIC_SUPABASE_URL bundling: there's no
    # build step here, so the static frontend fetches it once at page load
    # instead of having it baked in at build time.
    return {"supabaseUrl": SUPABASE_URL}
