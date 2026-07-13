# Project Details

A guided tour of how the Project Management MVP is built and how it works at runtime.
Companion docs: `PLAN.md` (build checklist), `DATABASE.md` (schema rationale), root
`AGENTS.md` (requirements), `backend/AGENTS.md` and `frontend/AGENTS.md` (code guides).

## The Big Picture

The project is two apps that ship as one:

- A **Next.js frontend** (the Kanban UI) compiled into plain static files — HTML, CSS,
  and JavaScript with no Node server at runtime.
- A **Python FastAPI backend** that does all the real work — authentication, database,
  AI calls — and also serves those static frontend files at `/`.

In production there is exactly one process on one port (8000), packaged in one Docker
container. The browser loads the UI from FastAPI, and the UI talks back to the same
FastAPI over `/api/*` routes. Same origin, no CORS, no separate deployments.

```
Browser
   |  GET /            -> static frontend build (backend/static)
   |  /api/*           -> FastAPI routes
   v
FastAPI (uvicorn :8000)
   |-- auth.py    login / logout / me      (session cookie, in-memory tokens)
   |-- board.py   GET/PUT /api/board       (Pydantic-validated)
   |-- ai.py      /api/ai/health, /api/chat (OpenRouter, Structured Outputs)
   v
SQLite (backend/data/pm.db, one JSON board document per user)
```

## What Each Part of the Plan Delivered

| Part | Deliverable |
|------|-------------|
| 1 | PLAN.md enriched into a checklist; frontend/AGENTS.md written |
| 2 | uv-managed FastAPI app, `/api/health`, Dockerfile, start/stop scripts |
| 3 | Next.js static export served by FastAPI at `/`; dev-mode API proxy |
| 4 | Login screen, session cookie auth, logout |
| 5 | SQLite schema (users + boards-as-JSON), auto-created and seeded |
| 6 | `GET/PUT /api/board` with validation and auth |
| 7 | Frontend loads and saves the board through the real API |
| 8 | OpenRouter client, `/api/ai/health` "2+2" connectivity check |
| 9 | `/api/chat` with board JSON in the prompt and Structured Outputs |
| 10 | Chat sidebar UI with automatic board refresh |

Docker was verified for real: image built, container run via `scripts/start.sh`, and a
stop/start cycle proved data survives on the `pm-data` volume. A `.dockerignore` keeps
`node_modules`, local databases, and `.env` secrets out of the image.

## How Login Works

1. The browser opens `http://localhost:8000`; FastAPI serves the static `index.html`
   and React boots the `Workspace` component.
2. `Workspace` calls `GET /api/me` ("who am I?"). With no session it gets a 401 and
   renders the login form — board data never reaches an unauthenticated browser.
3. Submitting `user` / `password` POSTs to `/api/login`. The backend compares the
   sha256 hash of the submitted password against `users.password_hash`. Wrong
   credentials return 401 and the form shows an error.
4. On success the backend generates a random token, remembers `token -> user_id` in an
   in-memory dictionary, and returns it as an **httponly cookie** named `session`.
   JavaScript cannot read it; the browser attaches it to every later request.
5. `Workspace` fetches `GET /api/board` and renders the Kanban.
6. Sign out calls `POST /api/logout`: the server forgets the token and clears the
   cookie, returning the user to the login screen.

Known trade-off, by design: sessions live in server memory, so a restart signs everyone
out. Acceptable for a local single-user MVP.

## How Data Persistence Works

The database is a single SQLite file (`backend/data/pm.db` locally, `/app/data/pm.db`
in Docker, overridable via `PM_DATABASE`). On startup `init_db()` runs
`CREATE TABLE IF NOT EXISTS` and seeds the default user and starter board only if
missing — delete the file and the app recreates it; an existing file is never
overwritten.

The schema stores the board as one JSON document per user rather than normalized
columns/cards tables:

```
users:  id | username | password_hash
boards: user_id (PK) | data (whole board as JSON text)
```

Every consumer of the board — the UI, the save endpoint, the AI — operates on the whole
board at once, so a document model matches the access pattern exactly: one read, one
atomic write, no joins, no mapping layer. `boards.user_id` as primary key structurally
enforces "one board per user" while the separate `users` table leaves multi-user support
open.

Save flow: dragging a card updates React state instantly (optimistic UI), then
`Workspace` sends the complete new board via `PUT /api/board`. The backend validates it
against the Pydantic `BoardData` model — malformed data cannot reach the database — and
replaces the JSON document. In Docker the data directory lives on the `pm-data` named
volume, so the board survives container rebuilds.

**The shared contract:** the board JSON shape is defined identically in four places —
the TypeScript `BoardData` type, the backend Pydantic models, the stored document, and
the AI Structured Outputs schema (including `cardIds` camelCase). Change all four
together or none.

## How the AI Chat Works

1. The user opens the sidebar and sends a message; the frontend POSTs
   `{message, history}` to `/api/chat`.
2. The backend loads the user's current board from the database and injects the full
   JSON into the system prompt, with rules: if the request changes the board, return
   the COMPLETE updated board; otherwise return null; keep existing ids stable; every
   card must appear in exactly one column.
3. The OpenRouter call (model `openai/gpt-oss-120b`) uses **Structured Outputs** — the
   model must emit JSON matching `AiChatResult`: `{reply: string, board: BoardData | null}`.
4. If `board` is non-null the backend validates it with the same Pydantic model as
   manual saves (the AI gets no special trust) and persists it **before** responding —
   the edit and the confirmation are effectively atomic.
5. The frontend shows `reply` as a chat bubble and, if a board came back, swaps it into
   React state — the columns visibly update with no page refresh. The frontend does not
   re-save; the server already did.

If `OPENROUTER_API_KEY` is missing or the call fails, the chat shows a graceful
"The AI is unavailable: ..." bubble instead of crashing.

## Testing (42 checks, no API key required)

- **Backend — 20 pytest tests**: auth success/failure, board roundtrip and validation
  rejection, DB auto-creation, and chat tests against a fake OpenRouter client that
  verify prompt assembly (board JSON + history + message) and that AI board updates are
  persisted. Each test gets a fresh temp database.
- **Frontend — 16 Vitest unit tests**: components with stubbed `fetch` — login errors,
  chat bubbles, AI updates triggering refresh, form validation.
- **6 Playwright e2e tests** against the real stack (Playwright boots the backend on a
  throwaway database plus the dev server): bad login rejected, sign in, sign out, add a
  card then reload and it persists, drag between columns, chat responds.

## Running It

```bash
scripts/start.sh        # Mac/Linux: build image and run at http://localhost:8000
scripts/stop.sh         # stop (data volume is kept)
```

Sign in with `user` / `password`. For the AI, put `OPENROUTER_API_KEY=...` in `.env` at
the repo root (see `.env.example`), restart via the scripts, and verify with
`curl http://localhost:8000/api/ai/health` — it should answer `4`.

Local development without Docker:

```bash
cd backend && uv run uvicorn app.main:app --reload    # API on :8000
cd frontend && npm run dev                             # UI on :3000, /api proxied to :8000
```
