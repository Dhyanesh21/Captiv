import os

from dotenv import load_dotenv

# Load .env from the repo root before anything else reads os.environ.
load_dotenv()

SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
GROQ_API_KEY = os.environ.get("GROQ_API_KEY")

_required = {
    "SUPABASE_URL": SUPABASE_URL,
    "SUPABASE_SERVICE_ROLE_KEY": SUPABASE_SERVICE_ROLE_KEY,
    "GROQ_API_KEY": GROQ_API_KEY,
}
_missing = [name for name, value in _required.items() if not value]

if _missing:
    raise RuntimeError(
        "Missing environment variables required to run Captiv: "
        f"{', '.join(_missing)}. Set them in your .env file."
    )
