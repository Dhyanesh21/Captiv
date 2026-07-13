from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from backend.routes import config as config_route
from backend.routes import transcribe as transcribe_route
from backend.routes import upload as upload_route

app = FastAPI(title="Captiv")

# API routes are registered before the static mount so they take priority
# over the static file server for paths under /api.
app.include_router(config_route.router)
app.include_router(upload_route.router)
app.include_router(transcribe_route.router)

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"

# Serves index.html, pricing.html, result.html, and everything under
# css/ and js/ from a single origin — mirrors `npm run dev` serving both
# the Next.js pages and its /api routes from http://localhost:3000.
app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
    