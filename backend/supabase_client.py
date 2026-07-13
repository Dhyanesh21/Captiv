from supabase import create_client

from backend.config import SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL

# Service-role client for server-side use only (Storage writes/downloads,
# transcriptions table reads/writes). Bypasses Row Level Security, same as
# the `supabaseAdmin` client in the original transcribe route. Never expose
# this client or its key to the browser.
supabase_admin = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
