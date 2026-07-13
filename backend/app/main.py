import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles

from . import ai, auth, board, db

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

load_dotenv(PROJECT_ROOT / ".env")


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_db()
    yield


def create_app() -> FastAPI:
    app = FastAPI(title="Project Management MVP", lifespan=lifespan)

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok"}

    app.include_router(auth.router, prefix="/api")
    app.include_router(board.router, prefix="/api")
    app.include_router(ai.router, prefix="/api")

    static_dir = Path(os.environ.get("PM_STATIC_DIR", DEFAULT_STATIC_DIR))
    if static_dir.is_dir():
        app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")
    else:

        @app.get("/")
        def placeholder() -> HTMLResponse:
            return HTMLResponse(
                "<h1>Project Management MVP backend is running</h1>"
                "<p>No frontend build found. Build the frontend into backend/static.</p>"
            )

    return app


app = create_app()
