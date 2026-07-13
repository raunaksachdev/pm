# Backend

FastAPI app managed by uv (Python 3.12+). Serves the API under `/api` and the statically
built frontend at `/`.

## Layout

- `app/main.py` — `create_app()`: health route, routers, static mount. Loads `.env` from
  the project root. Static dir from `PM_STATIC_DIR` (default `backend/static`); serves a
  placeholder page when no frontend build exists.
- `app/db.py` — SQLite access. Path from `PM_DATABASE` (default `backend/data/pm.db`).
  `init_db()` runs at startup: creates tables and seeds the default user (`user`/`password`)
  and starter board. Schema documented in `docs/DATABASE.md`.
- `app/auth.py` — `/api/login`, `/api/logout`, `/api/me`. In-memory session tokens in an
  httponly cookie. `current_user` is the FastAPI dependency guarding protected routes.
- `app/board.py` — `GET/PUT /api/board` for the signed-in user's board JSON.
- `app/ai.py` — OpenRouter via the openai SDK (model `openai/gpt-oss-120b`, key from
  `OPENROUTER_API_KEY`). `GET /api/ai/health` is a "2+2" connectivity check.
  `POST /api/chat` sends the system prompt + current board JSON + history + message and
  requires Structured Outputs matching `AiChatResult` (`{reply, board|null}`); a non-null
  board is validated and persisted before returning.
- `app/models.py` — Pydantic models shared by the board API and the AI schema. Field names
  match the frontend `BoardData` TypeScript type exactly (including `cardIds` casing).

## Commands

```bash
uv sync                                  # install deps
uv run uvicorn app.main:app --reload     # run on :8000
uv run pytest                            # run tests
```

Tests live in `tests/`; the `client` fixture gives each test a fresh temp database and
cleared sessions, and `tests/test_chat.py` mocks the OpenRouter client (no key needed).
