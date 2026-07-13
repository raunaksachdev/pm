# Project Plan

Detailed execution plan for the Project Management MVP (see root AGENTS.md for requirements).
Each part lists substeps, tests, and success criteria. Check items off as they are completed.

## Part 1: Plan

- [x] Enrich this document with substeps, tests, and success criteria per part
- [x] Create frontend/AGENTS.md describing the existing frontend code
- [ ] User reviews and approves the plan

Success criteria: plan approved; frontend/AGENTS.md accurately describes the code.

## Part 2: Scaffolding

- [x] backend/ FastAPI app managed by uv (pyproject.toml + uv.lock)
- [x] GET /api/health returns {"status": "ok"} to prove an API call works
- [x] Backend serves static files (placeholder until Part 3) at /
- [x] Dockerfile at repo root: multi-stage build (Node builds frontend, uv-based Python image runs uvicorn on port 8000)
- [x] scripts/start.sh + scripts/stop.sh (Mac/Linux) and scripts/start.bat + scripts/stop.bat (Windows) to build and run/stop the container
- [x] scripts/AGENTS.md and backend/AGENTS.md updated to describe contents

Tests: pytest test for /api/health; manual curl of / and /api/health.
Success criteria: server starts locally via uvicorn; hello-world page served at /; API call succeeds. Docker build and container verified via scripts/start.sh and stop.sh (colima runtime), including data persistence on the pm-data volume across restarts.

## Part 3: Add in Frontend

- [x] Next.js configured for static export (output "export" during build; dev mode proxies /api to the backend via rewrites)
- [x] Build pipeline: frontend static output copied to/served from backend static dir
- [x] Kanban demo board visible at / when served by FastAPI

Tests: existing frontend unit tests keep passing; pytest asserts / returns the app HTML.
Success criteria: visiting the FastAPI server root shows the Kanban board.

## Part 4: Fake user sign in

- [x] Login screen gates the board; credentials hardcoded to user/password
- [x] POST /api/login sets an httponly session cookie; 401 on bad credentials
- [x] GET /api/me returns the signed-in user; POST /api/logout clears the session
- [x] Logout button in the UI returns to the login screen

Tests: pytest for login/logout/me (success + failure); frontend unit test for the login form; e2e: login, see board, logout.
Success criteria: board is only reachable after login; logout works.

## Part 5: Database modeling

- [x] SQLite schema: users table + boards table storing the board as a JSON document per user
- [x] Database auto-created (with seed user and default board) if the file does not exist
- [x] docs/DATABASE.md documents the schema and approach
- [ ] User sign off on the schema

Success criteria: deleting the DB file and starting the server recreates it seeded.

## Part 6: Backend board API

- [x] GET /api/board returns the signed-in user's board JSON
- [x] PUT /api/board validates (Pydantic) and saves the board
- [x] Both routes require a session; 401 otherwise

Tests: pytest covering read, write, roundtrip, validation failure, and auth required.
Success criteria: board changes persist across server restarts.

## Part 7: Frontend + Backend

- [x] Board state loads from GET /api/board on sign-in
- [x] Every board mutation (rename, add, delete, drag) persists via PUT /api/board
- [x] Loading and error states handled simply

Tests: frontend unit tests with mocked fetch; e2e: add a card, reload the page, card still there.
Success criteria: the Kanban is fully persistent through the real API.

## Part 8: AI connectivity

- [x] Backend OpenRouter client (openai SDK, base_url openrouter.ai/api/v1, model openai/gpt-oss-120b)
- [x] OPENROUTER_API_KEY read from .env in the project root
- [x] GET /api/ai/health asks the model "2+2" and returns the answer; clear 503 when the key is missing

Tests: pytest with mocked OpenRouter; manual curl of /api/ai/health once a real key exists.
Success criteria: with a valid key the health check returns 4; without a key the error is clear, not a crash.

## Part 9: Structured AI chat backend

- [x] POST /api/chat accepts {message, history}; server injects the current board JSON into the prompt
- [x] Model must respond with Structured Outputs: {reply: string, board: BoardData | null}
- [x] When board is non-null it is validated and saved, then returned to the client

Tests: pytest with mocked AI covering reply-only, reply+board-update (persisted), invalid model output, auth required.
Success criteria: chat responses can atomically update the stored board.

## Part 10: AI chat sidebar UI

- [x] Chat sidebar widget alongside the board: message history, input, send, loading state
- [x] When a chat response includes a board update the Kanban UI refreshes automatically
- [x] Graceful error message in the chat when the AI is unavailable (e.g. missing key)

Tests: frontend unit tests for the sidebar (mocked fetch, including a board-updating response); e2e: sidebar renders, sending a message shows a response bubble.
Success criteria: asking the AI to change the board visibly updates the columns without a manual refresh.
