# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

A Project Management MVP web app: a login-gated Kanban board (single hardcoded user `user`/`password`) with an AI chat sidebar that can create/edit/move cards. See `AGENTS.md` at the repo root for business requirements and `docs/PLAN.md` for the build plan checklist (all parts implemented; two user sign-off checkboxes remain open).

## Architecture

Two apps, one deployable:

- **`frontend/`** — Next.js 16 / React 19 / Tailwind v4. Statically exported (`npm run build:static`) and served by the backend at `/` in production; in dev, `next dev` proxies `/api/*` to the backend on :8000 via rewrites, so the backend must be running. `Workspace` is the stateful root (session check → `LoginForm` or board), `KanbanBoard` is a controlled component, `ChatSidebar` applies AI board updates. All HTTP in `src/lib/api.ts`; pure board-mutation logic in `src/lib/kanban.ts`. Details in `frontend/AGENTS.md`.
- **`backend/`** — FastAPI managed by uv. Serves `/api/*` plus the static frontend build from `backend/static` (gitignored; falls back to a placeholder page). SQLite at `backend/data/pm.db` (env `PM_DATABASE`), auto-created and seeded on startup; the board is stored as one JSON document per user, validated by Pydantic models that mirror the frontend `BoardData` type exactly (including `cardIds` casing). Sessions are in-memory tokens in an httponly cookie. AI via OpenRouter (openai SDK, model `openai/gpt-oss-120b`, key `OPENROUTER_API_KEY` from root `.env`); `POST /api/chat` injects the board JSON into the prompt and requires Structured Outputs `{reply, board|null}` — a non-null board is persisted server-side. Details in `backend/AGENTS.md`; schema rationale in `docs/DATABASE.md`.
- **Docker** — root `Dockerfile` (multi-stage: Node export build → uv Python image, port 8000); `scripts/start.sh|.bat` and `scripts/stop.sh|.bat` build/run/stop the container with the root `.env` passed through and data on the `pm-data` volume.

Contract to preserve: the board JSON shape is shared by the frontend TypeScript types, the backend Pydantic models, the stored DB document, and the AI Structured Outputs schema — change all four together or none.

## Commands

Backend (in `backend/`):

```bash
uv sync                                  # install deps
uv run uvicorn app.main:app --reload     # run on :8000
uv run pytest                            # all tests
uv run pytest tests/test_chat.py -k board_update   # single test
```

Frontend (in `frontend/`):

```bash
npm install
npm run dev             # dev server on :3000 (needs backend on :8000)
npm run build:static    # static export to out/ (copy to backend/static to serve)
npm run lint
npm run test:unit       # vitest; single file: npx vitest run src/components/ChatSidebar.test.tsx
npm run test:e2e        # playwright; auto-starts BOTH backend (:8000, temp DB) and next dev (:3000)
```

AI tests never need a real key (the OpenRouter client is mocked in pytest; e2e tolerates the missing-key error bubble). `GET /api/ai/health` is the real-key connectivity check.

## Coding standards (from AGENTS.md)

- Use latest/idiomatic versions of libraries.
- Keep it simple — no over-engineering, no unnecessary defensive programming, no speculative features.
- Be concise; no emojis, ever.
- When debugging, find the root cause before attempting a fix — don't guess.
- Reuse the CSS palette variables in `globals.css`; don't hardcode hex values.
